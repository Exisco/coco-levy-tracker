import type { Place } from "../lib/types.ts";
import type { Page } from "./fetch.ts";
import { links, toNumber } from "./text.ts";

/** Something new for a person to look at. Nothing here is shown on the site until it is moved into data/curated. */
export interface InboxItem { id: string; title: string; url: string; from: string; found: string; status: "new" | "ignored"; costPhp?: number; places?: string[]; /** A few words around the amount, to judge it by. */ words?: string }

/** Pages that list news. */
export const NEWS_PAGES = [
  { from: "PhilMech", url: "https://www.philmech.gov.ph/?page=stories" },
  { from: "Philippine Coconut Authority", url: "https://www.pca.gov.ph/index.php/10-news" },
];
const COCONUT = /coco|niyog|copra|cfidp/i;
const MONEY_OR_BUILDING = /facilit|pasilidad|process|turn(?:s|ed)? ?over|inaugurat|groundbreak|launch|fund|million|php|release|budget/i;

const BUILDING = /facilit|pasilidad|processing|cent(?:er|re)|plant\b/i;
const OTHER_CROPS = /\b(?:rice|palay|corn|onion|cassava|cacao|coffee|truck|tractor|utility van)s?\b/i;

const slug = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** Provinces and cities named in a text. The longest name wins, so "Davao del Sur" is not also "Davao". */
export function placesIn(text: string, places: Place[]): string[] {
  let rest = text;
  const found = [];
  for (const place of places.filter((item) => item.kind !== "country" && item.kind !== "region").sort((a, b) => b.name.length - a.name.length)) {
    const name = new RegExp(`(?<!\\p{L})${place.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "giu");
    if (name.test(rest)) { found.push(place.id); rest = rest.replace(name, " "); }
  }
  return found;
}

/** Links long enough to be headlines. Very few means we are not looking at a news list. */
export const headlineCount = (page: Page, base: string): number => links(page.html, base).filter(({ text }) => text.length >= 20).length;

export function fromHeadlines(page: Page, news: { from: string; url: string }, places: Place[], today: string): InboxItem[] {
  const items = new Map<string, InboxItem>();
  for (const { url, text } of links(page.html, news.url)) {
    if (text.length < 20 || !COCONUT.test(text) || !MONEY_OR_BUILDING.test(text) || items.has(url)) continue;
    items.set(url, item(text.slice(0, 160), url, news.from, today, text, places));
  }
  return [...items.values()];
}

/** PhilMech puts out a newsletter each quarter, at an address that follows a pattern. */
export function newsletters(today: string): { url: string; title: string }[] {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const list = [];
  for (let y = 2025; y <= year; y++) {
    for (const [i, name] of ["1st", "2nd", "3rd", "4th"].entries()) {
      if (y === year && i * 3 + 1 > month) break;
      list.push({ url: `https://www.philmech.gov.ph/resources/newsletter/Newsletter%20${y}%20${name}%20Quarter.pdf`, title: `PhilMech newsletter, ${name} quarter ${y}` });
    }
  }
  return list;
}

/** Each peso amount in a newsletter that stands near coconut and facility words. */
export function fromNewsletter(text: string, issue: { url: string; title: string }, places: Place[], today: string): InboxItem[] {
  const items = new Map<number, InboxItem>();
  for (const match of text.matchAll(/(?:php|₱)\s?(\d[\d,]*(?:\.\d+)?)[\s-]?(million|m)\b/gi)) {
    const near = text.slice(Math.max(0, match.index - 160), match.index + 200);
    const close = text.slice(Math.max(0, match.index - 90), match.index + match[0].length + 90);
    if (!COCONUT.test(near) || !BUILDING.test(close) || OTHER_CROPS.test(close)) continue;
    const cost = toNumber(match[1]!, match[2]);
    const words = text.slice(Math.max(0, match.index - 70), match.index + match[0].length + 60).trim();
    const found = { ...item(`${issue.title}: ${match[0]} coconut facility`, issue.url, "PhilMech", today, near, places, cost), words };
    const old = items.get(cost);
    if (!old || (found.places?.length ?? 0) > (old.places?.length ?? 0)) items.set(cost, found);
  }
  return [...items.values()];
}

function item(title: string, url: string, from: string, found: string, words: string, places: Place[], cost?: number): InboxItem {
  const amount = /(?:php|₱|\bp)\s?(\d[\d,]*(?:\.\d+)?)[\s-]?(billion|million|b|m)\b/i.exec(title);
  const costPhp = cost ?? (amount ? toNumber(amount[1]!, amount[2]) : undefined);
  const named = placesIn(words, places);
  return { id: slug(title), title, url, from, found, status: "new", ...(costPhp ? { costPhp } : {}), ...(named.length ? { places: named } : {}) };
}

/** Leaves out what is in the inbox already, and facilities we already show with the same cost. */
export function onlyNew(items: InboxItem[], inbox: InboxItem[], known: { urls: Set<string>; costs: Set<number> }): InboxItem[] {
  const seen = new Set(inbox.map((old) => old.id));
  return items.filter((item) => {
    if (seen.has(item.id) || (item.costPhp ? known.costs.has(item.costPhp) : known.urls.has(item.url))) return false;
    seen.add(item.id);
    return true;
  });
}
