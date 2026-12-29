import { readFile } from "node:fs/promises";
import type { SeriesNote } from "../src/lib/types.ts";
import type { Budget, Facility, Fund, PlaceInfo, Program, Question, Report, Row, Source, Yearly } from "../web/src/data.ts";

export const FILES = ["places", "coconut/all", "notes", "sources", "levy/fund", "levy/programs", "levy/yearly", "levy/budgets", "levy/facilities", "levy/reports", "levy/claims"] as const;
export type Snapshot = Record<(typeof FILES)[number], { data: any; meta?: { sourceUpdated: string } }>;

export interface Data {
  places: Map<string, PlaceInfo>; rows: Row[]; years: number[]; notes: SeriesNote[]; sources: Map<string, Source>; updated: string;
  fund: Fund; programs: Program[]; yearly: Yearly; budgets: Budget[]; facilities: Facility[]; reports: Report[]; questions: Question[];
}

export function toData(files: Snapshot): Data {
  const rows: Row[] = files["coconut/all"].data.map(([place, year, harvestTonnes, bearingTrees, areaHectares, status]: any[]) => ({ place, year, harvestTonnes, bearingTrees, areaHectares, status }));
  return {
    places: new Map(files.places.data.map((place: PlaceInfo) => [place.id, place])),
    rows, years: [...new Set(rows.map((row) => row.year))].sort(), notes: files.notes.data,
    sources: new Map(files.sources.data.map((source: Source) => [source.id, source])), updated: files["coconut/all"].meta!.sourceUpdated,
    fund: files["levy/fund"].data, programs: files["levy/programs"].data, yearly: files["levy/yearly"].data, budgets: files["levy/budgets"].data,
    facilities: files["levy/facilities"].data, reports: files["levy/reports"].data, questions: files["levy/claims"].data,
  };
}

/** Reads the files from the public site. */
export async function fetchSnapshot(site: string): Promise<Snapshot> {
  const base = new URL("v1/", site.endsWith("/") ? site : `${site}/`);
  const entries = await Promise.all(FILES.map(async (name) => {
    const response = await fetch(new URL(`${name}.json`, base), { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`${name}.json: HTTP ${response.status}`);
    return [name, await response.json()];
  }));
  return Object.fromEntries(entries) as Snapshot;
}

/** Reads the files from a folder, such as public/. */
export async function readSnapshot(folder: URL): Promise<Snapshot> {
  return Object.fromEntries(await Promise.all(FILES.map(async (name) => [name, JSON.parse(await readFile(new URL(`v1/${name}.json`, folder), "utf8"))]))) as Snapshot;
}
