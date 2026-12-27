import * as glass from './glass.js';
import { BREATH_SECONDS, MOUTH_OPEN, NO_HAND, place, steady } from './gestures.js';
import { createMirror } from './mirror.js';
import { createPaint } from './paint.js';
import { createFlat } from './flat.js';
import { film } from './record.js';
import { createSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const video = $('video'), page = document.body, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const online = location.protocol === 'https:' && !/^(localhost|127\.)/.test(location.hostname);
const HOLD = 0.24, STILL = 0.012, SMALL = glass.LINE * 0.42, FILM_AFTER = 2600;
const LOST = {
  NotAllowedError: 'The camera is blocked for this page.',
  NotFoundError: 'There is no camera here.',
  NotReadableError: 'Another app is using the camera.',
};

let canvas = $('mirror'), paint;
try { paint = createPaint(canvas); } catch (e) {
  console.info('Drawing the plain mirror instead:', e.message);
  const clean = canvas.cloneNode(); canvas.replaceWith(clean); canvas = clean; // a canvas keeps the first kind of drawing it was given
  paint = createFlat(canvas);
}

let letter = glass.unpack(location.hash), live = false, look = null, before = performance.now(), breathing = 0, shutter = null, filming = null;
let hand = NO_HAND, mouth = null, held = 0, follow = null, inked = null, press = null, keys = null, rubbed = 0;
const sound = createSound();
const mirror = createMirror({ calm, happen(what) {
  if (what === 'drip') sound.drip();
  if (what === 'writing' && page.dataset.stage === 'waiting') { stage('revealing'); sound.chime(); }
  if (what === 'shown' && page.dataset.stage === 'revealing') setTimeout(() => { if (page.dataset.stage === 'revealing') stage('read'); }, 1800);
  if (what === 'shown' && page.dataset.stage === 'own') mirror.release();
} });

const say = (text) => { if ($('say').textContent !== text) $('say').textContent = text; };
const stage = (name) => {
  page.dataset.stage = name;
  if (name === 'waiting') call();
  if (name === 'revealing') say('');
  if (name === 'read') say(mirror.lines[0]?.width < SMALL && innerHeight > innerWidth ? 'Turn your phone sideways to see it bigger.' : '');
};
const aspect = () => paint.view().w / paint.view().h;

// One thing at a time: what to do next is only said until it has been done.
let learned = 0;
const LESSONS = () => (look ? ['Open your mouth and breathe on the glass.', 'Point one finger to write. Open your hand to stop.', 'Close your fist to wipe.'] : ['Hold a finger still on the glass to breathe on it.', 'Now write in the fog.', '']);
const teach = () => say(LESSONS()[learned] ?? '');
const learn = (n) => { if (page.dataset.stage === 'own' && learned === n) { learned = n + 1; teach(); } };
function call() { say(look ? 'Open your mouth wide and breathe on the glass.' : 'Hold a finger on the glass to breathe on it.'); }

// Written on the welcome by hand, as a first look at what it does.
const HEART = Array.from({ length: 73 }, (_, i) => { const t = (i / 72) * 2 * Math.PI; return { x: 0.0125 * 16 * Math.sin(t) ** 3, y: 0.34 - 0.0125 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) }; });

const toGlass = (p) => place(p, { w: video.videoWidth, h: video.videoHeight }, paint.view());
function noticed(seen, t) {
  hand = steady(hand, seen.hand && { ...seen.hand, at: toGlass(seen.hand.at) }, t);
  mouth = seen.mouth && { at: toGlass(seen.mouth.at), open: seen.mouth.open };
}

function exhale(at, dt, seconds) {
  mirror.breathe(at, dt, seconds); breathing = 1;
  if (seconds > 1) learn(0);
}
function lift() { if (inked !== null) { mirror.finish(inked); inked = null; learn(1); } }

const wiper = () => Math.min(0.2, Math.max(0.09, hand.size * 0.8));

function useHand(dt) {
  held = mouth && mouth.open > MOUTH_OPEN ? held + dt : 0;
  if (held > BREATH_SECONDS) exhale(mouth.at, dt, held - BREATH_SECONDS);
  if (hand.mode === 'away') { lift(); follow = null; return; }
  // The tracker sees 15 to 30 pictures a second; gliding between them keeps the line smooth.
  const k = 1 - Math.exp(-dt * 24);
  follow = follow ? { x: follow.x + (hand.at.x - follow.x) * k, y: follow.y + (hand.at.y - follow.y) * k } : hand.at;
  const locked = mirror.state === 'waiting' || mirror.state === 'writing';
  if (hand.mode === 'write' && !locked) { if (inked === null) inked = mirror.begin(follow); else mirror.grow(inked, follow); } else lift();
  if (hand.mode === 'wipe' && mirror.state !== 'writing' && page.dataset.stage !== 'revealing') { mirror.wipe(follow, wiper()); learn(2); }
}

function usePress(dt, now) {
  if (!press) return;
  if (press.line === null && !press.breath && now - press.since > HOLD * 1000) press = { ...press, breath: 0.001 };
  if (press.breath) { press = { ...press, breath: press.breath + dt }; exhale(press.at, dt, press.breath); }
}

