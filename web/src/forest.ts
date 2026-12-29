import type { Shape } from "./data.ts";
import { zoomScale } from "./home-logic.ts";

type Point = [number, number];

/** Map shapes only use the M, m, l and z path commands. */
export function rings(path: string): Point[][] {
  let [x, y] = [0, 0];
  return (path.match(/[Mm][^Mm]*/g) ?? []).map((part) => {
    const numbers = (part.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const ring: Point[] = [];
    for (let i = 0; i + 1 < numbers.length; i += 2) {
      const from: Point = i === 0 && part[0] === "M" ? [0, 0] : [x, y];
      [x, y] = [from[0] + numbers[i]!, from[1] + numbers[i + 1]!];
      ring.push([x, y]);
    }
    [x, y] = ring[0] ?? [x, y]; // z goes back to the start of the ring
    return ring;
  });
}

export function isInside(shape: Point[][], x: number, y: number): boolean {
  let inside = false;
  for (const ring of shape) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i]!;
      const [bx, by] = ring[j]!;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

/** The space one drawn tree takes, in zoomed map units, at one tree per km². Sets how thick the thickest place looks. */
const SPACE = 1_600_000;

/**
 * Where to draw trees in a zoomed-in place. Twice the trees per km² means twice as many trees in the same space on screen,
 * whichever place it is. They are spread evenly: they do not show where groves really are.
 */
export function forest(shape: Shape, treesPerKm2: number): Point[] {
  if (treesPerKm2 <= 0) return [];
  const outline = rings(shape.d);
  const step = Math.sqrt(SPACE / treesPerKm2 / (Math.sqrt(3) / 2)) / zoomScale(shape.box);
  const rowHeight = (step * Math.sqrt(3)) / 2;
  const [left, top, right, bottom] = shape.box;
  let seed = 7;
  const nudge = () => { seed = (seed * 16_807) % 2_147_483_647; return (seed / 2_147_483_647 - 0.5) * step * 0.45; };
  const trees: Point[] = [];
  for (let row = 0, y = top + rowHeight / 2; y <= bottom; row++, y += rowHeight) {
    for (let x = left + (row % 2 ? step : step / 2); x <= right; x += step) {
      const spot: Point = [x + nudge(), y + nudge()];
      if (isInside(outline, ...spot)) trees.push(spot);
    }
  }
  if (!trees.length) return [shape.treeAt]; // very few trees, but not none
  return trees.sort((a, b) => a[1] - b[1]); // nearer trees overlap the ones behind
}
