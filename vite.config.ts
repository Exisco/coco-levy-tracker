import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig({
  root: path("web"),
  base: "./", // works at the top of a domain and in a subfolder such as GitHub Pages
  publicDir: path("public"),
  plugins: [react()],
  build: {
    outDir: path("dist"),
    emptyOutDir: true,
    rollupOptions: { input: { home: path("web/index.html"), explore: path("web/explore/index.html") } },
  },
});
