import { MEASURES, STATUSES } from "../lib/types.ts";

type Schema = Record<string, unknown>;
const text = (description: string, extra: Schema = {}): Schema => ({ type: "string", description, ...extra });
const number = (description: string, extra: Schema = {}): Schema => ({ type: "number", description, ...extra });
const list = (items: Schema, description?: string): Schema => ({ type: "array", items, ...(description ? { description } : {}) });
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
/** Everything is required unless its name ends with "?". Unknown fields are refused, so the description cannot fall behind the data. */
const object = (properties: Record<string, Schema>, description?: string): Schema => ({
  type: "object",
  ...(description ? { description } : {}),
  required: Object.keys(properties).filter((key) => !key.endsWith("?")),
  properties: Object.fromEntries(Object.entries(properties).map(([key, value]) => [key.replace("?", ""), value])),
  additionalProperties: false,
});

const placeId = text("Place id, such as quezon");
const year = { type: "integer", description: "Year" };
const sourceId = text("Id of the source, from /v1/sources.json");
const status = ref("Status");
const measures = {
  "harvestTonnes?": number("Tonnes harvested, weighed with the husk"),
  "bearingTrees?": number("Trees that bear fruit"),
  "areaHectares?": number("Hectares planted"),
};
const figures = {
  ...measures,
  "treesPerKm2?": number("Bearing trees for each square kilometre of land. Our own calculation"),
  status,
  "notComparable?": list({ enum: MEASURES }, "Measures that were counted differently, so they should not be compared with other years"),
};
const placeFields = {
  id: placeId, name: text("Name to show"), kind: { enum: ["country", "region", "province", "city", "area"], description: "What sort of place it is" },
  "region?": text("Id of the region it is in now"),
};
const placeDetails = { ...placeFields, "psgc?": text("Philippine Standard Geographic Code"), "landAreaKm2?": number("Land area measured from the map, so approximate") };
const noteFields = {
  years: { type: "array", items: year, minItems: 2, maxItems: 2, description: "First and last year. 2100 means it still applies" },
  breaksComparison: { type: "boolean", description: "True when these years cannot be compared with the others" },
  "measures?": list({ enum: MEASURES }, "Measures affected. Left out means all of them"),
  text: text("The note, in plain words"),
};

