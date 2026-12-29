import type { SeriesNote } from "../src/lib/types.ts";
import type { Authority, Budget, CoconutPart, Destination, ExportProduct, ExportYear, Facility, FarmPrice, Fund, PeopleFigure, PlaceInfo, Program, Question, Report, Row, Source, Yearly } from "../web/src/data.ts";

export const FILES = ["exports/yearly", "exports/destinations", "industry/prices", "industry/people", "industry/products", "places", "coconut/all", "notes", "sources", "levy/fund", "levy/programs", "levy/yearly", "levy/authority", "levy/budgets", "levy/facilities", "levy/reports", "levy/claims"] as const;
export type Snapshot = Record<(typeof FILES)[number], { data: any; meta?: { sourceUpdated: string } }>;

export interface Data {
  places: Map<string, PlaceInfo>; rows: Row[]; years: number[]; notes: SeriesNote[]; sources: Map<string, Source>; updated: string;
  fund: Fund; programs: Program[]; yearly: Yearly; authority: Authority; budgets: Budget[]; facilities: Facility[]; reports: Report[]; questions: Question[];
  exports: { products: ExportProduct[]; years: ExportYear[]; destinations: Map<number, Destination[]>; updated: string }; prices: { list: FarmPrice[]; updated: string }; people: PeopleFigure[]; parts: CoconutPart[];
}

export function toData(files: Snapshot): Data {
  const rows: Row[] = files["coconut/all"].data.map(([place, year, harvestTonnes, bearingTrees, areaHectares, status]: any[]) => ({ place, year, harvestTonnes, bearingTrees, areaHectares, status }));
  return {
    places: new Map(files.places.data.map((place: PlaceInfo) => [place.id, place])),
    rows, years: [...new Set(rows.map((row) => row.year))].sort(), notes: files.notes.data,
    sources: new Map(files.sources.data.map((source: Source) => [source.id, source])), updated: files["coconut/all"].meta!.sourceUpdated,
    fund: files["levy/fund"].data, programs: files["levy/programs"].data, yearly: files["levy/yearly"].data, authority: files["levy/authority"].data, budgets: files["levy/budgets"].data,
    facilities: files["levy/facilities"].data, reports: files["levy/reports"].data, questions: files["levy/claims"].data,
    exports: { ...files["exports/yearly"].data, destinations: new Map(files["exports/destinations"].data.map((item: { year: number; destinations: Destination[] }) => [item.year, item.destinations])), updated: files["exports/yearly"].meta!.sourceUpdated },
    prices: { list: files["industry/prices"].data, updated: files["industry/prices"].meta!.sourceUpdated }, people: files["industry/people"].data, parts: files["industry/products"].data,
  };
}

/** Reads every file. The caller says how: from the public site, from a folder, or from Cloudflare. */
export async function collect(read: (name: string) => Promise<unknown>): Promise<Snapshot> {
  return Object.fromEntries(await Promise.all(FILES.map(async (name) => [name, await read(`v1/${name}.json`)]))) as Snapshot;
}

export async function json(response: Response, name: string): Promise<unknown> {
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.json();
}
