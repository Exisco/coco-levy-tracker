import { createMcpHandler, type McpHttpHandler } from "@modelcontextprotocol/server";
import manifest from "../mcp/manifest.json" with { type: "json" };
import { collect, type Data, json, toData } from "../mcp/data.ts";
import { createServer } from "../mcp/server.ts";

export interface Env {
  /** The files in dist/. */
  ASSETS: { fetch(input: URL): Promise<Response> };
  LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const MAX_BYTES = 32_000; // the longest real question is far below this
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, last-event-id", "access-control-expose-headers": "mcp-protocol-version", "access-control-max-age": "86400" };
const say = (status: number, text: string, headers: Record<string, string> = {}) => new Response(`${text}\n`, { status, headers: { ...CORS, "content-type": "text/plain; charset=utf-8", ...headers } });

// A new deploy starts new copies of this program, so the figures can be kept for as long as it runs.
let handler: McpHttpHandler | undefined;
let figures: Promise<Data> | undefined;

function load(env: Env, origin: string): Promise<Data> {
  figures ??= collect(async (name) => json(await env.ASSETS.fetch(new URL(`/${name}`, origin)), name)).then(toData);
  figures.catch(() => { figures = undefined; }); // try again on the next question
  return figures;
}

/** Cloudflare serves the site by itself. This runs only for /mcp, the address AI apps connect to. */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { origin, pathname } = new URL(request.url);
    if (pathname !== "/mcp") return env.ASSETS.fetch(new URL(request.url));
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method === "GET" && request.headers.get("accept")?.includes("text/html")) return Response.redirect(`${origin}/api/#ai`, 302); // a person opened it
    if (request.method !== "POST") return say(405, "Use POST. This address is for AI apps.", { allow: "POST, OPTIONS" });

    const { success } = await env.LIMITER.limit({ key: request.headers.get("cf-connecting-ip") ?? "unknown" });
    if (!success) return say(429, "Too many questions at once. Try again in a minute.", { "retry-after": "60" });

    handler ??= createMcpHandler(() => createServer(manifest.version, () => load(env, origin)), { maxRequestBodySize: MAX_BYTES, onerror: (error) => console.error(error) });
    const answer = await handler.fetch(request);
    const headers = new Headers(answer.headers);
    for (const [name, value] of Object.entries(CORS)) headers.set(name, value);
    return new Response(answer.body, { status: answer.status, headers });
  },
};
