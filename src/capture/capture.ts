import type { Curated } from "../build/build.ts";
import type { Page } from "./fetch.ts";
import { HEADLINE, type Rule } from "./rules.ts";
import { links, toNumber } from "./text.ts";

export type Outcome = "same" | "changed" | "not-found" | "unreachable" | "suspicious";
export interface Result { rule: string; source: string; outcome: Outcome; before?: number; after?: number; detail: string }
export interface InboxItem { url: string; title: string; from: string; found: string; status: "new" | "ignored" }

/** A figure this many times bigger or smaller is more likely a wrong match than real news. */
const JUMP = 5;

export function find(rule: Rule, text: string): { value: number; words: string } | undefined {
  const match = rule.find.exec(text);
  if (!match) return undefined;
  const { n, u, n2, u2 } = match.groups ?? {};
  return { value: toNumber((n ?? n2)!, u ?? u2), words: match[0].slice(0, 90) };
}

/** Checks one rule against a page. Changes the data only when the outcome is "changed". */
export function apply(rule: Rule, page: Page, data: Curated): Result {
  const before = rule.get(data);
  const base = { rule: rule.name, source: rule.source, ...(before === undefined ? {} : { before }) };
  const found = find(rule, page.text);
  if (!found) {
    const at = page.text.search(rule.near);
    return { ...base, outcome: "not-found", detail: at < 0 ? `Not on the page (${page.text.length} characters read)` : `Near: ${page.text.slice(Math.max(0, at - 60), at + 120)}` };
  }
  if (found.value === before) return { ...base, outcome: "same", after: found.value, detail: found.words };
  if (before && (found.value > before * JUMP || found.value < before / JUMP)) return { ...base, outcome: "suspicious", after: found.value, detail: found.words };
  rule.set(data, found.value);
  return { ...base, outcome: "changed", after: found.value, detail: found.words };
}

/** Headlines about coconut facilities or money that we have not listed before. */
export function newHeadlines(page: Page, news: { from: string; url: string }, known: Set<string>, today: string): InboxItem[] {
  const items = new Map<string, InboxItem>();
  for (const { url, text } of links(page.html, news.url)) {
    if (known.has(url) || items.has(url) || text.length < 20 || !HEADLINE.every((words) => words.test(text))) continue;
    items.set(url, { url, title: text.slice(0, 160), from: news.from, found: today, status: "new" });
  }
  return [...items.values()];
}

const LABEL: Record<Outcome, string> = { changed: "Changed", suspicious: "Looks wrong, not saved", "not-found": "Not found on the page", unreachable: "Page could not be read", same: "Same as before" };

export function report(results: Result[], inbox: InboxItem[], urls: Map<string, string>): string {
  const lines = ["## Levy figures checked against their sources", ""];
  const cell = (text: string) => text.replaceAll("|", "/").replaceAll("@", "@\u200b");
  for (const outcome of Object.keys(LABEL) as Outcome[]) {
    const group = results.filter((result) => result.outcome === outcome);
    if (!group.length) continue;
    lines.push(`### ${LABEL[outcome]} (${group.length})`, "", "| Figure | We had | Page says | Source | Words on the page |", "| --- | --- | --- | --- | --- |");
    for (const item of group) lines.push(`| ${item.rule} | ${item.before?.toLocaleString("en") ?? ""} | ${item.after?.toLocaleString("en") ?? ""} | [${item.source}](${urls.get(item.source)}) | ${cell(item.detail)} |`);
    lines.push("");
  }
  if (inbox.length) lines.push(`### New headlines to look at (${inbox.length})`, "", ...inbox.map((item) => `- [${cell(item.title)}](${item.url}), ${item.from}`), "");
  return lines.join("\n");
}
