import "@fontsource-variable/figtree";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./style.css";
import "./home.css";
import "./industry.css";
import { type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { type IndustryData, loadIndustry } from "./data.ts";
import { Buyers, Farm, Money, Parts, People } from "./IndustryParts.tsx";

const parts: Record<string, (data: IndustryData) => ReactNode> = {
  "people-app": (data) => <People data={data} />,
  "products-app": (data) => <Parts data={data} />,
  "buyers-app": (data) => <Buyers data={data} />,
  "money-app": (data) => <Money data={data} />,
  "farm-app": (data) => <Farm data={data} />,
};
const draw = (id: string, content: ReactNode) => createRoot(document.getElementById(id)!).render(<StrictMode>{content}</StrictMode>);
loadIndustry().then(
  (data) => { for (const [id, part] of Object.entries(parts)) draw(id, part(data)); },
  (error: unknown) => {
    console.error(error);
    for (const id of Object.keys(parts)) draw(id, <p className="empty" role="alert">This data did not load. Check your connection, then <button type="button" className="plain" onClick={() => location.reload()}>try again</button>.</p>);
  },
);
