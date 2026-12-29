import assert from "node:assert/strict";
import { test } from "node:test";
import { readJson } from "../src/lib/json.ts";
import { PLACES } from "../src/lib/paths.ts";
import type { Place } from "../src/lib/types.ts";
import { diff, summarise } from "../src/sync/diff.ts";
import { matchPlaces, normaliseLabel } from "../src/sync/geography.ts";
import { fetchDataset, parseFigure, sourceTables } from "../src/sync/psa.ts";
import { fakePsa, fixture } from "./fake-psa.ts";

const places = await readJson<Place[]>(PLACES);
const sync = async (options?: Parameters<typeof fakePsa>[0]) => {
  const { client, calls } = fakePsa(options);
  return { dataset: await fetchDataset(client, places, await sourceTables(client)), calls };
};

test("labels lose their indent, footnote marks and capitals", () => {
  assert.equal(normaliseLabel("....Sulu c/"), "sulu");
  assert.equal(normaliseLabel("..REGION IX (ZAMBOANGA PENINSULA) 3/"), "region ix (zamboanga peninsula)");
  assert.equal(normaliseLabel("......City of Davao"), "city of davao");
});

test("real 2025 figures come through unchanged", async () => {
  const { dataset } = await sync();
  assert.deepEqual(dataset.values.philippines?.["2025"], { harvestTonnes: 14506607.09, bearingTrees: 347874435.27, areaHectares: 3736387.25 });
  assert.equal(dataset.values.quezon?.["2025"]?.harvestTonnes, 1292504.95);
  assert.equal(dataset.values["davao-city"]?.["2025"]?.harvestTonnes, 179770.32);
});

test("a place listed under two regions uses the row that has a figure", async () => {
  const { dataset } = await sync();
  assert.equal(dataset.values.sulu?.["2025"]?.harvestTonnes, 214724.42);
  assert.equal(dataset.values["negros-occidental"]?.["2025"]?.harvestTonnes, 136613.95);
});

test("the unlisted Bangsamoro area is worked out and marked as calculated", async () => {
  const { dataset } = await sync();
  assert.equal(dataset.values["special-geographic-area"]?.["2025"]?.harvestTonnes, 42186.31);
  assert.deepEqual(dataset.calculated, ["special-geographic-area/2025"]);
});

test("years with no figures are left out, not saved as zero", async () => {
  const { dataset } = await sync();
  assert.equal(dataset.values.quezon?.["2026"], undefined);
  assert.equal(dataset.values["puerto-princesa"], undefined);
});

test("long histories are split to stay within the request limit", async () => {
  const years = Array.from({ length: 17 }, (_, i) => String(2010 + i));
  const { calls } = await sync({ years });
  assert.equal(calls.length, 6);
  assert.ok(calls.every((call) => call.values <= 1000));
});

test("a busy server is retried", async () => {
  const { dataset } = await sync({ failFirst: 3 });
  assert.ok(dataset.values.quezon);
});

test("figures that do not add up stop the sync", async () => {
  await assert.rejects(sync({ cell: (_, geo, year) => (geo === 31 && year === "2025" ? "1.00" : undefined) }), /calabarzon 2025 is .* but its places add up to/);
});

test("a new place in PSA stops the sync", () => {
  const labels = [...fixture.labels, "....Newly Made Province"];
  assert.throws(() => matchPlaces(labels.map((_, i) => String(i)), labels, places), /Newly Made Province/);
});

test("text that is not a figure is refused", () => {
  assert.equal(parseFigure("..", "x"), undefined);
  assert.equal(parseFigure("12.50", "x"), 12.5);
  assert.throws(() => parseFigure("1,200", "x"), /Cannot read/);
});

test("changes are listed with the largest revision first", async () => {
  const { dataset } = await sync();
  const older = structuredClone(dataset);
  older.values.quezon!["2025"]!.harvestTonnes = 1_000_000;
  older.values.cebu!["2025"]!.harvestTonnes = 89_000;
  const changes = diff(older, dataset);
  assert.equal(changes.length, 2);
  const text = summarise(changes, places);
  assert.ok(text.indexOf("Quezon") < text.indexOf("Cebu"));
});
