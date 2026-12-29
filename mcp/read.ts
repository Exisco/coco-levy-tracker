import { readFile } from "node:fs/promises";
import { collect, json, type Snapshot } from "./data.ts";

/** Reads the files from the public site. */
export function fetchSnapshot(site: string): Promise<Snapshot> {
  const base = site.endsWith("/") ? site : `${site}/`;
  return collect(async (name) => json(await fetch(new URL(name, base), { signal: AbortSignal.timeout(10_000) }), name));
}

/** Reads the files from a folder, such as public/. */
export const readSnapshot = (folder: URL): Promise<Snapshot> => collect(async (name) => JSON.parse(await readFile(new URL(name, folder), "utf8")));
