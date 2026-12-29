import manifest from "../mcp/manifest.json" with { type: "json" };
import { Client } from "@modelcontextprotocol/client";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { path } from "../src/lib/paths.ts";
import worker, { type Env } from "../worker/index.ts";

let allowed = true;
const env: Env = {
  ASSETS: { fetch: async (url) => { const file = await readFile(path(`public${url.pathname}`), "utf8").catch(() => undefined); return new Response(file ?? "missing", { status: file ? 200 : 404 }); } },
  LIMITER: { limit: async () => ({ success: allowed }) },
};
const ask = (init: RequestInit, where = "/mcp") => worker.fetch(new Request(`https://site.test${where}`, init), env);

test("an AI app can connect by address and ask", async () => {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL("https://site.test/mcp"), { fetch: (url, init) => worker.fetch(new Request(url, init), env) }));
  assert.equal((await client.listTools()).tools.length, manifest.tools.length);
  const result = await client.callTool({ name: "rank_places", arguments: { limit: 1 } });
  assert.equal(JSON.parse((result.content as { text: string }[])[0]!.text).ranking[0].id, "quezon");
  await client.close();
});

test("people who open the address see the instructions", async () => {
  const response = await ask({ headers: { accept: "text/html,*/*" } });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "https://site.test/api/#ai");
});

test("web pages may connect, and misuse is refused", async () => {
  assert.equal((await ask({ method: "OPTIONS" })).headers.get("access-control-allow-origin"), "*");
  assert.equal((await ask({ method: "DELETE" })).status, 405);
  assert.equal((await ask({ method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: "x".repeat(40_000) })).status, 413);
  allowed = false;
  assert.equal((await ask({ method: "POST", body: "{}" })).status, 429);
  allowed = true;
});
