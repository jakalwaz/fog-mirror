import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../site/js/glass.js';
import { HOLD, NO_HAND, START, place, readHand, steady } from '../site/js/gestures.js';
import { gather, run } from '../site/js/drips.js';
import { createMirror } from '../site/js/mirror.js';
import { extension, pickKind } from '../site/js/record.js';

const line = (...xy) => ({ ...g.newLine({ x: xy[0][0], y: xy[0][1] }), points: xy.map(([x, y]) => ({ x, y })) });
const long = line(...Array.from({ length: 600 }, (_, i) => [-1 + i / 300, 0.5]));

test('breath fogs where the mouth is, and it dries', () => {
  const fog = g.breatheOn(g.clearGlass(), 1.6, { x: 0, y: 0.5 }, 0.2, 1);
  assert.ok(g.fogAt(fog, 1.6, { x: 0, y: 0.5 }) > 0.9); assert.ok(fog[0] < 0.01);
  assert.ok(g.dry(fog, 1000).every((f) => f === 0));
});
test('writing films over but the oil stays, until it is wiped', () => {
  let lines = [line([0, 0.5])];
  for (let i = 0; i < 50; i++) lines = g.film(lines, { x: 0, y: 0.5 }, 1, 0.2);
  assert.equal(lines[0].clean, lines[0].oil);
  assert.equal(g.wipeLines(lines, { x: 0, y: 0.5 }, 0.1).length, 0);
});
test('a wipe through the middle leaves two pieces', () => {
  const left = g.wipeLines([long], { x: 0, y: 0.5 }, 0.1);
  assert.equal(left.length, 2);
  assert.ok(left[0].points.at(-1).x < -0.1 && left[1].points[0].x > 0.1);
});
test('a message survives the link, and broken links are refused', () => {
  const back = g.unpack(g.pack([long, line([0.2, 0.9])]));
  const pts = back.flatMap((l) => l.points);
  assert.ok(Math.abs(pts[0].x + 1) < 0.002 && Math.abs(pts.at(-1).y - 0.9) < 0.001);
  assert.ok(back.slice(0, -1).every((l, i, all) => !i || l.points[0].x === all[i - 1].points.at(-1).x), 'long lines stay joined');
  for (const bad of ['', '#glass=', '#glass=%%%', '#glass=AAAA', '#for=abcd', g.pack([long]).slice(0, -9), `#glass=${'A'.repeat(50_000)}`]) assert.equal(g.unpack(bad), null, bad.slice(0, 20));
});
test('wide writing fits on a phone', () => {
  const xs = g.fit([long], 0.46).flatMap((l) => l.points.map((p) => p.x));
  assert.ok(Math.min(...xs) >= -0.23 && Math.max(...xs) <= 0.23);
});
// A hand made of points: each finger goes from its knuckle straight up, or folds back on itself. aim tips the straight ones at the camera.
const makeHand = ([index, second, third, last], thumb = { x: 0.2, y: 0.6 }, aim = 0) => {
  const world = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.9, z: 0 }));
  [index, second, third, last].forEach((up, f) => [0, 1, 2, 3].forEach((j) => {
    const x = 0.44 + f * 0.04, bent = [0, 0.08, 0.05, 0.01][j], long = j * 0.08;
    world[5 + f * 4 + j] = up ? { x, y: 0.7 - long * Math.cos(aim), z: -long * Math.sin(aim) } : { x, y: 0.7 - bent, z: -[0, 0, 0.06, 0.05][j] };
  }));
  world[4] = { ...thumb, z: 0 };
  return readHand(world.map(({ x, y }) => ({ x, y })), world, 1);
};
test('one pointing finger writes, an open hand does not, a fist wipes', () => {
  const pointing = makeHand([1, 0, 0, 0]);
  assert.ok(pointing.touch >= START); assert.ok(Math.abs(pointing.at.y - 0.46) < 1e-9, 'it writes at the fingertip');
  assert.ok(makeHand([1, 0, 0, 0], undefined, 1.4).touch >= START, 'also when the finger is aimed at the screen');
  assert.ok(makeHand([1, 1, 1, 1]).touch < HOLD); assert.ok(makeHand([1, 1, 0, 0]).touch < HOLD, 'two fingers up is not pointing');
  assert.equal(makeHand([0, 0, 0, 0]).fist, true); assert.equal(pointing.fist, false);
});
test('finger and thumb together still write, where they meet', () => {
  const pinch = makeHand([1, 1, 1, 1], { x: 0.44, y: 0.48 });
  assert.ok(pinch.touch >= START); assert.ok(Math.abs(pinch.at.y - 0.47) < 1e-9);
});

