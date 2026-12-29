import { breaksFor } from "../lib/notes.ts";
import { type CountryNames, exportFiles, priceFile } from "./exports.ts";
import { ENDPOINTS, openApi } from "./openapi.ts";
import { type ExportsDataset, type FarmPrices, MEASURES, type Place, type PsaDataset, type SeriesNote } from "../lib/types.ts";

export interface Curated {
  sources: { id: string; title: string; publisher: string; type: string; url: string; checked: string; problem?: string }[];
  fund: unknown;
  programs: { id: string; sharePercent: number }[];
  reports: unknown[];
  claims: unknown[];
  /** Planned money for one program, split by area. */
  budgets: { id: string; program: string; total: { value: number }; areas: { name: string; places: string[]; amount: { value: number } }[] }[];
  /** Things the levy paid for, in a named place. */
  facilities: { id: string; program: string; place: string; cost?: { value: number } }[];
  /** Levy money by year. A missing amount means no figure was found. */
  yearly: { years: { year: number }[] };
  /** What the national budget and the levy gave the Philippine Coconut Authority, by year. */
  authority: { years: { year: number; levy?: { budget: { value: number }; spent: { value: number }; programs: { budget: { value: number }; spent: { value: number } }[] } }[] };
  /** Where the Philippine Coconut Authority keeps its own reports. */
  documents: { kinds: { id: string }[]; documents: { kind: string; year: number; title: string; url: string }[] };
  /** Figures on the people in the industry. */
  people: { id: string; figure: { value: number } }[];
  /** What is made from each part of the tree. */
  products: { id: string; products: { name: string; exportGroup?: string; source: string }[] }[];
  notes: SeriesNote[];
}
/** Exports, farm prices, and the everyday name of each country PSA lists. */
export interface Trade { exports: ExportsDataset; prices: FarmPrices; countries: CountryNames }

/** Everything the public API serves, as path -> contents. No clock, no network: same data in, same files out. */
export function buildApi(places: Place[], psa: PsaDataset, curated: Curated, trade: Trade): Map<string, unknown> {
  const files = new Map<string, unknown>();
  const calculated = new Set(psa.calculated);
  const psaUpdated = psa.tables.map((table) => table.updated).sort().at(-1)!;
  const coconutMeta = {
    source: "psa-openstat",
    sourceUpdated: psaUpdated,
    status: "official",
    units: { harvestTonnes: "metric tons, with husk", bearingTrees: "trees", areaHectares: "hectares", treesPerKm2: "trees per square kilometre of land" },
    notes: ["treesPerKm2 is calculated by this project from map shapes. It is left out when the tree count is listed in notComparable.", "notComparable lists the measures that should not be compared with other years. See /v1/notes.json."],
  };

  const point = (place: Place, year: string) => {
    const figures = psa.values[place.id]?.[year];
    if (!figures) return undefined;
    const notComparable = MEASURES.filter((measure) => figures[measure] !== undefined && breaksFor(curated.notes, place.id, Number(year), measure).length);
    const density = figures.bearingTrees !== undefined && place.landAreaKm2 && !notComparable.includes("bearingTrees")
      ? { treesPerKm2: round(figures.bearingTrees / place.landAreaKm2) } : {};
    return { ...figures, ...density, status: calculated.has(`${place.id}/${year}`) ? "calculated" : "official", ...(notComparable.length ? { notComparable } : {}) };
  };
  const summary = ({ psaLabels: _, ...place }: Place) => place;
  const years = [...new Set(Object.values(psa.values).flatMap((byYear) => Object.keys(byYear)))].sort();
  const latest = years.at(-1)!;

  files.set("v1/places.json", { data: places.map(summary) });
  for (const place of places) {
    files.set(`v1/places/${place.id}.json`, {
      meta: coconutMeta,
      data: {
        ...summary(place),
        series: years.flatMap((year) => { const found = point(place, year); return found ? [{ year: Number(year), ...found }] : []; }),
        notes: curated.notes.filter((note) => note.place === place.id).map(({ place: _, ...note }) => note),
      },
    });
  }
  for (const year of years) {
    const data = {
      meta: coconutMeta,
      data: { year: Number(year), places: places.flatMap((place) => { const found = point(place, year); return found ? [{ id: place.id, name: place.name, kind: place.kind, ...(place.region ? { region: place.region } : {}), ...found }] : []; }) },
    };
    files.set(`v1/coconut/${year}.json`, data);
    if (year === latest) files.set("v1/coconut/latest.json", data);
  }
  files.set("v1/coconut/all.json", {
    meta: { ...coconutMeta, columns: ["place", "year", ...MEASURES, "status"], footnotes: psa.footnotes },
    data: places.flatMap((place) => years.flatMap((year) => {
      const figures = psa.values[place.id]?.[year];
      return figures ? [[place.id, Number(year), ...MEASURES.map((measure) => figures[measure] ?? null), calculated.has(`${place.id}/${year}`) ? "calculated" : "official"]] : [];
    })),
  });
  files.set("v1/levy/fund.json", { data: curated.fund });
  files.set("v1/levy/programs.json", { data: curated.programs });
  files.set("v1/levy/reports.json", { data: curated.reports });
  files.set("v1/levy/claims.json", { data: curated.claims });
  files.set("v1/levy/budgets.json", { data: curated.budgets });
  files.set("v1/levy/facilities.json", { data: curated.facilities });
  files.set("v1/levy/authority.json", { data: curated.authority });
  files.set("v1/levy/documents.json", { data: curated.documents });
  files.set("v1/levy/yearly.json", { data: curated.yearly });
  files.set("v1/industry/people.json", { data: curated.people });
  files.set("v1/industry/products.json", { data: curated.products });
  files.set("v1/industry/prices.json", priceFile(trade.prices));
  const exported = exportFiles(trade.exports, trade.countries);
  for (const [name, contents] of exported) files.set(name, contents);
  const exportYears = trade.exports.rows.reduce<number[]>((all, [, year]) => (all.includes(year) ? all : [...all, year]), []).sort((a, b) => a - b);
  files.set("v1/notes.json", { data: curated.notes });
  files.set("v1/sources.json", { data: curated.sources });
  files.set("v1/index.json", {
    name: "Coco Levy Tracker API",
    version: 1,
    coconutYears: years.map(Number),
    coconutUpdated: psaUpdated,
    exportYears,
    statuses: {
      official: "From the responsible agency or the law.",
      reported: "From news or NGO reports. Not confirmed by the agency.",
      calculated: "Worked out by this project from other figures.",
    },
    description: "/v1/openapi.json",
    endpoints: Object.fromEntries(ENDPOINTS.map(({ path, summary }) => [path, summary])),
  });
  files.set("v1/openapi.json", openApi(places.map((place) => place.id), years.map(Number), exportYears));
  return files;
}

const round = (value: number): number => (value < 10 ? Math.round(value * 100) / 100 : Math.round(value));