function showMarker() {
  const at = keys?.at ?? (live && follow), m = $('finger');
  const mode = keys ? (keys.line !== null ? 'write' : 'hover') : hand.mode;
  m.hidden = !at || !$('welcome').hidden || mirror.state === 'writing';
  if (m.hidden) return;
  const h = canvas.clientHeight, close = mode === 'write' ? 1 : keys ? 0.4 : Math.min(1, hand.touch);
  m.dataset.mode = mode;
  m.style.transform = `translate(${canvas.clientWidth / 2 + at.x * h}px, ${at.y * h}px)`;
  m.style.setProperty('--ring', `${(mode === 'wipe' ? wiper() * 2 * h : 58 - close * 31).toFixed(1)}px`);
}

// While a message waits, a patch of mist comes and goes where the breath should land.
function pulse(now) {
  if (page.dataset.stage !== 'waiting' || !$('welcome').hidden && !letter) return [0, 0, 1, 0];
  const at = mouth?.at ?? { x: 0, y: 0.42 }, beat = calm ? 0.7 : 0.5 - 0.5 * Math.cos((now / 1000) * 1.5);
  return [at.x, at.y, Math.min(0.23, aspect() * 0.38) * (0.8 + beat * 0.35), 0.55 + beat * 0.45];
}

// A device that cannot draw this many droplets smoothly gets fewer pixels, once or twice, rather than a jerky mirror.
let pace = 16, slowSince = 0, detail = 1;
function keepUp(ms) {
  if (ms > 500) return; // the page was in the background
  pace += (ms - pace) * 0.05; slowSince = pace > 27 ? slowSince + ms : 0;
  if (slowSince < 2000 || detail < 0.5) return;
  detail *= 0.7; slowSince = 0; pace = 16; paint.size(detail); console.info('Drawing with less detail to stay smooth.');
}

function tick(now) {
  const dt = Math.min(0.05, (now - before) / 1000);
  keepUp(now - before); before = now; breathing = Math.max(0, breathing - dt * 4);
  if (live) { look?.(); useHand(dt); }
  usePress(dt, now);
  const size = mirror.lines.reduce((s, l) => s + l.points.length, 0);
  mirror.step(dt, $('welcome').hidden);
  sound.breath(breathing);
  sound.rub(size > rubbed && rubbed ? (size - rubbed) / 5 : 0); rubbed = size;
  page.classList.toggle('busy', inked !== null || press !== null);
  showMarker();
  paint.frame({ video: live ? video : null, fog: mirror.fog, strokes: mirror.strokes, drips: mirror.drips, pulse: pulse(now) });
  if (shutter) { const save = shutter; shutter = null; canvas.toBlob(save, 'image/png'); } // straight after drawing, while the picture is there
  requestAnimationFrame(tick);
}

function begin(problem = '') {
  $('welcome').hidden = true; $('controls').hidden = false;
  if (letter) { mirror.hide(letter); stage('waiting'); } else { mirror.forget(); stage('own'); teach(); }
  if (problem) say(`${problem} ${$('say').textContent}`);
  canvas.focus({ preventScroll: true });
}

async function cameraOn() {
  $('on').disabled = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('needs a secure address');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
    video.srcObject = stream;
    await video.play();
    stream.getVideoTracks()[0].addEventListener('ended', () => { live = false; look = null; hand = NO_HAND; mouth = follow = null; lift(); say(`The camera stopped. ${LESSONS()[0]}`); }, { once: true });
    live = true;
  } catch (e) { begin(LOST[e.name] ?? 'The camera did not start.'); return; }
  begin();
  try { look = await (await import('./track.js')).startTracking(video, noticed); } catch (e) {
    console.warn('Tracking did not start:', e.message); say(`This device cannot follow your hands. ${$('say').textContent}`); return;
  }
  if (page.dataset.stage === 'waiting') call(); else if (page.dataset.stage === 'own') teach();
}

function save(blob, name) {
  if (!blob) { say('That could not be saved. Please try again.'); return; }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
}

// Breathe it all in again from clean glass: the fog, then the writing, in the order it was made.
function again() {
  if (letter) mirror.hide(letter); else mirror.replay();
  mirror.puff();
}
const shown = () => new Promise((ready) => { const wait = setInterval(() => { if (mirror.state === 'waiting' || mirror.state === 'writing') return; clearInterval(wait); ready(); }, 100); });
async function saveVideo() {
  $('keep').close();
  if (filming) return;
  if (!mirror.lines.length) { say('Write something in the fog first.'); return; }
  const track = sound.track(); filming = film(canvas, track);
  if (!filming) { say('This browser cannot make videos. Save a picture instead.'); return; }
  page.classList.add('filming'); say('Filming your mirror.');
  again();
  try {
    await shown(); await new Promise((r) => setTimeout(r, FILM_AFTER));
    save(await filming.stop(), filming.name); say('Video saved.');
  } catch { say('The video did not work. Please try again.'); }
  filming = null; page.classList.remove('filming');
  setTimeout(() => { if ($('say').textContent === 'Video saved.') say(''); }, 4000);
}

