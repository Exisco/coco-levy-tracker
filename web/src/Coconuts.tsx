import { useMemo, useState } from "react";
import type { Data, PlaceInfo } from "./data.ts";
import { LineChart } from "./LineChart.tsx";
import { ChangeBars, RegionGrid } from "./Graphs.tsx";
import { basis, changeClass, changes, full, MAX_PLACES, MEASURE_INFO, segments, signed, toCsv, type UrlState, valueOf, VIEW_MEASURES, yearly } from "./logic.ts";

const FIRST_ROWS = 20;
type Sort = { by: "name" | "value"; up: boolean };

export function Coconuts({ data, state, update }: { data: Data; state: UrlState; update: (change: Partial<UrlState>) => void }) {
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [sort, setSort] = useState<Sort>({ by: "value", up: false });
  const places = useMemo(() => new Map(data.places.map((place) => [place.id, place])), [data]);
  const withData = useMemo(() => new Set(data.rows.map((row) => row.place)), [data]);
  const info = MEASURE_INFO[state.measure];
  const regions = data.places.filter((place) => place.kind === "region");
  const chosen = state.places.flatMap((id, slot) => (id ? [{ place: places.get(id)!, slot }] : []));
  const isFull = chosen.length === MAX_PLACES;

  const toggle = (id: string) => {
    const next = [...state.places];
    const at = next.indexOf(id);
    if (at >= 0) next[at] = null;
    else if (next.includes(null)) next[next.indexOf(null)] = id;
    update({ places: next });
  };

  const series = chosen.map(({ place, slot }) => ({ id: place.id, name: place.name, slot, segments: segments(data.rows, state.measure, place, data.notes) }));
  const notes = data.notes.filter((note) => state.places.includes(note.place) && (!note.measures || note.measures.includes(basis(state.measure))));
  const table = data.rows.filter((row) => row.year === state.year).flatMap((row) => {
    const place = places.get(row.place)!;
    if (place.kind === "country" || (state.region ? place.region !== state.region : place.kind === "region")) return [];
    if (!place.name.toLowerCase().includes(search.trim().toLowerCase())) return [];
    return [{ place, status: row.status, value: valueOf(row, state.measure, place, data.notes) }];
  }).sort((a, b) => {
    if (sort.by === "value" && (a.value === null || b.value === null)) return Number(a.value === null) - Number(b.value === null);
    const order = sort.by === "name" ? a.place.name.localeCompare(b.place.name) : a.value! - b.value!;
    return sort.up ? order : -order;
  });
  const byYear = chosen.map(({ place }) => ({ id: place.id, years: yearly(data.rows, state.measure, place, data.notes) }));
  const change = changes(data.rows, state.measure, data.places, data.notes, state.from, state.year);
  const largest = Math.max(1, ...table.map((row) => row.value ?? 0));
  const noteFor = (place: PlaceInfo) => data.notes.find((note) => note.place === place.id && note.breaksComparison && state.year >= note.years[0] && state.year <= note.years[1] && (!note.measures || note.measures.includes(basis(state.measure))));

  const header = ["place_id", "place", "region", "year", state.measure, "unit", "status", "note"];
  const line = (place: PlaceInfo, year: number, value: number | null, status: string) => {
    const note = data.notes.filter((item) => item.place === place.id && year >= item.years[0] && year <= item.years[1] && (!item.measures || item.measures.includes(basis(state.measure)))).map((item) => item.text).join(" ");
    return [place.id, place.name, places.get(place.region ?? "")?.name ?? "", year, value, info.unit, info.calculated ? "calculated" : status, note];
  };
  const saveTable = () => save(`coconuts-${state.measure}-${state.year}.csv`, [header, ...table.map((row) => line(row.place, state.year, row.value, row.status))]);
  const saveChart = () => save(`coconuts-${state.measure}-year-by-year.csv`, [[...header, "change_from_year_before_percent"], ...chosen.flatMap(({ place }) => {
    const years = yearly(data.rows, state.measure, place, data.notes);
    return data.rows.filter((row) => row.place === place.id).map((row) => {
      const percent = years.get(row.year)?.percent ?? null;
      return [...line(place, row.year, valueOf(row, state.measure, place, data.notes), row.status), percent === null ? null : Math.round(percent * 100) / 100];
    });
  })]);
  const heading = (by: Sort["by"], text: string) => (
    <button type="button" className="sort" onClick={() => setSort({ by, up: sort.by === by ? !sort.up : by === "name" })}>
      {text}<span aria-hidden="true">{sort.by === by ? (sort.up ? " ↑" : " ↓") : ""}</span>
    </button>
  );
  const ariaSort = (by: Sort["by"]) => (sort.by === by ? (sort.up ? "ascending" : "descending") : "none");

  return (
    <>
      <div className="controls" role="group" aria-label="What to show">
        {VIEW_MEASURES.map((measure) => (
          <button key={measure} type="button" className="toggle" aria-pressed={state.measure === measure} onClick={() => update({ measure })}>{MEASURE_INFO[measure].label}</button>
        ))}
        <label className="year">Year<select value={state.year} onChange={(event) => update({ year: Number(event.target.value) })}>{[...data.years].reverse().map((year) => <option key={year}>{year}</option>)}</select></label>
      </div>

      <section aria-labelledby="over-time">
        <h2 id="over-time">{info.label} over time</h2>
        <div className="chips">
          {chosen.map(({ place, slot }) => (
            <button key={place.id} type="button" className="chip" onClick={() => toggle(place.id)} aria-label={`Remove ${place.name}`}>
              <span className={`key s${slot}`} />{place.name}<span aria-hidden="true">×</span>
            </button>
          ))}
          <label className="add">
            <span className="hidden">Add a place to compare</span>
            <select value="" disabled={isFull} onChange={(event) => toggle(event.target.value)}>
              <option value="">{isFull ? `Remove one to add another` : "Add a place"}</option>
              <option value="philippines" hidden={state.places.includes("philippines")}>Philippines</option>
              <optgroup label="Regions">
                {regions.filter((place) => !state.places.includes(place.id)).map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
              </optgroup>
              <optgroup label="Provinces and cities">
                {data.places.filter((place) => !["country", "region"].includes(place.kind) && withData.has(place.id) && !state.places.includes(place.id))
                  .sort((a, b) => a.name.localeCompare(b.name)).map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
              </optgroup>
            </select>
          </label>
        </div>
        {chosen.length ? <LineChart series={series} years={data.years} unit={info.unit} label={`${info.label} by year for ${chosen.map(({ place }) => place.name).join(", ")}`} />
          : <p className="empty">Add a place to see how it has changed since {data.years[0]}.</p>}
        {series.some((item) => item.segments.some((segment) => segment.noted)) && <p className="small">Dashed lines and hollow dots mark years counted differently. Do not compare them with the solid lines.</p>}
        {notes.length > 0 && (
          <div className="notes">
            <h3>Read this before comparing</h3>
            <ul>{notes.map((note, i) => <li key={i}><b>{places.get(note.place)!.name}, {period(note.years, data.years)}:</b> {note.text}</li>)}</ul>
          </div>
        )}
      </section>

      {chosen.length > 0 && (
        <section aria-labelledby="yearly">
          <h2 id="yearly">{info.label} year by year</h2>
          <p className="small">In {info.unit}. The percentage is the change from the year before. It is left out when the two years were counted differently.</p>
          <div className="scroll">
            <table className="yearly">
              <thead><tr><th scope="col">Year</th>{chosen.map(({ place, slot }) => <th key={place.id} scope="col"><span className={`key s${slot}`} />{place.name}</th>)}</tr></thead>
              <tbody>
                {[...data.years].reverse().map((year) => (
                  <tr key={year}>
                    <th scope="row">{year}</th>
                    {byYear.map(({ id, years }) => {
                      const cell = years.get(year);
                      return <td key={id}>{cell ? <>{full(cell.value)}{cell.noted && <span className="tag">See note</span>}<span className={changeClass(cell.percent)}>{cell.percent === null ? "No comparison" : signed(cell.percent)}</span></> : <span className="none">No figure</span>}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="plain" onClick={saveChart}>Download this table as CSV</button>
        </section>
      )}

      {state.measure !== "treesPerKm2" && (
        <section aria-labelledby="regions">
          <h2 id="regions">{info.label} in every region since {data.years[0]}</h2>
          <p className="small">All graphs use the same scale. The dot marks {state.year}. Dashed parts were counted differently.</p>
          <RegionGrid data={data} measure={state.measure} unit={info.unit} year={state.year} />
        </section>
      )}

      <section aria-labelledby="changes">
        <h2 id="changes">Biggest rises and falls, {state.from} to {state.year}</h2>
        <div className="filters">
          <label>Compare {state.year} with<select value={state.from} onChange={(event) => update({ from: Number(event.target.value) })}>{data.years.map((year) => <option key={year} disabled={year === state.year}>{year}</option>)}</select></label>
        </div>
        {change.shown.length ? <ChangeBars changes={change.shown} unit={info.unit} /> : <p className="empty">Nothing to compare. Choose two different years.</p>}
        <p className="small">Change in {info.unit}, for provinces and cities.{change.leftOut > 0 && ` ${change.leftOut} places are left out because they have no figure for one of the years, or were counted differently.`}</p>
      </section>

      <section aria-labelledby="by-place">
        <h2 id="by-place">{info.label} by place, {state.year}</h2>
        <div className="filters">
          <label>Region<select value={state.region} onChange={(event) => update({ region: event.target.value })}><option value="">All regions</option>{regions.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}</select></label>
          <label>Find a place<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Such as Cebu" /></label>
        </div>
        <table>
          <thead><tr>
            <th scope="col" aria-sort={ariaSort("name")}>{heading("name", "Place")}</th>
            <th scope="col" className="region">Region</th>
            <th scope="col" aria-sort={ariaSort("value")}>{heading("value", info.unit)}</th>
            <th scope="col">Compare</th>
          </tr></thead>
          <tbody>
            {(showAll ? table : table.slice(0, FIRST_ROWS)).map(({ place, value, status }) => {
              const note = noteFor(place);
              const on = state.places.includes(place.id);
              return (
                <tr key={place.id}>
                  <th scope="row">{place.name}{status === "calculated" && <span className="tag">Calculated</span>}{note && <span className="tag" title={note.text}>See note</span>}{note && <span className="why">{note.text}</span>}</th>
                  <td className="region">{places.get(place.region ?? "")?.name}</td>
                  <td>{value === null ? <span className="none">Not shown</span> : <>{full(value)}<span className="bar" aria-hidden="true"><i style={{ width: `${(value / largest) * 100}%` }} /></span></>}</td>
                  <td><label className="tick"><input type="checkbox" checked={on} disabled={!on && isFull} onChange={() => toggle(place.id)} aria-label={`Compare ${place.name}`} /></label></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {table.length > FIRST_ROWS && <button type="button" className="toggle more" onClick={() => setShowAll(!showAll)}>{showAll ? `Show the first ${FIRST_ROWS}` : `Show all ${table.length} places`}</button>}
        {!table.length && <p className="empty">No places match. <button type="button" className="plain" onClick={() => { setSearch(""); update({ region: "" }); }}>Clear filters</button></p>}
        <div><button type="button" className="plain" onClick={saveTable}>Download all {table.length} rows as CSV</button></div>
        <p className="small">
          Source: <a href="https://openstat.psa.gov.ph">Philippine Statistics Authority, OpenSTAT</a>, updated {new Date(data.updated).toLocaleDateString("en", { dateStyle: "long" })}. Harvest is weighed with the husk.
          {info.calculated && " Trees per km² is our own calculation, from land area measured on a map."} Regions are as they are today.
        </p>
      </section>
    </>
  );
}

function period([from, to]: [number, number], years: number[]): string {
  const end = Math.min(to, years.at(-1)!);
  return from === end ? String(from) : `${from} to ${end}`;
}

function save(name: string, rows: (string | number | null)[][]): void {
  const url = URL.createObjectURL(new Blob(["\uFEFF", toCsv(rows)], { type: "text/csv" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
