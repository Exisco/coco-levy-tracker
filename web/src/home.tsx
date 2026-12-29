import "@fontsource-variable/figtree";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./style.css";
import "./home.css";
import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { type HomeData, loadHome } from "./data.ts";
import { Checker, Claims, MapPanel, Programs, Reports, TopHarvests } from "./HomeParts.tsx";

// The text of this page is plain HTML. Only the parts that show data or take answers are drawn here.
const parts: Record<string, (data: HomeData) => ReactNode> = {
  "map-app": (data) => <MapPanel data={data} />,
  "top-app": (data) => <TopHarvests data={data} />,
  "programs-app": (data) => <Programs data={data} />,
  "reports-app": (data) => <Reports data={data} />,
  "claims-app": (data) => <Claims data={data} />,
};
const draw = (id: string, content: ReactNode) => createRoot(document.getElementById(id)!).render(<StrictMode>{content}</StrictMode>);

draw("checker-app", <Checker />);
loadHome().then(
  (data) => { for (const [id, part] of Object.entries(parts)) draw(id, part(data)); },
  (error: unknown) => {
    console.error(error);
    for (const id of Object.keys(parts)) draw(id, <p className="empty" role="alert">This data did not load. Check your connection, then <button type="button" className="plain" onClick={() => location.reload()}>try again</button>.</p>);
  },
);
