import { loadAll } from "./build/load.ts";
import { checkData } from "./lib/check.ts";

const { errors, warnings } = checkData(await loadAll());
for (const warning of warnings) console.warn(`Warning: ${warning}`);
for (const error of errors) console.error(`Error: ${error}`);
if (errors.length) process.exit(1);
console.log("Data is valid.");
