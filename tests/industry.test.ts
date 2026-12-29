import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { toData } from "../mcp/data.ts";
import { readSnapshot } from "../mcp/read.ts";
import { AskAgain, coconutExports, industry } from "../mcp/tools.ts";
import { exportFiles } from "../src/build/exports.ts";
import { loadAll } from "../src/build/load.ts";
import { fetchExports, fetchPrices } from "../src/sync/exports.ts";
import { PxWebClient } from "../src/sync/pxweb.ts";
import type { ExportYear, World } from "../web/src/data.ts";
import { buyers, explainOil, perKilo, priceNow, usd, valueLegend } from "../web/src/industry-logic.ts";

const { trade } = await loadAll();
const files = exportFiles(trade.exports, trade.countries);
const yearly: { years: ExportYear[] } = (files.get("v1/exports/yearly.json") as any).data;
const of = (year: number) => yearly.years.find((item) => item.year === year)!;
const data = toData(await readSnapshot(new URL("../public/", import.meta.url)));

test("export totals match what was reported from PSA, and leave out activated carbon", () => {
  assert.equal(usd(of(2024).total.usd), "$2.66 billion");
  assert.equal(usd(of(2025).products["desiccated-coconut"]!.usd), "$521 million");
  const { "activated-carbon": carbon, ...coconut } = of(2025).products;
  assert.ok(carbon!.usd > 1e8);
  assert.ok(Math.abs(Object.values(coconut).reduce((sum, item) => sum + item.usd, 0) - of(2025).total.usd) < 5);
  assert.ok(of(2025).shareOfAllExportsPercent > 4 && of(2025).shareOfAllExportsPercent < 5);
});

test("destinations add up to the year, and parts of a country are joined", () => {
  for (const { year, total } of yearly.years) {
    const { destinations } = (files.get(`v1/exports/${year}.json`) as any).data;
    assert.ok(Math.abs(destinations.reduce((sum: number, item: any) => sum + (item.total?.usd ?? 0), 0) - total.usd) < 200, String(year));
    assert.equal(new Set(destinations.map((item: any) => item.name)).size, destinations.length);
    assert.ok(!destinations.some((item: any) => item.name === "Hawaii"));
  }
});

test("PSA's country names lead to the right country", async () => {
  const code = (label: string) => trade.countries[label]!.code;
  assert.deepEqual(["Netherlands", "United States Of America", "People'S Republic Of China", "Republic Of Korea", "Democratic People'S Rep. Of Korea", "Congo, Rep. Of"].map(code), ["528", "840", "156", "410", "408", "178"]);
  assert.deepEqual(Object.values(trade.exports.countries).filter((label) => !trade.countries[label]), []);
  const world = JSON.parse(await readFile(new URL("../public/world.json", import.meta.url), "utf8")) as World;
  const shapes = new Set(world.shapes.map((shape) => shape.code));
  assert.ok(shapes.has("608"));
  for (const item of (files.get("v1/exports/latest.json") as any).data.destinations.slice(0, 20)) assert.ok(shapes.has(item.code), item.name);
});

test("the sentence about price and volume follows the figures", () => {
  assert.match(explainOil(of(2024), of(2025)), /26% less coconut oil than in 2024, but earned 30% more .* \$2\.31, up from \$1\.31/);
  assert.match(explainOil(of(2022), of(2023)), /less .* and earned \d+% less .* down from/);
});

test("prices, colours and rankings", () => {
  const copra = priceNow({ id: "copra", name: "", about: "", ...{ yearly: [{ year: 2024, price: 40 }, { year: 2025, price: 50 }], monthly: [{ month: "2026-09", price: 40 }] } });
  assert.deepEqual([copra.isHighest, copra.change, copra.lowest.year], [true, -20, 2024]);
  assert.equal(perKilo({ usd: 2000, tonnes: 1 }), 2);
  assert.equal(valueLegend().length, 6);
  assert.deepEqual(buyers([{ name: "A", products: { x: { usd: 1, tonnes: 1 } } }, { name: "B", total: { usd: 9, tonnes: 1 }, products: { x: { usd: 3, tonnes: 1 } } }], "x").map((item) => [item.name, item.share]), [["B", 75], ["A", 25]]);
});

