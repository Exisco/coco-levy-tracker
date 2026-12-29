import type { SeriesNote } from "../../src/lib/types.ts";
import type { Area, LatestPlace, Program, Shape, Use } from "./data.ts";

export type MapView = "harvestTonnes" | "treesPerKm2";
export const RAMP = ["#c3d5f7", "#91b2f3", "#5a88ea", "#0b4fd9", "#08286e"];
export const NO_FIGURE = "#d5d8dd";
export const CUTS: Record<MapView, number[]> = { harvestTonnes: [50_000, 150_000, 300_000, 600_000], treesPerKm2: [250, 1_000, 2_000, 3_500] };

const whole = (value: number) => Math.round(value).toLocaleString("en");
export const plain = (value: number): string => (value >= 1e6 ? `${(value / 1e6).toFixed(value >= 1e7 ? 1 : 2)} million` : whole(value));
export const show = (value: number, view: MapView): string =>
  view === "harvestTonnes" ? `${plain(value)} tonnes` : value < 1 ? "Under 1 per km²" : `${whole(value)} per km²`;

export function shade(value: number | null | undefined, view: MapView): string {
  return value === null || value === undefined ? NO_FIGURE : RAMP[CUTS[view].filter((cut) => value >= cut).length]!;
}

export function legend(view: MapView): { colour: string; text: string }[] {
  const cuts = CUTS[view];
  const text = [`Under ${whole(cuts[0]!)}`, ...cuts.slice(1).map((cut, i) => `${whole(cuts[i]!)} to ${whole(cut - 1)}`), `${whole(cuts.at(-1)!)} or more`];
  return [...text.map((item, i) => ({ colour: RAMP[i]!, text: item })), { colour: NO_FIGURE, text: view === "treesPerKm2" ? "No figure, or being checked" : "No figure listed" }];
}

/** Provinces and cities with a figure, largest first. */
export function rank(places: LatestPlace[], view: MapView): LatestPlace[] {
  return places.filter((place) => !["country", "region"].includes(place.kind) && place[view] !== null && place[view] !== undefined).sort((a, b) => b[view]! - a[view]!);
}

export const treeNote = (notes: SeriesNote[], place: string, year: number): SeriesNote | undefined =>
  notes.find((note) => note.place === place && year >= note.years[0] && year <= note.years[1] && note.measures?.includes("bearingTrees"));

/** Moves the map so one place fills the frame without its surroundings disappearing. */
export function zoomScale(box: Shape["box"] | undefined): number {
  if (!box) return 1;
  const [left, top, right, bottom] = box;
  return Math.max(1.3, Math.min(12, 340 / Math.max(right - left, 1), 480 / Math.max(bottom - top, 1)));
}

export function zoomTo(box: Shape["box"] | undefined): string {
  if (!box) return "translate(0px, 0px) scale(1)";
  const [left, top, right, bottom] = box;
  const scale = zoomScale(box);
  return `translate(${(268 - (scale * (left + right)) / 2).toFixed(1)}px, ${(450 - (scale * (top + bottom)) / 2).toFixed(1)}px) scale(${scale.toFixed(3)})`;
}

export type UseGroup = "all" | "low" | "none";
export const isLowUse = (use: Use): boolean => use.measure === "spent" && (use.value < 50 || (use.value === 50 && use.qualifier === "below"));
export const isLow = (program: Program): boolean => program.use.some(isLowUse);
export const inGroup = (program: Program, group: UseGroup): boolean => group === "all" || (group === "low" ? isLow(program) : program.use.length === 0);

export type Role = "" | "owner" | "tenant" | "worker";
export type Size = "" | "small" | "big";
/** Section 3 of RA 11524: owners and tenants up to 5 hectares, and farm workers with no size limit. */
export function checkFarmer(role: Role, size: Size): { fits: boolean | null; answer: string; next: string } {
  if (!role) return { fits: null, answer: "Your answer will show here.", next: "Start by choosing what you do on the farm." };
  if (role !== "worker" && !size) return { fits: null, answer: "Your answer will show here.", next: "Now choose the farm size." };
  if (role === "worker" || size === "small") {
    return { fits: true, answer: "Yes, you appear to fit the definition.", next: `${role === "worker" ? "There is no farm size limit for farm workers. " : ""}Ask the Philippine Coconut Authority if you are on the coconut farmers registry. Each program can have its own rules.` };
  }
  return { fits: false, answer: "You may not fit as an owner or tenant.", next: "The limit for owners and tenants is 5 hectares. If harvesting or making copra is also a main part of your living, choose the third answer above." };
}

export const TREE_COUNT = 10;
/** The places that get a coconut tree on the whole-country map: the biggest ones. Drawn north to south, so trunks stay visible. */
export function treePlaces(places: LatestPlace[], shapes: Shape[], view: MapView): Shape[] {
  const ids = new Set(rank(places, view).slice(0, TREE_COUNT).map((place) => place.id));
  return shapes.filter((shape) => ids.has(shape.id)).sort((a, b) => a.treeAt[1] - b.treeAt[1]);
}

/** Planned money, in pesos. */
export const MONEY_CUTS = [20e6, 30e6, 45e6, 55e6];
export const moneyShade = (amount: number | undefined): string => (amount === undefined ? NO_FIGURE : RAMP[MONEY_CUTS.filter((cut) => amount >= cut).length]!);
export const moneyLegend = (): { colour: string; text: string }[] => {
  const m = MONEY_CUTS.map((cut) => cut / 1e6);
  return [`Under ₱${m[0]} million`, `₱${m[0]} to ${m[1]} million`, `₱${m[1]} to ${m[2]} million`, `₱${m[2]} to ${m[3]} million`, `₱${m[3]} million or more`]
    .map((text, i) => ({ colour: RAMP[i]!, text })).concat({ colour: NO_FIGURE, text: "No budget listed" });
};
export const areaOf = (areas: Area[], place: string): Area | undefined => areas.find((area) => area.places.includes(place));

/** The box around several places. */
export function boxAround(shapes: Shape[]): Shape["box"] | undefined {
  if (!shapes.length) return undefined;
  const side = (i: number) => shapes.map((shape) => shape.box[i]!);
  return [Math.min(...side(0)), Math.min(...side(1)), Math.max(...side(2)), Math.max(...side(3))];
}
