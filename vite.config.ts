import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Writes the list of API addresses from the same description that the tests check the data against. */
function apiReference(root: string): string {
  const spec = JSON.parse(readFileSync(path("public/v1/openapi.json"), "utf8"));
  const follow = (schema: any): any => (schema.$ref ? follow(spec.components.schemas[schema.$ref.split("/").at(-1)]) : schema);
  const typeName = (schema: any): string => {
    const real = follow(schema);
    if (real.enum) return real.enum.length > 6 ? "text" : real.enum.join(", ");
    if (real.prefixItems) return "list";
    if (real.type === "array") return `list of ${follow(real.items).type === "object" ? "items" : typeName(real.items)}`;
    return ({ object: "group", integer: "number", string: "text", boolean: "true or false" } as Record<string, string>)[real.type] ?? real.type;
  };
  const fields = (schema: any, prefix = "", depth = 0): string => {
    const real = follow(schema);
    if (real.type === "array" && !real.prefixItems) return fields(real.items, prefix, depth);
    if (!real.properties) return prefix || !real.description ? "" : `<p>${escape(real.description)}</p>`;
    return Object.entries<any>(real.properties).map(([name, child]) => {
      const inner = follow(child);
      const always = real.required.includes(name) ? "." : ". Not always there.";
      const isFigure = child.$ref?.endsWith("/Figure");
      return `<tr><th scope="row"><code>${prefix}${name}</code></th><td>${escape(typeName(child))}</td><td>${escape(child.description ?? inner.description ?? "")}${always}</td></tr>`
        + (depth < 2 && !isFigure && (inner.properties || inner.items?.$ref || inner.items?.properties) ? fields(child, `${prefix}${name}.`, depth + 1) : "");
    }).join("");
  };
  const examples: Record<string, string> = { "{id}": "quezon", "{year}": "2020" };
  let group = "";
  return Object.entries<any>(spec.paths).map(([address, { get }]) => {
    const heading = get.tags[0] === group ? "" : `<h3>${escape((group = get.tags[0]))}</h3>`;
    const example = address.replace(/\{\w+\}/, (part) => examples[part]!);
    const data = get.responses[200].content["application/json"].schema.properties.data;
    const rows = fields(data);
    const table = rows.startsWith("<tr>") ? `<div class="scroll"><table><thead><tr><th scope="col">Field</th><th scope="col">Type</th><th scope="col">What it is</th></tr></thead><tbody>${rows}</tbody></table></div>` : rows;
    return `${heading}<details><summary><code>${address}</code><span>${escape(get.summary)}</span></summary><p><a href="${root}${example.slice(1)}">Open ${address === example ? "this file" : "an example"}</a></p>${table}</details>`;
  }).join("\n");
}

/** Lists the agency's own reports as plain links, so the page works without JavaScript. */
function documentList(): string {
  const { data } = JSON.parse(readFileSync(path("public/v1/levy/documents.json"), "utf8"));
  return data.kinds.map((kind: any) => {
    const items = data.documents.filter((item: any) => item.kind === kind.id);
    const years = [...new Set<number>(items.map((item: any) => item.year))];
    const links = (year: number) => items.filter((item: any) => item.year === year).map((item: any) => `<a href="${escape(item.url)}">${escape(item.title)}<span class="hidden">, ${year}</span></a>`).join("");
    return `<section id="${kind.id}"><h2>${escape(kind.name)}</h2><p>${escape(kind.about)}</p><dl class="files">${years.map((year) => `<div><dt>${year}</dt><dd>${links(year)}</dd></div>`).join("")}</dl></section>`;
  }).join("\n");
}

/** Puts the shared header and footer into each page as plain HTML. */
const sharedParts: Plugin = {
  name: "shared-parts",
  transformIndexHtml: {
    order: "pre",
    handler(html) {
      const root = /data-root="([^"]*)"/.exec(html)![1]!;
      const page = /data-page="([^"]*)"/.exec(html)![1]!;
      const part = (name: string) => readFileSync(path(`web/partials/${name}.html`), "utf8").replaceAll("{{root}}", root)
        .replace(` data-page="${page}"`, ' aria-current="page"').replace(/ data-page="[^"]*"/g, "");
      return html.replace("<!--header-->", () => part("header")).replace("<!--footer-->", () => part("footer"))
        .replace("<!--documents-->", () => documentList()).replace("<!--api-reference-->", () => apiReference(root));
    },
  },
};

export default defineConfig({
  root: path("web"),
  base: "./", // works at the top of a domain and in a subfolder such as GitHub Pages
  publicDir: path("public"),
  plugins: [react(), sharedParts],
  build: {
    outDir: path("dist"),
    emptyOutDir: true,
    rollupOptions: { input: { home: path("web/index.html"), industry: path("web/industry/index.html"), documents: path("web/documents/index.html"), explore: path("web/explore/index.html"), api: path("web/api/index.html"), missing: path("web/404.html") } },
  },
});
