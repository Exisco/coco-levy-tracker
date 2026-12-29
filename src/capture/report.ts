import type { Outcome, Result } from "./check.ts";
import type { InboxItem } from "./discover.ts";
import type { LinkProblem } from "./links.ts";

const LABEL: [Outcome, string][] = [["missing", "Look at these: our figure is not where we expected"], ["unreadable", "Page could not be read"], ["by-hand", "Needs a person"], ["confirmed", "Confirmed"]];
const cell = (text: string) => text.replaceAll("|", "/").replace(/([@#])/g, "$1\u200b");

export function report(results: Result[], fresh: InboxItem[], urls: Map<string, string>, problems: string[], links: LinkProblem[]): string {
  const count = (outcome: Outcome) => results.filter((result) => result.outcome === outcome).length;
  const lines = ["## Levy figures checked against their sources", "", `${count("confirmed")} of ${results.length} confirmed, ${count("missing")} to look at, ${count("unreadable")} on pages that could not be read.`, ""];
  const list = (title: string, state: LinkProblem["state"]) => {
    const group = links.filter((link) => link.state === state);
    if (group.length) lines.push(`### ${title} (${group.length})`, "", ...group.map((link) => `- ${link.url}: ${link.detail}`), "");
  };
  list("Links that do not open", "broken");
  if (fresh.length) lines.push(`### New, waiting in data/inbox.json (${fresh.length})`, "", ...fresh.map((item) => `- [${cell(item.title)}](${item.url}), ${item.from}${item.places ? `. Places named: ${item.places.join(", ")}` : ""}${item.words ? `. "${cell(item.words)}"` : ""}`), "");
  for (const [outcome, label] of LABEL) {
    const group = results.filter((result) => result.outcome === outcome);
    if (!group.length) continue;
    lines.push(`### ${label} (${group.length})`, "", "| Figure | Our value | Source | Details |", "| --- | --- | --- | --- |");
    for (const item of group) lines.push(`| ${cell(item.figure)} | ${item.value.toLocaleString("en")} | [${item.source}](${urls.get(item.source)}) | ${cell(item.detail)} |`);
    lines.push("");
  }
  list("Links that refuse scripts, so open them yourself now and then", "refuses-scripts");
  if (problems.length) lines.push("### News pages that could not be read", "", ...problems.map((problem) => `- ${problem}`), "");
  return lines.join("\n");
}
