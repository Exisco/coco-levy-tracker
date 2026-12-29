import assert from "node:assert/strict";
import { test } from "node:test";
import type { SeriesNote } from "../src/lib/types.ts";
import type { PlaceInfo, Row } from "../web/src/data.ts";
import { changes, niceTicks, readUrl, segments, spread, toCsv, valueOf, writeUrl, yearly } from "../web/src/logic.ts";

const place: PlaceInfo = { id: "a", name: "A", kind: "province", landAreaKm2: 100 };
const rows: Row[] = [2020, 2021, 2022, 2023, 2024, 2026].map((year) => ({ place: "a", year, harvestTonnes: year, bearingTrees: 50_000, areaHectares: null, status: "official" }));
const notes: SeriesNote[] = [{ place: "a", years: [2022, 2023], breaksComparison: true, text: "Wider area" }];

test("lines never join years that were counted differently, or skip a year", () => {
  const found = segments(rows, "harvestTonnes", place, notes).map((segment) => [segment.noted, segment.points.map((point) => point.year)]);
  assert.deepEqual(found, [[false, [2020, 2021]], [true, [2022, 2023]], [false, [2024]], [false, [2026]]]);
});

test("a note about trees does not break the harvest line", () => {
  const treeNote: SeriesNote[] = [{ ...notes[0]!, measures: ["bearingTrees"] }];
  assert.equal(segments(rows, "harvestTonnes", place, treeNote).length, 2);
  assert.equal(segments(rows, "bearingTrees", place, treeNote).length, 4);
});

test("density is hidden for noted years", () => {
  assert.equal(valueOf(rows[0]!, "treesPerKm2", place, notes), 500);
  assert.equal(valueOf(rows[2]!, "treesPerKm2", place, notes), null);
});

const valid = { places: new Set(["quezon", "cebu", "bohol"]), years: [2024, 2025], regions: new Set(["calabarzon"]) };
test("the address keeps choices, and empty slots keep colours fixed", () => {
  const state = readUrl("?measure=bearingTrees&places=quezon,,cebu&year=2024&region=calabarzon", valid);
  assert.deepEqual(state.places, ["quezon", null, "cebu", null]);
  assert.deepEqual(readUrl(writeUrl(state), valid), state);
});

test("a bad address falls back to safe choices", () => {
  const state = readUrl("?measure=x&places=nowhere,cebu,cebu&year=1900&region=zzz&view=%3Cscript%3E", valid);
  assert.deepEqual(state, { view: "coconuts", measure: "harvestTonnes", places: [null, "cebu", null, null], year: 2025, from: 2024, region: "" });
});

test("no places in the address means none, not the defaults", () => {
  assert.deepEqual(readUrl("?places=", valid).places, [null, null, null, null]);
});

test("CSV cells with commas and quotes are escaped", () => {
  assert.equal(toCsv([["a,b", 'say "hi"', null, 1.5]]), '"a,b","say ""hi""",,1.5\r\n');
});

test("the axis covers the largest value", () => {
  for (const max of [3, 97, 1_449_926, 15_863_800]) assert.ok(niceTicks(max).at(-1)! >= max);
});

test("end labels never overlap", () => {
  const placed = spread([100, 101, 340, 345], 18, 348).sort((a, b) => a - b);
  placed.forEach((y, i) => { if (i) assert.ok(y - placed[i - 1]! >= 17.99); });
  assert.ok(placed.at(-1)! <= 348);
});

test("rises and falls leave out places counted differently in either year", () => {
  const b: PlaceInfo = { ...place, id: "b", name: "B" };
  const more = [...rows, ...[2020, 2022].map((year) => ({ ...rows[0]!, place: "b", year, harvestTonnes: year === 2020 ? 10 : 4 }))];
  const found = changes(more, "harvestTonnes", [place, b], notes, 2020, 2022);
  assert.deepEqual(found, { shown: [{ id: "b", name: "B", before: 10, after: 4, by: -6 }], leftOut: 1 });
});

test("year by year change skips years counted differently, and gaps", () => {
  const found = yearly(rows.map((row) => ({ ...row, harvestTonnes: row.year === 2021 ? 1010 : 1000 })), "harvestTonnes", place, notes);
  assert.deepEqual([2020, 2021, 2022, 2023, 2024, 2026].map((year) => found.get(year)!.percent), [null, 1, null, 0, null, null]);
});
