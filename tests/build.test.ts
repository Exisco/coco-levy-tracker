import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApi } from "../src/build/build.ts";
import { loadAll } from "../src/build/load.ts";
import { checkData } from "../src/lib/check.ts";

const all = await loadAll();
const files = buildApi(all.places, all.psa, all.curated, all.trade);
const get = (name: string): any => files.get(name);

test("the saved data passes every check", () => {
  assert.deepEqual(checkData(all).errors, []);
});

test("a figure without a source is an error", () => {
  const broken = { ...all, curated: { ...all.curated, fund: { balance: { value: 1, status: "official" } } } };
  assert.match(checkData(broken).errors.join(), /has no source/);
});

test("every place has a file", () => {
  for (const place of all.places) assert.ok(files.has(`v1/places/${place.id}.json`));
});

test("latest is the newest year", () => {
  assert.equal(get("v1/coconut/latest.json").data.year, Math.max(...get("v1/index.json").coconutYears));
});

test("2025 figures match PSA", () => {
  const quezon = get("v1/places/quezon.json").data.series.find((row: { year: number }) => row.year === 2025);
  assert.equal(quezon.harvestTonnes, 1292504.95);
  assert.equal(quezon.status, "official");
});

test("density is left out when a place covered a different area", () => {
  const psa = structuredClone(all.psa);
  psa.values["zamboanga-del-sur"]!["2024"] = { harvestTonnes: 713493.31, bearingTrees: 16_000_000 };
  const place: any = buildApi(all.places, psa, all.curated, all.trade).get("v1/places/zamboanga-del-sur.json");
  const [y2024, y2025] = [2024, 2025].map((year) => place.data.series.find((row: { year: number }) => row.year === year));
  assert.deepEqual(y2024.notComparable, ["harvestTonnes", "bearingTrees"]);
  assert.equal(y2024.treesPerKm2, undefined);
});

test("a possible double count hides density but leaves the harvest comparable", () => {
  const row = get("v1/places/davao-del-sur.json").data.series.find((item: { year: number }) => item.year === 2025);
  assert.deepEqual(row.notComparable, ["bearingTrees", "areaHectares"]);
  assert.equal(row.treesPerKm2, undefined);
  assert.equal(row.bearingTrees, 6988544);
  assert.ok(get("v1/places/davao-city.json").data.series.at(-1).treesPerKm2 > 0);
});

test("building twice gives the same files", () => {
  assert.equal(JSON.stringify([...buildApi(all.places, all.psa, all.curated, all.trade)]), JSON.stringify([...files]));
});

test("a regional budget that does not add up is an error", () => {
  const curated = structuredClone(all.curated);
  curated.budgets[0]!.areas[0]!.amount.value += 1;
  assert.match(checkData({ ...all, curated }).errors.join(), /areas add up to/);
});