const schemas: Record<string, Schema> = {
  Status: { enum: STATUSES, description: "official: from the responsible agency or the law. reported: from news or NGO reports. calculated: worked out by this project" },
  Figure: object({ value: number("The amount"), "unit?": text("PHP, percent, farmers and so on"), status, source: sourceId, "asOf?": text("Date it was true", { format: "date" }) }, "One figure with its source"),
  CoconutMeta: object({
    source: sourceId, sourceUpdated: text("When PSA last changed these figures"), status, units: { type: "object", additionalProperties: { type: "string" }, description: "Unit of each measure" },
    notes: list({ type: "string" }, "Read before using the figures"), "columns?": list({ type: "string" }, "What each position in a row means"), "footnotes?": list({ type: "string" }, "PSA's own footnotes"),
  }),
  Place: object(placeDetails),
  PlaceSeries: object({ ...placeDetails, series: list(object({ year, ...figures }), "One item for each year"), notes: list(object(noteFields), "Notes about this place") }),
  YearOfCoconuts: object({ year, places: list(object({ ...placeFields, ...figures })) }),
  CoconutRow: { type: "array", description: "[place, year, harvestTonnes, bearingTrees, areaHectares, status]. null means no figure", prefixItems: [placeId, year, ...MEASURES.map(() => ({ type: ["number", "null"] })), status], items: false, minItems: 6 },
  Fund: object({ balance: object({ total: ref("Figure"), cash: ref("Figure"), otherAssets: ref("Figure") }, "What the fund holds"), minimumYearlyRelease: ref("Figure") }),
  Program: object({
    id: text("Program id"), name: text("Program name"), sharePercent: number("Share of each year's release set by law"), shareStatus: status, "shareSource?": sourceId, agencies: list({ type: "string" }, "Agencies that run it"),
    use: list(object({
      agency: text("Agency"), measure: { enum: ["spent", "farmersServed"], description: "What was counted" }, value: number("Percent of its money used, or number of farmers"), unit: text("percent or farmers"),
      "qualifier?": { enum: ["below", "about"], description: "The value is a limit or a rounded figure" }, "allocationPhp?": number("Money given to the agency, in pesos"), period: text("Period covered"), status, source: sourceId,
    }), "Reported use. Empty means we found no figure, not that nothing was used"),
    "note?": text("Something to know about this program"),
  }),
  LevyYear: object({ year, dueIntoFund: ref("Figure"), "forPrograms?": ref("Figure"), "released?": ref("Figure"), "spent?": ref("Figure") }, "A missing amount means no figure was found"),
  Yearly: object({ years: list(ref("LevyYear")), soFar: object({ asOf: text("Month"), forPrograms: ref("Figure"), released: ref("Figure") }, "Totals published without a split by year") }),
  Authority: object({
    agency: text("Agency"),
    years: list(object({
      year, "budget?": ref("Figure"), "proposed?": { type: "boolean", description: "True when the budget is a proposal that is not law yet" }, "received?": ref("Figure"),
      "levy?": object({
        budget: ref("Figure"), spent: ref("Figure"), "upTo?": text("Last month covered, when the year is not complete"),
        programs: list(object({ name: text("Program"), budget: ref("Figure"), spent: ref("Figure") }), "Split by program. Empty when the report gives no split"),
      }, "Coco levy money given to the agency, and what it paid out"),
    }), "budget is from the national budget law. received can hold money approved in earlier years"),
  }),
  Documents: object({
    agency: text("Agency"), page: text("The agency's own page with these files", { format: "uri" }), checked: text("Date the links were collected", { format: "date" }),
    kinds: list(object({ id: text("Kind of document"), name: text("Name to show"), about: text("What is in it") })),
    documents: list(object({ kind: text("Kind of document"), year, title: text("Period covered, or type of report"), url: text("Address of the file", { format: "uri" }) })),
  }),
  Budget: object({
    id: text("Budget id"), program: text("Program id"), agency: text("Agency"), title: text("What it is for"), kind: { enum: ["planned"], description: "Planned money, not money received" }, period: text("Period covered"), announced: text("Month announced"), total: ref("Figure"),
    areas: list(object({ name: text("Region or regions"), places: list(placeId, "Provinces and cities it covers"), amount: ref("Figure"), "alsoWritten?": text("Other spelling used by the source") }), "Regions as they were at the time"),
    result: object({ asOf: text("Date", { format: "date" }), spent: ref("Figure"), facilitiesPlanned: ref("Figure"), facilitiesFinished: ref("Figure") }, "What state auditors found"),
    latest: object({ asOf: text("Month"), facilitiesAwarded: ref("Figure"), facilitiesCompleted: ref("Figure") }, "Newest progress figures"),
    note: text("Read before using"),
  }),
  Facility: object({
    id: text("Facility id"), program: text("Program id"), place: placeId, where: text("Town and province"), what: text("What it makes"), stage: { enum: ["handed-over", "started"], description: "Handed over to farmers, or building started" },
    date: text("Date of that stage", { format: "date" }), "cost?": ref("Figure"), status, source: sourceId,
  }),
  Report: object({ id: text("Report id"), duty: text("What must be reported or done"), due: text("When"), requiredBy: sourceId, finding: text("What we found"), "source?": sourceId }),
  Question: object({ id: text("Question id"), question: text("What the figures answer"), unit: text("Unit"), claims: list(object({ value: number("The figure given"), when: text("Year or month it was given"), "qualifier?": { enum: ["about"] }, status, source: sourceId })) }),
  Amount: object({ usd: number("US dollars, before freight and insurance"), tonnes: number("Metric tons, with packaging") }),
  ExportMeta: object({ source: sourceId, sourceUpdated: text("When PSA last changed these figures"), status, units: { type: "object", additionalProperties: { type: "string" }, description: "Unit of each measure" }, notes: list({ type: "string" }, "Read before using the figures") }),
  ExportsByYear: object({
    products: list(object({ id: text("Product id, such as coconut-oil"), name: text("Product name"), inTotal: { type: "boolean", description: "Whether it counts toward the coconut total" }, about: text("What it is") }), "PSA's product groups"),
    years: list(object({ year, total: ref("Amount"), shareOfAllExportsPercent: number("Share of everything the country exported. Our own calculation"), products: { type: "object", additionalProperties: ref("Amount"), description: "Product id, then its amount" } })),
  }),
  Destinations: object({
    year, total: ref("Amount"),
    destinations: list(object({ "code?": text("International three-digit country code"), name: text("Country"), "total?": ref("Amount"), "sharePercent?": number("Share of coconut exports by value. Our own calculation"), products: { type: "object", additionalProperties: ref("Amount"), description: "Product id, then its amount" } }), "Biggest first"),
  }),
  FarmPrice: object({ id: text("copra or mature-coconut"), name: text("What was sold"), about: text("What it is"), yearly: list(object({ year, price: number("Pesos a kilo") })), monthly: list(object({ month: text("Year and month, such as 2026-09"), price: number("Pesos a kilo") })) }),
  PeopleFigure: object({ id: text("Figure id"), label: text("What it counts"), about: text("Read before using"), figure: ref("Figure") }),
  CoconutPart: object({ id: text("Part of the coconut or tree"), name: text("Name to show"), about: text("What it is"), products: list(object({ name: text("Product"), use: text("What it is used for"), "exportGroup?": text("Matching product id in /v1/exports/yearly.json"), source: sourceId })) }),
  Note: object({ place: placeId, ...noteFields }),
  Source: object({ id: sourceId, title: text("Title of the page"), publisher: text("Who published it"), type: { enum: ["agency", "law", "ngo", "news"], description: "Sort of source" }, url: text("Address", { format: "uri" }), checked: text("Date we last checked it", { format: "date" }), "problem?": text("Why the page may not open") }),
};

