// What the mirror shows when there is no camera: a tiled bathroom at dusk, one lamp on. Painted loosely, because
// it is only ever seen out of focus.
export function paintRoom(w, h) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = canvas.getContext('2d');
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same room every time
  const spread = Math.min(w, h * 1.5), X = (x) => w / 2 + x * spread, Y = (y) => y * h;
  const glow = (x, y, r, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([t, s]) => g.addColorStop(t, s)); c.fillStyle = g; c.fillRect(0, 0, w, h); };
  const box = (x, y, bw, bh, r, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, bw, bh, r); c.fill(); };
  const lamp = { x: X(0.27), y: Y(0.24) };

  c.fillStyle = '#12353a'; c.fillRect(0, 0, w, h);
  const th = h / 11, tw = th * 2.1;
  for (let row = 0; row < 11; row++) for (let x = (row % 2 ? -tw / 2 : 0); x < w; x += tw) {
    const near = Math.exp(-(((x + tw / 2 - lamp.x) / (h * 0.6)) ** 2) - (((row + 0.5) * th - lamp.y) / (h * 0.55)) ** 2), l = 17 + rand() * 7 + near * 20;
    box(x + 2, row * th + 2, tw - 4, th - 4, 4, `hsl(${186 - near * 26 + rand() * 6} ${46 - near * 14}% ${l}%)`);
    c.fillStyle = `rgb(255 236 200 / ${0.05 + near * 0.3})`; c.fillRect(x + 4, row * th + 3, tw - 8, th * 0.07);
  }
  // The window: last light, and the town switching on.
  const wx = X(-0.4), wy = Y(0.1), ww = spread * 0.27, wh = Math.min(h * 0.47, ww * 1.6), sky = c.createLinearGradient(0, wy, 0, wy + wh);
  [[0, '#28305c'], [0.45, '#7d5a86'], [0.75, '#e58f6d'], [1, '#f6c27c']].forEach(([t, s]) => sky.addColorStop(t, s));
  box(wx - h * 0.02, wy - h * 0.02, ww + h * 0.04, wh + h * 0.04, 8, '#e4d6c0');
  c.save(); c.beginPath(); c.rect(wx, wy, ww, wh); c.clip();
  c.fillStyle = sky; c.fillRect(wx, wy, ww, wh);
  for (let i = 0; i < 17; i++) { const bh = wh * (0.07 + rand() ** 2 * 0.2); c.fillStyle = i % 2 ? '#43344f' : '#33294a'; c.fillRect(wx + (ww * i) / 17, wy + wh - bh, ww / 12, bh); }
  for (let i = 0; i < 30; i++) { c.fillStyle = ['#ffd58a', '#ffb56b', '#fff0cf', '#ff8d6b'][i % 4]; c.beginPath(); c.arc(wx + rand() * ww, wy + wh * (0.8 + rand() * 0.19), h * (0.005 + rand() * 0.007), 0, 7); c.fill(); }
  c.restore();
  c.fillStyle = '#e4d6c0'; c.fillRect(wx + ww / 2 - h * 0.007, wy, h * 0.014, wh); c.fillRect(wx, wy + wh * 0.45, ww, h * 0.012);

  // A shelf with the usual things on it, and a towel.
  const top = Y(0.76);
  box(X(-0.46), top, spread * 0.92, h * 0.032, 4, '#a0653f'); c.fillStyle = '#d79a63'; c.fillRect(X(-0.46), top, spread * 0.92, h * 0.007);
  for (const [x, bw, bh, a, b] of [[-0.4, 0.075, 0.2, '#ef8a68', '#a8432f'], [-0.315, 0.06, 0.13, '#f7dca0', '#c79345'], [-0.25, 0.05, 0.17, '#9cc7bd', '#3c7a72'], [0.02, 0.13, 0.085, '#fbf3e4', '#c9b79a'], [0.17, 0.055, 0.21, '#7a4a34', '#43241a'], [0.24, 0.07, 0.12, '#f3b7a7', '#b9655c']]) {
    const g = c.createLinearGradient(X(x), 0, X(x) + h * bw, 0); g.addColorStop(0, b); g.addColorStop(0.7, a); g.addColorStop(1, b);
    box(X(x), top - h * bh, h * bw, h * bh, h * 0.014, g);
  }
  for (let i = 0; i < 15; i++) { // a plant that likes the steam
    const a = -Math.PI / 2 + (rand() - 0.5) * 2.7, len = h * (0.1 + rand() * 0.15), px = X(0.39), py = top - h * 0.09;
    c.save(); c.translate(px + Math.cos(a) * len * 0.6, py + Math.sin(a) * len * 0.6); c.rotate(a);
    c.fillStyle = `hsl(${130 + rand() * 30} 38% ${20 + rand() * 24}%)`; c.beginPath(); c.ellipse(0, 0, len * 0.5, len * 0.17, 0, 0, 7); c.fill(); c.restore();
  }
  box(X(0.35), top - h * 0.1, spread * 0.08, h * 0.1, 6, '#d8734f');
  c.fillStyle = 'rgb(8 26 30 / .45)'; c.fillRect(0, top + h * 0.032, w, h);

  c.globalCompositeOperation = 'screen';
  glow(lamp.x, lamp.y, h * 0.95, [[0, 'rgb(255 190 105 / .85)'], [0.12, 'rgb(255 160 75 / .42)'], [0.45, 'rgb(220 110 50 / .13)'], [1, 'rgb(0 0 0 / 0)']]);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#d9a866'; c.fillRect(lamp.x - h * 0.005, 0, h * 0.01, lamp.y);
  c.fillStyle = '#fff3d6'; c.beginPath(); c.arc(lamp.x, lamp.y, h * 0.062, 0, 7); c.fill();
  return canvas;
}
