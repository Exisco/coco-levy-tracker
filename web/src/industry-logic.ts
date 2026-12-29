import type { Amount, Destination, ExportYear, FarmPrice } from "./data.ts";
import { NO_FIGURE, RAMP } from "./home-logic.ts";
import type { Segment } from "./logic.ts";

export const usd = (value: number): string => (value >= 1e9 ? `$${(value / 1e9).toFixed(2)} billion` : value >= 1e6 ? `$${(value / 1e6).toFixed(value >= 1e8 ? 0 : 1)} million` : `$${Math.round(value).toLocaleString("en")}`);
export const tonnes = (value: number): string => (value >= 1e6 ? `${(value / 1e6).toFixed(2)} million tonnes` : `${Math.round(value).toLocaleString("en")} tonnes`);
export const perKilo = ({ usd: dollars, tonnes: weight }: Amount): number => dollars / (weight * 1000);
export const percentChange = (before: number, after: number): number => ((after - before) / before) * 100;

export const VALUE_CUTS = [1e6, 10e6, 50e6, 200e6];
export const valueShade = (value: number | undefined): string => (value ? RAMP[VALUE_CUTS.filter((cut) => value >= cut).length]! : NO_FIGURE);
export const valueLegend = (): { colour: string; text: string }[] => [
  ...RAMP.map((colour, i) => ({ colour, text: i === 0 ? "Under $1 million" : i === RAMP.length - 1 ? "$200 million or more" : `$${VALUE_CUTS[i - 1]! / 1e6} million to $${VALUE_CUTS[i]! / 1e6} million` })),
  { colour: NO_FIGURE, text: "None listed" },
];

/** Countries for one product, or for all of them together, biggest first. */
export function buyers(destinations: Destination[], product: string): { name: string; code?: string; amount: Amount; share: number }[] {
  const found = destinations.flatMap(({ name, code, total, products }) => { const amount = product ? products[product] : total; return amount?.usd ? [{ name, ...(code ? { code } : {}), amount }] : []; });
  const all = found.reduce((sum, item) => sum + item.amount.usd, 0);
  return found.map((item) => ({ ...item, share: (item.amount.usd / all) * 100 })).sort((a, b) => b.amount.usd - a.amount.usd);
}

const moved = (percent: number) => `${Math.abs(percent).toFixed(0)}% ${percent < 0 ? "less" : "more"}`;
/** Whether a change in earnings came from selling more, or from a better price. */
export function explainOil(before: ExportYear, after: ExportYear): string {
  const [a, b] = [before.products["coconut-oil"]!, after.products["coconut-oil"]!];
  const [weight, value, price] = [percentChange(a.tonnes, b.tonnes), percentChange(a.usd, b.usd), percentChange(perKilo(a), perKilo(b))];
  return `In ${after.year} the country shipped ${moved(weight)} coconut oil than in ${before.year}, ${weight < 0 === value < 0 ? "and" : "but"} earned ${moved(value)} from it. A kilo sold for $${perKilo(b).toFixed(2)}, ${price < 0 ? "down" : "up"} from $${perKilo(a).toFixed(2)}.`;
}

export const line = (points: { year: number; value: number }[]): Segment[] => {
  const segments: Segment[] = [];
  for (const point of points) {
    const last = segments.at(-1)?.points;
    if (last && last.at(-1)!.year === point.year - 1) last.push({ ...point, noted: false });
    else segments.push({ noted: false, points: [{ ...point, noted: false }] });
  }
  return segments;
};
export const monthName = (month: string): string => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });

/** The newest price, set against the newest full year. */
export function priceNow({ yearly, monthly }: FarmPrice) {
  const [year, month] = [yearly.at(-1)!, monthly.at(-1)!];
  return { year, month, isHighest: yearly.every((item) => item.price <= year.price), lowest: yearly.reduce((low, item) => (item.price < low.price ? item : low)), change: percentChange(year.price, month.price), firstYear: yearly[0]!.year };
}
