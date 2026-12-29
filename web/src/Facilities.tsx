import type { Facility, Source } from "./data.ts";

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en", { dateStyle: "long" });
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
            <td>{stage(facility)}<span className="why"><a href={sources.get(facility.source)!.url}>{sources.get(facility.source)!.publisher}</a></span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
