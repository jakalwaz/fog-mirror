// The mirror as the graphics chip draws it. In every pass y runs down from the top, as it does on the glass.
const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.7)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
`;
// Lens of water: the room upside down inside it, dark where it bends most, a glint where the lamp is.
const WATER = `
vec3 water(sampler2D room, vec2 at, vec2 n, float wide) {
  float l = dot(n, n);
  vec3 seen = texture(room, at - n * wide * (.55 + .45 * l)).rgb;
  float lit = .5 + .5 * dot(n, normalize(vec2(-.45, .9)));
  seen *= mix(.62, 1.32, lit) * (1. - .5 * l * l);
  float glint = smoothstep(.34, .1, length(n - vec2(.36, -.46)));
  return seen + vec3(1., .96, .88) * glint * .75;
}
`;

export const FULL = `#version 300 es
in vec2 at; out vec2 uv;
void main() { uv = at; gl_Position = vec4(at * 2. - 1., 0, 1); }`;

export const COPY = `${HEAD}
uniform sampler2D from; uniform vec2 crop; uniform float flip;
in vec2 uv; out vec4 o;
void main() { vec2 p = (uv - .5) * crop; o = vec4(texture(from, vec2(p.x * flip, p.y) + .5).rgb, 1); }`;

export const BLUR = `${HEAD}
uniform sampler2D from; uniform vec2 dir;
in vec2 uv; out vec4 o;
void main() {
  vec3 c = texture(from, uv).rgb * .1964826;
  c += (texture(from, uv + dir * 1.4117647).rgb + texture(from, uv - dir * 1.4117647).rgb) * .2969069;
  c += (texture(from, uv + dir * 3.2941176).rgb + texture(from, uv - dir * 3.2941176).rgb) * .0944704;
  c += (texture(from, uv + dir * 5.1764706).rgb + texture(from, uv - dir * 5.1764706).rgb) * .0103814;
  o = vec4(c, 1);
}`;

// Drawn once for each screen size: where every droplet sits. Each pixel holds its place inside the droplet that
// covers it (rg), how big that droplet is (b) and a number of its own (a).
export const DROPLETS = `${HEAD}
uniform vec2 size; uniform float unit, coarse;
in vec2 uv; out vec4 o;
vec4 best(vec2 p, float cell, float small, float big, float keep, float seed) {
  vec4 b = vec4(0); float near = 1.;
  vec2 g = floor(p / cell);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 id = g + vec2(x, y) + seed; vec2 h = hash2(id);
    float k = hash(id + 5.1); if (k > keep) continue;
    vec2 c = (g + vec2(x, y) + .5 + (h - .5) * .85) * cell;
    float r = mix(small, big, pow(hash(id + 9.3), 2.2));
    vec2 q = (p - c) / r; float l = length(q);
    if (l < near) { near = l; b = vec4(q, r, k / keep); }
  }
  return b;
}
void main() {
  vec2 p = uv * size / unit;
  p += (vec2(noise(p * .22), noise(p * .22 + 40.)) - .5) * 2.4; // no drop on glass is quite round
  vec4 d;
  if (coarse > .5) {
    d = best(p, 7.2, 1.5, 4.6, .92, 3.);
    if (d.z == 0.) d = best(p, 4.6, .8, 2.2, .8, 31.);
  } else {
    float patchy = noise(p * .012 + 3.);
    d = best(p, 28., 2.6, 8., .06 + .22 * patchy, 11.);
    if (d.z == 0.) d = best(p, 11., 1.6, 4., .34 + .3 * patchy, 57.);
    if (d.z == 0.) d = best(p, 5.6, 1.1, 2.7, .85, 91.);
    if (d.z == 0.) d = best(p, 3., .7, 1.5, .9, 133.);
  }
  o = vec4(d.xy * .5 + .5, d.z / 12., d.w);
}`;

// Every bit of a line is a round-ended stroke. The largest value wins, so they join without seams.
// r: 1 in the middle of a line, .5 at its edge. g: how clear the glass is. b: how wet the edge still is.
export const STROKE_AT = `#version 300 es
in vec2 at; in vec4 ends; in vec3 kind;
uniform float aspect;
out vec2 p; flat out vec4 e; flat out vec3 k;
void main() {
  float r = kind.x;
  vec2 along = ends.zw - ends.xy; float len = length(along);
  along = len > 1e-5 ? along / len : vec2(1, 0);
  vec2 side = vec2(-along.y, along.x), q = at * 2. - 1.;
  p = mix(ends.xy, ends.zw, at.x) + along * q.x * r + side * q.y * r;
  e = ends; k = kind;
  gl_Position = vec4(p.x / aspect * 2., p.y * 2. - 1., 0, 1);
}`;
export const STROKE = `${HEAD}
in vec2 p; flat in vec4 e; flat in vec3 k; out vec4 o;
void main() {
  vec2 a = p - e.xy, b = e.zw - e.xy;
  float t = clamp(dot(a, b) / max(dot(b, b), 1e-9), 0., 1.), d = length(a - b * t);
  d += ((noise(p * 46.) - .5) * .2 + (noise(p * 150.) - .5) * .12) * k.x * .5;
  float v = 1. - d / k.x, w = fwidth(v);
  o = vec4(max(v, 0.), k.y * smoothstep(.5 - w, .5 + w, v), k.z * step(.12, v), 1);
}`;

export const GLASS = `${HEAD}${WATER}
uniform sampler2D room, soft, haze, fog, fine, beads, strokes;
uniform vec2 size; uniform float unit, aspect; uniform vec4 pulse;
in vec2 uv; out vec4 o;