$('on').addEventListener('click', cameraOn);
$('without').addEventListener('click', () => begin());
$('breathe').addEventListener('click', () => { mirror.puff(); breathing = 1; learn(0); });
$('wipe').addEventListener('click', () => { lift(); mirror.wipeAll(); if (mirror.state === 'waiting' && letter) stage('waiting'); });
$('again').addEventListener('click', again);
$('reply').addEventListener('click', () => { letter = null; history.replaceState(null, '', location.pathname + location.search); mirror.forget(); stage('own'); teach(); });
$('save').addEventListener('click', () => $('keep').showModal());
$('picture').addEventListener('click', () => { $('keep').close(); shutter = (blob) => save(blob, 'fog-mirror.png'); });
$('film').addEventListener('click', saveVideo);
$('sound').addEventListener('click', async () => {
  try { const on = await sound.toggle(); $('sound').setAttribute('aria-pressed', on); } catch { say('Sound does not work in this browser.'); }
});
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());

$('send').addEventListener('click', () => {
  const written = mirror.lines, hash = written.length ? glass.pack(written) : '';
  if (!glass.unpack(hash)) { say(written.length ? 'That is too much writing for one link. Wipe some away.' : 'Write something in the fog first.'); return; }
  $('look').href = location.origin + location.pathname + hash;
  $('where').textContent = online ? 'Anyone with the link can read it.' : 'This page is only on your computer for now, so the link will not open on another phone.';
  $('hidden').showModal();
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('look').href); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Could not copy'; }
  setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2000);
});

// A finger or a mouse. On clear glass, holding still breathes; moving, or touching fog, writes.
const spot = (e) => { const b = canvas.getBoundingClientRect(); return { x: (e.clientX - b.left - b.width / 2) / b.height, y: (e.clientY - b.top) / b.height }; };
canvas.addEventListener('pointerdown', (e) => {
  if (!$('welcome').hidden || !e.isPrimary || e.button || mirror.state === 'writing') return;
  canvas.setPointerCapture(e.pointerId); keys = null;
  const at = spot(e), waiting = mirror.state === 'waiting';
  press = { at, since: performance.now(), breath: waiting ? 0.001 : 0, line: !waiting && mirror.fogAt(at) > 0.25 ? mirror.begin(at) : null };
});
canvas.addEventListener('pointermove', (e) => {
  if (!press || !e.isPrimary) return;
  const path = (e.getCoalescedEvents?.() ?? []).map(spot), at = spot(e);
  if (!press.breath && press.line === null && Math.hypot(at.x - press.at.x, at.y - press.at.y) > STILL) press = { ...press, line: mirror.begin(press.at) };
  if (press.line !== null) for (const p of path.length ? path : [at]) mirror.grow(press.line, p);
  if (press.breath || press.line !== null) press = { ...press, at };
});
for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => {
  if (press && press.line !== null) { mirror.finish(press.line); learn(1); }
  press = null;
});

// The same with a keyboard: arrows move the finger, space puts it down and lifts it, B breathes.
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
canvas.addEventListener('keydown', (e) => {
  if (!$('welcome').hidden) return;
  if (e.key === 'b' || e.key === 'B') { $('breathe').click(); return; }
  if (!ARROWS[e.key] && e.key !== ' ') return;
  e.preventDefault();
  keys ??= { at: { x: 0, y: 0.5 }, line: null };
  if (e.key === ' ') {
    if (mirror.state === 'waiting') { $('breathe').click(); return; }
    if (keys.line !== null) { mirror.finish(keys.line); learn(1); keys = { ...keys, line: null }; } else keys = { ...keys, line: mirror.begin(keys.at) };
    return;
  }
  const [dx, dy] = ARROWS[e.key], step = e.shiftKey ? 0.006 : 0.014, edge = aspect() / 2;
  keys = { ...keys, at: { x: Math.min(edge, Math.max(-edge, keys.at.x + dx * step)), y: Math.min(1, Math.max(0, keys.at.y + dy * step)) } };
  if (keys.line !== null) mirror.grow(keys.line, keys.at);
});
canvas.addEventListener('blur', () => { if (keys && keys.line !== null) mirror.finish(keys.line); keys = null; });

addEventListener('resize', () => { paint.size(detail); mirror.resize(aspect()); });
addEventListener('hashchange', () => location.reload());
canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => { paint = createPaint(canvas); });

mirror.resize(aspect());
if (letter) {
  $('invite').textContent = 'Someone wrote on this mirror for you.'; $('more').textContent = 'You can only see it if you breathe on the glass.';
  $('without').textContent = 'Use a finger instead'; stage('waiting'); say('');
} else {
  const aside = innerHeight <= 520 ? -aspect() / 4 : 0, points = HEART.map((p) => ({ x: p.x + aside, y: p.y + (aside ? 0.14 : 0) })); // beside the words on a short screen
  mirror.hide([{ ...glass.newLine(points[0], glass.LINE * 1.25), points }]); mirror.steam(0.97); stage('hello');
}
requestAnimationFrame(tick);
