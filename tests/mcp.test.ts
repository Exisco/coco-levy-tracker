import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import assert from "node:assert/strict";
import { createServer as createHttp } from "node:http";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { path } from "../src/lib/paths.ts";
import { toData } from "../mcp/data.ts";
import { readSnapshot } from "../mcp/read.ts";
import { AskAgain, coconutHistory, compareYears, findPlaces, levyMoney, rankPlaces, resolve } from "../mcp/tools.ts";

const data = toData(await readSnapshot(new URL("../public/", import.meta.url)));
const clients: Client[] = [];
after(() => Promise.all(clients.map((client) => client.close())));

async function connect(env: Record<string, string> = {}): Promise<Client> {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path("mcp/main.ts")], env: { ...process.env as Record<string, string>, ...env }, stderr: "ignore" }));
  clients.push(client);
  return client;
}
const call = async (client: Client, name: string, args: Record<string, unknown>) => {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { text: string }[])[0]!.text;
  return { error: result.isError === true, text, json: () => JSON.parse(text) };
};

test("places are found by name, id, or part of a name", () => {
  for (const name of ["Quezon", "quezon", "QUEZON province", "province of Quezon"]) assert.equal(resolve(data, name).id, "quezon");
  assert.equal(resolve(data, "Bicol").id, "bicol-region");
  assert.equal(resolve(data, "Philippines").id, "philippines");
  assert.throws(() => resolve(data, "Samar del Atlantis"), AskAgain);
  assert.throws(() => resolve(data, "Zamboanga"), /could mean .*zamboanga-del-norte/);
  assert.ok(findPlaces(data, { region: "Bicol" }).places.every((place) => place.region === "Bicol Region"));
});

test("history matches PSA, and says when years were counted differently", () => {
  const found = coconutHistory(data, { places: ["Quezon", "Zamboanga del Sur"], measure: "harvestTonnes", from: 2022, to: 2025 });
  assert.equal(found.places[0]!.years.at(-1)!.value, 1_292_504.95);
  assert.equal(found.places[0]!.years.at(-1)!.changeFromYearBeforePercent, 1.8);
  const zds = found.places[1]!.years;
  assert.deepEqual(zds.map((item) => [item.year, "countedDifferently" in item, "changeFromYearBeforePercent" in item]), [[2022, false, true], [2023, true, false], [2024, true, true], [2025, false, false]]);
  assert.ok(found.notes.some((note) => note.place === "Zamboanga del Sur" && note.doNotCompare));
  assert.throws(() => coconutHistory(data, { places: ["Quezon"], measure: "harvestTonnes", from: 1990 }), /2010 to 2025/);
});

test("rankings and comparisons", () => {
  const top = rankPlaces(data, { measure: "harvestTonnes", group: "provinces", order: "highest", limit: 3 });
  assert.deepEqual(top.ranking.map((item) => item.id), ["quezon", "zamboanga-del-norte", "davao-oriental"]);
  assert.equal(top.ranking[0]!.shareOfCountryPercent, 8.9);
  assert.ok(!rankPlaces(data, { measure: "treesPerKm2", group: "provinces", order: "highest", limit: 90 }).ranking.some((item) => item.id === "davao-del-sur"), "a doubtful tree count is not ranked");
  assert.equal(rankPlaces(data, { measure: "harvestTonnes", group: "regions", order: "highest", limit: 90 }).ranking.length, 17);
  const change = compareYears(data, { measure: "harvestTonnes", from: 2010, to: 2025, limit: 1 });
  assert.equal(change.falls[0]!.name, "Leyte");
  assert.equal(change.rises[0]!.name, "Sarangani");
  assert.throws(() => rankPlaces(data, { measure: "harvestTonnes", region: "Quezon", group: "provinces", order: "highest", limit: 3 }), /not a region.*CALABARZON/);
});

test("levy answers carry their sources and a warning", () => {
  for (const topic of ["fund", "programs", "by-year", "coconut-authority", "regional-budget", "facilities", "reports-due", "conflicting-figures"] as const) {
    const answer = levyMoney(data, { topic });
    assert.ok(answer.readThis && Object.keys(answer.sources).length, topic);
  }
  assert.deepEqual((levyMoney(data, { topic: "facilities", place: "Bohol" }).data as { id: string }[]).map((item) => item.id), ["mabini-bohol", "corella"]);
  assert.equal((levyMoney(data, { topic: "regional-budget", place: "Quezon" }).data as any)[0].areas[0].name, "CALABARZON");
  assert.throws(() => levyMoney(data, { topic: "fund", place: "Bohol" }), AskAgain);
});

test("an AI app can connect, list the tools and use them", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  const manifest = JSON.parse(await readFile(path("mcp/manifest.json"), "utf8"));
  assert.deepEqual(tools.map((tool) => tool.name).sort(), manifest.tools.map((tool: { name: string }) => tool.name).sort());
  assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint === true && tool.description));
  assert.match(client.getInstructions()!, /Do not estimate/);
  assert.equal((await call(client, "rank_places", {})).json().ranking.length, 10);
  const wrong = await call(client, "get_coconut_history", { places: ["Atlantis"] });
  assert.ok(wrong.error && /find_places/.test(wrong.text));
});

test("newer figures are read from the site when one is set, and packed ones are used if it is down", async () => {
  const site = createHttp(async (request, response) => {
    const body = await readFile(path(`public${request.url!.replace("/sub", "")}`), "utf8").catch(() => undefined);
    response.writeHead(body ? 200 : 404).end(body?.replace("84680000000", "99000000000"));
  });
  await new Promise<void>((done) => site.listen(0, "127.0.0.1", done));
  const address = `http://127.0.0.1:${(site.address() as AddressInfo).port}/sub`;
  assert.equal((await call(await connect({ COCO_LEVY_SITE: address }), "get_levy_money", { topic: "fund" })).json().data.balance.total.value, 99e9);
  await new Promise((done) => { site.close(done); site.closeAllConnections(); });
  assert.equal((await call(await connect({ COCO_LEVY_SITE: address }), "get_levy_money", { topic: "fund" })).json().data.balance.total.value, 84.68e9);
});
