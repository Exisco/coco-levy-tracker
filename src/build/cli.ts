import { rm } from "node:fs/promises";
import { writeText } from "../lib/json.ts";
import { PUBLIC } from "../lib/paths.ts";
import { buildApi } from "./build.ts";
import { loadAll } from "./load.ts";

const { places, psa, curated, trade } = await loadAll();
const files = buildApi(places, psa, curated, trade);
await rm(`${PUBLIC}v1`, { recursive: true, force: true });
await Promise.all([...files].map(([name, value]) => writeText(PUBLIC + name, JSON.stringify(value) + "\n")));
console.log(`Wrote ${files.size} files to public/v1.`);
