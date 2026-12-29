import { MEASURES, type Place, type PsaDataset } from "../lib/types.ts";

export interface Change { place: string; year: string; measure: string; before?: number; after?: number }

export function diff(before: PsaDataset | undefined, after: PsaDataset): Change[] {
  const changes: Change[] = [];
  const old = before?.values ?? {};
  for (const place of new Set([...Object.keys(old), ...Object.keys(after.values)])) {
    const years = new Set([...Object.keys(old[place] ?? {}), ...Object.keys(after.values[place] ?? {})]);
    for (const year of years) {
      for (const measure of MEASURES) {
        const a = old[place]?.[year]?.[measure];
        const b = after.values[place]?.[year]?.[measure];
        if (a !== b) changes.push({ place, year, measure, ...(a === undefined ? {} : { before: a }), ...(b === undefined ? {} : { after: b }) });
      }
    }
  }
  return changes;
}

export function summarise(changes: Change[], places: Place[]): string {
  const name = new Map(places.map((place) => [place.id, place.name]));
  const added = changes.filter((change) => change.before === undefined);
  const removed = changes.filter((change) => change.after === undefined);
  const revised = changes.filter((change) => change.before !== undefined && change.after !== undefined);
  const size = (change: Change) => Math.abs(change.after! - change.before!) / Math.max(change.before!, 1);
  const lines = [
    "## PSA coconut figures changed", "",
    `- New figures: ${added.length}`, `- Revised figures: ${revised.length}`, `- Removed figures: ${removed.length}`, "",
  ];
  if (added.length) lines.push(`New years: ${[...new Set(added.map((change) => change.year))].sort().join(", ")}`, "");
  if (revised.length) {
    lines.push("Largest revisions:", "", "| Place | Year | Measure | Before | After | Change |", "| --- | --- | --- | --- | --- | --- |");
    for (const change of revised.sort((a, b) => size(b) - size(a)).slice(0, 20)) {
      const percent = ((change.after! - change.before!) / Math.max(change.before!, 1)) * 100;
      lines.push(`| ${name.get(change.place) ?? change.place} | ${change.year} | ${change.measure} | ${change.before!.toLocaleString("en")} | ${change.after!.toLocaleString("en")} | ${percent.toFixed(1)}% |`);
    }
    lines.push("");
  }
  lines.push("Check large jumps for a change in how a place is counted. If there is one, add it to `data/curated/series-notes.json`.", "");
  return lines.join("\n");
}
