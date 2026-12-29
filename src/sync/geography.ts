import type { Place } from "../lib/types.ts";

/** "....Sulu c/" -> "sulu", "..REGION IX (ZAMBOANGA PENINSULA) 3/" -> "region ix (zamboanga peninsula)" */
export function normaliseLabel(label: string): string {
  return label.replace(/^\.+/, "").replace(/(\s+[0-9a-z]\/)+\s*$/i, "").replace(/\s+/g, " ").trim().toLowerCase();
}

export interface GeoRow { code: string; label: string; place: Place; parentRegion?: string }

/** Match PSA's indented list of places to our registry. Unknown or missing places stop the sync. */
export function matchPlaces(codes: string[], labels: string[], places: Place[]): GeoRow[] {
  const byLabel = new Map<string, Place>();
  for (const place of places) {
    for (const label of place.psaLabels) {
      if (byLabel.has(label)) throw new Error(`places.json: "${label}" is used twice`);
      byLabel.set(label, place);
    }
  }
  const unknown: string[] = [];
  const rows: GeoRow[] = [];
  let region: string | undefined;
  labels.forEach((label, i) => {
    const place = byLabel.get(normaliseLabel(label));
    if (!place) return void unknown.push(label);
    if (place.kind === "country" || place.kind === "region") {
      region = place.kind === "region" ? place.id : undefined;
      rows.push({ code: codes[i]!, label, place });
    } else {
      rows.push({ code: codes[i]!, label, place, ...(region ? { parentRegion: region } : {}) });
    }
  });
  if (unknown.length) {
    throw new Error(`PSA lists places we do not know: ${unknown.join(", ")}. Add them to data/places.json.`);
  }
  const seen = new Set(rows.map((row) => row.place.id));
  const missing = places.filter((place) => place.psaLabels.length && !seen.has(place.id));
  if (missing.length) throw new Error(`PSA no longer lists: ${missing.map((place) => place.name).join(", ")}`);
  return rows;
}
