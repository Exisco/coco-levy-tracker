import type { Measure, Place, SeriesNote, Status } from "../../src/lib/types.ts";

export type ViewMeasure = Measure | "treesPerKm2";
export type PlaceInfo = Omit<Place, "psaLabels">;
export interface Row { place: string; year: number; harvestTonnes: number | null; bearingTrees: number | null; areaHectares: number | null; status: Status }
export interface Source { id: string; title: string; publisher: string; url: string; problem?: string }
export interface Use { agency: string; measure: "spent" | "farmersServed"; value: number; unit: string; qualifier?: string; allocationPhp?: number; period: string; status: Status; source: string }
export interface Program { id: string; name: string; sharePercent: number; shareStatus: Status; agencies: string[]; use: Use[]; note?: string }
export interface Money { value: number; status: Status; source: string }
export interface Area { name: string; places: string[]; amount: Money }
export interface Budget { id: string; agency: string; title: string; period: string; total: Money; areas: Area[]; result: { asOf: string; spent: Money; facilitiesPlanned: Money; facilitiesFinished: Money }; latest: { asOf: string; facilitiesAwarded: Money; facilitiesCompleted: Money }; note: string }
export interface LevyYear { year: number; dueIntoFund: Money; forPrograms?: Money; released?: Money; spent?: Money }
export interface Yearly { years: LevyYear[]; soFar: { asOf: string; forPrograms: Money; released: Money } }
export interface AuthorityYear { year: number; budget?: Money; proposed?: boolean; received?: Money; levy?: { budget: Money; spent: Money; upTo?: string; programs: { name: string; budget: Money; spent: Money }[] } }
export interface Authority { agency: string; years: AuthorityYear[] }
export interface Facility { id: string; place: string; where: string; what: string; stage: "handed-over" | "started"; date: string; cost?: Money; status: Status; source: string }
export interface Figure { value: number; status: Status; source: string; asOf: string }
export interface Fund { balance: { total: Figure; cash: Figure; otherAssets: Figure }; minimumYearlyRelease: Figure }
export interface Data {
  places: PlaceInfo[]; rows: Row[]; notes: SeriesNote[]; sources: Source[]; programs: Program[]; fund: Fund; budget: Budget; facilities: Facility[]; yearly: Yearly; authority: Authority; updated: string; years: number[];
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
  const [places, all, notes, sources, programs, fund, budgets, facilities, yearly, authority] = await Promise.all([
    get<{ data: PlaceInfo[] }>("places.json"), get<AllFile>("coconut/all.json"), get<{ data: SeriesNote[] }>("notes.json"),
    get<{ data: Source[] }>("sources.json"), get<{ data: Program[] }>("levy/programs.json"), get<{ data: Fund }>("levy/fund.json"), get<{ data: Budget[] }>("levy/budgets.json"), get<{ data: Facility[] }>("levy/facilities.json"), get<{ data: Yearly }>("levy/yearly.json"), get<{ data: Authority }>("levy/authority.json"),
  ]);
  const rows = all.data.map(([place, year, harvestTonnes, bearingTrees, areaHectares, status]) => ({ place, year, harvestTonnes, bearingTrees, areaHectares, status }));
  return {
    places: places.data, rows, notes: notes.data, sources: sources.data, programs: programs.data, fund: fund.data, budget: budgets.data[0]!, facilities: facilities.data, yearly: yearly.data, authority: authority.data,
    updated: all.meta.sourceUpdated, years: [...new Set(rows.map((row) => row.year))].sort(),
  };
}

export interface Amount { usd: number; tonnes: number }
export interface ExportYear { year: number; total: Amount; shareOfAllExportsPercent: number; products: Record<string, Amount> }
export interface ExportProduct { id: string; name: string; inTotal: boolean; about: string }
export interface Destination { code?: string; name: string; total?: Amount; sharePercent?: number; products: Record<string, Amount> }
export interface FarmPrice { id: string; name: string; about: string; yearly: { year: number; price: number }[]; monthly: { month: string; price: number }[] }
export interface PeopleFigure { id: string; label: string; about: string; figure: Figure & { unit: string } }
export interface CoconutPart { id: string; name: string; about: string; products: { name: string; use: string; exportGroup?: string; source: string }[] }
export interface Country { code: string; name: string; d: string; at: [number, number] }
export interface World { size: [number, number]; shapes: Country[] }
export interface IndustryData {
  people: PeopleFigure[]; parts: CoconutPart[]; sources: Map<string, Source>; products: ExportProduct[]; years: ExportYear[]; prices: FarmPrice[]; world: World; updated: string;
  latest: { year: number; places: LatestPlace[] };
}

export async function loadIndustry(): Promise<IndustryData> {
  const [people, parts, sources, exported, prices, latest, world] = await Promise.all([
    get<{ data: PeopleFigure[] }>("industry/people.json"), get<{ data: CoconutPart[] }>("industry/products.json"), get<{ data: Source[] }>("sources.json"),
    get<{ meta: { sourceUpdated: string }; data: { products: ExportProduct[]; years: ExportYear[] } }>("exports/yearly.json"), get<{ data: FarmPrice[] }>("industry/prices.json"),
    get<{ data: IndustryData["latest"] }>("coconut/latest.json"), fetchJson<World>("world.json"),
  ]);
  return { people: people.data, parts: parts.data, sources: new Map(sources.data.map((source) => [source.id, source])), ...exported.data, prices: prices.data, latest: latest.data, world, updated: exported.meta.sourceUpdated };
}
export const loadDestinations = async (year: number): Promise<Destination[]> => (await get<{ data: { destinations: Destination[] } }>(`exports/${year}.json`)).data.destinations;

export interface Shape { id: string; name: string; d: string; box: [number, number, number, number]; /** Widest part of the largest piece of land, so a tree never stands in the sea. */ treeAt: [number, number] }
export interface LatestPlace { id: string; name: string; kind: Place["kind"]; harvestTonnes: number | null; bearingTrees: number | null; treesPerKm2?: number; status: Status }
export interface Report { id: string; duty: string; due: string; finding: string; source?: string }
export interface Question { id: string; question: string; unit: string; claims: { value: number; when: string; qualifier?: string; status: Status; source: string }[] }
export interface HomeData { shapes: Shape[]; year: number; places: LatestPlace[]; notes: SeriesNote[]; programs: Program[]; reports: Report[]; questions: Question[]; sources: Map<string, Source>; budget: Budget; facilities: Facility[] }

export async function loadHome(): Promise<HomeData> {
  const [shapes, latest, notes, programs, reports, questions, sources, budgets, facilities] = await Promise.all([
    fetchJson<Shape[]>("map.json"), get<{ data: { year: number; places: LatestPlace[] } }>("coconut/latest.json"), get<{ data: SeriesNote[] }>("notes.json"),
    get<{ data: Program[] }>("levy/programs.json"), get<{ data: Report[] }>("levy/reports.json"), get<{ data: Question[] }>("levy/claims.json"), get<{ data: Source[] }>("sources.json"),
    get<{ data: Budget[] }>("levy/budgets.json"), get<{ data: Facility[] }>("levy/facilities.json"),
  ]);
  return { shapes, ...latest.data, notes: notes.data, programs: programs.data, reports: reports.data, questions: questions.data, sources: new Map(sources.data.map((source) => [source.id, source])), budget: budgets.data[0]!, facilities: facilities.data };
}
