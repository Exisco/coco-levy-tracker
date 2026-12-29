import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
export const path = (relative: string): string => fileURLToPath(new URL(relative, root));

export const PLACES = path("data/places.json");
export const PSA_COCONUT = path("data/psa/coconut.json");
export const PSA_EXPORTS = path("data/psa/exports.json");
export const PSA_PRICES = path("data/psa/prices.json");
export const COUNTRIES = path("data/countries.json");
export const CURATED = path("data/curated/");
export const PUBLIC = path("public/");
export const INBOX = path("data/inbox.json");
