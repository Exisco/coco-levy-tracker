import { appendFile, readdir, readFile } from "node:fs/promises";
import { join, parse } from "node:path";
import { parseArgs } from "node:util";
import { loadAll } from "../build/load.ts";
import { pretty, readJsonIfExists, writeText } from "../lib/json.ts";
import { CURATED, INBOX } from "../lib/paths.ts";
import { confirm, type Result } from "./check.ts";
import { fromHeadlines, fromNewsletter, headlineCount, type InboxItem, NEWS_PAGES, newsletters, onlyNew } from "./discover.ts";
import { type Page, PageReader, toPage, Unreachable } from "./fetch.ts";
import { listFigures } from "./figures.ts";
import { checkLinks, judge, type LinkProblem, writtenLinks } from "./links.ts";
import { report } from "./report.ts";

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false }, // report, write nothing
    summary: { type: "string" }, // write the report to this file
    saved: { type: "string" }, // folder of pages you saved yourself, named after the source id, such as malaya-coa.html
  },
});

const RECHECK_DAYS = 30; // refresh a source's "checked" date once it is this old
const { places, curated } = await loadAll();
const urls = new Map(curated.sources.map((source) => [source.id, source.url]));
const today = new Date().toISOString().slice(0, 10);
const reader = new PageReader();
const why = (error: unknown) => (error instanceof Error ? error.message : String(error));

const saved = new Map<string, string>();
if (args.saved) for (const file of await readdir(args.saved)) saved.set(parse(file).name, join(args.saved, file));
const open = async (source: string): Promise<Page> => (saved.has(source) ? toPage(await readFile(saved.get(source)!)) : reader.read(urls.get(source)!));

// 1. Are the figures we show still in their sources?
const results: Result[] = [];
const checked = new Set<string>();
const links: LinkProblem[] = [];
const opened = new Set<string>();
for (const [source, figures] of Map.groupBy(listFigures(curated), (figure) => figure.source)) {
  opened.add(urls.get(source)!);
  try {
    const { text } = await open(source);
    const found = figures.map((figure) => confirm(figure, text));
    results.push(...found);
    if (found.every((item) => item.outcome === "confirmed")) checked.add(source);
  } catch (error) {
    if (!(error instanceof Unreachable)) throw error;
    results.push(...figures.map((figure): Result => ({ figure: figure.name, source, value: figure.value, outcome: "unreadable", detail: why(error) })));
    links.push({ url: urls.get(source)!, state: judge(why(error)), detail: why(error) });
  }
}

// 2. Do the other links on the site still open?
links.push(...(await checkLinks([...new Set([...urls.values(), ...(await writtenLinks())])].filter((url) => !opened.has(url)), reader)));

// 3. Is there anything new?
const candidates: InboxItem[] = [];
const problems: string[] = [];
for (const news of NEWS_PAGES) {
  try {
    const page = await reader.read(news.url);
    if (headlineCount(page, news.url) < 5) problems.push(`${news.from}: no list of headlines was found, so the page may have changed`);
    candidates.push(...fromHeadlines(page, news, places, today));
  } catch (error) {
    problems.push(`${news.from}: ${why(error)}`);
  }
}
for (const issue of newsletters(today)) {
  try {
    candidates.push(...fromNewsletter((await reader.read(issue.url)).text, issue, places, today));
  } catch (error) {
    if (!/404/.test(why(error))) problems.push(`${issue.title}: ${why(error)}`); // a 404 only means it is not out yet
  }
}
const inbox = (await readJsonIfExists<InboxItem[]>(INBOX)) ?? [];
const costs = new Set(curated.facilities.flatMap((facility) => (facility.cost ? [facility.cost.value] : [])));
const fresh = onlyNew(candidates, inbox, { urls: new Set(urls.values()), costs });

const text = report(results, fresh, urls, problems, links);
console.log(text);
if (args.summary) await writeText(args.summary, text);
const attention = results.some((item) => item.outcome === "missing") || links.some((link) => link.state === "broken");
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `attention=${attention}\n`);
if (results.every((item) => item.outcome === "unreadable")) throw new Error("No source could be read.");

if (!args["dry-run"]) {
  const old = (date: string) => Date.parse(today) - Date.parse(date) >= RECHECK_DAYS * 86_400_000;
  const sources = curated.sources.map((source) => (checked.has(source.id) && old(source.checked) ? { ...source, checked: today } : source));
  if (sources.some((source, i) => source !== curated.sources[i])) await writeText(`${CURATED}sources.json`, pretty(sources));
  if (fresh.length) await writeText(INBOX, pretty([...fresh, ...inbox]));
}
