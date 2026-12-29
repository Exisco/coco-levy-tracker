import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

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
      return html.replace("<!--header-->", () => part("header")).replace("<!--footer-->", () => part("footer"));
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
    rollupOptions: { input: { home: path("web/index.html"), explore: path("web/explore/index.html") } },
  },
});