float steam(vec2 q) {
  float f = texture(fog, q).r;
  vec2 m = vec2((q.x - .5) * aspect, q.y);
  f = max(f, pulse.w * exp(-dot(m - pulse.xy, m - pulse.xy) / (pulse.z * pulse.z)));
  float cloud = noise(m * 5.) * .55 + noise(m * 13. + 7.) * .3 + noise(m * 37.) * .15;
  return clamp(f + (cloud - .5) * 1.5 * f * (1. - f), 0., 1.);
}

void main() {
  vec2 q = vec2(uv.x, 1. - uv.y), px = q * size, one = 1. / size;
  ivec2 cell = ivec2(px);
  vec4 s = texture(strokes, q);
  float f = steam(q), left = f * (1. - s.g);

  // Water pushed aside by the finger stands up along the edge and bends what is behind it.
  vec2 slope = vec2(texture(strokes, q + vec2(one.x * 1.5, 0)).r - texture(strokes, q - vec2(one.x * 1.5, 0)).r,
                    texture(strokes, q + vec2(0, one.y * 1.5)).r - texture(strokes, q - vec2(0, one.y * 1.5)).r);
  float ridge = exp(-pow((s.r - .5) / .07, 2.)) * s.b * smoothstep(.05, .4, f);
  vec2 lean = slope / max(length(slope), 1e-4) * step(1e-4, length(slope));
  float film = s.g * smoothstep(.1, .5, f);
  vec2 wobble = (vec2(noise(px / unit * .05), noise(px / unit * .05 + 9.)) - .5) * film * 5. * unit * one;
  vec3 sharp = texture(room, q + wobble + lean * ridge * 14. * unit * one).rgb;

  sharp *= 1. - .16 * film; // a wet stripe is darker than dry glass

  // Fog: the room as a glow, plus light caught in the mist itself.
  vec3 glow = texture(haze, q).rgb, near = texture(soft, q).rgb;
  float light = dot(glow, vec3(.3, .55, .15));
  vec3 mist = glow * .6 + near * .08 + vec3(.84, .89, .90) * (.31 + .15 * light);
  mist *= .955 + .09 * hash(floor(px / max(1., unit * .8)));
  vec3 c = mix(sharp, near, smoothstep(0., .3, left) * .8);
  c = mix(c, mist, smoothstep(.0, .75, left) * .93);

  // Condensation. A droplet is there or not as a whole, so ask at its middle.
  vec4 d = texelFetch(fine, cell, 0); float r = d.b * 12. * unit;
  if (d.b > 0.) {
    vec2 n = d.rg * 2. - 1., mid = q - n * r * one; vec4 there = texture(strokes, mid);
    float wet = steam(mid) * (1. - there.g), big = d.b * 12.;
    float need = mix(.1, .62, d.a) + smoothstep(1.6, 8., big) * .22;
    float inside = there.g * step(.93, d.a) * step(big, 3.) * smoothstep(.2, .6, f) * .8; // a few left behind by the finger
    float on = max(smoothstep(need, need + .1, wet), inside);
    float edge = smoothstep(1., 1. - min(.9, 1.6 / r), length(n));
    c = mix(c, mix(water(soft, mid, n, .13), mist, .34 * (1. - smoothstep(2., 7., big))), on * edge * (.42 + .5 * smoothstep(1.2, 5., big)));
  }

  c += (dot(lean, normalize(vec2(-.45, .9))) * .32) * ridge * (light * .7 + .3);

  // Beads strung along the edge of a fresh line.
  vec4 b = texelFetch(beads, cell, 0); r = b.b * 12. * unit;
  if (b.b > 0.) {
    vec2 n = b.rg * 2. - 1., mid = q - n * r * one; vec4 there = texture(strokes, mid);
    float ring = smoothstep(.36, .4, there.r) * smoothstep(.62, .56, there.r) * step(.3, there.b) * step(b.a, .92);
    float on = ring * smoothstep(.15, .4, steam(mid)), edge = smoothstep(1., 1. - min(.9, 1.6 / r), length(n));
    c = mix(c, water(soft, mid, n, .16) * 1.06, on * edge * .95);
  }

  vec2 far = (uv - .5) * vec2(1.05, 1.); // the bulb is behind you, so the corners fall away
  c *= 1. - .42 * smoothstep(.35, .95, length(far) * 1.35);
  o = vec4(c, 1);
}`;

// The running drops, over the top.
export const BEAD_AT = `#version 300 es
in vec2 at; in vec4 bead; uniform float aspect;
out vec2 n; out vec2 q;
void main() {
  n = (at * 2. - 1.) * 1.15;
  vec2 p = bead.xy + n * bead.z * vec2(1., 1. + bead.w);
  q = vec2(p.x / aspect + .5, p.y);
  gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0, 1);
}`;
export const BEAD = `${HEAD}${WATER}
uniform sampler2D soft; in vec2 n; in vec2 q; out vec4 o;
void main() {
  vec2 m = vec2(n.x * (1. + max(0., -n.y) * .45), n.y); // fuller at the bottom
  float l = length(m), w = fwidth(l), a = 1. - smoothstep(1. - w * 1.5, 1., l);
  float shade = .3 * smoothstep(1.15, .7, length(n - vec2(0, .1))) * (1. - a);
  o = vec4(water(soft, q, m, .2) * 1.08 * a, a + shade);
}`;
