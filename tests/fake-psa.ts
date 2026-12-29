import { readFile } from "node:fs/promises";
import { PxWebClient } from "../src/sync/pxweb.ts";

interface Fixture { updated: Record<string, string>; labels: string[]; harvest: string[]; trees: string[]; area: string[] }
type Cell = (table: string, geo: number, year: string) => string | undefined;

export const fixture: Fixture = JSON.parse(await readFile(new URL("./fixtures/psa-2025.json", import.meta.url), "utf8"));
const column: Record<string, "harvest" | "trees" | "area"> = { "0072E4EVCP1.px": "harvest", "0122E4EBTM1.px": "trees", "0092E4EAHM1.px": "area" };

/** Behaves like the real service: same limits, same label differences between tables, same broken json-stat2. */
export function fakePsa(options: { years?: string[]; cell?: Cell; labels?: string[]; failFirst?: number } = {}) {
  const years = options.years ?? ["2024", "2025", "2026"];
  const labels = options.labels ?? fixture.labels;
  const calls: { url: string; values: number }[] = [];
  let failures = options.failFirst ?? 0;
  const text = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const table = url.split("/").at(-1)!;
    if (failures-- > 0) return text("busy", 429);
    if (!table) return text(Object.entries(fixture.updated).map(([id, updated]) => ({ id, type: "t", text: id, updated })));
    const crops = table === "0072E4EVCP1.px" ? ["Cacao", "Coconut (w/ husk)", "Coconut Mature"] : ["Cacao", "Coconut"];
    const geo = labels.map((label) => (table === "0122E4EBTM1.px" ? label.replace("NEGROS ISLAND REGION", "Negros Island Region") : label));
    const variables = [["Crop", crops], ["Geolocation", geo], ["Year", years], ["Period", ["Quarter1", "Annual"]]] as const;
    if (!init?.body) return text({ title: table, variables: variables.map(([code, valueTexts]) => ({ code, text: code, values: valueTexts.map((_, i) => String(i)), valueTexts })) });

    const body = JSON.parse(String(init.body)) as { query: { code: string; selection: { values: string[] } }[]; response: { format: string } };
    const chosen = Object.fromEntries(body.query.map((part) => [part.code, part.selection.values]));
    const size = body.query.reduce((n, part) => n * part.selection.values.length, 1);
    calls.push({ url, values: size });
    if (body.response.format !== "json") return text({ value: [1.0] });
    if (size > 1000) return text("too many", 403);
    const data = chosen.Geolocation!.flatMap((g) => chosen.Year!.map((y) => ({
      key: [chosen.Crop![0]!, g, y, chosen.Period![0]!],
      values: [options.cell?.(table, Number(g), years[Number(y)]!) ?? (years[Number(y)] === "2025" ? fixture[column[table]!][Number(g)]! : "..")],
    })));
    return text({
      columns: ["Crop", "Geolocation", "Year", "Period"].map((code) => ({ code, text: code, type: "d" })),
      comments: [{ variable: "Geolocation", value: "72", comment: "c/ - Still part of BARMM prior to 2026.\r\n" }],
      data,
    });
  };
  const client = new PxWebClient({ baseUrl: "https://psa.test/", fetch: handler as typeof fetch, sleep: async () => {} });
  return { client, calls };
}
