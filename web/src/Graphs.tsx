import { useEffect, useRef, useState } from "react";
import type { Data, Program, ViewMeasure } from "./data.ts";
import { type Change, full, segments, short } from "./logic.ts";

/** One small line graph per region, all on the same scale, so heights can be compared. */
export function RegionGrid({ data, measure, unit, year }: { data: Data; measure: ViewMeasure; unit: string; year: number }) {
  const regions = data.places.filter((place) => place.kind === "region").map((place) => ({ place, segments: segments(data.rows, measure, place, data.notes) }))
    .map((item) => ({ ...item, points: item.segments.flatMap((segment) => segment.points) })).filter((item) => item.points.length)
    .map((item) => ({ ...item, now: item.points.find((point) => point.year === year) }))
    .sort((a, b) => (b.now?.value ?? 0) - (a.now?.value ?? 0));
  const top = Math.max(1, ...regions.flatMap((item) => item.points.map((point) => point.value)));
  const [first, last] = [data.years[0]!, data.years.at(-1)!];
  const x = (value: number) => 4 + ((value - first) / Math.max(last - first, 1)) * 192;
  const y = (value: number) => 74 - (value / top) * 68;
  return (
    <ul className="grid-graphs">
      {regions.map(({ place, segments: parts, now }) => (
        <li key={place.id}>
          <h3>{place.name}</h3>
          <p>{now ? <><b>{short(now.value)}</b> {unit}</> : `No ${year} figure`}</p>
          <svg viewBox="0 0 200 78" role="img" aria-label={`${place.name}: ${parts.flatMap((part) => part.points).filter((_, i, all) => i === 0 || i === all.length - 1).map((point) => `${full(point.value)} ${unit} in ${point.year}`).join(", ")}`} className="s0">
            <line x1="4" x2="196" y1="74" y2="74" className="axis" />
            {parts.map((part) => part.points.length > 1
              ? <polyline key={part.points[0]!.year} points={part.points.map((point) => `${x(point.year)},${y(point.value)}`).join(" ")} className={part.noted ? "line noted" : "line"} vectorEffect="non-scaling-stroke" />
              : <circle key={part.points[0]!.year} cx={x(part.points[0]!.year)} cy={y(part.points[0]!.value)} r="2.5" className="dot" />)}
            {now && <circle cx={x(year)} cy={y(now.value)} r="4" className="dot" />}
          </svg>
          <div className="ends"><span>{first}</span><span>{last}</span></div>
        </li>
      ))}
    </ul>
  );
}

/** Bars about a zero line: falls to the left, rises to the right. */
export function ChangeBars({ changes, unit }: { changes: Change[]; unit: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWide(entry!.contentRect.width >= 560));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const largest = Math.max(1, ...changes.map((change) => Math.abs(change.by)));
  return (
    <div ref={box}>
      <ul className={wide ? "changes" : "changes narrow"}>
        {changes.map((change) => {
          const size = `${(Math.abs(change.by) / largest) * 50}%`;
          const percent = change.before > 0 ? ` (${change.by < 0 ? "−" : "+"}${full(Math.abs(change.by / change.before) * 100)}%)` : "";
          return (
            <li key={change.id} title={`${full(change.before)} to ${full(change.after)} ${unit}`}>
              <span className="who">{change.name}</span>
              <span className="track" aria-hidden="true"><i className={change.by < 0 ? "down" : "up"} style={{ width: size, [change.by < 0 ? "right" : "left"]: "50%" }} /></span>
              <span className="by"><b>{change.by < 0 ? "−" : "+"}{short(Math.abs(change.by))}</b>{percent}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function UseBars({ programs }: { programs: Program[] }) {
  const uses = programs.flatMap((program) => program.use.filter((item) => item.measure === "spent" && !item.qualifier).map((item) => ({ ...item, program: program.name })))
    .sort((a, b) => a.value - b.value);
  return (
    <ul className="uses">
      {uses.map((item) => (
        <li key={item.agency + item.program}>
          <div><b>{item.agency}</b><span className="why">{item.program}</span></div>
          <div className="use-track" aria-hidden="true"><i style={{ width: `${item.value}%` }} /></div>
          <div className="use-text"><b>{item.value}% used</b>{item.value < 100 && <span className="why">{full(100 - item.value)}% not used</span>}</div>
        </li>
      ))}
    </ul>
  );
}
