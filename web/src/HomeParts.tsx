import { useMemo, useState } from "react";
import type { HomeData, Use } from "./data.ts";
import { forest } from "./forest.ts";
import { checkFarmer, inGroup, isLow, legend, type MapView, TREE_COUNT, treePlaces, plain, rank, type Role, shade, show, type Size, treeNote, type UseGroup, zoomScale, zoomTo } from "./home-logic.ts";

const LEAVES = "M3 -27Q-6.5 -36.5 -16 -20Q-6.5 -27.5 3 -27ZM3 -27Q-5.5 -38 -14 -33Q-5.5 -30 3 -27ZM3 -27Q0 -37.5 -3 -42Q0 -29.5 3 -27ZM3 -27Q7.5 -38 12 -41Q7.5 -30 3 -27ZM3 -27Q12 -37.5 21 -32Q12 -29.5 3 -27ZM3 -27Q12.5 -36 22 -19Q12.5 -27 3 -27ZM3 -27Q-2 -28.5 -7 -14Q-2 -21.5 3 -27ZM3 -27Q8.5 -28 14 -13Q8.5 -21 3 -27Z";
const TRUNK = "M-3.5 0C-1.5-9 1-17 1.5-27H4.5C4.5-17 3-8 3 0Z";
/** A coconut tree standing on 0,0. The white edge behind it keeps it clear on dark provinces. */
function CoconutTree() {
  return (
    <>
      <path className="tree-edge" d={TRUNK + LEAVES} />
      <path className="tree-trunk" d={TRUNK} />
      <path className="tree-leaves" d={LEAVES} />
      <circle className="tree-trunk" cx="0.6" cy="-24.6" r="2" /><circle className="tree-trunk" cx="5.2" cy="-24.4" r="2" />
    </>
  );
}

const VIEWS: [MapView, string][] = [["harvestTonnes", "Harvest"], ["treesPerKm2", "Trees per km²"]];

