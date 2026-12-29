import { build } from "esbuild";
import { zipSync } from "fflate";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { path } from "../src/lib/paths.ts";
import { readSnapshot } from "./read.ts";

const manifest = await readFile(path("mcp/manifest.json"));
const { version } = JSON.parse(manifest.toString()) as { version: string };
const out = path("dist/downloads/");
const program = `${out}coco-levy-mcp.mjs`;
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

// One file, with the figures inside, so it needs no install and works offline.
await build({
  entryPoints: [path("mcp/main.ts")], outfile: program, bundle: true, platform: "node", format: "esm", target: "node20", minify: true, legalComments: "none",
  banner: { js: "#!/usr/bin/env node\nimport{createRequire as __r}from'node:module';const require=__r(import.meta.url);" },
  define: { BUNDLED_DATA: JSON.stringify(await readSnapshot(new URL("../public/", import.meta.url))), BUNDLED_VERSION: JSON.stringify(version) },
});

// The same program as a one-click extension for the Claude desktop app. An .mcpb file is a zip.
const files = { "manifest.json": manifest, "icon.png": await readFile(path("mcp/icon.png")), "server/index.mjs": await readFile(program) };
await writeFile(`${out}coco-levy-tracker.mcpb`, zipSync(files, { level: 9, mtime: new Date("2000-01-01T00:00:00") }));
console.log("Built dist/downloads/coco-levy-mcp.mjs and dist/downloads/coco-levy-tracker.mcpb.");
