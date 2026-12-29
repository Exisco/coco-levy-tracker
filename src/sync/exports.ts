import type { ExportsDataset, FarmPrices, PsaTable } from "../lib/types.ts";
import { codeFor, parseFigure, variable } from "./psa.ts";
import type { PxMetadata, PxRow, PxWebClient } from "./pxweb.ts";

export const PSA_ROOT = "https://openstat.psa.gov.ph/PXWeb/api/v1/en/DB/";
const GROUPS = { folder: "2L/IMT/PCG/", id: "0012L4DGXA0.px" };
const ALL_GOODS = { folder: "2L/IMT/SUM/", id: "0012L4DFTS0.px" };
const FARM = { folder: "2M/NFG/", id: "0032M4AFN08.px" };

/** Product id -> the label PSA uses, spelling included. */
export const EXPORT_PRODUCTS: Record<string, string> = {
  "coconut-oil": "Coconut Oil", "desiccated-coconut": "Dessicated Coconut", "copra-meal": "Copra Oil Cake Or Meal",
  "other-coconut": "Other Coconut Product", "activated-carbon": "Activated Carbon",
};
export const FARM_PRODUCTS: Record<string, string> = { copra: "Copra Corriente", "mature-coconut": "Coconut matured" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Ref = { folder: string; id: string };
async function table(client: PxWebClient, { folder, id }: Ref): Promise<PsaTable> {
  const entry = (await client.list(folder)).find((item) => item.id === id);
  if (!entry?.updated) throw new Error(`PSA no longer lists table ${id}. Look for its replacement.`);
  return { id, title: entry.text, updated: entry.updated };
}
export const exportTables = async (client: PxWebClient) => [await table(client, GROUPS), await table(client, ALL_GOODS)];
export const priceTables = async (client: PxWebClient) => [await table(client, FARM)];

/** Asks for every combination, in pieces that fit PSA's limit, split along one column. */
async function ask(client: PxWebClient, { folder, id }: Ref, chosen: Record<string, string[]>, split: string, onRow: (key: Record<string, string>, raw: string) => void): Promise<void> {
  const others = Object.entries(chosen).reduce((n, [code, values]) => (code === split ? n : n * values.length), 1);
  const step = Math.floor(client.maxValues / others);
  if (step < 1) throw new Error(`${id}: one ${split} is over the request limit`);
  for (let start = 0; start < chosen[split]!.length; start += step) {
    const response = await client.query(folder + id, { ...chosen, [split]: chosen[split]!.slice(start, start + step) });
    const names = response.columns.map((column) => column.code);
    response.data.forEach(({ key, values }: PxRow) => onRow(Object.fromEntries(key.map((code, i) => [names[i]!, code])), values[0] ?? ""));
  }
}
const labels = (metadata: PxMetadata, code: string) => { const item = variable(metadata, code); return new Map(item.values.map((value, i) => [value, item.valueTexts[i]!.trim()])); };

export async function fetchExports(client: PxWebClient, tables: PsaTable[]): Promise<ExportsDataset> {
  const metadata = await client.metadata(GROUPS.folder + GROUPS.id);
  const [country, year, item] = ["Country Of Destination", "Year", "Item"].map((code) => variable(metadata, code));
  const [countries, years] = [labels(metadata, "Country Of Destination"), labels(metadata, "Year")];
  const kilo = codeFor(item!, "Gross Kilo", GROUPS.id);
  const dollars = codeFor(item!, "FOB", GROUPS.id);
  const cells = new Map<string, { kilos?: number; usd?: number }>();
  for (const [product, label] of Object.entries(EXPORT_PRODUCTS)) {
    const commodity = codeFor(variable(metadata, "Commodity"), label, GROUPS.id);
    await ask(client, GROUPS, { Commodity: [commodity], "Country Of Destination": country!.values, Year: year!.values, Item: [kilo, dollars] }, "Year", (key, raw) => {
      const [code, at] = [key["Country Of Destination"]!, years.get(key.Year!)];
      if (!countries.has(code) || !at) throw new Error(`${GROUPS.id}: unexpected key ${JSON.stringify(key)}`);
      const value = parseFigure(raw, `${product} ${countries.get(code)} ${at}`);
      if (!value) return;
      const id = `${product}|${at}|${code}`;
      cells.set(id, { ...cells.get(id), [key.Item === kilo ? "kilos" : "usd"]: value });
    });
  }
  const rows = [...cells].map(([id, { kilos = null, usd = null }]) => { const [product, at, code] = id.split("|"); return [product!, Number(at), code!, kilos, usd] as ExportsDataset["rows"][number]; })
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1] || a[2].localeCompare(b[2]));

  const allMeta = await client.metadata(ALL_GOODS.folder + ALL_GOODS.id);
  const allYears = labels(allMeta, "Year");
  const allExportsUsdMillion: Record<string, number> = {};
  await ask(client, ALL_GOODS, { Year: [...allYears.keys()], Month: [codeFor(variable(allMeta, "Month"), "Total", ALL_GOODS.id)], Variables: [codeFor(variable(allMeta, "Variables"), "Exports", ALL_GOODS.id)] }, "Year", (key, raw) => {
    const at = allYears.get(key.Year!)!;
    const value = parseFigure(raw, `all exports ${at}`);
    if (value !== undefined && [...years.values()].includes(at)) allExportsUsdMillion[at] = value;
  });

  // A hole in PSA's answer must not look like a year without exports.
  for (const at of years.values()) {
    if (!allExportsUsdMillion[at]) throw new Error(`No total exports for ${at}`);
    if (!rows.some((row) => row[0] === "coconut-oil" && row[1] === Number(at) && row[4])) throw new Error(`No coconut oil exports for ${at}`);
  }
  const used = new Set(rows.map((row) => row[2]));
  return { tables, countries: Object.fromEntries([...countries].filter(([code]) => used.has(code)).sort(([a], [b]) => a.localeCompare(b))), allExportsUsdMillion, rows };
}

export async function fetchPrices(client: PxWebClient, tables: PsaTable[]): Promise<FarmPrices> {
  const metadata = await client.metadata(FARM.folder + FARM.id);
  const [years, periods] = [labels(metadata, "Year"), labels(metadata, "Period")];
  const country = codeFor(variable(metadata, "Geolocation"), "PHILIPPINES", FARM.id);
  const values: FarmPrices["values"] = {};
  for (const [product, label] of Object.entries(FARM_PRODUCTS)) {
    const found = (values[product] = { yearly: {} as Record<string, number>, monthly: {} as Record<string, number> });
    await ask(client, FARM, { Commodity: [codeFor(variable(metadata, "Commodity"), label, FARM.id)], Geolocation: [country], Year: [...years.keys()], Period: [...periods.keys()] }, "Year", (key, raw) => {
      const [at, period] = [years.get(key.Year!)!, periods.get(key.Period!)!];
      const value = parseFigure(raw, `${product} ${period} ${at}`);
      if (value === undefined) return;
      if (period === "Annual") found.yearly[at] = value;
      else if (MONTHS.includes(period)) found.monthly[`${at}-${String(MONTHS.indexOf(period) + 1).padStart(2, "0")}`] = value;
    });
    if (!Object.keys(found.yearly).length) throw new Error(`${FARM.id}: no yearly price for ${label}`);
  }
  return { tables, values };
}
