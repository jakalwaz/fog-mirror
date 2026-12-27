// Water on the glass: a bead gathers at the bottom of a line, gets too heavy, and runs down in fits and starts.
import { LINE } from './glass.js';

const MOST = 24;
const drop = (at, r, wait, far, rand) => ({ x: at.x, y: at.y, x0: at.x, r, grown: 0, wait, to: Math.min(1.05, at.y + far), v: 0, seed: rand() * 9, trails: [] });

// Where water would gather: the lowest point, and on a long line one more low spot well away from it.
export function gather(line, others = [], rand = Math.random) {
  if (line.points.length < 10) return [];
  const low = line.points.filter((p, i, all) => p.y >= (all[i - 1]?.y ?? 0) && p.y >= (all[i + 1]?.y ?? 0)).toSorted((a, b) => b.y - a.y);
  const spots = low.slice(0, 1).concat(low.filter((p) => Math.abs(p.x - low[0].x) > 0.12).slice(0, 1));
  return spots.filter((p) => others.every((d) => Math.abs(d.x0 - p.x) > 0.045)).flatMap((p, i) => (rand() < (i ? 0.45 : 0.75)
    ? [drop({ x: p.x, y: p.y + line.width * 0.42 }, line.width * (0.17 + rand() * 0.12), 0.5 + rand() * 1.8, 0.07 + rand() ** 2 * 0.42, rand)] : []));
}
export const stray = (at, rand = Math.random) => drop(at, LINE * (0.14 + rand() * 0.12), 1.2, 0.2 + rand() * 0.6, rand);
export const keepFew = (drips) => drips.slice(-MOST);

export function run(d, dt) {
  if (d.wait > 0) return { ...d, wait: d.wait - dt, grown: Math.min(1, d.grown + dt * 1.6) };
  if (d.y >= d.to) return d.v ? { ...d, v: 0 } : d;
  const y = d.y, stick = Math.sin(y * 71 + d.seed) + Math.sin(y * 173 + d.seed * 3); // clings, then lets go
  const v = d.v + (Math.max(0.012, 0.13 + stick * 0.085) - d.v) * Math.min(1, dt * 9), down = Math.min(d.to, y + v * dt);
  const x = d.x0 + (Math.sin(down * 31 + d.seed) + Math.sin(down * 67 + d.seed * 2)) * 0.0035 * Math.min(1, (down - d.to + 1) * 2);
  return { ...d, grown: 1, x, y: down, v: down >= d.to ? 0 : v };
}
