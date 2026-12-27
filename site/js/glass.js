// The glass itself: where the fog is, what has been written, and how a message travels in a link.
// Places are measured in mirror heights: x is 0 in the middle, y runs from 0 at the top to 1 at the bottom.
export const COLS = 96, ROWS = 54, LINE = 0.034;
const DRY_SECONDS = 110, OIL = 0.5, MAX_POINTS = 6000, MAX_RUN = 255, STEP = 0.006;

// 0 in the middle of the mirror, 1 in the far corners. Steam settles there first and leaves last.
const EDGE = Float32Array.from({ length: COLS * ROWS }, (_, i) => {
  const x = Math.abs(((i % COLS) + 0.5) / COLS - 0.5) * 2, y = Math.abs((Math.floor(i / COLS) + 0.5) / ROWS - 0.5) * 2;
  return Math.min(1, (x ** 5 + y ** 5) * 0.75);
});
export const clearGlass = () => new Float32Array(COLS * ROWS);
export const steamedEdges = () => EDGE.map((e) => e * 0.62);
const near = (d, r) => Math.exp(-((d / r) ** 2));
const each = (fog, aspect, change) => fog.map((f, i) => {
  const x = (((i % COLS) + 0.5) / COLS - 0.5) * aspect, y = (Math.floor(i / COLS) + 0.5) / ROWS;
  return Math.min(1, Math.max(0, change(f, x, y)));
});

export const dry = (fog, dt) => fog.map((f, i) => Math.max(0, f - (dt / DRY_SECONDS) * (1 - EDGE[i] * 0.6)));
export const breatheOn = (fog, aspect, at, reach, amount) => each(fog, aspect, (f, x, y) => f + amount * Math.exp(-((x - at.x) ** 2 + (y - at.y) ** 2) / reach ** 2));
// Nothing outside r is touched, or a fist held still would slowly clear the whole mirror.
export const wipeFog = (fog, aspect, at, r) => each(fog, aspect, (f, x, y) => { const t = Math.min(1, Math.max(0, (r - Math.sqrt((x - at.x) ** 2 + (y - at.y) ** 2)) / (r * 0.35))); return f * (1 - t * t * (3 - 2 * t)); });
export function fogAt(fog, aspect, at) {
  const c = Math.floor((at.x / aspect + 0.5) * COLS), r = Math.floor(at.y * ROWS);
  return fog[Math.min(ROWS - 1, Math.max(0, r)) * COLS + Math.min(COLS - 1, Math.max(0, c))];
}

// A fresh line is clean glass. Breath films over it, but the oil from a finger keeps some of it showing.
export const newLine = (at, width = LINE) => ({ points: [at], width, clean: 1, oil: OIL });
export function extend(line, at) {
  const last = line.points.at(-1);
  return Math.hypot(at.x - last.x, at.y - last.y) < STEP ? line : { ...line, points: [...line.points, at] };
}
export const film = (lines, at, reach, amount) => lines.map((l) => {
  const mid = l.points[l.points.length >> 1];
  return { ...l, clean: Math.max(l.oil, l.clean - amount * near(Math.hypot(mid.x - at.x, mid.y - at.y), reach)) };
});

// A wipe takes the oil too, so a line it crosses is cut in two.
export const wipeLines = (lines, at, r) => lines.flatMap((l) => {
  const runs = [[]];
  for (const p of l.points) {
    if (Math.hypot(p.x - at.x, p.y - at.y) < r + l.width / 2) runs.push([]);
    else runs.at(-1).push(p);
  }
  return runs.length === 1 ? [l] : runs.filter((run) => run.length).map((points) => ({ ...l, points }));
});

// Rounds the corners between far-apart points (a quick hand, a slow camera) without moving the points themselves.
export function smooth(points, gap = 0.012) {
  return points.flatMap((p, i) => {
    const q = points[i + 1];
    if (!q) return [p];
    const n = Math.min(24, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / gap)), a = points[i - 1] ?? p, b = points[i + 2] ?? q;
    const curve = (t, k) => 0.5 * (2 * p[k] + (q[k] - a[k]) * t + (2 * a[k] - 5 * p[k] + 4 * q[k] - b[k]) * t * t + (3 * p[k] - a[k] - 3 * q[k] + b[k]) * t ** 3);
    return Array.from({ length: Math.max(1, n) }, (_, j) => (j ? { x: curve(j / n, 'x'), y: curve(j / n, 'y') } : p));
  });
}

// Writing that writes itself, in the order it was written. A lift of the finger takes a moment too.
const LIFT = 0.12, length = ({ points }) => points.reduce((s, p, i) => (i ? s + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0), 0.02);
export const traceSeconds = (lines) => Math.min(9, Math.max(2.4, lines.reduce((s, l) => s + length(l) + LIFT, 0) / 0.6));
export function traced(lines, part) {
  let left = part * lines.reduce((s, l) => s + length(l) + LIFT, 0);
  return lines.flatMap((l) => {
    const long = length(l), share = left / long;
    left -= long + LIFT;
    return share <= 0 ? [] : share >= 1 ? [l] : [{ ...l, points: l.points.slice(0, Math.max(1, Math.ceil(l.points.length * share))) }];
  });
}

// Three bytes a point, 12 bits each way. Everything after the # stays in the browser and is never sent to a server.
const KEY = '#glass=', SPAN = 4;
const to12 = (v) => Math.min(4095, Math.max(0, Math.round(v * 4095)));
export function pack(lines) {
  const bytes = lines.flatMap(({ points }) => {
    const out = [];
    for (let i = 0; i < points.length; i += MAX_RUN - 1) { // runs share an end, so long lines stay joined
      const run = points.slice(i, i + MAX_RUN);
      if (i && run.length < 2) break;
      out.push(run.length, ...run.flatMap((p) => { const x = to12(p.x / SPAN + 0.5), y = to12(p.y); return [x >> 4, ((x & 15) << 4) | (y >> 8), y & 255]; }));
    }
    return out;
  });
  return KEY + btoa(bytes.map((b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

// null unless it is a whole message. Links get cut short and edited, so nothing in one is trusted.
export function unpack(hash) {
  if (!hash.startsWith(KEY) || hash.length > MAX_POINTS * 5) return null;
  try {
    const b = Uint8Array.from(atob(hash.slice(KEY.length).replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const lines = [];
    for (let i = 0; i < b.length;) {
      const n = b[i++];
      if (!n || i + n * 3 > b.length) return null;
      const points = Array.from({ length: n }, (_, k) => { const j = i + k * 3; return { x: (((b[j] << 4) | (b[j + 1] >> 4)) / 4095 - 0.5) * SPAN, y: (((b[j + 1] & 15) << 8) | b[j + 2]) / 4095 }; });
      lines.push({ points, width: LINE, clean: 1, oil: 0.92 });
      i += n * 3;
    }
    return lines.length ? lines : null;
  } catch { return null; }
}

// Written on a laptop, opened on a phone: shrink it to the narrower mirror and centre it, but never blow it up.
export function fit(lines, aspect) {
  const all = lines.flatMap((l) => l.points), xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(1, (aspect * 0.86) / (r - l + LINE), 0.8 / (b - t + LINE));
  if (k === 1 && l > -aspect / 2 && r < aspect / 2) return lines;
  const y0 = Math.min(0.9 - ((b - t) * k) / 2, Math.max(0.1 + ((b - t) * k) / 2, (t + b) / 2));
  return lines.map((s) => ({ ...s, width: s.width * k, points: s.points.map((p) => ({ x: (p.x - (l + r) / 2) * k, y: y0 + (p.y - (t + b) / 2) * k })) }));
}
