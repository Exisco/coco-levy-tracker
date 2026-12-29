import type { Facility, Source } from "./data.ts";

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en", { dateStyle: "long" });
/** A source by its publisher. Says so when the page no longer opens. */
export const SourceLink = ({ source }: { source: Source }) => <><a href={source.url} title={source.title}>{source.publisher}</a>{source.problem && " (page not opening when last checked)"}</>;
export const cost = (facility: Facility) => (facility.cost ? `₱${facility.cost.value / 1e6} million` : "Cost not given");
export const stage = (facility: Facility) => `${facility.stage === "handed-over" ? "Handed over" : "Building started"} ${day(facility.date)}`;

export function FacilityList({ facilities, sources }: { facilities: Facility[]; sources: Map<string, Source> }) {
  return (
    <table className="facilities">
      <thead><tr><th scope="col">Where</th><th scope="col">Cost</th><th scope="col">Stage</th></tr></thead>
      <tbody>
        {facilities.map((facility) => (
          <tr key={facility.id}>
            <th scope="row">{facility.where}<span className="why">{facility.what}</span></th>
            <td>{cost(facility)}</td>
            <td>{stage(facility)}<span className="why"><SourceLink source={sources.get(facility.source)!} /></span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
