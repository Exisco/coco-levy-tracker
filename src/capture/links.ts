import { readFile } from "node:fs/promises";
import { path } from "../lib/paths.ts";
import type { PageReader } from "./fetch.ts";

const PAGES = ["web/index.html", "web/partials/header.html", "web/partials/footer.html", "web/api/index.html"];

/** Every outside link written into our own pages. */
export async function writtenLinks(): Promise<string[]> {
  const found = new Set<string>();
  for (const page of PAGES) for (const [, url] of (await readFile(path(page), "utf8")).matchAll(/href="(https?:\/\/[^"]+)"/g)) found.add(url!.replaceAll("&amp;", "&"));
  return [...found];
}

export type LinkState = "broken" | "refuses-scripts";
export interface LinkProblem { url: string; state: LinkState; detail: string }

/** Sites often refuse scripts but open for people, so those are kept apart from links that are really broken. */
export const judge = (detail: string): LinkState => (/HTTP (?:401|403|405|406|429)|robots\.txt/.test(detail) ? "refuses-scripts" : "broken");

export async function checkLinks(urls: string[], reader: PageReader): Promise<LinkProblem[]> {
  const problems: LinkProblem[] = [];
  for (const url of urls) {
    try {
      await reader.read(url);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      problems.push({ url, state: judge(detail), detail });
    }
  }
  return problems;
}
