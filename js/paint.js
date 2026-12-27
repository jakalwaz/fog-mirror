// Draws the mirror with WebGL2: the room, fog made of thousands of small lenses, and water where a finger has been.
import { COLS, ROWS, smooth } from './glass.js';
import { paintRoom } from './room.js';
import * as code from './shaders.js';

const LONGEST = 1600, LOOK = 900; // droplets are sized for a mirror this many pixels tall
const FLOATS = 7;

export function viewOf(canvas, detail) {
  const box = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio, LONGEST / Math.max(box.width, box.height)) * detail;
  return { w: Math.max(2, Math.round(box.width * k)), h: Math.max(2, Math.round(box.height * k)) };
}

export function createPaint(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no WebGL2');

  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
    ['at', 'ends', 'kind'].forEach((name, i) => gl.bindAttribLocation(p, i, name));
    gl.bindAttribLocation(p, 1, 'bead');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join());
    const at = new Map();
    return { p, at: (name) => { if (!at.has(name)) at.set(name, gl.getUniformLocation(p, name)); return at.get(name); } };
  }
  const passes = { copy: program(code.FULL, code.COPY), blur: program(code.FULL, code.BLUR), drops: program(code.FULL, code.DROPLETS), stroke: program(code.STROKE_AT, code.STROKE), glass: program(code.FULL, code.GLASS), bead: program(code.BEAD_AT, code.BEAD) };

  function texture(filter = gl.LINEAR) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function target(filter) { return { t: texture(filter), f: gl.createFramebuffer(), w: 0, h: 0 }; }
  function fitTarget(x, w, h) {
    Object.assign(x, { w: Math.max(1, Math.ceil(w)), h: Math.max(1, Math.ceil(h)) });
    gl.bindTexture(gl.TEXTURE_2D, x.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, x.w, x.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, x.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x.t, 0);
  }
  const room = target(), soft = target(), softB = target(), haze = target(), hazeB = target(), strokes = target(), fine = target(gl.NEAREST), beads = target(gl.NEAREST);
  const source = texture(), fogTex = texture(), fogBytes = new Uint8Array(COLS * ROWS);

  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  function shape(...sizes) { // the square, and the numbers that change for each copy of it
    const v = gl.createVertexArray(), data = gl.createBuffer(), stride = sizes.reduce((a, b) => a + b, 0) * 4; let from = 0;
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, data);
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, stride, from); gl.vertexAttribDivisor(i + 1, 1); from += n * 4; });
    return { v, data };
  }
  const full = shape(), bits = shape(4, 3), heads = shape(4);

  let view = { w: 0, h: 0 }, unit = 1, drawnLines = null, frameTime = -1, wasVideo = null;

  function pass(name, to, textures, numbers = {}) {
    const { p, at } = passes[name];
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f ?? null); gl.viewport(0, 0, to?.w ?? view.w, to?.h ?? view.h);
    Object.entries(textures).forEach(([key, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(at(key), i); });
    for (const [key, v] of Object.entries(numbers)) { const n = [v].flat(); gl[`uniform${n.length}f`](at(key), ...n); }
  }
  const cover = () => { gl.bindVertexArray(full.v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  function blur(x, y, spread) { pass('blur', y, { from: x.t }, { dir: [spread / x.w, 0] }); cover(); pass('blur', x, { from: y.t }, { dir: [0, spread / x.h] }); cover(); }

  function lookAt(picture, crop, flip) {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, source); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    pass('copy', room, { from: source }, { crop, flip }); cover();
  }
  function soften() {
    pass('copy', soft, { from: room.t }, { crop: [1, 1], flip: 1 }); cover(); blur(soft, softB, 1);
    pass('copy', haze, { from: soft.t }, { crop: [1, 1], flip: 1 }); cover(); blur(haze, hazeB, 1.2); blur(haze, hazeB, 2.2);
  }

  function size(detail = 1) {
    view = viewOf(canvas, detail); unit = Math.max(0.8, Math.min(view.h, view.w * 1.3) / LOOK);
    Object.assign(canvas, { width: view.w, height: view.h });
    for (const [x, by] of [[room, 1], [strokes, 1], [fine, 1], [beads, 1], [soft, 4], [softB, 4], [haze, 12], [hazeB, 12]]) fitTarget(x, view.w / by, view.h / by);
    for (const [x, coarse] of [[fine, 0], [beads, 1]]) { pass('drops', x, {}, { size: [view.w, view.h], unit, coarse }); cover(); }
    drawnLines = null; wasVideo = null; frameTime = -1;
  }

  function picture(video) {
    if (video && video.videoWidth) {
      if (wasVideo === video && video.currentTime === frameTime) return;
      const k = Math.max(view.w / video.videoWidth, view.h / video.videoHeight);
      lookAt(video, [view.w / (video.videoWidth * k), view.h / (video.videoHeight * k)], -1);
      frameTime = video.currentTime; wasVideo = video;
    } else {
      if (wasVideo === 'room') return;
      lookAt(paintRoom(view.w, view.h), [1, 1], 1);
      const spare = target(); fitTarget(spare, view.w, view.h); for (const spread of [600, 420, 300]) blur(room, spare, view.h / spread);
      gl.deleteTexture(spare.t); gl.deleteFramebuffer(spare.f);
      wasVideo = 'room';
    }
    soften();
  }

  const rounded = new WeakMap(); // finished lines do not change, so round them once
  function drawStrokes(lines) {
    const paths = lines.filter((l) => l.clean > 0.01).map((l) => { if (!rounded.has(l.points)) rounded.set(l.points, smooth(l.points)); return [l, rounded.get(l.points)]; });
    const count = paths.reduce((s, [, p]) => s + Math.max(1, p.length - 1), 0), data = new Float32Array(count * FLOATS); let i = 0;
    for (const [l, p] of paths) for (let k = 0; k < Math.max(1, p.length - 1); k++, i += FLOATS) {
      const a = p[k], b = p[k + 1] ?? a, wet = Math.max(0, (l.clean - l.oil) / (1 - l.oil));
      data.set([a.x, a.y, b.x, b.y, l.width, l.clean, wet], i);
    }
    pass('stroke', strokes, {}, { aspect: view.w / view.h });
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, bits.data); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.bindVertexArray(bits.v);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  }

  function frame({ video, fog, strokes: lines, drips, pulse }) {
    if (gl.isContextLost()) return;
    picture(video);
    if (!drawnLines || lines.length !== drawnLines.length || lines.some((l, i) => l !== drawnLines[i])) { drawStrokes(lines); drawnLines = lines; }
    for (let i = 0; i < fog.length; i++) fogBytes[i] = fog[i] * 255;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fogTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, COLS, ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, fogBytes);
    const aspect = view.w / view.h;
    pass('glass', null, { room: room.t, soft: soft.t, haze: haze.t, fog: fogTex, fine: fine.t, beads: beads.t, strokes: strokes.t }, { size: [view.w, view.h], unit, aspect, pulse });
    cover();
    if (!drips.length) return;
    pass('bead', null, { soft: soft.t }, { aspect });
    gl.bindBuffer(gl.ARRAY_BUFFER, heads.data); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(drips.flatMap((d) => [d.x, d.y, d.r * d.grown, 0.12 + d.v * 2.2])), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(heads.v);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drips.length); gl.disable(gl.BLEND);
  }

  size();
  return { size, frame, view: () => view };
}
