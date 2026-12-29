/**
 * Client for PSA OpenSTAT, which runs PXWeb.
 *
 * Checked against the live service on 2026-12-29:
 *  - a request may return at most 1,000 values, and 30 calls are allowed per 10 seconds
 *  - "json-stat2" answers 200 with a single wrong value, so only "json" is used
 *  - value codes are row positions, not stable ids: match on labels, never on codes
 */
export interface PxVariable { code: string; text: string; values: string[]; valueTexts: string[] }
export interface PxMetadata { title: string; variables: PxVariable[] }
export interface PxListing { id: string; type: string; text: string; updated?: string }
export interface PxRow { key: string[]; values: string[] }
export interface PxResponse {
  columns: { code: string; text: string; type: string }[];
  comments: { variable: string; value: string; comment: string }[];
  data: PxRow[];
}
export type PxSelection = Record<string, string[]>;

export interface PxClientOptions {
  baseUrl: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  maxValues?: number;
  callsPerWindow?: number;
  windowMs?: number;
  attempts?: number;
  timeoutMs?: number;
}

const RETRYABLE = new Set([403, 408, 425, 429, 500, 502, 503, 504]);

export class PxWebClient {
  readonly maxValues: number;
  #options: Required<Omit<PxClientOptions, "maxValues">>;
  #calls: number[] = [];

  constructor(options: PxClientOptions) {
    this.maxValues = options.maxValues ?? 1000;
    this.#options = {
      baseUrl: options.baseUrl.replace(/\/?$/, "/"),
      fetch: options.fetch ?? ((...args) => fetch(...args)),
      sleep: options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
      callsPerWindow: options.callsPerWindow ?? 20,
      windowMs: options.windowMs ?? 10_000,
      attempts: options.attempts ?? 5,
      timeoutMs: options.timeoutMs ?? 60_000,
    };
  }

  list(folder = ""): Promise<PxListing[]> {
    return this.#request<PxListing[]>(folder);
  }

  metadata(table: string): Promise<PxMetadata> {
    return this.#request<PxMetadata>(table);
  }

  async query(table: string, selection: PxSelection): Promise<PxResponse> {
    const expected = Object.values(selection).reduce((n, codes) => n * codes.length, 1);
    if (expected > this.maxValues) {
      throw new Error(`${table}: asked for ${expected} values, the limit is ${this.maxValues}`);
    }
    const body = {
      query: Object.entries(selection).map(([code, values]) => ({ code, selection: { filter: "item", values } })),
      response: { format: "json" },
    };
    const response = await this.#request<PxResponse>(table, body);
    if (response.data?.length !== expected) {
      throw new Error(`${table}: expected ${expected} values, got ${response.data?.length ?? "none"}`);
    }
    return response;
  }

  async #request<T>(path: string, body?: unknown): Promise<T> {
    const url = this.#options.baseUrl + path;
    let failure = "";
    for (let attempt = 1; attempt <= this.#options.attempts; attempt++) {
      if (attempt > 1) await this.#options.sleep(1000 * 2 ** (attempt - 1));
      await this.#throttle();
      try {
        const response = await this.#options.fetch(url, {
          ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
          headers: { accept: "application/json", "user-agent": "coco-levy-tracker (open civic data project)" },
          signal: AbortSignal.timeout(this.#options.timeoutMs),
        });
        if (response.ok) return JSON.parse((await response.text()).replace(/^\uFEFF/, "")) as T;
        failure = `HTTP ${response.status}`;
        if (!RETRYABLE.has(response.status)) break;
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
      }
    }
    throw new Error(`PSA request failed: ${url} (${failure})`);
  }

  async #throttle(): Promise<void> {
    const { callsPerWindow, windowMs, sleep } = this.#options;
    this.#calls = this.#calls.filter((time) => Date.now() - time < windowMs);
    if (this.#calls.length >= callsPerWindow) {
      await sleep(windowMs - (Date.now() - this.#calls[0]!));
      this.#calls.shift();
    }
    this.#calls.push(Date.now());
  }
}