test("AI tools answer about exports and the industry", () => {
  const oil = coconutExports(data, { year: 2025, product: "coconut-oil", limit: 2 }) as any;
  assert.deepEqual(oil.buyers.map((item: any) => item.country), ["Netherlands", "United States"]);
  assert.equal((coconutExports(data, { limit: 10 }) as any).years.length, yearly.years.length);
  assert.ok((coconutExports(data, { country: "south korea", limit: 10 }) as any).years.length > 10);
  assert.throws(() => coconutExports(data, { country: "Atlantis", limit: 10 }), AskAgain);
  assert.throws(() => coconutExports(data, { year: 1999, limit: 10 }), /2000 to 2025/);
  assert.ok(Object.keys((industry(data, { topic: "people" }) as any).sources).length >= 3);
  assert.equal((industry(data, { topic: "farm-prices" }) as any).prices[0].monthly.length, 24);
});

/** A small PSA with two years and two countries, that enforces the request limit. */
function fakeTrade(cell: (chosen: Record<string, string>) => string) {
  const tables: Record<string, Record<string, string[]>> = {
    "0012L4DGXA0.px": { Commodity: ["Gold", "Coconut Oil", "Dessicated Coconut", "Copra Oil Cake Or Meal", "Other Coconut Product", "Activated Carbon"], "Country Of Destination": ["Netherlands", "Japan"], Year: ["2024", "2025"], Item: ["Gross Kilo", "Quantity", "FOB"] },
    "0012L4DFTS0.px": { Year: ["1999", "2024", "2025"], Month: ["Jan", "Total"], Variables: ["Exports", "Imports"] },
    "0032M4AFN08.px": { Commodity: ["Copra Corriente", "Coconut matured"], Geolocation: ["PHILIPPINES", "..NCR"], Year: ["2024", "2025"], Period: ["January", "February", "Annual"] },
  };
  const handler = async (input: unknown, init?: RequestInit) => {
    const columns = tables[String(input).split("/").at(-1)!]!;
    if (!init?.body) return new Response(JSON.stringify({ title: "t", variables: Object.entries(columns).map(([code, valueTexts]) => ({ code, text: code, values: valueTexts.map((_, i) => `c${i}`), valueTexts })) }));
    const query: { code: string; selection: { values: string[] } }[] = JSON.parse(String(init.body)).query;
    let keys: string[][] = [[]];
    for (const part of query) keys = keys.flatMap((key) => part.selection.values.map((value) => [...key, value]));
    if (keys.length > 10) return new Response("too many", { status: 400 });
    return new Response(JSON.stringify({ columns: query.map(({ code }) => ({ code })), data: keys.map((key) => ({ key, values: [cell(Object.fromEntries(key.map((value, i) => [query[i]!.code, columns[query[i]!.code]![Number(value.slice(1))]!])))] })) }));
  };
  return new PxWebClient({ baseUrl: "https://psa.test/", fetch: handler as typeof fetch, sleep: async () => {}, maxValues: 10 });
}

test("exports are read in pieces, and empty cells are left out", async () => {
  const client = fakeTrade((at) => (at.Month ? "100.5" : at["Country Of Destination"] === "Japan" ? ".." : at.Item === "FOB" ? "200" : "50"));
  const found = await fetchExports(client, []);
  assert.deepEqual(found.countries, { c0: "Netherlands" });
  assert.deepEqual(found.allExportsUsdMillion, { 2024: 100.5, 2025: 100.5 });
  assert.deepEqual(found.rows.find((row) => row[0] === "coconut-oil"), ["coconut-oil", 2024, "c0", 50, 200]);
  assert.equal(found.rows.length, 10);
});

test("a year without coconut oil stops the sync", async () => {
  await assert.rejects(fetchExports(fakeTrade((at) => (at.Month ? "1" : at.Year === "2025" ? ".." : "5")), []), /No coconut oil exports for 2025/);
});

test("farm prices keep months and years apart", async () => {
  const { values } = await fetchPrices(fakeTrade((at) => (at.Period === "Annual" ? "30.5" : at.Year === "2025" && at.Period === "February" ? ".." : "20")), []);
  assert.deepEqual(values.copra, { yearly: { 2024: 30.5, 2025: 30.5 }, monthly: { "2024-01": 20, "2024-02": 20, "2025-01": 20 } });
});
