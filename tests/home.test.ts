import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { LatestPlace, Program, Shape } from "../web/src/data.ts";
import { checkFarmer, inGroup, isLow, legend, TREE_COUNT, treePlaces, rank, RAMP, shade, zoomTo } from "../web/src/home-logic.ts";

const json = async <T>(file: string): Promise<T> => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), "utf8")) as T;

test("the written page matches the fund figures in the data", async () => {
  const page = await readFile(new URL("../web/index.html", import.meta.url), "utf8");
  const fund = await json<{ balance: Record<"total" | "cash" | "otherAssets", { value: number; asOf: string }>; minimumYearlyRelease: { value: number } }>("data/curated/fund.json");
  const { total, cash, otherAssets } = fund.balance;
  for (const value of [total.value, cash.value, otherAssets.value, fund.minimumYearlyRelease.value]) assert.ok(page.includes(`₱${value / 1e9} billion`), `₱${value / 1e9} billion is missing from web/index.html`);
  assert.ok(page.includes(new Date(`${total.asOf}T00:00:00Z`).toLocaleDateString("en", { dateStyle: "long", timeZone: "UTC" })));
});

test("every place with a figure is on the map", async () => {
  const shapes = new Set((await json<Shape[]>("public/map.json")).map((shape) => shape.id));
  const { data } = await json<{ data: { places: LatestPlace[] } }>("public/v1/coconut/latest.json");
  assert.deepEqual(rank(data.places, "harvestTonnes").filter((place) => !shapes.has(place.id)).map((place) => place.id), []);
});

test("map colours follow the key", () => {
  assert.equal(shade(49_999, "harvestTonnes"), RAMP[0]);
  assert.equal(shade(50_000, "harvestTonnes"), RAMP[1]);
  assert.equal(shade(600_000, "harvestTonnes"), RAMP[4]);
  assert.notEqual(shade(undefined, "treesPerKm2"), RAMP[0]);
  assert.equal(legend("harvestTonnes")[1]!.text, "50,000 to 149,999");
});

test("tiny islands are not zoomed in too far", () => {
  assert.match(zoomTo([100, 100, 101, 101]), /scale\(12\.000\)$/);
  assert.match(zoomTo(undefined), /scale\(1\)$/);
});

test("program filters", async () => {
  const programs = await json<Program[]>("data/curated/programs.json");
  assert.deepEqual(programs.filter(isLow).map((program) => program.id).length, 4);
  assert.ok(programs.filter((program) => inGroup(program, "none")).every((program) => program.use.length === 0));
});

test("the farmer check follows Section 3 of RA 11524", () => {
  assert.equal(checkFarmer("", "").fits, null);
  assert.equal(checkFarmer("tenant", "").fits, null);
  assert.equal(checkFarmer("owner", "small").fits, true);
  assert.equal(checkFarmer("owner", "big").fits, false);
  assert.equal(checkFarmer("worker", "big").fits, true);
});

test("trees mark the biggest places, and the chosen one is drawn on top", async () => {
  const shapes = await json<Shape[]>("public/map.json");
  const { data } = await json<{ data: { places: LatestPlace[] } }>("public/v1/coconut/latest.json");
  const top = rank(data.places, "harvestTonnes").slice(0, TREE_COUNT).map((place) => place.id);
  assert.deepEqual(new Set(treePlaces(data.places, shapes, "harvestTonnes", "").map((shape) => shape.id)), new Set(top));
  assert.equal(treePlaces(data.places, shapes, "harvestTonnes", top[0]!).at(-1)!.id, top[0]);
  assert.equal(treePlaces(data.places, shapes, "harvestTonnes", "benguet").length, TREE_COUNT + 1);
  for (const shape of shapes) assert.ok(shape.treeAt[0] >= shape.box[0] && shape.treeAt[0] <= shape.box[2] && shape.treeAt[1] >= shape.box[1] && shape.treeAt[1] <= shape.box[3], shape.name);
});
