import type { Measure, SeriesNote } from "./types.ts";

/** Notes that stop this place's figure for this year being compared with other years. */
export function breaksFor(notes: SeriesNote[], place: string, year: number, measure: Measure): SeriesNote[] {
  return notes.filter((note) =>
    note.place === place && note.breaksComparison && year >= note.years[0] && year <= note.years[1] &&
    (!note.measures || note.measures.includes(measure)));
}
