import { parseArgs } from "node:util";
import { loadAll } from "../build/load.ts";
import { checkData } from "../lib/check.ts";
import { pretty, readJsonIfExists, writeText } from "../lib/json.ts";
import { CURATED, INBOX } from "../lib/paths.ts";
import { apply, type InboxItem, newHeadlines, report, type Result } from "./capture.ts";
import { type Page, PageReader } from "./fetch.ts";
import { NEWS_PAGES, RULES } from "./rules.ts";

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false }, // report, write nothing
    summary: { type: "string" }, // write the report to this file
  },
});

const RECHECK_DAYS = 30; // how old a "checked" date may get before we refresh it
const FILES = { fund: "fund", programs: "programs", claims: "claims", budgets: "budgets", facilities: "facilities", yearly: "yearly", sources: "sources" } as const;

const all = await loadAll();
const data = structuredClone(all.curated);
const urls = new Map(data.sources.map((source) => [source.id, source.url]));
const today = new Date().toISOString().slice(0, 10);
const reader = new PageReader();
const why = (error: unknown) => (error instanceof Error ? error.message : String(error));

const results: Result[] = [];
for (const source of new Set(RULES.map((rule) => rule.source))) {
  const rules = RULES.filter((rule) => rule.source === source);
  let page: Page;
  try {
    page = await reader.read(urls.get(source)!);
  } catch (error) {
    results.push(...rules.map((rule): Result => ({ rule: rule.name, source, outcome: "unreachable", before: rule.get(data)!, detail: why(error) })));
    continue;
  }
  const found = rules.map((rule) => apply(rule, page, data));
  results.push(...found);
  const record = data.sources.find((item) => item.id === source)!;
  const age = (Date.parse(today) - Date.parse(record.checked)) / 86_400_000;
  if (found.every((item) => item.outcome === "same" || item.outcome === "changed") && age >= RECHECK_DAYS) record.checked = today;
}

const inbox = (await readJsonIfExists<InboxItem[]>(INBOX)) ?? [];
const known = new Set([...inbox.map((item) => item.url), ...urls.values()]);
const fresh: InboxItem[] = [];
for (const news of NEWS_PAGES) {
  try {
    fresh.push(...newHeadlines(await reader.read(news.url), news, known, today));
  } catch (error) {
    console.warn(`Warning: ${news.from} news page: ${why(error)}`);
  }
}

const text = report(results, fresh, urls);
console.log(text);
if (args.summary) await writeText(args.summary, text);

const { errors } = checkData({ ...all, curated: data });
if (errors.length) throw new Error(`The new figures do not pass our checks, so nothing was saved:\n${errors.join("\n")}`);
if (!args["dry-run"]) {
  for (const [key, file] of Object.entries(FILES)) {
    if (JSON.stringify(data[key as keyof typeof FILES]) !== JSON.stringify(all.curated[key as keyof typeof FILES])) await writeText(`${CURATED}${file}.json`, pretty(data[key as keyof typeof FILES]));
  }
  if (fresh.length) await writeText(INBOX, pretty([...fresh, ...inbox]));
}
if (results.every((item) => item.outcome === "unreachable")) throw new Error("No source could be read.");
