import "@fontsource-variable/figtree";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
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
      <div className="masthead"><div className="wrap">
        <h1>{state.view === "coconuts" ? "Explore coconut data" : "Follow the levy money"}</h1>
        <p>{state.view === "coconuts" ? `Compare provinces, cities and regions from ${data.years[0]} to ${data.years.at(-1)}. The page address keeps your choices, so you can share it.` : "What the trust fund holds, which programs get a share, and how much they are reported to have used."}</p>
        <div className="chips-on-blue" role="group" aria-label="Which data">
          {(["coconuts", "levy"] as const).map((view) => (
            <button key={view} type="button" aria-pressed={state.view === view} onClick={() => update({ view })}>{view === "coconuts" ? "Coconuts" : "Levy money"}</button>
          ))}
        </div>
      </div></div>
      <main className="wrap explorer">
        {state.view === "coconuts" ? <Coconuts data={data} state={state} update={update} /> : <Levy data={data} />}
      </main>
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
