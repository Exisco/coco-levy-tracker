import assert from "node:assert/strict";
import { test } from "node:test";
import { loadAll } from "../src/build/load.ts";
import { confirm } from "../src/capture/check.ts";
import { fromHeadlines, fromNewsletter, newsletters, onlyNew, placesIn } from "../src/capture/discover.ts";
import { PageReader, parseRobots, Unreachable } from "../src/capture/fetch.ts";
import { listFigures, written } from "../src/capture/figures.ts";
import { judge } from "../src/capture/links.ts";
import { htmlToText, links, toNumber } from "../src/capture/text.ts";

const { places, curated } = await loadAll();
const figure = (value: number, near: string[] = [], unit = "number") => ({ name: "test", value, unit, source: "s", near });
const matches = (value: number, text: string, unit = "number") => written(value, unit).test(text);

test("numbers are recognised however they are written", () => {
  for (const text of ["Php84.68 billion", "P84.68-B", "₱84,680,000,000.00"]) assert.ok(matches(84.68e9, text), text);
  for (const text of ["P5.17-million", "Php5.17M", "5,170,000"]) assert.ok(matches(5.17e6, text), text);
  assert.ok(matches(40.84e6, "P43.65 million in Bicol, P40.84 in BARMM"));
  assert.ok(matches(2_524_267, "2,524, 267 farmers"));
  assert.ok(matches(28, "28 percent", "percent"));
});

test("a different number is never taken for ours", () => {
  for (const [value, text] of [[84.68e9, "Php84-B"], [5e9, "P15 billion"], [5e9, "P5 million"], [5e6, "P5.17 million"], [38_000, "138,000"], [38_000, "38,000,000"]] as const) assert.ok(!matches(value, text), `${value} matched ${text}`);
  assert.ok(!matches(8, "28%", "percent"));
});

test("a figure must stand near its own words", () => {
  const page = `Caraga gets P29.74 million. ${"filler ".repeat(200)} Bohol gets P5 million.`;
  assert.equal(confirm(figure(29.74e6, ["Caraga"]), page).outcome, "confirmed");
  assert.equal(confirm(figure(29.74e6, ["Bohol"]), page).outcome, "missing");
  assert.equal(confirm(figure(0), page).outcome, "by-hand");
});

test("every hand-kept figure is checked", () => {
  let count = 0;
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== "object") return;
    if ("value" in value && "source" in value) count++;
    if ("sharePercent" in value) count++;
    Object.values(value).forEach(walk);
  };
  const { sources: _, notes: __, reports: ___, ...figures } = curated;
  walk(figures);
  const listed = listFigures(curated);
  assert.equal(listed.length, count);
  const ids = new Set(curated.sources.map((source) => source.id));
  assert.ok(listed.every((item) => ids.has(item.source)));
});

test("new facilities are found, and rice mills are not", () => {
  const issue = { url: "https://x.ph/n.pdf", title: "Issue" };
  const text = `PHilMech turned over a coconut oil processing facility in Corella, Bohol, worth Php30 million. ${"filler ".repeat(80)} A rice processing center for coconut growers cost Php69.49 Million.`;
  const found = fromNewsletter(text, issue, places, "2026-12-29");
  assert.deepEqual(found.map((item) => [item.costPhp, item.places]), [[30e6, ["bohol"]]]);
  assert.deepEqual(onlyNew(found, found, { urls: new Set(), costs: new Set() }), []);
  assert.deepEqual(onlyNew(found, [], { urls: new Set(), costs: new Set([30e6]) }), []);
});

test("headlines need coconut and money or a building", () => {
  const html = `<a href="/1">PHilMech inaugurates Php38M coconut facility in Marinduque</a><a href="/2">Coconut festival opens in the city</a><a href="/3">Rice facility opens in Nueva Ecija</a>`;
  const found = fromHeadlines({ html, text: "" }, { from: "PhilMech", url: "https://x.ph/news" }, places, "2026-12-29");
  assert.deepEqual(found.map((item) => [item.url, item.costPhp, item.places]), [["https://x.ph/1", 38e6, ["marinduque"]]]);
});

test("the longest place name wins", () => {
  assert.deepEqual(placesIn("Opened in Davao del Sur", places), ["davao-del-sur"]);
  assert.deepEqual(placesIn("Samarkand", places), []);
});

test("newsletters are looked for up to the current quarter", () => {
  assert.equal(newsletters("2026-03-31").at(-1)!.title, "PhilMech newsletter, 1st quarter 2026");
  assert.equal(newsletters("2026-04-01").at(-1)!.title, "PhilMech newsletter, 2nd quarter 2026");
});

test("page text is what a reader sees", () => {
  assert.equal(htmlToText("<style>x{}</style><p>P<b>5</b>&nbsp;million &amp; more</p><script>9</script><p>Next</p>"), "P5 million & more Next");
  assert.deepEqual(links(`<a class="a" href='b?x=1&amp;y=2'><i>Read</i> this</a>`, "https://x.ph/a/"), [{ url: "https://x.ph/a/b?x=1&y=2", text: "Read this" }]);
  assert.equal(toNumber("6.68", "Billion"), 6_680_000_000);
});

test("robots.txt is followed", async () => {
  assert.deepEqual(parseRobots("User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private/\nDisallow: /*.zip$\nAllow: /"), ["/private/"]);
  const asked: string[] = [];
  const reader = new PageReader({ gapMs: 0, fetch: async (url) => { asked.push(String(url)); return new Response(String(url).endsWith("robots.txt") ? "User-agent: *\nDisallow: /private" : "ok"); } });
  await assert.rejects(reader.read("https://x.ph/private/a"), Unreachable);
  assert.equal((await reader.read("https://x.ph/open")).text, "ok");
  assert.deepEqual(asked, ["https://x.ph/robots.txt", "https://x.ph/open"]);
});

test("a site that says no is asked once, and a busy one is asked again", async () => {
  let calls = 0;
  const reader = (status: () => number) => new PageReader({ gapMs: 0, fetch: async (url) => (String(url).endsWith("robots.txt") ? new Response("", { status: 404 }) : (calls++, new Response("hello", { status: status() }))) });
  await assert.rejects(reader(() => 403).read("https://x.ph/a"), /HTTP 403/);
  assert.equal(calls, 1);
  calls = 0;
  assert.equal((await reader(() => (calls < 3 ? 503 : 200)).read("https://x.ph/a")).text, "hello");
});

test("refusing scripts is not the same as a broken link", () => {
  assert.equal(judge("HTTP 403"), "refuses-scripts");
  assert.equal(judge("HTTP 404"), "broken");
  assert.equal(judge("certificate has expired"), "broken");
});

test("a site that is down is not tried again for its other pages", async () => {
  let calls = 0;
  const reader = new PageReader({ gapMs: 0, fetch: async () => { calls++; throw new TypeError("fetch failed"); } });
  await assert.rejects(reader.read("https://x.ph/a"), Unreachable);
  await assert.rejects(reader.read("https://x.ph/b"), Unreachable);
  assert.equal(calls, 3);
});
