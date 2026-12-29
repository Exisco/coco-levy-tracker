import { readJson } from "../lib/json.ts";
import { CURATED, PLACES, PSA_COCONUT } from "../lib/paths.ts";
import type { Place, PsaDataset } from "../lib/types.ts";
import type { Curated } from "./build.ts";

export async function loadAll(): Promise<{ places: Place[]; psa: PsaDataset; curated: Curated }> {
  const file = <T>(name: string) => readJson<T>(`${CURATED}${name}.json`);
  const [places, psa, sources, fund, programs, reports, claims, notes, budgets, facilities, yearly] = await Promise.all([
    readJson<Place[]>(PLACES), readJson<PsaDataset>(PSA_COCONUT),
    file<Curated["sources"]>("sources"), file<Curated["fund"]>("fund"), file<Curated["programs"]>("programs"),
    file<Curated["reports"]>("reports"), file<Curated["claims"]>("claims"), file<Curated["notes"]>("series-notes"),
    file<Curated["budgets"]>("budgets"), file<Curated["facilities"]>("facilities"), file<Curated["yearly"]>("yearly"),
  ]);
  return { places, psa, curated: { sources, fund, programs, reports, claims, notes, budgets, facilities, yearly } };
}
