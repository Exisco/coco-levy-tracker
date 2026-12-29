import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { type Data, type Snapshot, toData } from "./data.ts";
import { fetchSnapshot, readSnapshot } from "./read.ts";
import { createServer } from "./server.ts";

// The bundler fills these in. Running from the repo reads public/ instead.
declare const BUNDLED_DATA: Snapshot | undefined;
declare const BUNDLED_VERSION: string | undefined;
const own = async (): Promise<Snapshot> => (typeof BUNDLED_DATA === "undefined" ? readSnapshot(new URL("../public/", import.meta.url)) : BUNDLED_DATA);
const version = typeof BUNDLED_VERSION === "undefined" ? "0.0.0-dev" : BUNDLED_VERSION;

const HOUR = 3_600_000;
const site = process.env.COCO_LEVY_SITE; // the public site, for figures newer than the ones packed in here
let kept: { data: Promise<Data>; until: number } | undefined;

async function read(): Promise<Data> {
  if (site) {
    try {
      return toData(await fetchSnapshot(site));
    } catch (error) {
      console.error(`Could not read ${site}, so using the figures packed with this program. ${error instanceof Error ? error.message : error}`);
    }
  }
  return toData(await own());
}

function load(): Promise<Data> {
  if (!kept || Date.now() > kept.until) kept = { data: read(), until: Date.now() + HOUR };
  return kept.data;
}

serveStdio(() => createServer(version, load)); // stdout belongs to the protocol, so only ever log to stderr
