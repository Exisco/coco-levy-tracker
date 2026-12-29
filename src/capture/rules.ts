import type { Curated } from "../build/build.ts";

export interface Figure { value: number; source: string }
export interface Rule {
  /** Name shown in reports. */
  name: string;
  source: string;
  /** Must capture the digits as (?<n>…), and the word million or billion as (?<u>…) if there is one. */
  find: RegExp;
  /** Reads the figure from our data. */
  get: (data: Curated) => number | undefined;
  /** Writes it back. */
  set: (data: Curated, value: number) => void;
  /** Text to show when nothing matches, to help fix the pattern. */
  near: RegExp;
}

const PESO = String.raw`(?:php|phP|₱|p)\s?`;
const AMOUNT = String.raw`${PESO}(?<n>\d[\d,]*(?:\.\d+)?)[\s-]?(?<u>billion|million|b|m)\b`;
const re = (pattern: string) => new RegExp(pattern, "i");

/** A rule for a { value, source } record. */
function figure(name: string, find: RegExp, near: RegExp, pick: (data: any) => Figure | undefined, source: string): Rule {
  return { name, source, find, near, get: (data) => pick(data)?.value, set: (data, value) => { pick(data)!.value = value; } };
}

const REGIONS: Record<string, string> = {
  CALABARZON: "CALABARZON", "Northern Mindanao": "Northern Mindanao", "Zamboanga Peninsula": "Zamboanga Peninsula", "Davao Region": "Davao", "Eastern Visayas": "Eastern Visayas",
  "Bicol Region": "Bicol", "Bangsamoro (BARMM)": "(?:BARMM|Bangsamoro)", SOCCSKSARGEN: "SOCC?SKSARGEN|SOCCKSARGEN", Caraga: "Caraga", "Western Visayas": "Western Visayas", MIMAROPA: "MIMAROPA", "Central Visayas": "Central Visayas",
  "Ilocos Region, Cagayan Valley and Central Luzon together": "Ilocos",
};
const program = (id: string) => (data: any) => data.programs.find((item: any) => item.id === id);
const use = (id: string, agency: string) => (data: any) => program(id)(data).use.find((item: any) => item.agency === agency);
const facility = (id: string) => (data: any) => data.facilities.find((item: any) => item.id === id).cost;
const claim = (question: string, source: string) => (data: any) => data.claims.find((item: any) => item.id === question).claims.find((item: any) => item.source === source);

