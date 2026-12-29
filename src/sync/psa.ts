import type { Measure, Place, PsaDataset, SourceTable, Values } from "../lib/types.ts";
import { type GeoRow, matchPlaces } from "./geography.ts";
import type { PxMetadata, PxVariable, PxWebClient } from "./pxweb.ts";

export const PSA_BASE_URL = "https://openstat.psa.gov.ph/PXWeb/api/v1/en/DB/2E/CS/";

export interface TableConfig { id: string; measure: Measure; crop: string }

export const COCONUT_TABLES: TableConfig[] = [
  { id: "0072E4EVCP1.px", measure: "harvestTonnes", crop: "Coconut (w/ husk)" },
  { id: "0122E4EBTM1.px", measure: "bearingTrees", crop: "Coconut" },
  { id: "0092E4EAHM1.px", measure: "areaHectares", crop: "Coconut" },
];

/** Rounding in PSA's tables never adds up to more than this. */
const TOLERANCE = 2;
/** PSA counts this area in the Bangsamoro total from 2024 but gives it no row of its own. */
const UNLISTED = { region: "barmm", place: "special-geographic-area", from: 2024 };
const NO_FIGURE = new Set(["..", "...", "-", ""]);

export async function sourceTables(client: PxWebClient, configs = COCONUT_TABLES): Promise<SourceTable[]> {
  const listing = await client.list();
  return configs.map(({ id, measure }) => {
    const entry = listing.find((item) => item.id === id);
    if (!entry?.updated) throw new Error(`PSA no longer lists table ${id}. Look for its replacement.`);
    return { id, measure, title: entry.text, updated: entry.updated };
  });
}

export async function fetchDataset(
  client: PxWebClient, places: Place[], tables: SourceTable[], configs = COCONUT_TABLES,
): Promise<PsaDataset> {
  const values: Values = {};
  const calculated = new Set<string>();
  const footnotes = new Set<string>();
  for (const config of configs) {
    const metadata = await client.metadata(config.id);
    const rows = matchPlaces(...geography(metadata), places);
    const cells = await fetchCells(client, config, metadata, rows, footnotes);
    const complete = reconcile(config, rows, cells, calculated);
    for (const [place, years] of Object.entries(complete)) {
      for (const [year, value] of Object.entries(years)) {
        ((values[place] ??= {})[year] ??= {})[config.measure] = value;
      }
    }
  }
  return { tables, footnotes: [...footnotes].sort(), calculated: [...calculated].sort(), values: sortValues(values) };
}

type Cells = Record<string, Record<string, number>>;

async function fetchCells(
  client: PxWebClient, config: TableConfig, metadata: PxMetadata, rows: GeoRow[], footnotes: Set<string>,
): Promise<{ byPlace: Cells; byRow: Cells }> {
  const crop = variable(metadata, "Crop");
  const geo = variable(metadata, "Geolocation");
  const year = variable(metadata, "Year");
  const period = variable(metadata, "Period");
  const yearByCode = new Map(year.values.map((code, i) => [code, year.valueTexts[i]!]));
  const rowByCode = new Map(rows.map((row) => [row.code, row]));
  const yearsPerCall = Math.floor(client.maxValues / geo.values.length);
  if (yearsPerCall < 1) throw new Error(`${config.id}: one year of places is over the request limit`);

  const byPlace: Cells = {};
  const byRow: Cells = {};
  for (let start = 0; start < year.values.length; start += yearsPerCall) {
    const response = await client.query(config.id, {
      Crop: [codeFor(crop, config.crop, config.id)],
      Geolocation: geo.values,
      Year: year.values.slice(start, start + yearsPerCall),
      Period: [codeFor(period, "Annual", config.id)],
    });
    for (const { variable: name, comment } of response.comments ?? []) {
      if (name === "Geolocation") footnotes.add(comment.replace(/^\s*\w\/\s*-\s*/, "").trim());
    }
    const order = ["Geolocation", "Year"].map((code) => response.columns.findIndex((column) => column.code === code));
    for (const { key, values: [raw = ""] } of response.data) {
      const row = rowByCode.get(key[order[0]!]!);
      const yearText = yearByCode.get(key[order[1]!]!);
      if (!row || !yearText) throw new Error(`${config.id}: unexpected key ${key.join("/")}`);
      const value = parseFigure(raw, `${config.id} ${row.label} ${yearText}`);
      if (value === undefined) continue;
      (byRow[row.code] ??= {})[yearText] = value;
      const years = (byPlace[row.place.id] ??= {});
      // A place that changed region has two rows. Only one of them may hold a figure for any year.
      if (years[yearText] !== undefined) throw new Error(`${config.id}: two figures for ${row.place.name} in ${yearText}`);
      years[yearText] = value;
    }
  }
  return { byPlace, byRow };
}

export function parseFigure(raw: string, where: string): number | undefined {
  const text = raw.trim();
  if (NO_FIGURE.has(text)) return undefined;
  if (!/^\d+(\.\d+)?$/.test(text)) throw new Error(`Cannot read "${raw}" as a figure (${where})`);
  return Number(text);
}

/** Places must add up to their region, and regions to the country, or nothing is saved. */
function reconcile(
  config: TableConfig, rows: GeoRow[], { byPlace, byRow }: { byPlace: Cells; byRow: Cells }, calculated: Set<string>,
): Cells {
  const country = rows.find((row) => row.place.kind === "country")!.place.id;
  const regions = rows.filter((row) => row.place.kind === "region").map((row) => row.place.id);
  for (const year of Object.keys(byPlace[country] ?? {})) {
    let total = 0;
    for (const region of regions) {
      const stated = byPlace[region]?.[year] ?? 0;
      total += stated;
      const parts = rows.filter((row) => row.parentRegion === region).reduce((sum, row) => sum + (byRow[row.code]?.[year] ?? 0), 0);
      const gap = stated - parts;
      if (Math.abs(gap) <= TOLERANCE) continue;
      if (region === UNLISTED.region && Number(year) >= UNLISTED.from && gap > 0) {
        (byPlace[UNLISTED.place] ??= {})[year] = Math.round(gap * 100) / 100;
        calculated.add(`${UNLISTED.place}/${year}`);
        continue;
      }
      throw new Error(`${config.id}: ${region} ${year} is ${stated} but its places add up to ${parts.toFixed(2)}`);
    }
    const stated = byPlace[country]![year]!;
    if (Math.abs(stated - total) > TOLERANCE) {
      throw new Error(`${config.id}: the ${year} national total is ${stated} but regions add up to ${total.toFixed(2)}`);
    }
  }
  if (!Object.keys(byPlace[country] ?? {}).length) throw new Error(`${config.id}: no national totals at all`);
  return byPlace;
}

function geography(metadata: PxMetadata): [string[], string[]] {
  const geo = variable(metadata, "Geolocation");
  return [geo.values, geo.valueTexts];
}

export function variable(metadata: PxMetadata, code: string): PxVariable {
  const found = metadata.variables.find((item) => item.code === code);
  if (!found) throw new Error(`"${metadata.title}" has no "${code}" column any more`);
  return found;
}

export function codeFor(item: PxVariable, text: string, table: string): string {
  const index = item.valueTexts.indexOf(text);
  if (index < 0) throw new Error(`${table}: "${text}" is not in ${item.code}`);
  return item.values[index]!;
}

function sortValues(values: Values): Values {
  return Object.fromEntries(
    Object.entries(values).sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([place, years]) => [place, Object.fromEntries(Object.entries(years).sort(([a], [b]) => Number(a) - Number(b)))]),
  );
}
