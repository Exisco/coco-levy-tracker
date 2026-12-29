import { Ajv2020 } from "ajv/dist/2020.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApi } from "../src/build/build.ts";
import { loadAll } from "../src/build/load.ts";
import { ENDPOINTS } from "../src/build/openapi.ts";

const all = await loadAll();
const files = buildApi(all.places, all.psa, all.curated, all.trade);
const spec = files.get("v1/openapi.json") as any;
const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
ajv.addSchema(spec, "api");
const own = new Set(["v1/index.json", "v1/openapi.json"]);
const endpointFor = (file: string) => ENDPOINTS.find(({ path }) => path === `/${file}`) ?? ENDPOINTS.find(({ path }) => new RegExp(`^${path.replace(/\{\w+\}/, "[\\w-]+").replaceAll(".", "\\.")}$`).test(`/${file}`));

test("every file matches its description", () => {
  const validators = new Map(ENDPOINTS.map(({ path }) => [path, ajv.compile({ $ref: `api#/paths/${path.replaceAll("/", "~1").replace("{", "%7B").replace("}", "%7D")}/get/responses/200/content/application~1json/schema` })]));
  for (const [name, contents] of files) {
    if (own.has(name)) continue;
    const endpoint = endpointFor(name);
    assert.ok(endpoint, `${name} is not described`);
    const validate = validators.get(endpoint.path)!;
    assert.ok(validate(contents), `${name}: ${JSON.stringify(validate.errors?.slice(0, 3))}`);
  }
});

test("every described address and example exists", () => {
  for (const { path, example } of ENDPOINTS) {
    assert.ok(files.has(example.slice(1)), example);
    assert.equal(endpointFor(example.slice(1))!.path, path);
  }
});

test("every source id used in the data can be looked up", () => {
  const known = new Set(all.curated.sources.map((source) => source.id));
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) { if (["source", "shareSource", "requiredBy"].includes(key) && typeof child === "string") assert.ok(known.has(child), child); walk(child); }
  };
  for (const [name, contents] of files) if (!own.has(name)) walk(contents);
});
