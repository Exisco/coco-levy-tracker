import type { Data, LevyYear, Program, Use } from "./data.ts";
import { UseBars } from "./Graphs.tsx";
import { FacilityList, SourceLink } from "./Facilities.tsx";
import { changeClass, full, signed } from "./logic.ts";

const pesos = (value: number) => (value >= 1e9 ? `₱${(value / 1e9).toFixed(2).replace(/\.?0+$/, "")} billion` : value >= 1e6 ? `₱${(value / 1e6).toFixed(2).replace(/\.?0+$/, "")} million` : `₱${full(value)}`);
const STATUS = { official: "Official", reported: "Reported", calculated: "Calculated" };

const COLUMNS: [Exclude<keyof LevyYear, "year">, string][] = [["dueIntoFund", "Due into the fund"], ["forPrograms", "Set aside for programs"], ["released", "Released to agencies"], ["spent", "Spent"]];

export function Levy({ data }: { data: Data }) {
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  const link = (id: string) => <SourceLink source={sources.get(id)!} />;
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
      <section aria-labelledby="years">
        <h2 id="years">Levy money year by year</h2>
        <div className="scroll">
          <table className="yearly levy-years">
            <thead><tr><th scope="col">Year</th>{COLUMNS.map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {data.yearly.years.map((row, i) => (
                <tr key={row.year}>
                  <th scope="row">{row.year}</th>
                  {COLUMNS.map(([key]) => {
                    const money = row[key];
                    const before = data.yearly.years[i - 1]?.[key]?.value;
                    const percent = money && before ? ((money.value - before) / before) * 100 : null;
                    return (
                      <td key={key}>
                        {money ? <>{pesos(money.value)}{percent !== null && <span className={changeClass(percent)}>{signed(percent)}</span>}<span className="why">{link(money.source)}</span></> : <span className="none">No figure found</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small">The percentage is the change from the year before. "Due into the fund" is the minimum the law tells the Treasury to move in each year. It is not money given to farmers.</p>
        <p className="small">Releases are only published as one total: by May 2024, {pesos(data.yearly.soFar.released.value)} of {pesos(data.yearly.soFar.forPrograms.value)} had gone to agencies, according to {link(data.yearly.soFar.released.source)}.</p>
      </section>
      <section aria-labelledby="used">
        <h2 id="used">How much of their money agencies used, 2022 to 2025</h2>
        <UseBars programs={data.programs} />
        <p className="small">Only agencies with an exact figure are shown. All four were reported by {link("irdf-hearing")} from a Senate hearing in May 2026, not confirmed by the agencies.</p>
      </section>
      <section aria-labelledby="regions">
        <h2 id="regions">Planned money by region, one program</h2>
        <p className="small">{data.budget.title}, {pesos(data.budget.total.value)}, run by {data.budget.agency}. This was the plan for {data.budget.period}, reported by {link(data.budget.total.source)}. It is not what each region received. We have not found releases by region for any program.</p>
        <ul className="uses">
          {data.budget.areas.map((area) => (
            <li key={area.name}>
              <div><b>{area.name}</b></div>
              <div className="use-track" aria-hidden="true"><i style={{ width: `${(area.amount.value / data.budget.areas[0]!.amount.value) * 100}%` }} /></div>
              <div className="use-text"><b>₱{(area.amount.value / 1e6).toFixed(2)} million</b></div>
            </li>
          ))}
        </ul>
        <p className="small">{data.budget.note.replaceAll("PHP ", "₱")} State auditors found that {pesos(data.budget.result.spent.value)} was spent and {data.budget.result.facilitiesFinished.value} of {data.budget.result.facilitiesPlanned.value} planned facilities were finished by the end of 2023, as reported by {link(data.budget.result.spent.source)}. By late 2026, {data.budget.latest.facilitiesCompleted.value} of {data.budget.latest.facilitiesAwarded.value} were finished, according to {link(data.budget.latest.facilitiesCompleted.source)}.</p>
      </section>
      <section aria-labelledby="facilities">
        <h2 id="facilities">Facilities the levy paid for</h2>
        <p className="small">Only the ones we could place. PhilMech says {data.budget.latest.facilitiesCompleted.value} are finished, but we have not found a full list.</p>
        <FacilityList facilities={data.facilities} sources={sources} />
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
