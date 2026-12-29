import type { ExportsDataset, FarmPrices } from "../lib/types.ts";

/** What PSA's product groups are, in plain words. Activated carbon is made from other things too, so it is never in the coconut total. */
export const PRODUCTS = [
  { id: "coconut-oil", name: "Coconut oil", inTotal: true, about: "Pressed from dried coconut meat. PSA counts crude and refined oil together" },
  { id: "desiccated-coconut", name: "Desiccated coconut", inTotal: true, about: "Shredded and dried coconut meat, for sweets and baking" },
  { id: "copra-meal", name: "Copra meal", inTotal: true, about: "What is left after the oil is pressed out. Used as animal feed" },
  { id: "other-coconut", name: "Other coconut products", inTotal: true, about: "PSA's group for the rest. It does not say which products are in it" },
  { id: "activated-carbon", name: "Activated carbon", inTotal: false, about: "Used in water filters. Some is made from coconut shell, but PSA does not say how much, so it is not in the total" },
] as const;
export type CountryNames = Record<string, { code?: string; name: string }>;

interface Amount { usd: number; tonnes: number }
const add = (to: Amount | undefined, kilos: number | null, usd: number | null): Amount => ({ usd: (to?.usd ?? 0) + (usd ?? 0), tonnes: (to?.tonnes ?? 0) + (kilos ?? 0) / 1000 });
const tidy = ({ usd, tonnes }: Amount): Amount => ({ usd: Math.round(usd), tonnes: Math.round(tonnes * 10) / 10 });
const percent = (part: number, whole: number) => Math.round((part / whole) * 10_000) / 100;

export function exportFiles(data: ExportsDataset, names: CountryNames): Map<string, unknown> {
  const files = new Map<string, unknown>();
  const counted = new Set<string>(PRODUCTS.filter((product) => product.inTotal).map((product) => product.id));
  const updated = data.tables[0]!.updated;
  const meta = {
    source: "psa-openstat", sourceUpdated: updated, status: "official",
    units: { usd: "US dollars, before freight and insurance", tonnes: "metric tons, with packaging" },
    notes: ["The total leaves out activated carbon, because some of it is not made from coconut.", "The country goods are sent to is not always where they are used. The Netherlands, for example, is a main way into Europe.", "A product that is not listed for a year has no figure. That does not mean nothing was exported."],
  };
  const years = [...new Set(data.rows.map((row) => row[1]))].sort((a, b) => a - b);
  const summary = years.map((year) => {
    const products: Record<string, Amount> = {};
    const places = new Map<string, { code?: string; name: string; total?: Amount; products: Record<string, Amount> }>();
    let total: Amount | undefined;
    for (const [product, at, psaCode, kilos, usd] of data.rows) {
      if (at !== year) continue;
      const label = data.countries[psaCode]!;
      const country = names[label] ?? { name: label };
      // PSA lists some parts of a country on their own, such as Hawaii.
      const place = places.get(country.name) ?? { ...country, products: {} };
      places.set(country.name, place);
      place.products[product] = add(place.products[product], kilos, usd);
      products[product] = add(products[product], kilos, usd);
      if (counted.has(product)) { place.total = add(place.total, kilos, usd); total = add(total, kilos, usd); }
    }
    const tidyAll = (all: Record<string, Amount>) => Object.fromEntries(PRODUCTS.flatMap(({ id }) => (all[id] ? [[id, tidy(all[id])]] : [])));
    const file = {
      meta,
      data: {
        year, total: tidy(total!),
        destinations: [...places.values()].sort((a, b) => (b.total?.usd ?? 0) - (a.total?.usd ?? 0) || a.name.localeCompare(b.name))
          .map(({ products: own, total: sum, ...country }) => ({ ...country, ...(sum ? { total: tidy(sum), sharePercent: percent(sum.usd, total!.usd) } : {}), products: tidyAll(own) })),
      },
    };
    files.set(`v1/exports/${year}.json`, file);
    if (year === years.at(-1)) files.set("v1/exports/latest.json", file);
    return { year, total: tidy(total!), shareOfAllExportsPercent: percent(total!.usd, data.allExportsUsdMillion[year]! * 1e6), products: tidyAll(products) };
  });
  files.set("v1/exports/destinations.json", { meta, data: years.map((year) => (files.get(`v1/exports/${year}.json`) as { data: unknown }).data) });
  files.set("v1/exports/yearly.json", { meta, data: { products: PRODUCTS, years: summary } });
  return files;
}

const FARM_NAMES: Record<string, { name: string; about: string }> = {
  copra: { name: "Copra", about: "Dried coconut meat, sold to oil mills. PSA's ordinary grade, copra corriente" },
  "mature-coconut": { name: "Mature coconuts", about: "Whole nuts, by weight" },
};
export function priceFile(data: FarmPrices): unknown {
  return {
    meta: { source: "psa-openstat", sourceUpdated: data.tables[0]!.updated, status: "official", units: { price: "pesos a kilo, paid to the farmer" }, notes: ["National averages. Prices differ from place to place.", "The newest months may still change."] },
    data: Object.entries(data.values).map(([id, { yearly, monthly }]) => ({
      id, ...FARM_NAMES[id]!,
      yearly: Object.entries(yearly).sort().map(([year, price]) => ({ year: Number(year), price })),
      monthly: Object.entries(monthly).sort().map(([month, price]) => ({ month, price })),
    })),
  };
}
