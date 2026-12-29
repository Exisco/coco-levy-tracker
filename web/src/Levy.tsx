import type { Data, Program, Use } from "./data.ts";
import { UseBars } from "./Graphs.tsx";
import { full } from "./logic.ts";

const pesos = (value: number) => (value >= 1e9 ? `₱${(value / 1e9).toFixed(2).replace(/\.?0+$/, "")} billion` : `₱${full(value)}`);
const STATUS = { official: "Official", reported: "Reported", calculated: "Calculated" };

export function Levy({ data }: { data: Data }) {
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  const link = (id: string) => { const source = sources.get(id)!; return <a href={source.url}>{source.publisher}</a>; };
  const { balance, minimumYearlyRelease } = data.fund;
  const use = (item: Use) => item.measure === "farmersServed" ? `${full(item.value)} farmers served`
    : `${item.qualifier === "below" ? "Under " : ""}${item.value}% used${item.allocationPhp ? ` of ${pesos(item.allocationPhp)}` : ""}`;
  const largest = Math.max(...data.programs.map((program) => program.sharePercent));
  return (
    <>
      <section aria-labelledby="fund">
        <h2 id="fund">Coco levy trust fund</h2>
        <dl className="figures">
          <div><dt>In the fund</dt><dd>{pesos(balance.total.value)}</dd><p>{pesos(balance.cash.value)} in cash. {date(balance.total.asOf)}. Reported by {link(balance.total.source)}.</p></div>
          <div><dt>Must be released each year</dt><dd>{pesos(minimumYearlyRelease.value)} or more</dd><p>Set by <a href={sources.get(minimumYearlyRelease.source)!.url}>RA 11524</a>.</p></div>
        </dl>
      </section>
      <section aria-labelledby="used">
        <h2 id="used">How much of their money agencies used, 2022 to 2025</h2>
        <UseBars programs={data.programs} />
        <p className="small">Only agencies with an exact figure are shown. All four were reported by {link("irdf-hearing")} from a Senate hearing in May 2026, not confirmed by the agencies.</p>
      </section>
      <section aria-labelledby="programs">
        <h2 id="programs">Where each year's release goes</h2>
        <table>
          <thead><tr><th scope="col">Program</th><th scope="col">Share</th><th scope="col">Reported use, 2022 to 2025</th></tr></thead>
          <tbody>
            {data.programs.map((program: Program) => (
              <tr key={program.id}>
                <th scope="row">{program.name}<span className="why">{program.note ?? program.agencies.join(", ")}</span></th>
                <td>{program.sharePercent}%<span className="bar" aria-hidden="true"><i style={{ width: `${(program.sharePercent / largest) * 100}%` }} /></span></td>
                <td>{program.use.length ? program.use.map((item) => <div key={item.agency}><b>{use(item)}</b><span className="why">{item.agency}. {STATUS[item.status]} by {link(item.source)}.</span></div>) : <span className="none">No figure found yet</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small">"Reported" figures come from news or NGO reports of a Senate hearing in May 2026. The agencies have not confirmed them to us. "No figure found yet" does not mean the money was not used.</p>
      </section>
    </>
  );
}

const date = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en", { dateStyle: "long" });
