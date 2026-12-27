// The plain way to draw the mirror, for browsers without WebGL2: a blurred room with clear lines cut through it.
import { COLS, ROWS } from './glass.js';
import { viewOf } from './paint.js';
import { paintRoom } from './room.js';

const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');

function trace(c, line, view) {
  const at = (p) => [view.w / 2 + p.x * view.h, p.y * view.h], pts = line.points.map(at);
  c.lineWidth = line.width * view.h; c.lineCap = c.lineJoin = 'round';
  c.beginPath(); c.moveTo(...pts[0]);
  if (pts.length === 1) c.lineTo(...pts[0]);
  // Curve through the middles, so a line from a hand is not made of corners.
  for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  if (pts.length > 1) c.lineTo(...pts.at(-1));
  c.stroke();
}

export function createFlat(canvas) {
  const out = canvas.getContext('2d'), grid = sheet(COLS, ROWS), small = sheet(2, 2), middle = sheet(2, 2), tiny = sheet(2, 2), mist = sheet(2, 2);
  const cells = grid.createImageData(COLS, ROWS);
  let view = { w: 0, h: 0 }, back = null;

  function size(detail = 1) {
    view = viewOf(canvas, detail);
    for (const [c, by] of [[out, 1], [mist, 1], [small, 5], [middle, 11], [tiny, 24]]) Object.assign(c.canvas, { width: Math.ceil(view.w / by), height: Math.ceil(view.h / by) });
    back = paintRoom(view.w, view.h);
  }

  function frame({ video, fog, strokes }) {
    const { w, h } = view;
    if (video?.videoWidth) {
      const k = Math.max(w / video.videoWidth, h / video.videoHeight), vw = video.videoWidth * k, vh = video.videoHeight * k;
      out.setTransform(-1, 0, 0, 1, w, 0);
      out.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh);
      out.setTransform(1, 0, 0, 1, 0, 0);
    } else out.drawImage(back, 0, 0);

    // Shrinking and growing the picture is a blur that every browser does quickly.
    const steps = [[small, canvas], [middle, small.canvas], [tiny, middle.canvas], [middle, tiny.canvas], [small, middle.canvas], [mist, small.canvas]];
    mist.globalCompositeOperation = 'source-over'; mist.globalAlpha = 1;
    for (const [c, from] of steps) { c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, c.canvas.width, c.canvas.height); }
    mist.fillStyle = 'rgb(224 233 236 / .6)'; mist.fillRect(0, 0, w, h);

    for (let i = 0; i < fog.length; i++) cells.data[i * 4 + 3] = fog[i] * 255;
    grid.putImageData(cells, 0, 0);
    mist.globalCompositeOperation = 'destination-in'; mist.imageSmoothingQuality = 'high';
    mist.drawImage(grid.canvas, 0, 0, w, h);
    mist.globalCompositeOperation = 'destination-out';
    for (const line of strokes) { mist.globalAlpha = line.clean; trace(mist, line, view); }
    out.drawImage(mist.canvas, 0, 0);
  }

  size();
  return { size, frame, view: () => view };
}