// Plays readings 30 a second and lists each change of mode.
const play = (readings) => {
  let h = NO_HAND; const modes = [];
  readings.forEach((r, i) => { h = steady(h, r, 1 + i / 30); if (modes.at(-1) !== h.mode) modes.push(h.mode); });
  return { h, modes };
};
const many = (n, r) => Array.from({ length: n }, (_, i) => (typeof r === 'function' ? r(i) : r));
const reading = (touch, at = { x: 0, y: 0.5 }, fist = false) => ({ touch: fist ? 0 : touch, at, fist, size: 0.2 });
test('a shaky finger, with frames lost and gaps in it, is one unbroken line', () => {
  const shaky = many(90, (i) => (i % 13 === 5 ? null : reading(i % 9 === 4 ? 0.2 : i % 5 === 3 ? 0.6 : 1)));
  assert.deepEqual(play([...many(6, reading(0.1)), ...shaky, ...many(9, reading(0.1)), ...many(15, null)]).modes, ['hover', 'write', 'hover', 'away']);
});
test('one stray reading does not start a line, and a fist stops writing before it wipes', () => {
  assert.deepEqual(play([...many(5, reading(0.1)), reading(1), ...many(5, reading(0.1))]).modes, ['hover']);
  const { modes } = play([...many(5, reading(0.1)), ...many(10, reading(1)), ...many(2, reading(0, undefined, true)), ...many(8, reading(1))]);
  assert.deepEqual(modes, ['hover', 'write'], 'a short curl of the fingers is not a fist');
});
test('curling the finger between letters lifts it and never wipes, but a held fist does', () => {
  const fist = reading(0, undefined, true), word = [...many(4, reading(0.1)), ...many(20, reading(1)), ...many(15, fist), ...many(20, reading(1))];
  assert.deepEqual(play(word).modes, ['hover', 'write', 'hover', 'write']);
  assert.deepEqual(play([...word, ...many(30, fist)]).modes.at(-1), 'wipe');
  assert.deepEqual(play([...many(4, reading(0.1)), ...many(8, fist)]).modes, ['hover', 'wipe'], 'with nothing just written it wipes at once');
});
test('smoothing takes the shake out of a still hand and keeps up with a quick one', () => {
  const still = many(60, (i) => reading(0.1, { x: i % 2 ? 0.01 : -0.01, y: 0.5 }));
  assert.ok(Math.abs(play(still).h.at.x) < 0.005);
  const quick = many(30, (i) => reading(0.1, { x: i / 30, y: 0.5 }));
  assert.ok(29 / 30 - play(quick).h.at.x < 0.05);
});
test('the mirror is flipped and fills a tall screen', () => {
  const v = { w: 1280, h: 720 }, view = { w: 390, h: 844 };
  assert.deepEqual(place({ x: 0.5, y: 0.5 }, v, view), { x: 0, y: 0.5 });
  assert.ok(place({ x: 0.4, y: 0.5 }, v, view).x > 0);
});
test('rounding a line keeps its ends and fills wide gaps', () => {
  const pts = [{ x: 0, y: 0 }, { x: 0.1, y: 0 }, { x: 0.1, y: 0.1 }], out = g.smooth(pts);
  assert.ok(out.length > 12); assert.equal(out[0], pts[0]); assert.equal(out.at(-1), pts[2]); assert.ok(out.includes(pts[1]));
  assert.equal(g.smooth([pts[0]]).length, 1);
});
test('writing comes back in the order it was made', () => {
  const two = [long, line([0.2, 0.9], [0.3, 0.9])];
  assert.equal(g.traced(two, 0).length, 0);
  const half = g.traced(two, 0.5); assert.equal(half.length, 1); assert.ok(half[0].points.length < long.points.length);
  assert.deepEqual(g.traced(two, 1.01), two);
});
test('a fist held still clears only what is under it', () => {
  let fog = g.clearGlass().fill(1);
  for (let i = 0; i < 300; i++) fog = g.wipeFog(fog, 1.6, { x: 0, y: 0.5 }, 0.1);
  assert.ok(g.fogAt(fog, 1.6, { x: 0, y: 0.5 }) < 0.01); assert.equal(g.fogAt(fog, 1.6, { x: 0.12, y: 0.5 }), 1);
});
test('water gathers at the lowest point, runs down and stops', () => {
  let [d] = gather(line(...many(20, (i) => [i / 50, 0.3 + Math.sin((i / 19) * Math.PI) * 0.2])), [], () => 0.5);
  assert.ok(d.y > 0.49);
  for (let i = 0; i < 2000; i++) { const next = run(d, 0.016); assert.ok(next.y >= d.y); d = next; }
  assert.equal(d.y, d.to);
});
test('a hidden message waits for breath, is written again, and survives a wipe', () => {
  const seen = [], m = createMirror({ calm: true, happen: (w) => seen.push(w) });
  const steps = (n) => { for (let i = 0; i < n; i++) m.step(0.05); };
  m.hide([line([0, 0.5], [0.2, 0.5])]); steps(100);
  assert.equal(m.state, 'waiting'); assert.equal(m.lines.length, 0, 'nothing shows on clean glass');
  m.puff(); steps(100);
  assert.deepEqual(seen, ['writing', 'shown']); assert.equal(m.lines.length, 1);
  m.wipeAll(); assert.equal(m.state, 'waiting'); assert.equal(m.lines.length, 0);
  m.puff(); steps(100); assert.equal(m.state, 'shown');
  m.resize(0.3); assert.ok(m.lines[0].points.at(-1).x <= 0.15, 'turning the phone fits it again');
});
test('watching your own writing again leaves it as it was', () => {
  const m = createMirror({ calm: true }), i = m.begin({ x: -0.75, y: 0.5 });
  m.grow(i, { x: 0.75, y: 0.5 }); const before = m.lines[0].points;
  m.replay(); m.puff(); for (let k = 0; k < 100; k++) m.step(0.05);
  m.release(); assert.deepEqual(m.lines[0].points, before); m.wipeAll(); assert.equal(m.state, null);
});
test('video is mp4 where the browser can, else webm, else nothing', () => {
  assert.equal(extension(pickKind(() => true)), 'mp4');
  assert.equal(extension(pickKind((k) => k.includes('webm'))), 'webm');
  assert.equal(pickKind(() => false), null);
});
