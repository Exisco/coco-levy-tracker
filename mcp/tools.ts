import type { PlaceInfo, ViewMeasure } from "../web/src/data.ts";
import { basis, changes, MEASURE_INFO, valueOf, yearly } from "../web/src/logic.ts";
import type { Data } from "./data.ts";

/** Something the person asking can fix, such as a misspelled place. */
export class AskAgain extends Error {}

export const plain = (text: string): string => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/\b(?:province|region|city) of\b|\bprovince\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const kindOf = (data: Data, id: string) => data.places.get(id)!.kind;
const isProvince = (data: Data, id: string) => !["country", "region"].includes(kindOf(data, id));
const round = (value: number, digits = 1) => Number(value.toFixed(digits));

export function search(data: Data, query: string): PlaceInfo[] {
  const wanted = plain(query);
  const scored = [...data.places.values()].flatMap((place) => {
    const [name, id] = [plain(place.name), plain(place.id)];
    const score = name === wanted || id === wanted ? 0 : name.startsWith(wanted) ? 1 : name.includes(wanted) || id.includes(wanted) ? 2 : wanted.includes(name) ? 3 : -1;
    return score < 0 ? [] : [{ place, score }];
  });
  return scored.sort((a, b) => a.score - b.score).map(({ place }) => place);
}

export function resolve(data: Data, name: string): PlaceInfo {
  const byId = data.places.get(name.trim().toLowerCase());
  if (byId) return byId;
  const found = search(data, name);
  const exact = found.filter((place) => plain(place.name) === plain(name));
  if (exact.length === 1) return exact[0]!;
  // A name that only contains a place, such as "Samar del Atlantis", is a guess, so we ask instead.
  if (found.length === 1 && (plain(found[0]!.name).includes(plain(name)) || plain(found[0]!.id).includes(plain(name)))) return found[0]!;
  throw new AskAgain(found.length ? `"${name}" could mean ${found.slice(0, 6).map((place) => `${place.name} (${place.id})`).join(", ")}. Use one of these ids.` : `No place is called "${name}". Use find_places to see the names.`);
}

function region(data: Data, name: string | undefined): string | undefined {
  if (!name) return undefined;
  const place = resolve(data, name);
  if (place.kind !== "region") throw new AskAgain(`${place.name} is not a region. It is in ${place.region ? data.places.get(place.region)!.name : "no region"}.`);
  return place.id;
}

function year(data: Data, wanted: number | undefined, otherwise: number): number {
  if (wanted === undefined) return otherwise;
  if (!data.years.includes(wanted)) throw new AskAgain(`There are figures for ${data.years[0]} to ${data.years.at(-1)}, not ${wanted}.`);
  return wanted;
}

const psa = (data: Data) => ({ source: { publisher: "Philippine Statistics Authority, OpenSTAT", url: data.sources.get("psa-openstat")!.url, updated: data.updated.slice(0, 10) } });
const measureInfo = (measure: ViewMeasure) => ({ measure, unit: MEASURE_INFO[measure].unit, ...(measure === "harvestTonnes" ? { about: "Weighed with the husk" } : measure === "treesPerKm2" ? { about: "Our own calculation: bearing trees divided by land area" } : {}) });
const notesFor = (data: Data, places: string[], measure: ViewMeasure, from: number, to: number) => data.notes
  .filter((note) => places.includes(note.place) && note.years[0] <= to && note.years[1] >= from && (!note.measures || note.measures.includes(basis(measure))))
  .map((note) => ({ place: data.places.get(note.place)!.name, years: [note.years[0], Math.min(note.years[1], data.years.at(-1)!)], doNotCompare: note.breaksComparison, note: note.text }));

export function findPlaces(data: Data, { query, region: inRegion }: { query?: string | undefined; region?: string | undefined }) {
  const within = region(data, inRegion);
  const found = (query ? search(data, query) : [...data.places.values()]).filter((place) => (within ? place.region === within : query || place.kind === "region" || place.kind === "country"));
  if (!found.length) throw new AskAgain(`No place matches "${query}". Leave out the query to see every region.`);
  return { places: found.map((place) => ({ id: place.id, name: place.name, kind: place.kind, ...(place.region ? { region: data.places.get(place.region)!.name } : {}) })) };
}

export function coconutHistory(data: Data, input: { places: string[]; measure: ViewMeasure; from?: number | undefined; to?: number | undefined }) {
  const [from, to] = [year(data, input.from, data.years[0]!), year(data, input.to, data.years.at(-1)!)];
  if (from > to) throw new AskAgain("The first year is after the last year.");
  const places = [...new Set(input.places.map((name) => resolve(data, name)))];
  return {
    ...measureInfo(input.measure),
    places: places.map((place) => {
      const years = yearly(data.rows, input.measure, place, data.notes);
      return {
        id: place.id, name: place.name,
        years: [...years].filter(([y]) => y >= from && y <= to).sort(([a], [b]) => a - b)
          .map(([y, point]) => ({ year: y, value: round(point.value, 2), ...(point.percent === null ? {} : { changeFromYearBeforePercent: round(point.percent) }), ...(point.noted ? { countedDifferently: true } : {}) })),
      };
    }),
    notes: notesFor(data, places.map((place) => place.id), input.measure, from, to),
    ...psa(data),
  };
}

