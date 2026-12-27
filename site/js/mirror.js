// Everything that happens on the mirror over time: breath, writing, drips, and a message writing itself. No page in here.
import * as glass from './glass.js';
import { gather, keepFew, run, stray } from './drips.js';

const PUFF = 2.4, MIDDLE = { x: 0, y: 0.5 }, FOGGED_ENOUGH = 0.3;

export function createMirror({ calm = false, happen = () => {} } = {}) {
  let aspect = 1.6, fog = glass.steamedEdges(), lines = [], drips = [], puff = null, message = null, sinceStray = 0;

  const grow = (i, at) => { lines = lines.map((l, k) => (k === i ? glass.extend(l, at) : l)); };
  const clear = () => { fog = glass.steamedEdges(); lines = []; drips = []; puff = null; };

  function breathe(at, dt, seconds) {
    const reach = 0.16 + Math.min(1, seconds / 2.2) * 0.75;
    fog = glass.breatheOn(fog, aspect, at, reach, dt * 1.5);
    drips = drips.map((d) => ({ ...d, trails: glass.film(d.trails, at, reach, dt * 0.5) }));
    if (message?.state !== 'writing') lines = glass.film(lines, at, reach, dt * 0.5);
  }

  function finish(i) {
    if (!calm && lines[i]) drips = keepFew([...drips, ...gather(lines[i], drips)]);
  }

  // A hidden message waits for breath. Then the fog spreads over it and it is written again, stroke by stroke.
  function hide(written) { message = { written, fitted: glass.fit(written, aspect), state: 'waiting', t: 0 }; clear(); }
  const replay = () => { hide(lines); message = { ...message, fitted: message.written.map((l) => ({ ...l, clean: 1 })) }; };
  function reveal(dt) {
    if (message.state === 'waiting') {
      const spots = message.fitted.map((l) => l.points[0]), deep = Math.max(...spots.map((p) => glass.fogAt(fog, aspect, p)));
      if (deep < FOGGED_ENOUGH) return;
      message = { ...message, state: 'writing', t: 0 };
      happen('writing');
    }
    if (message.state !== 'writing') return;
    const seconds = calm ? 1.2 : glass.traceSeconds(message.fitted), t = message.t + dt, part = Math.max(0, t - 0.5) / seconds;
    fog = glass.breatheOn(fog, aspect, MIDDLE, 0.3 + t * 0.35, dt * 0.55);
    const before = lines.length;
    lines = calm ? message.fitted.map((l) => ({ ...l, clean: Math.min(1, part) })) : glass.traced(message.fitted, part);
    if (!calm && before && lines.length > before) finish(before - 1);
    message = { ...message, t };
    if (part < 1) return;
    message = { ...message, state: 'shown' };
    finish(lines.length - 1);
    happen('shown');
  }

  function drip(dt) {
    drips = drips.map((d) => {
      const next = run(d, dt);
      if (next.wait > 0 || next.y === d.y) return next;
      if (!d.trails.length) { happen('drip'); return { ...next, trails: [{ ...glass.newLine({ x: d.x, y: d.y }, d.r * 1.25), oil: 0 }] }; }
      return { ...next, trails: d.trails.with(-1, glass.extend(d.trails.at(-1), { x: next.x, y: next.y })) };
    });
    // Now and then, on a mirror this wet, a drop lets go by itself. Never through the writing, and never over a message, where it reads as an extra stroke.
    sinceStray += dt;
    if (calm || sinceStray < 5) return;
    sinceStray = Math.random() * 3;
    const at = { x: (Math.random() - 0.5) * aspect * 0.94, y: Math.random() * 0.5 };
    if (!message && glass.fogAt(fog, aspect, at) > 0.75 && !lines.some((l) => l.points.some((p) => Math.abs(p.x - at.x) < 0.06))) drips = keepFew([...drips, stray(at)]);
  }

  return {
    get fog() { return fog; }, get lines() { return lines; }, get strokes() { return lines.concat(drips.flatMap((d) => d.trails)); }, get drips() { return drips; }, get state() { return message?.state ?? null; },
    fogAt: (at) => glass.fogAt(fog, aspect, at),
    resize(next) {
      aspect = next;
      if (!message) return;
      message = { ...message, fitted: glass.fit(message.written, aspect) };
      if (message.state === 'shown') { lines = message.fitted; drips = []; }
    },
    begin(at, width) { lines = [...lines, glass.newLine(at, width)]; return lines.length - 1; },
    grow, finish, breathe, hide, replay,
    steam(amount) { fog = fog.map((f) => Math.max(f, amount)); },
    puff(at = MIDDLE) { puff = { at, left: PUFF }; },
    forget() { message = null; clear(); },
    release() { message = null; }, // the writing stays, as ordinary writing
    // Wiping never loses a hidden message: it goes back to waiting for breath.
    wipeAll() { clear(); if (message) message = { ...message, state: 'waiting' }; },
    wipe(at, r) {
      fog = glass.wipeFog(fog, aspect, at, r);
      drips = drips.filter((d) => Math.hypot(d.x - at.x, d.y - at.y) > r).map((d) => ({ ...d, trails: glass.wipeLines(d.trails, at, r) }));
      lines = glass.wipeLines(lines, at, r);
      if (message?.state === 'shown' && !lines.length) message = { ...message, state: 'waiting' };
    },
    step(dt, drying = true) {
      if (puff) { breathe(puff.at, dt, PUFF - puff.left); puff = puff.left > dt ? { ...puff, left: puff.left - dt } : null; }
      if (message) reveal(dt);
      drip(dt);
      if (drying) fog = glass.dry(fog, dt);
    },
  };
}
