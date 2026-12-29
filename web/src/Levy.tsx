import type { ReactNode } from "react";
import type { Data, LevyYear, Money, Program, Use } from "./data.ts";
import { UseBars } from "./Graphs.tsx";
import { FacilityList, SourceLink } from "./Facilities.tsx";
import { changeClass, full, signed } from "./logic.ts";

const pesos = (value: number) => (value >= 1e9 ? `₱${(value / 1e9).toFixed(value % 1e7 && value % 1e6 === 0 ? 3 : 2).replace(/\.?0+$/, "")} billion` : value >= 1e6 ? `₱${(value / 1e6).toFixed(2).replace(/\.?0+$/, "")} million` : `₱${full(value)}`);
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
      <Authority data={data} link={link} />
      <section aria-labelledby="used">
        <h2 id="used">How much of their money agencies used, 2022 to 2025</h2>
        <UseBars programs={data.programs} />
        <p className="small">Only agencies with an exact figure are shown. The two for the Philippine Coconut Authority cover 2023 to 2025 and are worked out from its own reports. The others were reported by {link("irdf-hearing")} from a Senate hearing in May 2026, not confirmed by the agencies.</p>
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
        <p className="small">"Calculated" figures are worked out from the Philippine Coconut Authority's own reports for 2023 to 2025. "Reported" figures come from news or NGO reports of a Senate hearing in May 2026. The agencies have not confirmed those to us. "No figure found yet" does not mean the money was not used.</p>
      </section>
    </>
  );
}

/** One agency, but from its own reports: what it was given and what it paid out. */
function Authority({ data, link }: { data: Data; link: (id: string) => ReactNode }) {
  const { years } = data.authority;
  const levy = years.flatMap((item) => (item.levy ? [{ year: item.year, ...item.levy }] : []));
  const full = levy.filter((item) => !item.upTo);
  const sum = (key: "budget" | "spent") => full.reduce((total, item) => total + item[key].value, 0);
  const largest = Math.max(...levy.map((item) => item.budget.value));
  const share = (item: { budget: Money; spent: Money }) => `${Math.round((item.spent.value / item.budget.value) * 100)}%`;
  const cell = (money: Money | undefined, note = "") => (money ? <>{pesos(money.value)}{note && <span className="tag">{note}</span>}<span className="why">{link(money.source)}</span></> : <span className="none">No figure found</span>);
  return (
    <section aria-labelledby="authority">
      <h2 id="authority">The Coconut Authority's money, year by year</h2>
      <p className="small">The Philippine Coconut Authority gets money from two places: the national budget, and the coco levy fund. These figures come from budget laws and its own reports. Other agencies have not been added yet. <a href="../documents/">See the original documents</a></p>
      <h3 className="sub-head">From the levy: {pesos(sum("spent"))} paid out of {pesos(sum("budget"))}, {full[0]!.year} to {full.at(-1)!.year}</h3>
      <ul className="uses">
        {levy.map((item) => (
          <li key={item.year}>
            <div><b>{item.year}</b>{item.upTo && <span className="tag">up to June</span>}<span className="why">{link(item.budget.source)}</span></div>
            <div aria-hidden="true"><div className="use-track" style={{ width: `${(item.budget.value / largest) * 100}%` }}><i style={{ width: `${(item.spent.value / item.budget.value) * 100}%` }} /></div></div>
            <div className="use-text"><b>{share(item)} paid out</b><span className="why">{pesos(item.spent.value)} of {pesos(item.budget.value)}</span></div>
          </li>
        ))}
      </ul>
      <p className="small">The length of each bar is the levy budget, and the blue part is what was paid out. Its audited accounts show that it returned ₱688.7 million unused in 2022 and ₱687.2 million in 2023 ({link("pca-accounts-2023")}).</p>
      <div className="scroll">
        <table className="levy-years">
          <thead><tr><th scope="col">Levy program</th>{levy.filter((item) => item.programs.length).map((item) => <th key={item.year} scope="col">{item.year}{item.upTo ? ", to June" : ""}</th>)}</tr></thead>
          <tbody>{[...new Set(levy.flatMap((item) => item.programs.map((program) => program.name)))].map((name) => (
            <tr key={name}><th scope="row">{name}</th>{levy.filter((item) => item.programs.length).map((item) => { const found = item.programs.find((program) => program.name === name); return <td key={item.year}>{found ? <>{found.spent.value ? pesos(found.spent.value) : "Nothing"}<span className="why">of {pesos(found.budget.value)}, or {share(found)}</span></> : <span className="none">Not listed</span>}</td>; })}</tr>
          ))}</tbody>
        </table>
      </div>
      <p className="small">State auditors said delays and logistics problems meant the health program did not fully reach farmers and their families in 2025 ({link("coa-pca-2025")}).</p>
      <h3 className="sub-head">From the national budget</h3>
      <div className="scroll">
        <table>
          <thead><tr><th scope="col">Year</th><th scope="col">Approved in the budget</th><th scope="col">Received</th></tr></thead>
          <tbody>{years.map((item) => <tr key={item.year}><th scope="row">{item.year}</th><td>{cell(item.budget, item.proposed ? "Proposed" : "")}</td><td>{item.received || item.year <= 2025 ? cell(item.received) : <span className="none">Not reported yet</span>}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="small">The amount received can be higher than the budget, because some of it was approved in earlier years.</p>
    </section>
  );
}

const date = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en", { dateStyle: "long" });
