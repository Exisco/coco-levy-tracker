import type { Curated } from "../build/build.ts";

export interface Figure { name: string; value: number; unit: string; source: string; near: string[] }

/** Words that are too common to show we are in the right part of a page. */
const COMMON = new Set(["region", "together", "program", "development", "philippine", "department", "corporation", "agency", "visayas"]);
const keywords = (text: string): string[] => {
  const words = text.split(/[^\p{L}\d-]+/u).filter((word) => word.length > 3);
  const special = words.filter((word) => !COMMON.has(word.toLowerCase()));
  return special.length ? special : words;
};

/** Every figure we keep by hand, with words that should stand near it. New figures are picked up without writing code. */
export function listFigures(data: Curated): Figure[] {
  const figures: Figure[] = [];
  const walk = (value: unknown, name: string[], near: string): void => {
    if (value === null || typeof value !== "object") return;
    if (Array.isArray(value)) return value.forEach((item) => walk(item, name, near));
    const item = value as Record<string, any>;
    const label = item.where ?? item.agency ?? item.name ?? item.label ?? item.question ?? item.title ?? (item.year ? String(item.year) : undefined);
    const path = label ? [...name, String(label)] : name;
    const words = item.where ?? (item.areas ? "" : item.places ? `${item.name} ${item.alsoWritten ?? ""}` : item.measure ? item.agency : near);
    if (typeof item.value === "number" && typeof item.source === "string") {
      figures.push({ name: [...path, item.when].filter(Boolean).join(", "), value: item.value, unit: item.unit === "percent" ? "percent" : "number", source: item.source, near: keywords(words) });
    }
    if (typeof item.sharePercent === "number" && item.shareSource) figures.push({ name: `${path.join(", ")}, share`, value: item.sharePercent, unit: "percent", source: item.shareSource, near: [] });
    for (const [key, child] of Object.entries(item)) if (typeof child === "object") walk(child, Array.isArray(child) || key === "amount" || key === "cost" ? path : [...path, key.replace(/([A-Z])/g, " $1").toLowerCase()], words);
  };
  walk(data.fund, ["Fund"], "");
  walk(data.programs, [], "");
  walk(data.claims, [], "");
  walk(data.budgets, ["Regional budget"], "");
  walk(data.facilities, ["Facility"], "");
  walk(data.yearly, ["Yearly"], "");
  walk(data.authority, [], "");
  walk(data.people, ["People"], "");
  return figures;
}

/** The usual ways a number is written: 84.68 billion, 84.68B, 84,680,000,000, 28%, 28 percent. */
export function written(value: number, unit: string): RegExp {
  const plain = (number: number) => String(Number(number.toPrecision(12))).replace(".", "\\.");
  const exact = `${value.toLocaleString("en", { maximumFractionDigits: 2 }).replace(".", "\\.").replaceAll(",", ",\\s?")}(?:\\.00)?`;
  const forms = unit === "percent" ? [`${plain(value)}(?:\\.0+)?\\s?(?:%|percent|per cent)`] : [`${exact}(?![\\d,.]*\\d)`];
  if (unit !== "percent" && value >= 1e6) forms.push(`${plain(value / 1e6)}(?:\\.0+)?[\\s-]*(?:million|m)\\b`);
  if (unit !== "percent" && value >= 1e6 && !Number.isInteger(value / 1e6)) forms.push(`(?:php|₱|p)\\s?${plain(value / 1e6)}(?![\\d.,]*\\d)`); // in a list, "P40.84 in Caraga" leaves out "million"
  if (unit !== "percent" && value >= 1e9) forms.push(`${plain(value / 1e9)}(?:\\.0+)?[\\s-]*(?:billion|b)\\b`);
  return new RegExp(`(?<![\\d.,])(?:${forms.join("|")})`, "gi");
}
