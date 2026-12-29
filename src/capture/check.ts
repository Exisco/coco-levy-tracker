import { type Figure, written } from "./figures.ts";

export type Outcome = "confirmed" | "missing" | "unreadable" | "by-hand";
export interface Result { figure: string; source: string; value: number; outcome: Outcome; detail: string }

/** How far from the number its keyword may be, in characters. */
const REACH = 250;

/** Is our figure still on the page, near the words it belongs to? This never changes a figure. */
export function confirm(figure: Figure, text: string): Result {
  const base = { figure: figure.name, source: figure.source, value: figure.value };
  if (figure.value === 0) return { ...base, outcome: "by-hand", detail: "A zero is written in words, so a person has to check it" };
  let elsewhere = "";
  for (const match of text.matchAll(written(figure.value, figure.unit))) {
    const around = text.slice(Math.max(0, match.index - REACH), match.index + match[0].length + REACH).toLowerCase();
    const words = text.slice(Math.max(0, match.index - 40), match.index + match[0].length + 30).trim();
    if (!figure.near.length || figure.near.some((word) => around.includes(word.toLowerCase()))) return { ...base, outcome: "confirmed", detail: words };
    elsewhere ||= words;
  }
  return { ...base, outcome: "missing", detail: elsewhere ? `The number is there, but not near "${figure.near.join(", ")}": ${elsewhere}` : `The number is not on the page (${text.length.toLocaleString("en")} characters read)` };
}
