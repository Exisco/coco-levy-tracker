import { setTimeout as sleep } from "node:timers/promises";
import { htmlToText } from "./text.ts";

export interface Page { html: string; text: string }
export class Unreachable extends Error {}

const AGENT = "CocoLevyTracker/1.0 (+https://github.com/Exisco/coco-levy-tracker)";
const GAP_MS = 1_000;

/** Reads pages one at a time, says who it is, follows robots.txt, and never works around a site that says no. */
export class PageReader {
  readonly #fetch: typeof fetch;
  readonly #gap: number;
  readonly #robots = new Map<string, Promise<string[]>>();
  /** Sites that did not answer at all, so we do not wait for them again. */
  readonly #down = new Map<string, string>();
  #last = 0;

  constructor(options: { fetch?: typeof fetch; gapMs?: number } = {}) {
    this.#fetch = options.fetch ?? fetch;
    this.#gap = options.gapMs ?? GAP_MS;
  }

  async read(url: string): Promise<Page> {
    const { origin, pathname, search } = new URL(url);
    let rules = this.#robots.get(origin);
    if (!rules) this.#robots.set(origin, (rules = this.#blockedPaths(origin)));
    if ((await rules).some((path) => (pathname + search).startsWith(path))) throw new Unreachable("the site asks scripts not to read this page (robots.txt)");
    const response = await this.#get(url);
    return toPage(Buffer.from(await response.arrayBuffer()));
  }

  async #get(url: string): Promise<Response> {
    const { origin } = new URL(url);
    for (let attempt = 1; ; attempt++) {
      if (this.#down.has(origin)) throw new Unreachable(this.#down.get(origin));
      await sleep(Math.max(0, this.#last + this.#gap - Date.now()));
      this.#last = Date.now();
      let problem: string;
      let answered = false;
      try {
        const response = await this.#fetch(url, { headers: { "user-agent": AGENT, accept: "text/html,application/xhtml+xml,application/pdf,*/*;q=0.8" }, signal: AbortSignal.timeout(45_000) });
        if (response.ok) return response;
        answered = true;
        problem = `HTTP ${response.status}`;
        if (response.status < 500) throw new Unreachable(problem); // the site answered: asking again is not polite
      } catch (error) {
        if (error instanceof Unreachable) throw error;
        problem = error instanceof Error ? String((error.cause as Error | undefined)?.message ?? error.message) : String(error);
      }
      if (attempt === 3) {
        if (!answered) this.#down.set(origin, problem);
        throw new Unreachable(problem);
      }
      await sleep(this.#gap * 2 ** attempt);
    }
  }

  async #blockedPaths(origin: string): Promise<string[]> {
    try {
      const response = await this.#get(`${origin}/robots.txt`);
      return parseRobots(await response.text());
    } catch {
      return []; // no robots.txt means no rules; the page itself may still refuse
    }
  }
}

/** Paths that robots.txt closes to every script. Wildcard rules are cut at the first star, which is the stricter reading. */
export function parseRobots(text: string): string[] {
  const blocked: string[] = [];
  let agents: string[] = [];
  let inRules = false;
  for (const line of text.split(/\r?\n/)) {
    const [, key, value] = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(line) ?? [];
    if (!key) continue;
    if (/^user-agent$/i.test(key)) {
      if (inRules) agents = [];
      inRules = false;
      agents.push(value!.trim());
    } else {
      inRules = true;
      const path = value!.trim();
      if (/^disallow$/i.test(key) && path && agents.includes("*") && !path.startsWith("*") && !/^\/\*/.test(path)) blocked.push(path.split(/[*$]/)[0]!);
    }
  }
  return blocked;
}

async function pdfToText(body: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(body)), { mergePages: true });
  return text.replace(/\s+/g, " ").trim();
}

export async function toPage(body: Buffer): Promise<Page> {
  if (body.subarray(0, 5).toString() === "%PDF-") return { html: "", text: await pdfToText(body) };
  const html = body.toString("utf8");
  return { html, text: htmlToText(html) };
}
