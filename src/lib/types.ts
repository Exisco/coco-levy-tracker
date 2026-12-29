/** How far a figure can be trusted. Every published figure carries one of these. */
export const STATUSES = ["official", "reported", "calculated"] as const;
/** official: from the responsible agency or the law. reported: from news or NGO reports. calculated: worked out by us. */
export type Status = (typeof STATUSES)[number];

export const MEASURES = ["harvestTonnes", "bearingTrees", "areaHectares"] as const;
export type Measure = (typeof MEASURES)[number];

export type PlaceKind = "country" | "region" | "province" | "city" | "area";

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  /** Id of the region the place is in now. Absent for the country and regions. */
  region?: string;
  psgc?: string;
  /** Measured from the map shapes, so approximate. */
  landAreaKm2?: number;
  /** Labels PSA uses, after normaliseLabel(). */
  psaLabels: string[];
}

export interface SeriesNote {
  place: string;
  years: [number, number];
  /** True when these years cannot be compared directly with the others. */
  breaksComparison: boolean;
  /** The measures affected. Absent means all of them. */
  measures?: Measure[];
  text: string;
}

export type Figures = Partial<Record<Measure, number>>;
/** place id -> year -> figures */
export type Values = Record<string, Record<string, Figures>>;

export interface SourceTable { id: string; measure: Measure; title: string; updated: string }

export interface PsaDataset {
  /** Set on the starter data, which holds 2025 only. The next sync replaces it with the full history. */
  starter?: true;
  tables: SourceTable[];
  /** PSA's own footnotes on places. */
  footnotes: string[];
  /** place/year pairs we worked out by subtraction rather than read from PSA. */
  calculated: string[];
  values: Values;
}
