// What a hand or a face is doing, from the points the tracker finds. No camera or page in here, so it can be tested.
const WRIST = 0, THUMB = 4, PALM = 9, KNUCKLES = [6, 10, 14, 18];
const INDEX = [5, 6, 7, 8], MIDDLE = [9, 10, 11, 12], RING = [13, 14, 15, 16], LITTLE = [17, 18, 19, 20];
// How straight a finger is: 1 is straight, about 0.5 is curled into the palm.
export const STRAIGHT = 0.86, CURLED = 0.72; // a pointing finger is straighter than the first, the folded ones less than the second
const OPEN = 0.96;
// Finger and thumb together write too. The gap is measured against the palm, so it works near and far.
const PINCH = 0.3, APART = 0.75;
// touch: 0 is nowhere near writing, 1 starts a line. It has to fall to HOLD before the line stops, or lines would break up.
// If writing starts by itself, lower CURLED a little. If it will not start, raise it.
export const START = 1, HOLD = 0.5;
export const MOUTH_OPEN = 0.35, BREATH_SECONDS = 0.25; // a held open mouth, not talking

const part = (v, from, to) => Math.min(1, Math.max(0, (v - from) / (to - from)));
function straight(world, [a, b, c, d]) {
  const far = (i, j) => Math.hypot(world[i].x - world[j].x, world[i].y - world[j].y, world[i].z - world[j].z);
  return far(a, d) / (far(a, b) + far(b, c) + far(c, d) || 1);
}
// points: places in the picture. world: the same points in space, so a finger aimed at the screen does not look short.
export function readHand(points, world, aspect) {
  const gap = (a, b) => Math.hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y), size = gap(WRIST, PALM) || 1;
  const middle = (...ids) => ({ x: ids.reduce((s, i) => s + points[i].x, 0) / ids.length, y: ids.reduce((s, i) => s + points[i].y, 0) / ids.length });
  const [index, second, third, last] = [INDEX, MIDDLE, RING, LITTLE].map((f) => straight(world, f)), folded = Math.max(second, third);
  if (Math.max(index, folded, last) < CURLED) return { fist: true, touch: 0, at: middle(...KNUCKLES), size };
  const point = index > STRAIGHT ? part(folded, OPEN, CURLED) : 0, tip = points[INDEX[3]], meet = middle(THUMB, INDEX[3]);
  const pinch = part(gap(THUMB, INDEX[3]) / size, APART, PINCH), slide = pinch > point ? pinch : 0; // a pinch writes where finger and thumb meet
  return { fist: false, touch: Math.max(point, pinch), at: { x: tip.x + (meet.x - tip.x) * slide, y: tip.y + (meet.y - tip.y) * slide }, size };
}

// Turns jumpy readings into one steady hand: hover, write or wipe. A change has to last a moment before it counts,
// and a hand that drops out for a few frames is still there.
// Curling the finger to end a letter looks just like a fist, so soon after writing a fist only lifts, until it is held.
const LOST = 0.3, WAIT = { write: 0.06, hover: 0.09, wipe: 0.12 }, JUST_WROTE = 1.2, HELD_FIST = 0.7;
export const NO_HAND = { mode: 'away', at: null, size: 0, touch: 0, want: null, since: 0, wrote: -9, speed: 0, t: 0 };
export function steady(was, hand, t) {
  if (!hand) return was.mode !== 'away' && t - was.t < LOST ? was : { ...NO_HAND, wrote: was.wrote };
  const mode = hand.fist ? 'wipe' : hand.touch >= (was.mode === 'write' ? HOLD : START) ? 'write' : 'hover';
  if (was.mode === 'away') return { ...NO_HAND, wrote: was.wrote, mode: 'hover', at: hand.at, size: hand.size, touch: hand.touch, want: mode, since: t, t };
  const since = mode === was.want ? was.since : t, held = t - since;
  const next = mode === was.mode ? mode
    : mode === 'wipe' && since - was.wrote < JUST_WROTE && held < HELD_FIST ? (was.mode === 'write' && held >= WAIT.hover ? 'hover' : was.mode)
      : held >= WAIT[mode] ? mode : was.mode;
  // While it decides whether the finger has lifted, the point stays put, so a line does not end in a hook.
  const undecided = was.mode === 'write' && mode !== 'write' && next === 'write';
  const moved = undecided ? { at: was.at, speed: 0 } : calm(was, hand.at, Math.max(0.001, t - was.t));
  return { mode: next, ...moved, size: hand.size, touch: hand.touch, want: mode, since, wrote: next === 'write' ? t : was.wrote, t };
}
// Smooths more when the hand is slow (that is when shaking shows) and less when it is quick (that is when lag shows).
const SLOW = 1.6, QUICK = 5;
function calm(was, to, dt) {
  const ease = (hz) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
  const speed = was.speed + (Math.hypot(to.x - was.at.x, to.y - was.at.y) / dt - was.speed) * ease(1.5), k = ease(SLOW + QUICK * speed);
  return { speed, at: { x: was.at.x + (to.x - was.at.x) * k, y: was.at.y + (to.y - was.at.y) * k } };
}

export const jawOpen = (shapes) => shapes?.categories.find((c) => c.categoryName === 'jawOpen')?.score ?? 0;

// Camera picture to mirror: flipped, and cropped to fill.
export function place(p, video, view) {
  const k = Math.max(view.w / video.w, view.h / video.h) / view.h;
  return { x: (0.5 - p.x) * video.w * k, y: 0.5 + (p.y - 0.5) * video.h * k };
}