export interface Endpoint { path: string; summary: string; group: string; example: string; schema: Schema }
const plain = (schema: Schema) => object({ data: schema });
const trade = (schema: Schema) => object({ meta: ref("ExportMeta"), data: schema });
const coconut = (schema: Schema) => object({ meta: ref("CoconutMeta"), data: schema });

export const ENDPOINTS: Endpoint[] = [
  { group: "Coconuts", path: "/v1/places.json", summary: "All places, with their ids", example: "/v1/places.json", schema: plain(list(ref("Place"))) },
  { group: "Coconuts", path: "/v1/places/{id}.json", summary: "Every year of coconut figures for one place", example: "/v1/places/quezon.json", schema: coconut(ref("PlaceSeries")) },
  { group: "Coconuts", path: "/v1/coconut/latest.json", summary: "All places for the newest year", example: "/v1/coconut/latest.json", schema: coconut(ref("YearOfCoconuts")) },
  { group: "Coconuts", path: "/v1/coconut/{year}.json", summary: "All places for one year", example: "/v1/coconut/2020.json", schema: coconut(ref("YearOfCoconuts")) },
  { group: "Coconuts", path: "/v1/coconut/all.json", summary: "All places and years in one compact file", example: "/v1/coconut/all.json", schema: coconut(list(ref("CoconutRow"))) },
  { group: "Coconuts", path: "/v1/notes.json", summary: "Years that cannot be compared directly, and why", example: "/v1/notes.json", schema: plain(list(ref("Note"))) },
  { group: "The industry", path: "/v1/exports/yearly.json", summary: "Coconut exports by product, for every year from 2000", example: "/v1/exports/yearly.json", schema: trade(ref("ExportsByYear")) },
  { group: "The industry", path: "/v1/exports/latest.json", summary: "Where the exports went in the newest year", example: "/v1/exports/latest.json", schema: trade(ref("Destinations")) },
  { group: "The industry", path: "/v1/exports/{year}.json", summary: "Where the exports went in one year", example: "/v1/exports/2020.json", schema: trade(ref("Destinations")) },
  { group: "The industry", path: "/v1/exports/destinations.json", summary: "Where the exports went, every year in one file", example: "/v1/exports/destinations.json", schema: trade(list(ref("Destinations"))) },
  { group: "The industry", path: "/v1/industry/prices.json", summary: "What farmers were paid for copra and coconuts, by month and year", example: "/v1/industry/prices.json", schema: trade(list(ref("FarmPrice"))) },
  { group: "The industry", path: "/v1/industry/people.json", summary: "Farmers, livelihoods and poverty", example: "/v1/industry/people.json", schema: plain(list(ref("PeopleFigure"))) },
  { group: "The industry", path: "/v1/industry/products.json", summary: "What is made from each part of the coconut", example: "/v1/industry/products.json", schema: plain(list(ref("CoconutPart"))) },
  { group: "Levy money", path: "/v1/levy/fund.json", summary: "Trust fund balance and yearly release", example: "/v1/levy/fund.json", schema: plain(ref("Fund")) },
  { group: "Levy money", path: "/v1/levy/programs.json", summary: "Each program's share and reported use", example: "/v1/levy/programs.json", schema: plain(list(ref("Program"))) },
  { group: "Levy money", path: "/v1/levy/yearly.json", summary: "Levy money by year. A missing amount means no figure was found", example: "/v1/levy/yearly.json", schema: plain(ref("Yearly")) },
  { group: "Levy money", path: "/v1/levy/authority.json", summary: "Money for the Philippine Coconut Authority by year, from the national budget and from the levy", example: "/v1/levy/authority.json", schema: plain(ref("Authority")) },
  { group: "Levy money", path: "/v1/levy/documents.json", summary: "Links to the Philippine Coconut Authority's own budgets, audits and spending reports", example: "/v1/levy/documents.json", schema: plain(ref("Documents")) },
  { group: "Levy money", path: "/v1/levy/budgets.json", summary: "Planned money by region, for the programs where we found it", example: "/v1/levy/budgets.json", schema: plain(list(ref("Budget"))) },
  { group: "Levy money", path: "/v1/levy/facilities.json", summary: "Facilities the levy paid for, and where. Not a full list", example: "/v1/levy/facilities.json", schema: plain(list(ref("Facility"))) },
  { group: "Levy money", path: "/v1/levy/reports.json", summary: "What the law says must be reported, and what we found", example: "/v1/levy/reports.json", schema: plain(list(ref("Report"))) },
  { group: "Levy money", path: "/v1/levy/claims.json", summary: "Figures that disagree with each other", example: "/v1/levy/claims.json", schema: plain(list(ref("Question"))) },
  { group: "Sources", path: "/v1/sources.json", summary: "Every source, by id", example: "/v1/sources.json", schema: plain(list(ref("Source"))) },
];

export function openApi(placeIds: string[], years: number[], exportYears: number[]): Schema {
  const parameter: Record<string, Schema> = {
    id: { name: "id", in: "path", required: true, description: "Place id", schema: { enum: placeIds } },
    year: { name: "year", in: "path", required: true, description: "Year", schema: { enum: years } },
    exportYear: { name: "year", in: "path", required: true, description: "Year", schema: { enum: exportYears } },
  };
  return {
    openapi: "3.1.0",
    info: { title: "Coco Levy Tracker API", version: "1.0.0", description: "Open data on Philippine coconuts and the coco levy trust fund, as static JSON files. No key and no sign-up. A project of BetterGov.ph." },
    servers: [{ url: "..", description: "The site this file is on" }],
    paths: Object.fromEntries(ENDPOINTS.map(({ path, summary, group, schema }) => [path, {
      ...(/\{(\w+)\}/.test(path) ? { parameters: [parameter[path.includes("/exports/") ? "exportYear" : /\{(\w+)\}/.exec(path)![1]!]] } : {}),
      get: { summary, tags: [group], responses: { 200: { description: summary, content: { "application/json": { schema } } }, ...(path.includes("{") ? { 404: { description: "No such file" } } : {}) } },
    }])),
    components: { schemas },
  };
}
