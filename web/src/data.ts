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

/** Each page says where the top of the site is, so the site also works in a subfolder. */
const root = () => new URL(document.documentElement.dataset.root ?? "./", document.baseURI);
async function fetchJson<T>(file: string): Promise<T> {
  const response = await fetch(new URL(file, root()));
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return (await response.json()) as T;
}
const get = <T,>(file: string) => fetchJson<T>(`v1/${file}`);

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

export interface Shape { id: string; name: string; d: string; box: [number, number, number, number]; /** Widest part of the largest piece of land, so a tree never stands in the sea. */ treeAt: [number, number] }
export interface LatestPlace { id: string; name: string; kind: Place["kind"]; harvestTonnes: number | null; bearingTrees: number | null; treesPerKm2?: number; status: Status }
export interface Report { id: string; duty: string; due: string; finding: string; source?: string }
export interface Question { id: string; question: string; unit: string; claims: { value: number; when: string; qualifier?: string; status: Status; source: string }[] }
export interface HomeData { shapes: Shape[]; year: number; places: LatestPlace[]; notes: SeriesNote[]; programs: Program[]; reports: Report[]; questions: Question[]; sources: Map<string, Source> }

export async function loadHome(): Promise<HomeData> {
  const [shapes, latest, notes, programs, reports, questions, sources] = await Promise.all([
    fetchJson<Shape[]>("map.json"), get<{ data: { year: number; places: LatestPlace[] } }>("coconut/latest.json"), get<{ data: SeriesNote[] }>("notes.json"),
    get<{ data: Program[] }>("levy/programs.json"), get<{ data: Report[] }>("levy/reports.json"), get<{ data: Question[] }>("levy/claims.json"), get<{ data: Source[] }>("sources.json"),
  ]);
  return { shapes, ...latest.data, notes: notes.data, programs: programs.data, reports: reports.data, questions: questions.data, sources: new Map(sources.data.map((source) => [source.id, source])) };
}
