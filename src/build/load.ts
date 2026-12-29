import { readJson } from "../lib/json.ts";
import { COUNTRIES, CURATED, PLACES, PSA_COCONUT, PSA_EXPORTS, PSA_PRICES } from "../lib/paths.ts";
import type { Place, PsaDataset } from "../lib/types.ts";
import type { Curated, Trade } from "./build.ts";

export async function loadAll(): Promise<{ places: Place[]; psa: PsaDataset; curated: Curated; trade: Trade }> {
  const file = <T>(name: string) => readJson<T>(`${CURATED}${name}.json`);
  const [places, psa, sources, fund, programs, reports, claims, notes, budgets, facilities, yearly, authority, documents, people, products, exports, prices, countries] = await Promise.all([
    readJson<Place[]>(PLACES), readJson<PsaDataset>(PSA_COCONUT),
    file<Curated["sources"]>("sources"), file<Curated["fund"]>("fund"), file<Curated["programs"]>("programs"),
    file<Curated["reports"]>("reports"), file<Curated["claims"]>("claims"), file<Curated["notes"]>("series-notes"),
    file<Curated["budgets"]>("budgets"), file<Curated["facilities"]>("facilities"), file<Curated["yearly"]>("yearly"),
    file<Curated["authority"]>("authority"),
    file<Curated["documents"]>("documents"),
    file<Curated["people"]>("people"), file<Curated["products"]>("products"),
    readJson<Trade["exports"]>(PSA_EXPORTS), readJson<Trade["prices"]>(PSA_PRICES), readJson<Trade["countries"]>(COUNTRIES),
  ]);
  return { places, psa, curated: { sources, fund, programs, reports, claims, notes, budgets, facilities, yearly, authority, documents, people, products }, trade: { exports, prices, countries } };
}
