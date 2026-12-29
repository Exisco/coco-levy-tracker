import type { Curated, Trade } from "../build/build.ts";
import { MEASURES, type Place, type PsaDataset, STATUSES } from "./types.ts";

export function checkData({ places, psa, curated, trade }: { places: Place[]; psa: PsaDataset; curated: Curated; trade: Trade }): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const unique = (label: string, ids: string[]) => {
    for (const id of ids) if (!/^[a-z0-9-]+$/.test(id)) errors.push(`${label}: "${id}" is not a valid id`);
    if (new Set(ids).size !== ids.length) errors.push(`${label}: ids are repeated`);
  };
  unique("places", places.map((place) => place.id));
  unique("sources", curated.sources.map((source) => source.id));
  unique("programs", curated.programs.map((program) => program.id));

  const placeIds = new Set(places.map((place) => place.id));
  const regions = new Set(places.filter((place) => place.kind === "region").map((place) => place.id));
  for (const place of places) {
    if (place.region ? !regions.has(place.region) : !["country", "region"].includes(place.kind)) errors.push(`${place.id}: region is missing or unknown`);
  }
  for (const id of Object.keys(psa.values)) if (!placeIds.has(id)) errors.push(`PSA data has an unknown place: ${id}`);
  for (const note of curated.notes) {
    if (!placeIds.has(note.place)) errors.push(`series-notes: unknown place ${note.place}`);
    for (const measure of note.measures ?? []) if (!(MEASURES as readonly string[]).includes(measure)) errors.push(`series-notes: unknown measure ${measure}`);
  }

  const share = curated.programs.reduce((sum, program) => sum + program.sharePercent, 0);
  if (share !== 100) errors.push(`Program shares add up to ${share}%, not 100%`);

  const sources = new Set(curated.sources.map((source) => source.id));
  for (const source of curated.sources) {
    if (!source.url.startsWith("https://")) errors.push(`${source.id}: the link must use https`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(source.checked)) errors.push(`${source.id}: "checked" must be a date`);
  }
  // Any figure, at any depth, must say where it is from and how far to trust it.
  const walk = (value: unknown, where: string): void => {
    if (Array.isArray(value)) return value.forEach((item, i) => walk(item, `${where}[${i}]`));
    if (value === null || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if ("value" in record) {
      if (typeof record.value !== "number") errors.push(`${where}: value is not a number`);
      if (!("source" in record)) errors.push(`${where}: has no source`);
      if (!("status" in record)) errors.push(`${where}: has no status`);
    }
    for (const key of ["source", "shareSource", "requiredBy"]) {
      if (key in record && !sources.has(String(record[key]))) errors.push(`${where}: unknown source "${String(record[key])}"`);
    }
    for (const key of ["status", "shareStatus"]) {
      if (key in record && !(STATUSES as readonly string[]).includes(String(record[key]))) errors.push(`${where}: unknown status "${String(record[key])}"`);
    }
    for (const [key, child] of Object.entries(record)) walk(child, `${where}.${key}`);
  };
  walk(curated.fund, "fund");
  walk(curated.programs, "programs");
  walk(curated.reports, "reports");
  walk(curated.claims, "claims");
  walk(curated.budgets, "budgets");
  walk(curated.facilities, "facilities");
  walk(curated.yearly, "yearly");

  walk(curated.authority, "authority");
  for (const { year, levy } of curated.authority.years) {
    if (!levy) continue;
    if (levy.spent.value > levy.budget.value) errors.push(`authority ${year}: more levy money was spent than budgeted`);
    for (const key of ["budget", "spent"] as const) {
      const sum = levy.programs.reduce((total, program) => total + program[key].value, 0);
      if (levy.programs.length && Math.abs(sum - levy[key].value) > 1) errors.push(`authority ${year}: the ${key} of its programs adds up to ${sum}, not ${levy[key].value}`);
    }
  }
  const kinds = new Set(curated.documents.kinds.map((kind) => kind.id));
  for (const { kind, url } of curated.documents.documents) {
    if (!kinds.has(kind)) errors.push(`documents: unknown kind ${kind}`);
    if (!url.startsWith("https://")) errors.push(`documents: the link must use https: ${url}`);
  }
  if (new Set(curated.documents.documents.map((item) => item.url)).size !== curated.documents.documents.length) errors.push("documents: a link is repeated");
  walk(curated.people, "people");
  walk(curated.products, "products");
  unique("people", curated.people.map((item) => item.id));
  unique("products", curated.products.map((part) => part.id));
  const groups = new Set(trade.exports.rows.map(([product]) => product));
  for (const { name, exportGroup } of curated.products.flatMap((part) => part.products)) if (exportGroup && !groups.has(exportGroup)) errors.push(`products: ${name} has an unknown export group ${exportGroup}`);
  // A new country still shows under PSA's name. It only needs a code to appear on the map.
  for (const label of Object.values(trade.exports.countries)) if (!trade.countries[label]) warnings.push(`"${label}" is not in data/countries.json, so it is missing from the export map`);

  unique("facilities", curated.facilities.map((facility) => facility.id));
  const programs = new Set(curated.programs.map((program) => program.id));
  for (const item of [...curated.budgets, ...curated.facilities]) if (!programs.has(item.program)) errors.push(`${item.id}: unknown program ${item.program}`);
  for (const facility of curated.facilities) if (!placeIds.has(facility.place)) errors.push(`${facility.id}: unknown place ${facility.place}`);
  for (const budget of curated.budgets) {
    const covered = budget.areas.flatMap((area) => area.places);
    unique(`${budget.id} places`, covered);
    for (const id of covered) if (!placeIds.has(id)) errors.push(`${budget.id}: unknown place ${id}`);
    const sum = budget.areas.reduce((total, area) => total + area.amount.value, 0);
    if (sum !== budget.total.value) errors.push(`${budget.id}: areas add up to ${sum}, not ${budget.total.value}`);
  }

  // A figure that vanishes and returns usually means the place was counted inside another one.
  for (const [id, byYear] of Object.entries(psa.values)) {
    const years = Object.keys(byYear).map(Number);
    for (let year = Math.min(...years); year <= Math.max(...years); year++) {
      const explained = curated.notes.some((note) => note.place === id && year >= note.years[0] && year <= note.years[1]);
      if (!byYear[year] && !explained) warnings.push(`${id} has no ${year} figures and no note saying why`);
    }
  }
  return { errors, warnings };
}
