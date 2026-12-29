import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { Budget, Facility, LatestPlace, Program, Shape } from "../web/src/data.ts";
import { forest, isInside, rings } from "../web/src/forest.ts";
import { areaOf, boxAround, checkFarmer, inGroup, isLow, legend, MONEY_CUTS, moneyLegend, moneyShade, TREE_COUNT, treePlaces, rank, RAMP, shade, zoomTo } from "../web/src/home-logic.ts";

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
  assert.deepEqual(programs.filter(isLow).map((program) => program.id).length, 5);
  assert.ok(programs.filter((program) => inGroup(program, "none")).every((program) => program.use.length === 0));
});

test("the farmer check follows Section 3 of RA 11524", () => {
  assert.equal(checkFarmer("", "").fits, null);
  assert.equal(checkFarmer("tenant", "").fits, null);
  assert.equal(checkFarmer("owner", "small").fits, true);
  assert.equal(checkFarmer("owner", "big").fits, false);
  assert.equal(checkFarmer("worker", "big").fits, true);
});

test("trees mark the biggest places, inside their own shape", async () => {
  const shapes = await json<Shape[]>("public/map.json");
  const { data } = await json<{ data: { places: LatestPlace[] } }>("public/v1/coconut/latest.json");
  const top = rank(data.places, "harvestTonnes").slice(0, TREE_COUNT).map((place) => place.id);
  assert.deepEqual(new Set(treePlaces(data.places, shapes, "harvestTonnes").map((shape) => shape.id)), new Set(top));
  for (const shape of shapes) assert.ok(isInside(rings(shape.d), ...shape.treeAt), shape.name);
});

test("zoomed-in trees are as thick as the trees per km², and stay on land", async () => {
  const square: Shape = { id: "a", name: "A", d: "M0 0l100 0 0 100-100 0z", box: [0, 0, 100, 100], treeAt: [50, 50] };
  const [thin, thick] = [forest(square, 2_000).length, forest(square, 8_000).length];
  assert.ok(Math.abs(thick / thin - 4) < 0.3, `${thin} and ${thick}`);
  assert.equal(forest(square, 0.3).length, 1);
  assert.equal(forest(square, 0).length, 0);
  const quezon = (await json<Shape[]>("public/map.json")).find((shape) => shape.id === "quezon")!;
  const trees = forest(quezon, 5_573);
  assert.ok(trees.length > 80 && trees.length < 400, String(trees.length));
  assert.ok(trees.every((tree) => isInside(rings(quezon.d), ...tree)));
});

test("the money map covers its places once, and every facility is on it", async () => {
  const [budget] = await json<Budget[]>("data/curated/budgets.json");
  const shapes = new Set((await json<Shape[]>("public/map.json")).map((shape) => shape.id));
  assert.ok(budget!.areas.every((area) => area.places.every((place) => shapes.has(place))));
  assert.equal(areaOf(budget!.areas, "sulu")!.name, "Bangsamoro (BARMM)"); // its region in 2023
  assert.equal(areaOf(budget!.areas, "abra"), undefined);
  for (const facility of await json<Facility[]>("data/curated/facilities.json")) assert.ok(areaOf(budget!.areas, facility.place), facility.id);
  assert.equal(moneyLegend().length, MONEY_CUTS.length + 2);
  assert.notEqual(moneyShade(undefined), moneyShade(0));
});

test("a region zooms to all of its places", () => {
  const at = (box: Shape["box"]): Shape => ({ id: "x", name: "X", d: "", box, treeAt: [0, 0] });
  assert.deepEqual(boxAround([at([10, 20, 30, 40]), at([5, 30, 20, 90])]), [5, 20, 30, 90]);
  assert.equal(boxAround([]), undefined);
});

test("the summary of whether the money reaches farmers matches the data", async () => {
  const page = await readFile(new URL("../web/index.html", import.meta.url), "utf8");
  const { years } = await json<{ years: { year: number; levy?: { budget: { value: number }; spent: { value: number }; upTo?: string } }[] }>("data/curated/authority.json");
  const full = years.flatMap(({ year, levy }) => (levy && !levy.upTo ? [{ year, budget: levy.budget.value, spent: levy.spent.value }] : []));
  const total = (key: "budget" | "spent") => (full.reduce((sum, item) => sum + item[key], 0) / 1e9).toFixed(2);
  const [first, last] = [full[0]!, full.at(-1)!];
  const share = (item: typeof first) => Math.round((item.spent / item.budget) * 100);
  assert.ok(page.includes(`paid out ₱${total("spent")} billion of the ₱${total("budget")} billion it was given from ${first.year} to ${last.year}`));
  assert.ok(page.includes(`paid out ${share(first)}% of its levy money in ${first.year} and ${share(last)}% in ${last.year}`));
  const now = years.find((item) => item.levy?.upTo === "2026-06")!.levy!;
  assert.ok(page.includes(`By June 2026 it had paid out ${Math.round((now.spent.value / now.budget.value) * 100)}% of a bigger budget`));
  const [budget] = await json<Budget[]>("data/curated/budgets.json");
  assert.ok(page.includes(`${budget!.latest.facilitiesCompleted.value} of ${budget!.latest.facilitiesAwarded.value} processing facilities`));
  assert.ok(page.includes(`None of the first ${budget!.result.facilitiesPlanned.value}`) && budget!.result.facilitiesFinished.value === 0);
});