export const RULES: Rule[] = [
  figure("Fund: total", re(`${AMOUNT}[^.]{0,160}?(?:total|coco(?:nut)? levy)|total[^.]{0,120}?${AMOUNT.replace("<n>", "<n2>").replace("<u>", "<u2>")}`), /84\.\d+/, (d) => d.fund.balance.total, "irdf-hearing"),
  figure("Fund: cash", re(`${AMOUNT}[^.]{0,40}?cash`), /cash/i, (d) => d.fund.balance.cash, "irdf-hearing"),
  figure("Fund: other assets", re(`${AMOUNT}[^.]{0,40}?non-?cash`), /non-?cash/i, (d) => d.fund.balance.otherAssets, "irdf-hearing"),
  figure("PhilMech: percent used", /(?<n>\d+(?:\.\d+)?)\s?(?:%|percent)[^.]{0,120}?(?:2\.05|philmech)|philmech.{0,160}?(?<n2>\d+(?:\.\d+)?)\s?(?:%|percent)/i, /philmech/i, use("processing", "PhilMech"), "irdf-hearing"),
  figure("PCAARRD: percent used", /pcaarrd.{0,200}?(?<n>\d+(?:\.\d+)?)\s?(?:%|percent)/i, /pcaarrd/i, use("hybrid-seed", "DOST-PCAARRD"), "irdf-hearing"),
  ...Object.entries(REGIONS).map(([name, words]) =>
    figure(`Regional budget: ${name}`, re(`(?:${words}).{0,110}?${AMOUNT}`), re(words), (d) => d.budgets[0].areas.find((area: any) => area.name === name).amount, "pna-processing")),
  figure("Regional budget: total", re(`${PESO}(?<n>500)[\\s-]?(?<u>million)`), /500/, (d) => d.budgets[0].total, "pna-processing"),
  figure("Audit: spent", re(`${AMOUNT}[^.]{0,40}?(?:or )?2\\.93`), /2\.93/, (d) => d.budgets[0].result.spent, "malaya-coa"),
  figure("Audit: facilities planned", /(?:out )?of (?:the )?(?<n>\d+) planned/i, /planned/i, (d) => d.budgets[0].result.facilitiesPlanned, "malaya-coa"),
  figure("Facility: Placer", re(AMOUNT), /surigao/i, facility("placer"), "malaya-surigao"),
  figure("Facility: Marinduque", re(AMOUNT), /marinduque/i, facility("marinduque"), "philmech-marinduque"),
  figure("Facility: Mabini, Bohol", re(`${PESO}(?<n>32(?:\\.\\d+)?)\\s?(?<u>million|m)\\b`), /mabini/i, facility("mabini-bohol"), "philmech-newsletter-2026q1"),
  figure("Facility: Hamtic", re(`${PESO}(?<n>47(?:\\.\\d+)?)\\s?(?<u>million|m)\\b`), /hamtic/i, facility("hamtic"), "philmech-newsletter-2026q1"),
  figure("Facility: Malabang", re(`${PESO}(?<n>50(?:\\.\\d+)?)\\s?(?<u>million|m)\\b`), /malabang/i, facility("malabang"), "philmech-newsletter-2026q1"),
  figure("2024: set aside for programs", /amount of[^.]{0,40}\(\s?P\s?(?<n>[\d,]+)\s?\),? sourced from the Coco/i, /coco levy fund/i, (d) => d.yearly.years.find((y: any) => y.year === 2024).forPrograms, "dbm-gaa-2024"),
  figure("2025: set aside for programs", re(`2025[^.]{0,200}?${AMOUNT}|${AMOUNT.replace("<n>", "<n2>").replace("<u>", "<u2>")}[^.]{0,120}?2025`), /disbursement (?:rate|allocation)/i, (d) => d.yearly.years.find((y: any) => y.year === 2025).forPrograms, "pca-board-2024"),
  figure("Released by May 2024", re(`${AMOUNT} of the total`), /released/i, (d) => d.yearly.soFar.released, "manilatimes-release"),
  figure("Registered farmers, 2021", /(?<n>\d(?:\.\d+)?) (?<u>million) (?:coconut )?farmers/i, /million/i, claim("registered-farmers", "philstar-registry"), "philstar-registry"),
  figure("Registered farmers, 2024", /(?<n>2[.,]\d[\d,]*) ?(?<u>million)? ?(?:registered )?(?:coconut )?farmers/i, /farmers/i, claim("registered-farmers", "pcaarrd-profile"), "pcaarrd-profile"),
  figure("Trees to plant, July 2026", /(?<n>\d+(?:\.\d+)?) (?<u>million) (?:coconut )?(?:trees|seedlings|palms)/i, /million/i, claim("trees-to-plant-2026", "philstar-july"), "philstar-july"),
  figure("Trees to plant, August 2026", /(?<n>\d+(?:\.\d+)?) (?<u>million) (?:coconut )?(?:trees|seedlings|palms)/i, /million/i, claim("trees-to-plant-2026", "philstar-august"), "philstar-august"),
];

/** Pages that list news, checked for coconut facilities we do not have yet. */
export const NEWS_PAGES = [
  { from: "PhilMech", url: "https://www.philmech.gov.ph/?page=stories" },
  { from: "Philippine Coconut Authority", url: "https://www.pca.gov.ph/index.php/10-news" },
];
/** A headline is worth a look if it has a word from each group. */
export const HEADLINE = [/coco|niyog|copra|cfidp/i, /facilit|pasilidad|process|turn(?:s|ed)? ?over|inaugurat|launch|fund|million|php|release|budget/i];
