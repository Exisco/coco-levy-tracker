import { readFile, rm } from "node:fs/promises";
import { toCsv } from "../../web/src/logic.ts";
import { writeText } from "../lib/json.ts";
import { path } from "../lib/paths.ts";
import { MEASURES } from "../lib/types.ts";
import { exportFiles } from "./exports.ts";
import { loadAll } from "./load.ts";

/** Writes the data as CSV tables with a description, ready to upload to Hugging Face. */
type Cell = string | number | null;
const { places, psa, curated, trade } = await loadAll();
const names = new Map(places.map((place) => [place.id, place]));
const sources = new Map(curated.sources.map((source) => [source.id, source]));
const link = (id: string | undefined) => (id ? sources.get(id)!.url : null);
const calculated = new Set(psa.calculated);
const exported = (exportFiles(trade.exports, trade.countries).get("v1/exports/destinations.json") as { data: { year: number; destinations: { code?: string; name: string; products: Record<string, { usd: number; tonnes: number }> }[] }[] }).data;
type Money = { value: number; source: string; status: string };
const years = curated.authority.years as { year: number; proposed?: boolean; budget?: Money; received?: Money; levy?: { budget: Money; spent: Money; upTo?: string; programs: { name: string; budget: Money; spent: Money }[] } }[];

const tables: Record<string, Cell[][]> = {
  harvest: [["year", "place_id", "place", "kind", "region_id", ...MEASURES.map((measure) => ({ harvestTonnes: "harvest_tonnes", bearingTrees: "bearing_trees", areaHectares: "area_hectares" })[measure]), "status"],
    ...Object.entries(psa.values).flatMap(([id, byYear]) => Object.entries(byYear).map(([year, figures]) => { const place = names.get(id)!; return [Number(year), id, place.name, place.kind, place.region ?? null, ...MEASURES.map((measure) => figures[measure] ?? null), calculated.has(`${id}/${year}`) ? "calculated" : "official"]; }))],
  exports: [["year", "product_id", "country_code", "country", "usd", "tonnes"],
    ...exported.flatMap(({ year, destinations }) => destinations.flatMap(({ code, name, products }) => Object.entries(products).map(([product, amount]) => [year, product, code ?? null, name, amount.usd, amount.tonnes])))],
  farm_prices: [["month", "product_id", "pesos_per_kilo"],
    ...Object.entries(trade.prices.values).flatMap(([product, { monthly }]) => Object.entries(monthly).sort().map(([month, price]) => [month, product, price]))],
  coconut_authority_money: [["year", "kind", "program", "pesos", "covers", "source_url"],
    ...years.flatMap(({ year, budget, proposed, received, levy }) => {
      const covers = levy?.upTo ? `up to ${levy.upTo}` : "full year";
      const rows: Cell[][] = [];
      if (budget) rows.push([year, proposed ? "national budget, proposed" : "national budget, approved", null, budget.value, "full year", link(budget.source)]);
      if (received) rows.push([year, "national budget, received", null, received.value, "full year", link(received.source)]);
      if (levy) for (const item of [{ name: null, ...levy }, ...levy.programs]) rows.push([year, "coco levy, budget", item.name, item.budget.value, covers, link(item.budget.source)], [year, "coco levy, paid out", item.name, item.spent.value, covers, link(item.spent.source)]);
      return rows;
    })],
  coconut_authority_documents: [["kind", "year", "title", "url"], ...curated.documents.documents.map(({ kind, year, title, url }) => [kind, year, title, url])],
  sources: [["id", "title", "publisher", "type", "url", "checked"], ...curated.sources.map(({ id, title, publisher, type, url, checked }) => [id, title, publisher, type, url, checked])],
};
const out = path("dataset/");
await rm(`${out}data`, { recursive: true, force: true });
for (const [name, rows] of Object.entries(tables)) await writeText(`${out}data/${name}.csv`, toCsv(rows));
const card = await readFile(`${out}README.md`, "utf8");
for (const name of Object.keys(tables)) if (!card.includes(`data/${name}.csv`)) throw new Error(`dataset/README.md does not describe ${name}`);
console.log(Object.entries(tables).map(([name, rows]) => `${name}: ${rows.length - 1} rows`).join("\n"));
