import { parseArgs } from "node:util";
import { pretty, readJson, readJsonIfExists, writeText } from "../lib/json.ts";
import { PLACES, PSA_COCONUT, PSA_EXPORTS, PSA_PRICES } from "../lib/paths.ts";
import type { ExportsDataset, FarmPrices, Place, PsaDataset, PsaTable } from "../lib/types.ts";
import { diff, summarise } from "./diff.ts";
import { exportTables, fetchExports, fetchPrices, priceTables, PSA_ROOT } from "./exports.ts";
import { fetchDataset, PSA_BASE_URL, sourceTables } from "./psa.ts";
import { PxWebClient } from "./pxweb.ts";

const { values: args } = parseArgs({
  options: {
    force: { type: "boolean", default: false }, // sync even if PSA says nothing changed
    "dry-run": { type: "boolean", default: false }, // report, write nothing
    "allow-removals": { type: "boolean", default: false },
    summary: { type: "string" }, // write the change summary to this file
  },
});

const places = await readJson<Place[]>(PLACES);
const current = await readJsonIfExists<PsaDataset>(PSA_COCONUT);
const client = new PxWebClient({ baseUrl: PSA_BASE_URL });

const summary: string[] = [];
const tables = await sourceTables(client);
const unchanged = current && !current.starter && same(current.tables, tables);
if (unchanged && !args.force) {
  console.log("Coconut harvest: PSA has not updated these tables since the last sync.");
} else {
  const next = await fetchDataset(client, places, tables);
  const changes = diff(current, next);
  const removed = changes.filter((change) => change.after === undefined);
  if (removed.length && !args["allow-removals"]) {
    throw new Error(`${removed.length} figures have disappeared from PSA, such as ${JSON.stringify(removed[0])}. Check, then use --allow-removals.`);
  }
  console.log(`Coconut harvest: ${changes.length} figures changed.`);
  if (changes.length) summary.push(summarise(changes, places));
  if (!args["dry-run"]) await writeText(PSA_COCONUT, pretty(next));
}

// Other PSA folders. PSA counts calls per visitor, so this client leaves room for the one above.
const root = new PxWebClient({ baseUrl: PSA_ROOT, callsPerWindow: 9 });
await update<ExportsDataset>("Exports", PSA_EXPORTS, await exportTables(root), (found) => fetchExports(root, found), ({ rows }) => new Set(rows.map(([product, year]) => `${product} ${year}`)));
await update<FarmPrices>("Farm prices", PSA_PRICES, await priceTables(root), (found) => fetchPrices(root, found), ({ values }) => new Set(Object.entries(values).flatMap(([product, { monthly }]) => Object.keys(monthly).map((month) => `${product} ${month}`))));
if (args.summary) await writeText(args.summary, summary.join("\n\n") || "No figures changed.\n");

function same(old: PsaTable[], now: PsaTable[]): boolean {
  return now.every((table) => old.some((item) => item.id === table.id && item.updated === table.updated));
}

async function update<T extends { tables: PsaTable[] }>(name: string, file: string, found: PsaTable[], fetchAll: (tables: PsaTable[]) => Promise<T>, periods: (data: T) => Set<string>): Promise<void> {
  const old = await readJsonIfExists<T>(file);
  if (old && same(old.tables, found) && !args.force) return console.log(`${name}: PSA has not updated these tables since the last sync.`);
  const next = await fetchAll(found);
  const now = periods(next);
  const before = old ? periods(old) : new Set<string>();
  const lost = [...before].filter((item) => !now.has(item));
  if (lost.length && !args["allow-removals"]) throw new Error(`${name}: ${lost.length} periods have disappeared from PSA, such as ${lost[0]}. Check, then use --allow-removals.`);
  const added = [...now].filter((item) => !before.has(item));
  console.log(`${name}: updated, with ${added.length} new periods.`);
  summary.push(`## ${name} updated\n\nNew: ${added.length > 12 ? `${added.length} periods` : added.join(", ") || "none, only revised figures"}\n`);
  if (!args["dry-run"]) await writeText(file, compactRows(next));
}

/** One row on each line, so changes are easy to read on GitHub. */
function compactRows(data: unknown): string {
  return pretty(data).replace(/\[\s+("[^"]*"|[\d.]+|null)((?:,\s+(?:"[^"]*"|[\d.]+|null))+)\s+\]/g, (text) => text.replace(/\s+/g, " ").replace("[ ", "[").replace(" ]", "]"));
}