export function MapPanel({ data }: { data: HomeData }) {
  const [view, setView] = useState<MapView>("harvestTonnes");
  const [chosen, setChosen] = useState("");
  const { year } = data;
  const places = new Map(data.places.map((place) => [place.id, place]));
  const country = places.get("philippines")!;
  const place = places.get(chosen) ?? country;
  const shape = data.shapes.find((item) => item.id === chosen);
  const perPlace = chosen ? place.treesPerKm2 : undefined;
  const trees = useMemo(() => (shape && perPlace ? forest(shape, perPlace) : []), [shape, perPlace]);
  const ranked = rank(data.places, view);
  const byHarvest = rank(data.places, "harvestTonnes");
  const note = treeNote(data.notes, place.id, year);
  const density = view === "treesPerKm2";
  const share = (place.harvestTonnes! / country.harvestTonnes!) * 100;
  // A total that may be too high is rounded, so it does not look more exact than it is.
  const perKm2 = place.treesPerKm2 === undefined || place.treesPerKm2 === null ? "Being checked"
    : !chosen && note ? `About ${(Math.round(place.treesPerKm2 / 100) * 100).toLocaleString("en")} per km²` : show(place.treesPerKm2, "treesPerKm2");
  const harvest = show(place.harvestTonnes!, "harvestTonnes");
  const position = ranked.findIndex((item) => item.id === place.id) + 1;
  const line = !chosen ? (density ? "Average for the whole country" : `Harvested across the whole country in ${year}`)
    : !position ? "We are checking this figure"
      : `Number ${position} of ${ranked.length} places${density ? " for trees per square kilometre" : `, with ${share < 0.1 ? "under 0.1" : share.toFixed(1)}% of the national harvest`}`;

  return (
    <>
      <div className="finder">
        <label htmlFor="province">Choose a province, or select it on the map</label>
        <select id="province" value={chosen} onChange={(event) => setChosen(event.target.value)}>
          <option value="">Whole country</option>
          {[...byHarvest].sort((a, b) => a.name.localeCompare(b.name)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <div className="chips-on-blue" role="group" aria-label="Places with the biggest harvests">
          {byHarvest.slice(0, 3).map((item) => <button key={item.id} type="button" aria-pressed={chosen === item.id} onClick={() => setChosen(chosen === item.id ? "" : item.id)}>{item.name}</button>)}
        </div>
        <div className="glass">
          <div aria-live="polite">
            <p className="place">{place.name}</p>
            <p className="big">{density ? perKm2 : harvest}</p>
            <p>{line}</p>
            <dl>
              <div><dt>{density ? `Harvest, ${year}` : "Trees per km²"}</dt><dd>{density ? harvest : perKm2.replace(" per km²", "")}</dd></div>
              <div><dt>Bearing trees</dt><dd>{place.bearingTrees === null ? "No figure" : plain(place.bearingTrees)}</dd></div>
            </dl>
            {note && <p className="note">{note.text}</p>}
          </div>
          <a href={`./explore/?measure=${view}&places=${place.id}`}>See {chosen ? place.name : "the Philippines"} year by year</a>
        </div>
      </div>
      <div className="map-card">
        <div className="map-head">
          <div role="group" aria-label="What the map shows">
            {VIEWS.map(([id, label]) => <button key={id} type="button" className="toggle" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}
          </div>
          {chosen && <button type="button" className="toggle" onClick={() => setChosen("")}>Show whole country</button>}
        </div>
        <svg className="map" viewBox="-14 -4 565 908" role="img" aria-label={`Map of the Philippines shaded by ${density ? "coconut trees per square kilometre" : "coconut harvest"}, ${year}`}>
          <g className="zoom" style={{ transform: zoomTo(shape?.box) }}>
            {data.shapes.map((item) => {
              const figures = places.get(item.id);
              const value = figures?.[view];
              const known = figures && figures.harvestTonnes !== null;
              return (
                <path key={item.id} d={item.d} fill={shade(value, view)} className={item.id === chosen && trees.length ? "known ground" : known ? "known" : undefined} onClick={known ? () => setChosen(item.id) : undefined}>
                  <title>{`${item.name}: ${!known ? "no figure listed" : value === undefined || value === null ? "being checked" : show(value, view)}`}</title>
                </path>
              );
            })}
            {shape && <path d={shape.d} className="outline" />}
            {shape ? (
              <g key={shape.id} className="forest">
                {trees.map(([x, y]) => <g key={`${x},${y}`} transform={`translate(${x} ${y}) scale(${0.55 / zoomScale(shape.box)})`}><CoconutTree /></g>)}
              </g>
            ) : treePlaces(data.places, data.shapes, view).map((item) => (
              <g key={item.id} className="tree" onClick={() => setChosen(item.id)} transform={`translate(${item.treeAt[0]} ${item.treeAt[1]})`}>
                <title>{item.name}</title><rect x="-16" y="-44" width="38" height="46" fill="transparent" /><CoconutTree />
              </g>
            ))}
          </g>
        </svg>
        <p className="key-title">{density ? "Bearing trees per square kilometre" : `Tonnes harvested, ${year}`}</p>
        <ul className="legend">{legend(view).map((item) => <li key={item.text}><i style={{ background: item.colour }} />{item.text}</li>)}<li><svg width="22" height="25" viewBox="-18 -45 42 47" aria-hidden="true"><CoconutTree /></svg>{shape ? "Closer trees mean more trees per km²" : density ? `${TREE_COUNT} most thickly planted places` : `${TREE_COUNT} biggest harvests`}</li></ul>
        {shape && <p className="small">{trees.length ? "Trees are spread evenly across the place. They do not show where farms are." : "No trees are drawn here because the tree count is being checked."}</p>}
      </div>
    </>
  );
}

export function TopHarvests({ data }: { data: HomeData }) {
  const total = data.places.find((place) => place.id === "philippines")!.harvestTonnes!;
  return (
    <ol className="cards">
      {rank(data.places, "harvestTonnes").slice(0, 5).map((place) => (
        <li key={place.id}>
          <h3>{place.name}</h3>
          <p>{show(place.harvestTonnes!, "harvestTonnes")} in {data.year}, or {((place.harvestTonnes! / total) * 100).toFixed(1)}% of the national harvest</p>
          <a className="arrow" href={`./explore/?places=${place.id}`} aria-label={`Explore ${place.name}`}>Explore <span aria-hidden="true">→</span></a>
        </li>
      ))}
    </ol>
  );
}

const pesos = (value: number) => `₱${(value / 1e9).toFixed(2).replace(/\.?0+$/, "")} billion`;
const used = (use: Use) => use.measure === "farmersServed" ? `${use.agency} has served ${use.value.toLocaleString("en")} farmers`
  : `${use.agency} used ${use.qualifier === "below" ? "under " : ""}${use.value}%${use.allocationPhp ? ` of ${pesos(use.allocationPhp)}` : ""}`;

export function Programs({ data }: { data: HomeData }) {
  const [group, setGroup] = useState<UseGroup>("all");
  const count = (id: UseGroup) => data.programs.filter((program) => inGroup(program, id)).length;
  const groups: [UseGroup, string][] = [["all", "All programs"], ["low", `Less than half used (${count("low")})`], ["none", `No figure found (${count("none")})`]];
  const largest = Math.max(...data.programs.map((program) => program.sharePercent));
  return (
    <>
      <div className="controls" role="group" aria-label="Filter programs">
        {groups.map(([id, label]) => <button key={id} type="button" className="toggle" aria-pressed={group === id} onClick={() => setGroup(id)}>{label}</button>)}
      </div>
      <table className="programs">
        <thead><tr><th scope="col">Program</th><th scope="col">Share</th><th scope="col">Reported use, 2022 to 2025</th></tr></thead>
        <tbody>
          {data.programs.filter((program) => inGroup(program, group)).map((program) => (
            <tr key={program.id}>
              <th scope="row">{program.name}<span className="why">{program.note ?? program.agencies.join(", ")}</span></th>
              <td><span className="share"><span className="track" aria-hidden="true"><i style={{ width: `${(program.sharePercent / largest) * 100}%` }} /></span><b>{program.sharePercent}%</b></span></td>
              <td>{program.use.length ? program.use.map((use) => <div key={use.agency}><b>{used(use)}</b></div>) : <span className="none">No figure found yet</span>}{isLow(program) && <span className="tag low">Less than half used</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const ROLES: [Role, string][] = [["owner", "I own it, and I farm or supervise it"], ["tenant", "I rent it or work it as a tenant"], ["worker", "I harvest nuts or make copra for a living"]];
const SIZES: [Size, string][] = [["small", "5 hectares or less"], ["big", "More than 5 hectares"]];

export function Checker() {
  const [role, setRole] = useState<Role>("");
  const [size, setSize] = useState<Size>("");
  const result = checkFarmer(role, size);
  return (
    <div className="form">
      <fieldset>
        <legend>What do you do on the coconut farm?</legend>
        {ROLES.map(([id, label]) => <label key={id}><input type="radio" name="role" checked={role === id} onChange={() => setRole(id)} />{label}</label>)}
      </fieldset>
      {(role === "owner" || role === "tenant") && (
        <fieldset>
          <legend>How big is the farm?</legend>
          {SIZES.map(([id, label]) => <label key={id}><input type="radio" name="size" checked={size === id} onChange={() => setSize(id)} />{label}</label>)}
        </fieldset>
      )}
      <div className="answer" role="status"><b>{result.answer}</b><p>{result.next}</p></div>
    </div>
  );
}

export function Reports({ data }: { data: HomeData }) {
  return (
    <table>
      <thead><tr><th scope="col">Report or duty</th><th scope="col">When</th><th scope="col">Our check</th></tr></thead>
      <tbody>
        {data.reports.map((report) => {
          const finding = report.finding.replace("PHP ", "₱");
          return (
            <tr key={report.id}>
              <th scope="row">{report.duty}</th><td>{report.due}</td>
              <td>{report.source ? <a href={data.sources.get(report.source)!.url}>{finding}</a> : <span className="none">{finding}</span>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const when = (text: string) => { const [year, month] = text.split("-"); return month ? `${MONTHS[Number(month) - 1]} ${year}` : year; };

export function Claims({ data }: { data: HomeData }) {
  return (
    <>
      <p className="eyebrow">Official figures</p>
      <h3>Where official numbers disagree</h3>
      <p>We show each figure with its date and source, and do not pick a winner.</p>
      {data.questions.map((question) => (
        <div key={question.id} className="claim">
          <h4>{question.question}</h4>
          <ul>
            {question.claims.map((claim) => (
              <li key={claim.source}>
                <b>{claim.qualifier === "about" && "About "}{(claim.value / 1e6).toFixed(2).replace(/\.?0+$/, "")} million</b>
                <a href={data.sources.get(claim.source)!.url}>{data.sources.get(claim.source)!.publisher}</a>
                <span>{when(claim.when)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