export function rankPlaces(data: Data, input: { measure: ViewMeasure; year?: number | undefined; region?: string | undefined; group: "provinces" | "regions"; order: "highest" | "lowest"; limit: number }) {
  const at = year(data, input.year, data.years.at(-1)!);
  const within = region(data, input.region);
  if (within && input.group === "regions") throw new AskAgain("Leave out the region to rank regions.");
  const rows = data.rows.filter((row) => row.year === at);
  const values = rows.flatMap((row) => {
    const place = data.places.get(row.place)!;
    if (input.group === "regions" ? place.kind !== "region" : !isProvince(data, row.place) || (within && place.region !== within)) return [];
    const value = valueOf(row, input.measure, place, data.notes);
    return value === null ? [] : [{ place, value }];
  }).sort((a, b) => (input.order === "highest" ? b.value - a.value : a.value - b.value));
  const country = input.measure === "treesPerKm2" ? undefined : rows.find((row) => row.place === "philippines")?.[input.measure];
  const shown = values.slice(0, input.limit);
  return {
    ...measureInfo(input.measure), year: at, order: input.order, placesWithAFigure: values.length,
    ranking: shown.map(({ place, value }, i) => ({ rank: i + 1, id: place.id, name: place.name, value: round(value, 2), ...(country ? { shareOfCountryPercent: round((value / country) * 100) } : {}) })),
    notes: notesFor(data, shown.map(({ place }) => place.id), input.measure, at, at),
    ...psa(data),
  };
}

export function compareYears(data: Data, input: { measure: ViewMeasure; from: number; to: number; region?: string | undefined; limit: number }) {
  const [from, to] = [year(data, input.from, 0), year(data, input.to, 0)];
  if (from >= to) throw new AskAgain("The first year must be before the last year.");
  const within = region(data, input.region);
  const { shown, leftOut } = changes(data.rows, input.measure, [...data.places.values()].filter((place) => !within || place.region === within), data.notes, from, to, input.limit);
  const line = ({ id, name, before, after, by }: (typeof shown)[number]) => ({ id, name, before: round(before, 2), after: round(after, 2), change: round(by, 2), ...(before ? { changePercent: round((by / before) * 100) } : {}) });
  return {
    ...measureInfo(input.measure), from, to, rises: shown.filter((item) => item.by > 0).map(line), falls: shown.filter((item) => item.by < 0).reverse().map(line),
    placesLeftOut: leftOut, whyLeftOut: "No figure for one of the years, or counted differently", ...psa(data),
  };
}

export const TOPICS = ["fund", "programs", "by-year", "regional-budget", "facilities", "reports-due", "conflicting-figures"] as const;
export type Topic = (typeof TOPICS)[number];

const CAVEATS: Record<Topic, string> = {
  fund: "The balance comes from a report of a Senate hearing.",
  programs: "Shares are set by law. Use figures come from reports of a Senate hearing in May 2026. An empty use list means no figure was found, not that nothing was used.",
  "by-year": "dueIntoFund is the minimum the law tells the Treasury to move into the fund. It is not money given to farmers. A missing amount means no figure was found.",
  "regional-budget": "One program only, and planned money, not money received. No releases by region have been found for any program.",
  facilities: "Only facilities that could be placed. PhilMech says more are finished but has not listed them.",
  "reports-due": "What RA 11524 says must be reported, and what we found.",
  "conflicting-figures": "Figures from different sources or dates. This project does not say which is right.",
};

export function levyMoney(data: Data, { topic, place }: { topic: Topic; place?: string | undefined }) {
  const where = place ? resolve(data, place) : undefined;
  if (where && !["regional-budget", "facilities"].includes(topic)) throw new AskAgain("Only regional-budget and facilities can be narrowed to a place.");
  const inside = (id: string) => !where || where.kind === "country" || id === where.id || data.places.get(id)?.region === where.id;
  const content = {
    fund: () => data.fund, programs: () => data.programs, "by-year": () => data.yearly, "reports-due": () => data.reports, "conflicting-figures": () => data.questions,
    facilities: () => data.facilities.filter((facility) => inside(facility.place)),
    "regional-budget": () => data.budgets.map(({ areas, ...budget }) => ({ ...budget, areas: areas.filter((area) => area.places.some(inside)).map(({ places, ...area }) => ({ ...area, places: places.map((id) => data.places.get(id)!.name) })) })),
  }[topic]();
  const used = new Set<string>();
  const collect = (value: unknown): void => {
    if (value === null || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) { if (["source", "shareSource", "requiredBy"].includes(key) && typeof child === "string") used.add(child); collect(child); }
  };
  collect(content);
  return {
    topic, readThis: CAVEATS[topic], ...(where ? { place: where.name } : {}), data: content,
    sources: Object.fromEntries([...used].map((id) => { const { title, publisher, url, problem } = data.sources.get(id)!; return [id, { title, publisher, url, ...(problem ? { problem } : {}) }]; })),
  };
}

