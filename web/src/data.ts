import type { Measure, Place, SeriesNote, Status } from "../../src/lib/types.ts";

export type ViewMeasure = Measure | "treesPerKm2";
export type PlaceInfo = Omit<Place, "psaLabels">;
export interface Row { place: string; year: number; harvestTonnes: number | null; bearingTrees: number | null; areaHectares: number | null; status: Status }
export interface Source { id: string; title: string; publisher: string; url: string }
export interface Use { agency: string; measure: "spent" | "farmersServed"; value: number; unit: string; qualifier?: string; allocationPhp?: number; period: string; status: Status; source: string }
export interface Program { id: string; name: string; sharePercent: number; shareStatus: Status; agencies: string[]; use: Use[]; note?: string }
export interface Figure { value: number; status: Status; source: string; asOf: string }
export interface Fund { balance: { total: Figure; cash: Figure; otherAssets: Figure }; minimumYearlyRelease: Figure }
export interface Data {
  places: PlaceInfo[]; rows: Row[]; notes: SeriesNote[]; sources: Source[]; programs: Program[]; fund: Fund; updated: string; years: number[];
}

const base = new URL("../v1/", document.baseURI);
async function get<T>(file: string): Promise<T> {
  const response = await fetch(new URL(file, base));
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

type AllFile = { meta: { sourceUpdated: string }; data: [string, number, number | null, number | null, number | null, Status][] };

export async function loadData(): Promise<Data> {
  const [places, all, notes, sources, programs, fund] = await Promise.all([
    get<{ data: PlaceInfo[] }>("places.json"), get<AllFile>("coconut/all.json"), get<{ data: SeriesNote[] }>("notes.json"),
    get<{ data: Source[] }>("sources.json"), get<{ data: Program[] }>("levy/programs.json"), get<{ data: Fund }>("levy/fund.json"),
  ]);
  const rows = all.data.map(([place, year, harvestTonnes, bearingTrees, areaHectares, status]) => ({ place, year, harvestTonnes, bearingTrees, areaHectares, status }));
  return {
    places: places.data, rows, notes: notes.data, sources: sources.data, programs: programs.data, fund: fund.data,
    updated: all.meta.sourceUpdated, years: [...new Set(rows.map((row) => row.year))].sort(),
  };
}
