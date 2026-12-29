import { breaksFor } from "../../src/lib/notes.ts";
import type { Measure, SeriesNote } from "../../src/lib/types.ts";
import type { PlaceInfo, Row, ViewMeasure } from "./data.ts";

export const MEASURE_INFO: Record<ViewMeasure, { label: string; unit: string; calculated?: true }> = {
  harvestTonnes: { label: "Harvest", unit: "tonnes" },
  bearingTrees: { label: "Bearing trees", unit: "trees" },
  areaHectares: { label: "Planted area", unit: "hectares" },
  treesPerKm2: { label: "Trees per km²", unit: "trees per km²", calculated: true },
};
export const VIEW_MEASURES = Object.keys(MEASURE_INFO) as ViewMeasure[];
export const MAX_PLACES = 4;

/** The PSA measure a view is based on, which decides which notes apply. */
export const basis = (measure: ViewMeasure): Measure => (measure === "treesPerKm2" ? "bearingTrees" : measure);

export function valueOf(row: Row, measure: ViewMeasure, place: PlaceInfo, notes: SeriesNote[]): number | null {
  if (measure !== "treesPerKm2") return row[measure];
  if (row.bearingTrees === null || !place.landAreaKm2 || breaksFor(notes, place.id, row.year, "bearingTrees").length) return null;
  const density = row.bearingTrees / place.landAreaKm2;
  return density < 10 ? Math.round(density * 100) / 100 : Math.round(density);
}

export interface Point { year: number; value: number; noted: boolean }
/** Joined years. A line only joins years that were counted the same way. */
export interface Segment { noted: boolean; points: Point[] }

export function segments(rows: Row[], measure: ViewMeasure, place: PlaceInfo, notes: SeriesNote[]): Segment[] {
  const result: Segment[] = [];
  let last: { key: string; year: number } | undefined;
  for (const row of rows.filter((item) => item.place === place.id).sort((a, b) => a.year - b.year)) {
    const value = valueOf(row, measure, place, notes);
    if (value === null) { last = undefined; continue; }
    const breaks = breaksFor(notes, place.id, row.year, basis(measure));
    const key = breaks.map((note) => notes.indexOf(note)).join();
    const point = { year: row.year, value, noted: breaks.length > 0 };
    if (last && last.key === key && last.year === row.year - 1) result.at(-1)!.points.push(point);
    else result.push({ noted: point.noted, points: [point] });
    last = { key, year: row.year };
  }
  return result;
}

/** Each year's figure, and the change from the year before when both were counted the same way. */
export function yearly(rows: Row[], measure: ViewMeasure, place: PlaceInfo, notes: SeriesNote[]): Map<number, { value: number; noted: boolean; percent: number | null }> {
  const result = new Map<number, { value: number; noted: boolean; percent: number | null }>();
  for (const segment of segments(rows, measure, place, notes)) {
    segment.points.forEach((point, i) => {
      const before = segment.points[i - 1]?.value;
      result.set(point.year, { value: point.value, noted: point.noted, percent: before ? ((point.value - before) / before) * 100 : null });
    });
  }
  return result;
}

/** Such as +2.1% or −38.9%. Changes too small to show read as "No change". */
export const signed = (percent: number): string => (Math.abs(percent) < 0.05 ? "No change" : `${percent < 0 ? "−" : "+"}${Math.abs(percent).toFixed(1)}%`);
export const changeClass = (percent: number | null): string => `change ${percent === null || Math.abs(percent) < 0.05 ? "none" : percent < 0 ? "fell" : "rose"}`;

export interface Change { id: string; name: string; before: number; after: number; by: number }

/** Largest rises and falls between two years. Places counted differently in either year are left out. */
export function changes(rows: Row[], measure: ViewMeasure, places: PlaceInfo[], notes: SeriesNote[], from: number, to: number, count = 6): { shown: Change[]; leftOut: number } {
  const key = (place: string, year: number) => breaksFor(notes, place, year, basis(measure)).map((note) => notes.indexOf(note)).join();
  const byKey = new Map(rows.map((row) => [`${row.place}/${row.year}`, row]));
  const all: Change[] = [];
  let leftOut = 0;
  for (const place of places) {
    if (place.kind === "country" || place.kind === "region") continue;
    const [a, b] = [byKey.get(`${place.id}/${from}`), byKey.get(`${place.id}/${to}`)];
    if (!a && !b) continue;
    const before = a ? valueOf(a, measure, place, notes) : null;
    const after = b ? valueOf(b, measure, place, notes) : null;
    if (before === null || after === null || key(place.id, from) !== key(place.id, to)) { leftOut++; continue; }
    all.push({ id: place.id, name: place.name, before, after, by: after - before });
  }
  all.sort((a, b) => b.by - a.by);
  const rises = all.filter((item) => item.by > 0).slice(0, count);
  const falls = all.filter((item) => item.by < 0).slice(-count);
  return { shown: [...rises, ...falls], leftOut };
}

export interface UrlState { view: "coconuts" | "levy"; measure: ViewMeasure; places: (string | null)[]; year: number; from: number; region: string }

/** An empty slot is kept, so removing one place never changes another's colour. */
export function readUrl(search: string, valid: { places: Set<string>; years: number[]; regions: Set<string> }): UrlState {
  const params = new URLSearchParams(search);
  const measure = params.get("measure") as ViewMeasure;
  const pick = (name: string, otherwise: number) => { const year = Number(params.get(name)); return valid.years.includes(year) ? year : otherwise; };
  const seen = new Set<string>();
  const slots = (params.get("places") ?? "quezon,zamboanga-del-norte,davao-oriental").split(",").slice(0, MAX_PLACES)
    .map((id) => (valid.places.has(id) && !seen.has(id) ? (seen.add(id), id) : null));
  while (slots.length < MAX_PLACES) slots.push(null);
  return {
    view: params.get("view") === "levy" ? "levy" : "coconuts",
    measure: VIEW_MEASURES.includes(measure) ? measure : "harvestTonnes",
    places: slots,
    year: pick("year", valid.years.at(-1)!),
    from: pick("from", valid.years[0]!),
    region: valid.regions.has(params.get("region") ?? "") ? params.get("region")! : "",
  };
}

export function writeUrl(state: UrlState): string {
  const params = new URLSearchParams();
  if (state.view === "levy") params.set("view", "levy");
  params.set("measure", state.measure);
  params.set("places", state.places.map((id) => id ?? "").join(",").replace(/,+$/, ""));
  params.set("year", String(state.year));
  params.set("from", String(state.from));
  if (state.region) params.set("region", state.region);
  return `?${params.toString().replaceAll("%2C", ",")}`;
}

export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (value: string | number | null) => {
    const text = value === null ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= raw)!;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step);
}

const whole = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const small = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });
export const full = (value: number): string => (value < 10 ? small : whole).format(value);
export const short = (value: number): string => compact.format(value);

/** Move end labels apart so none overlap, keeping their order. */
export function spread(positions: number[], gap: number, max: number): number[] {
  const order = positions.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  order.forEach((item, n) => { if (n) item.y = Math.max(item.y, order[n - 1]!.y + gap); });
  const over = (order.at(-1)?.y ?? 0) - max;
  if (over > 0) {
    order.at(-1)!.y -= over;
    for (let n = order.length - 2; n >= 0; n--) order[n]!.y = Math.min(order[n]!.y, order[n + 1]!.y - gap);
  }
  const result: number[] = [];
  for (const { y, i } of order) result[i] = y;
  return result;
}
