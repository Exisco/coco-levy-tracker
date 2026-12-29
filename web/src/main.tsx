import "@fontsource-variable/figtree";
import "@fontsource-variable/inter";
import "./style.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Coconuts } from "./Coconuts.tsx";
import { type Data, loadData } from "./data.ts";
import { Levy } from "./Levy.tsx";
import { readUrl, type UrlState, writeUrl } from "./logic.ts";

function App({ data }: { data: Data }) {
  const [state, setState] = useState(() => readUrl(location.search, {
    places: new Set(data.rows.map((row) => row.place)), years: data.years,
    regions: new Set(data.places.filter((place) => place.kind === "region").map((place) => place.id)),
  }));
  useEffect(() => history.replaceState(null, "", writeUrl(state)), [state]);
  const update = (change: Partial<UrlState>) => setState((old) => ({ ...old, ...change }));
  return (
    <>
      <div className="phase"><div className="wrap"><b>Draft</b> Independent civic project, not a government website. Some figures are still being checked.</div></div>
      <header><div className="wrap">
        <a className="brand" href="../">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="17" fill="#08286e" /><circle cx="17" cy="17" r="11.5" fill="none" stroke="#fff" strokeWidth="4" /><path d="M17 5.5A11.5 11.5 0 0 1 24.4 8.2" fill="none" stroke="#b8893a" strokeWidth="4" /></svg>
          Coco Levy Tracker
        </a>
        <nav aria-label="Data">
          {(["coconuts", "levy"] as const).map((view) => (
            <button key={view} type="button" aria-current={state.view === view ? "page" : undefined} onClick={() => update({ view })}>{view === "coconuts" ? "Coconuts" : "Levy money"}</button>
          ))}
        </nav>
      </div></header>
      <main className="wrap">
        <h1>{state.view === "coconuts" ? "Explore coconut data" : "Follow the levy money"}</h1>
        <p className="lede">{state.view === "coconuts" ? `Compare provinces, cities and regions from ${data.years[0]} to ${data.years.at(-1)}. The page address keeps your choices, so you can share it.` : "What the trust fund holds, which programs get a share, and how much they are reported to have used."}</p>
        {state.view === "coconuts" ? <Coconuts data={data} state={state} update={update} /> : <Levy data={data} />}
      </main>
      <footer><div className="wrap">
        <p>All of this data is free to use as <a href="../v1/index.json">JSON files</a>. The code is on <a href="https://github.com/Exisco/coco-levy-tracker">GitHub</a>. The design follows the open-source <a href="https://bettergov.ph/design">BetterGov.ph design guidelines</a>.</p>
      </div></footer>
    </>
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<p className="wrap status" role="status">Loading the data…</p>);
loadData().then(
  (data) => root.render(<StrictMode><App data={data} /></StrictMode>),
  (error: unknown) => {
    console.error(error);
    root.render(<div className="wrap status" role="alert"><p>The data did not load. Check your connection and try again.</p><button type="button" className="toggle" onClick={() => location.reload()}>Try again</button></div>);
  },
);
