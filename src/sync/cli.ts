import { parseArgs } from "node:util";
import { pretty, readJson, readJsonIfExists, writeText } from "../lib/json.ts";
import { PLACES, PSA_COCONUT } from "../lib/paths.ts";
import type { Place, PsaDataset } from "../lib/types.ts";
import { diff, summarise } from "./diff.ts";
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

const tables = await sourceTables(client);
const unchanged = current && !current.starter && tables.every((table) => current.tables.some((old) => old.id === table.id && old.updated === table.updated));
if (unchanged && !args.force) {
  console.log("PSA has not updated these tables since the last sync.");
} else {
  const next = await fetchDataset(client, places, tables);
  const changes = diff(current, next);
  const removed = changes.filter((change) => change.after === undefined);
  if (removed.length && !args["allow-removals"]) {
    throw new Error(`${removed.length} figures have disappeared from PSA, such as ${JSON.stringify(removed[0])}. Check, then use --allow-removals.`);
  }
  console.log(`${changes.length} figures changed.`);
  if (args.summary) await writeText(args.summary, summarise(changes, places));
  if (!args["dry-run"]) await writeText(PSA_COCONUT, pretty(next));
}
