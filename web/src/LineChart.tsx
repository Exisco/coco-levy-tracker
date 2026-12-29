import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { full, niceTicks, type Segment, short, spread } from "./logic.ts";

export interface Series { id: string; name: string; slot: number; segments: Segment[] }

const PAD = { top: 16, bottom: 32, left: 58 };

export function LineChart({ series, years, unit, label, height: HEIGHT = 380, show = full }: { series: Series[]; years: number[]; unit: string; label: string; height?: number; show?: (value: number) => string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const named = width >= 640; // names beside the lines need room; the chips above always name them
  const right = named ? 170 : 22;
  const first = years[0]!;
  const last = years.at(-1)!;
  const values = series.flatMap((item) => item.segments.flatMap((segment) => segment.points.map((point) => point.value)));
  const ticks = niceTicks(Math.max(0, ...values));
  const top = ticks.at(-1)!;
  const x = (year: number) => PAD.left + ((year - first) / Math.max(last - first, 1)) * (width - PAD.left - right);
  const y = (value: number) => HEIGHT - PAD.bottom - (value / top) * (HEIGHT - PAD.top - PAD.bottom);
  const pointAt = (item: Series, year: number) => item.segments.flatMap((segment) => segment.points).find((point) => point.year === year);
  const ends = series.flatMap((item) => { const end = item.segments.at(-1)?.points.at(-1); return end ? [{ item, end }] : []; });
  const labelY = spread(ends.map(({ end }) => y(end.value)), 18, HEIGHT - PAD.bottom);
  const every = width < 480 ? 5 : width < 800 ? 3 : 1;

  const move = (event: PointerEvent) => {
    const left = event.clientX - box.current!.getBoundingClientRect().left;
    const year = Math.round(first + ((left - PAD.left) / (width - PAD.left - right)) * (last - first));
    setActive(Math.min(last, Math.max(first, year)));
  };
  const key = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === "Escape") setActive(null);
    if (!step) return;
    event.preventDefault();
    setActive((year) => (year === null ? last : Math.min(last, Math.max(first, year + step))));
  };

  return (
    <div ref={box} className="chart" tabIndex={0} role="group" aria-label={`${label}. Use the left and right arrow keys to read each year.`}
      onPointerMove={move} onPointerDown={move} onPointerLeave={() => setActive(null)} onKeyDown={key} onBlur={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={width - right} y1={y(tick)} y2={y(tick)} className={tick ? "grid" : "axis"} />
              <text x={PAD.left - 10} y={y(tick) + 4} textAnchor="end">{short(tick)}</text>
            </g>
          ))}
          {years.filter((year) => (last - year) % every === 0).map((year) => (
            <text key={year} x={x(year)} y={HEIGHT - 10} textAnchor="middle">{year}</text>
          ))}
          {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="hair" />}
          {series.map((item) => (
            <g key={item.id} className={`s${item.slot}`}>
              {item.segments.map((segment) => (
                <g key={segment.points[0]!.year}>
                  <polyline points={segment.points.map((point) => `${x(point.year)},${y(point.value)}`).join(" ")} className={segment.noted ? "line noted" : "line"} />
                  {(segment.points.length === 1 ? segment.points : [segment.points[0]!, segment.points.at(-1)!]).map((point) => (
                    <circle key={point.year} cx={x(point.year)} cy={y(point.value)} r={4} className={segment.noted ? "dot noted" : "dot"} />
                  ))}
                </g>
              ))}
              {active !== null && pointAt(item, active) && <circle cx={x(active)} cy={y(pointAt(item, active)!.value)} r={5.5} className="dot" />}
            </g>
          ))}
          {named && ends.map(({ item, end }, i) => (
            <g key={item.id}>
              <line x1={x(end.year) + 7} y1={y(end.value)} x2={width - right + 12} y2={labelY[i]} className="leader" />
              <text x={width - right + 16} y={labelY[i]! + 4} className="name">{item.name.length > 22 ? `${item.name.slice(0, 21)}…` : item.name}</text>
            </g>
          ))}
        </svg>
      )}
      {active !== null && (
        <div className="tip" role="status" style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}>
          <strong>{active}</strong>
          {series.map((item) => {
            const point = pointAt(item, active);
            return (
              <div key={item.id} className="tip-row">
                <span className={`key s${item.slot}`} />
                <span><b>{point ? `${show(point.value)} ${unit}` : "No figure"}</b><br />{item.name}{point?.noted ? ", counted differently" : ""}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
