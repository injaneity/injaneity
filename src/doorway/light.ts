// The doorway, lit live. Sun and lamps are worked out exactly for each pixel. Light bouncing around the room is
// radiance sweeping (after https://jason.today/radiance-sweeping-post) cut down to the surfaces: the room is a
// grid of cells, and each patch of surface looks along K directions once to find which patches it can see. The room
// never changes, so moving a lamp or a shadow only means adding up those patches again.
// Bounced light is smooth, so pixels read it from small maps, one per surface in view.
import type { Piece } from './pieces';

const G = [30, 41, 75], K = 192, CELL = 0.8 / 3; // 27 cm cells: x -4…4, y 0…11, z -2…18

export const EVERYTHING = [-3, 3, -1.9, 3.8, 0]; // an opening wider than the door can show

// `open` is [left, right, bottom, top, corner radius]; the pieces are described in pieces.ts. `pieces` stand before the lamps and
// `shade` before the sun. day: 1 is the sun alone, 0 the lamps alone. `beyond` lights the far wall around what the door shows, with
// the lamps: never seen, but it reaches the floor and the walls of the passage. Much brighter than the wall in view and it is a patch
// of its own on the floor.
export type Scene = { sun?: number[]; tint?: number[]; shade?: Piece[]; lamps?: { at: number[]; light: number[]; soft: number }[]; open?: number[]; pieces?: Piece[]; day?: number; beyond?: number };

// A face is an axis times two, plus one if it looks backwards along it. A point is a cell and the face light arrives on.
const solid = ([x, y, z]: number[]) => {
  if (x < 0 || y < 0 || z < 0 || x >= G[0] || y >= G[1] || z >= G[2]) return true;
  return (z + 0.5) * CELL - 2 < 8 && (Math.abs((x + 0.5) * CELL - 4) > 0.8 || (y + 0.5) * CELL > 2.15);
};
// The surfaces in view: the face they show, the three cells they blend in front of and behind them, and the two axes and cells mapped.
const MAPS = [
  { face: 2, deep: [-1, 0, 1], axes: [2, 0], from: [0, 4], to: [75, 26] }, // floor
  { face: 5, deep: [73, 74, 75], axes: [0, 1], from: [0, 0], to: [30, 41] }, // far wall
  { face: 0, deep: [11, 12, 13], axes: [2, 1], from: [0, 0], to: [42, 12] }, // left
  { face: 1, deep: [16, 17, 18], axes: [2, 1], from: [0, 0], to: [42, 12] }, // right
  { face: 3, deep: [6, 7, 8], axes: [2, 0], from: [0, 9], to: [42, 21] }, // ceiling
];
const NONE = 0xffffffff, MOST = 256;

function survey() {
  const slots = new Uint32Array(G[0] * G[1] * G[2] * 6).fill(NONE), points: number[] = [], texels: number[] = [];
  const slot = (cell: number[], face: number) => {
    const i = ((cell[2] * G[1] + cell[1]) * G[0] + cell[0]) * 6 + face;
    if (slots[i] === NONE) { slots[i] = points.length; points.push(i); }
    return slots[i];
  };
  for (let z = 0; z < G[2]; z++) for (let y = 0; y < G[1]; y++) for (let x = 0; x < G[0]; x++) {
    if (!solid([x, y, z])) for (let face = 0; face < 6; face++) {
      const behind = [x, y, z];
      behind[face >> 1] += face % 2 ? 1 : -1;
      if (solid(behind)) slot([x, y, z], face);
    }
  }
  const patches = points.length;
  MAPS.forEach(({ face, deep, axes, from, to }, layer) => {
    for (let v = from[1]; v < to[1]; v++) for (let u = from[0]; u < to[0]; u++) {
      texels.push(u | (v << 8) | (layer << 16), ...deep.map((n) => {
        const cell = [n, n, n];
        cell[axes[0]] = u; cell[axes[1]] = v;
        return solid(cell) ? NONE : slot(cell, face);
      }));
    }
  });
  // Directions are snapped to whole steps between cells, so a line passes exactly through cell centres.
  const steps = Array.from({ length: K }, (_, k) => {
    const y = 1 - 2 * (k + 0.5) / K, a = k * 2.399963 + 2.22, r = Math.sqrt(1 - y * y), d = [r * Math.cos(a), y, r * Math.sin(a)], long = Math.max(...d.map(Math.abs));
    let best = d, close = 0;
    for (let i = 1; i <= 7; i++) {
      const s = d.map((v) => Math.round(v / long * i)), c = s.reduce((sum, v, x) => sum + v * d[x], 0) / Math.hypot(...s);
      if (c > close + 1e-5) { close = c; best = s; }
    }
    return best;
  });
  const ahead = Array.from({ length: 6 }, (_, face) => steps.flatMap((s) => {
    const lean = s[face >> 1] * (face % 2 ? -1 : 1) / Math.hypot(...s);
    return lean > 0 ? [[...s, lean]] : [];
  }));
  const rays = Math.ceil(Math.max(...ahead.map((list) => list.length)) / 2) * 2;
  const ways = ahead.flatMap((list) => {
    const total = list.reduce((sum, s) => sum + s[3], 0);
    return Array.from({ length: rays }, (_, i) => (list[i] ? [...list[i].slice(0, 3), list[i][3] / total] : [0, 0, 0, 0])).flat();
  });
  return { slots, points: new Uint32Array(points), patches, texels: new Uint32Array(texels), ways: new Float32Array(ways), rays };
}

const shader = (patches: number, count: number, rays: number) => /* wgsl */ `
const G = vec3i(${G.join()}); const CELL = ${CELL}; const NONE = ${NONE}u;
const PATCHES = ${patches}u; const POINTS = ${count}u; const RAYS = ${rays}u;
const DOOR = .8; const LINTEL = 2.15; const FAR = 18.;
const L0 = vec3f(-3.4, 1.6, 8.7);
struct Scene { res: vec2f, corner: f32, day: f32, sun: vec4f, tint: vec4f, at: array<vec4f, 2>, light: array<vec4f, 2>, open: vec4f, count: vec4f }
struct Piece { a: vec2f, along: vec2f, long: f32, from_: f32, to: f32, round_: f32, ink: f32, edge: f32, lean: f32 }
@group(0) @binding(0) var<uniform> S: Scene;
@group(0) @binding(1) var<storage, read> pieces: array<Piece>; // those before the lamps, then those before the sun
@group(0) @binding(2) var<storage, read_write> seen: array<u32>;     // per point and direction: the patch in sight, two to a number
@group(0) @binding(3) var<storage, read_write> glow: array<vec4f>;   // per patch: light leaving it
@group(0) @binding(4) var<storage, read_write> air: array<vec4f>;    // per point: light arriving. The patches come first
@group(0) @binding(5) var out: texture_storage_2d<rgba16float, write>;
@group(0) @binding(6) var<storage, read> points: array<u32>;
@group(0) @binding(7) var<storage, read> ways: array<vec4f>;         // per face: the directions ahead of it, and their weight
@group(0) @binding(8) var<storage, read> slots: array<u32>;
@group(0) @binding(9) var<storage, read> texels: array<vec4u>;
@group(0) @binding(10) var mapsOut: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(11) var cuts: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(0) var stencils: texture_2d_array<f32>;          // what the lamps get past, and what the sun does
@group(1) @binding(1) var linear: sampler;
@group(1) @binding(2) var maps: texture_2d_array<f32>;               // bounced light on each of MAPS; the sixth is the sky on the floor
@group(1) @binding(3) var wall: texture_2d<f32>;                     // all light on the far wall, for reflections
@group(1) @binding(4) var surface: texture_2d<f32>;                  // per pixel: concrete, shine, roughness, fade to black

fn band(x: f32, a: f32, b: f32, w: f32) -> f32 { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }

// How much of a point a piece covers: a bar with square ends, a rod with round ones, or anything between.
fn cover(p: vec2f, i: u32) -> f32 {
  let b = pieces[i]; let q = p - b.a; let t = dot(q, b.along); let s = abs(b.along.x * q.y - b.along.y * q.x);
  let on = clamp(t, 0., b.long); let half = mix(b.from_, b.to, on / max(b.long, 1e-4));
  if (s > max(b.from_, b.to) + b.edge) { return 0.; }
  let away = mix(max(max(-t, t - b.long), (s - half) * b.lean), length(vec2f(t - on, s)) - half, b.round_);
  return 1. - smoothstep(-b.edge, b.edge, away);
}
// Whatever stands beside the door, first as a hard outline where its shadow falls on the far wall…
@compute @workgroup_size(8, 8) fn outline(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec2f(id.xy) + .5) / 256. * 5.6 - vec2f(2.8, 1.8); let w = .011; let sun = id.z == 1u;
  if (S.day == select(1., 0., sun) || (sun && S.count.y == S.count.x)) { return; }
  var dark = 0.; var hole = 0.;
  for (var i = u32(select(0., S.count.x, sun)); i < u32(select(S.count.x, S.count.y, sun)); i++) {
    let k = cover(p, i) * pieces[i].ink; dark += max(k, 0.); hole -= min(k, 0.);
  }
  var clear = 1. - min(dark, 1.) * (1. - min(hole, 1.));
  if (!sun) {
    let half = (S.open.yw - S.open.xz) / 2.; let c = min(S.corner, min(half.x, half.y)); let q = abs(p - S.open.xz - half) - half + c;
    clear *= (1. - smoothstep(-w, w, length(max(q, vec2f(0))) + min(max(q.x, q.y), 0.) - c)) * band(p.x, -2.6, 2.6, w) * band(p.y, -1.5, 3.4, w);
  }
  textureStore(cuts, id.xy, id.z, vec4f(clear));
}
// …then as soft as the lamp is wide.
@compute @workgroup_size(8, 8) fn soften(@builtin(global_invocation_id) id: vec3u) {
  if (S.day == select(1., 0., id.z == 1u) || (id.z == 1u && S.count.y == S.count.x)) { return; }
  let p = (vec2f(id.xy) + .5) / 256.; var sum = 0.;
  for (var i = 0; i < 48; i++) {
    let a = f32(i) * 2.399963; let r = sqrt((f32(i) + .5) / 48.) * select(S.at[0].w, S.count.z, id.z == 1u) * 5.64 / 5.6;
    sum += textureSampleLevel(stencils, linear, p + r * vec2f(cos(a), sin(a)), id.z, 0.).r / 48.;
  }
  textureStore(cuts, id.xy, id.z, vec4f(sum));
}
fn past(at: vec2f, layer: i32) -> f32 { return textureSampleLevel(stencils, linear, (at + vec2f(2.8, 1.8)) / 5.6, layer, 0.).r; }

fn dusk() -> f32 { return smoothstep(.1, .56, -normalize(S.sun.xyz).x); }
fn sky(p: vec3f, n: vec3f) -> vec3f {
  var e = 0.;
  for (var i = 0; i < 6; i++) {
    let v = vec3f(f32(i % 3) * 2.67 - 2.67, 11.4, 16.65 + .9 * f32(i / 3)) - p; let d = length(v); let c = max(dot(v, n) / d, 0.);
    e += min(c * v.y / d * 14.4 / (3.14 * d * d), 4.) / 6.;
  }
  return e * S.day * 3.52 * mix(vec3f(1.05, 1.26, 1.53), vec3f(.95, .72, 1.05), dusk());
}
// Sun and lamps: everything with an edge to it.
fn direct(p: vec3f, n: vec3f) -> vec3f {
  var e = vec3f(0);
  if (S.day > 0.) {
    let sun = normalize(S.sun.xyz); let s = (11.4 - p.y) / sun.y; let q = p + sun * s; let top = q + sun * .6 / sun.y;
    // The lower the sun, the softer its edges, and the redder: blue and green give out first.
    let dusk = dusk(); let w = .007 * s * (1. + 9. * dusk);
    var k = band(q.z, 16.2, 18.2 + 2. * dusk, w) * band(top.x, -7.35, 4., w);
    if (n.z < -.5 && S.count.y > S.count.x) { k *= past(p.xy, 1); }
    // The last of it stays on the wall: a sliver on the floor beneath looks like a strip light.
    let rests = 1. - smoothstep(0., .5, dusk) * step(.5, n.y);
    // The sun is let in brighter than the lamps.
    if (k > 0.) { e = S.tint.rgb * 15. * 3.52 * S.day * rests * max(dot(n, sun), 0.) * pow(vec3f(k), 1. + dusk * vec3f(0., .55, 1.1)); }
  }
  if (S.day == 1.) { return e; }
  if (S.count.w > 0. && n.z < -.5) { e += vec3f(3.3, 3.5, 3.7) * S.count.w * (1. - band(p.x, -2.1, 2.1, .15) * (1. - smoothstep(3.15, 3.45, p.y))); }
  for (var i = 0; i < 2; i++) {
    let v = S.at[i].xyz - p; let d = length(v); let q = p + v * (10.1 - p.z) / v.z;
    let w = L0 + (q - L0) * (FAR - L0.z) / (10.1 - L0.z);
    let k = past(w.xy, 0) * step(10.1, p.z);
    e += min(max(dot(v, n) / d, 0.) * 88. / (d * d), 6.) * k * S.light[i].rgb;
  }
  return e;
}

fn solid(c: vec3i) -> bool {
  if (any(c < vec3i(0)) || any(c >= G)) { return true; }
  let p = middle(c); return p.z < 8. && (abs(p.x) > DOOR || p.y > LINTEL);
}
fn middle(c: vec3i) -> vec3f { return (vec3f(c) + .5) * CELL - vec3f(4, 0, 2); }
fn index(c: vec3i) -> i32 { return (c.z * G.y + c.y) * G.x + c.x; }
fn cell(point: u32) -> vec3i { let i = i32(point / 6u); return vec3i(i % G.x, (i / G.x) % G.y, i / (G.x * G.y)); }

// Once: from each point, walk in each direction until a surface stands in the way.
fn look(i: u32, k: u32) -> u32 {
  let to = vec3i(ways[points[i] % 6u * RAYS + k].xyz); let long = max(abs(to.x), max(abs(to.y), abs(to.z)));
  var c = cell(points[i]); var at = c;
  if (long == 0) { return 0u; }
  loop {
    for (var j = 1; j <= long; j++) {
      let next = c + vec3i(round(vec3f(to * j) / f32(long)));
      for (var x = 0; x < 3; x++) {
        var try_ = at; try_[x] = next[x];
        if (any(try_ != at) && solid(try_)) { return slots[index(at) * 6 + x * 2 + select(0, 1, to[x] > 0)]; }
        at = try_;
      }
    }
    c += to;
  }
}
@compute @workgroup_size(64) fn sweep(@builtin(global_invocation_id) id: vec3u) {
  let k = id.y + u32(S.sun.w) * 8u; if (id.x >= POINTS || k * 2u >= RAYS) { return; }
  seen[id.x * RAYS / 2u + k] = look(id.x, k * 2u) | (look(id.x, k * 2u + 1u) << 16u);
}

// Each patch: what falls on it directly, plus what the air in front of it carries.
@compute @workgroup_size(64) fn light(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= PATCHES) { return; }
  let face = points[id.x] % 6u; var n = vec3f(0); n[face / 2u] = select(1., -1., face % 2u == 1u);
  let p = middle(cell(points[id.x])) - n * CELL * .49; var e = air[id.x].rgb;
  if (p.z > 8.) { e += direct(p, n) + sky(p, n); }
  var grey = .45; if (face == 2u) { grey = .29; } if (p.z > 8. && face != 2u && face != 5u) { grey = mix(.08, .45, S.day); }
  if (p.z < -1.7) { grey = 0.; }
  glow[id.x] = vec4f(e * grey, 0.);
}
@compute @workgroup_size(64) fn gather(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= POINTS) { return; }
  let way = points[id.x] % 6u * RAYS; let list = id.x * RAYS / 2u; var sum = vec3f(0);
  for (var k = 0u; k < RAYS; k += 2u) {
    let two = seen[list + k / 2u];
    sum += glow[two & 0xffffu].rgb * ways[way + k].w + glow[two >> 16u].rgb * ways[way + k + 1u].w;
  }
  air[id.x] = vec4f(sum, 0.);
}
// Each cell of a map: the air across the surface, weighted by how much of it is not wall.
@compute @workgroup_size(64) fn bake(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&texels)) { return; }
  let t = texels[id.x]; let at = vec2u(t.x & 255u, (t.x >> 8u) & 255u); let layer = t.x >> 16u;
  let w = select(vec3f(1, 4, 1) / 6., vec3f(.1373, .6629, .1998), layer == 4u); var sum = vec4f(0);
  for (var i = 0; i < 3; i++) { if (t[i + 1] != NONE) { sum += vec4f(air[t[i + 1]].rgb, 1.) * w[i]; } }
  let q = (vec2f(at) + .5) * CELL;
  if (layer == 1u) { sum += vec4f(sky(vec3f(q.x - 4., q.y, FAR), vec3f(0, 0, -1)) * sum.a, 0.); }
  if (layer == 0u) { textureStore(mapsOut, at + 2u, 5, vec4f(sky(vec3f(q.y - 4., 0., q.x - 2.), vec3f(0, 1, 0)), 1.)); }
  textureStore(mapsOut, at + 2u, layer, sum);
}
const MAP = vec2f(79, 45);
fn rough(layer: i32, at: vec2f) -> vec3f { let c = textureSampleLevel(maps, linear, (at / CELL + 2.) / MAP, layer, 0.); return c.rgb / max(c.a, 1e-4); }
// A cubic blend over sixteen cells in four reads, so the grid does not show.
fn smooth_(layer: i32, at: vec2f) -> vec3f {
  let q = at / CELL - .5; let b = floor(q); let t = q - b;
  let w1 = (3. * t * t * t - 6. * t * t + 4.) / 6.; let w3 = t * t * t / 6.; let near = pow(1. - t, vec2f(3)) / 6. + w1; let far = 1. - near;
  let lo = (b + 1.5 + w1 / near) / MAP; let hi = (b + 3.5 + w3 / far) / MAP;
  let c = (textureSampleLevel(maps, linear, lo, layer, 0.) * near.x + textureSampleLevel(maps, linear, vec2f(hi.x, lo.y), layer, 0.) * far.x) * near.y
    + (textureSampleLevel(maps, linear, vec2f(lo.x, hi.y), layer, 0.) * near.x + textureSampleLevel(maps, linear, hi, layer, 0.) * far.x) * far.y;
  return c.rgb / max(c.a, 1e-4);
}
@compute @workgroup_size(8, 8) fn paint(@builtin(global_invocation_id) id: vec3u) {
  let at = (vec2f(id.xy) + .5) / 32.; let p = vec3f(at.x - 4., at.y, FAR);
  textureStore(out, id.xy, vec4f(smooth_(1, at) + direct(p, vec3f(0, 0, -1)), 1.));
}

fn hash(p: vec2f) -> f32 { var q = fract(p * vec2f(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
fn noise(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2f(1, 0)), f.x), mix(hash(i + vec2f(0, 1)), hash(i + 1.), f.x), f.y);
}
fn fbm(q: vec2f) -> f32 {
  var p = q; var a = .5; var v = 0.;
  for (var i = 0; i < 4; i++) { v += a * noise(p); p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= .5; }
  return v;
}
fn concrete(u: vec2f, cast_: bool) -> f32 {
  var v = .8 + .37 * (fbm(u * 1.3 + 3.1) - .5) + .16 * (fbm(u * 9. + 7.) - .5);
  if (cast_) {
    let z = vec2f(1.8, .9); let e = fract(u / z + vec2f(.5, 0)) * z; let b = min(e, z - e);
    v = (v + .24 * (fbm(vec2f(u.x * 5., u.y * .5)) - .5)) * mix(.55, 1., smoothstep(.002, .01, min(b.x, b.y)));
    v *= mix(.3, 1., smoothstep(.012, .018, length(abs(e - z * .5) - vec2f(.45, .225))));
  }
  return v;
}

struct Hit { p: vec3f, map: i32 } // which of MAPS
fn trace(r: vec3f, d: vec3f) -> Hit {
  var h = Hit(r + d * ((FAR - r.z) / d.z), 1); var t = (FAR - r.z) / d.z;
  let side = (sign(d.x) * DOOR - r.x) / d.x; let top = (LINTEL - r.y) / d.y; let down = -r.y / d.y;
  if (d.x != 0. && side > 0. && side < t && r.z + d.z * side < 8.) { t = side; h.map = select(3, 2, d.x < 0.); }
  if (top > 0. && top < t && r.z + d.z * top < 8.) { t = top; h.map = 4; }
  if (down > 1e-3 && down < t) { t = down; h.map = 0; }
  h.p = r + d * t; return h;
}
fn across(h: Hit) -> vec2f { // where on its map
  if (h.map == 1) { return h.p.xy + vec2f(4, 0); }
  return vec2f(h.p.z + 2., select(h.p.y, h.p.x + 4., h.map == 0 || h.map == 4));
}
const EYE = vec3f(0, 1.5, -1.5);
fn view(uv: vec2f) -> vec3f { return normalize(vec3f((uv * 2. - 1.) * .3 + vec2f(0, -.03), 1.)); }

@vertex fn full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1., 0, 1); }
// Once for each size: everything about a pixel that no light changes.
@fragment fn build(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = vec2f(at.x, S.res.y - at.y) / S.res; let d = view(uv); let h = trace(EYE, d); let u = abs(uv - .5);
  let fade = (1. - smoothstep(.3, .5, u.x)) * (1. - smoothstep(.36, .5, u.y));
  if (h.map == 0) { return vec4f(concrete(h.p.xz, false), .035 + .6 * pow(1. + d.y, 5.), .05 + .06 * fbm(h.p.xz * 2.), fade); }
  return vec4f(concrete(select(h.p.xy, h.p.zy, h.map == 2 || h.map == 3), true), 0., 0., fade);
}
@fragment fn draw(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let d = view(vec2f(at.x, S.res.y - at.y) / S.res); let h = trace(EYE, d); let made = textureLoad(surface, vec2u(at.xy), 0);
  var c = smooth_(h.map, across(h));
  if (h.map == 0) {
    if (h.p.z > 8.) { c += rough(5, across(h)) + direct(h.p, vec3f(0, 1, 0)); }
    c *= vec3f(.36, .35, .335) * made.x;
    var seen = vec3f(0);
    let first = vec3f(hash(at.xy * .37), hash(at.yx * .41 + 3.3), hash(at.xy * .53 + 5.7));
    for (var i = 1; i <= 24; i++) {
      let j = fract(first + f32(i) * vec3f(.8191725, .6710436, .5497005)) * 2. - 1.;
      let v = vec3f(d.x, -d.y, d.z) + made.z * j;
      let r = trace(h.p, vec3f(v.x, max(v.y, .004), v.z));
      if (r.map == 1) { seen += textureSampleLevel(wall, linear, across(r) / vec2f(8, 6), 0.).rgb; } else { seen += rough(r.map, across(r)); }
    }
    c = mix(c, seen * vec3f(.45, .44, .42) / 24., made.y);
  } else {
    if (h.map == 1) { c += direct(h.p, vec3f(0, 0, -1)); }
    c *= vec3f(.56, .545, .52) * made.x;
  }
  c *= 1.25;
  c = c * (1. + c / 9.) / (1. + c * .82);
  c = max(pow(clamp(c, vec3f(0), vec3f(1)), vec3f(1. / 2.2)) - .035, vec3f(0)) / .965;
  c *= made.w;
  return vec4f(mix(c, c * c * (3. - 2. * c), .35) + (hash(at.xy) - .5) / 255., 1.);
}`;

export async function createLight(canvas: HTMLCanvasElement) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice(), context = canvas.getContext('webgpu')!, format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format });
  const { slots, points, patches, texels, ways, rays } = survey();
  const module = device.createShaderModule({ code: shader(patches, points.length, rays) });
  const { UNIFORM, STORAGE, COPY_DST } = GPUBufferUsage, { STORAGE_BINDING, TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const buffer = (size: number, usage = STORAGE) => device.createBuffer({ size, usage });
  const filled = (data: Uint32Array<ArrayBuffer> | Float32Array<ArrayBuffer>) => { const made = buffer(data.byteLength, STORAGE | COPY_DST); device.queue.writeBuffer(made, 0, data); return made; };
  const uniform = buffer(144, UNIFORM | COPY_DST), list = buffer(MOST * 48, STORAGE | COPY_DST), room = filled(slots);
  const own = [uniform, list, buffer(points.length * rays * 2), buffer(patches * 16), buffer(points.length * 16), null, filled(points), filled(ways), room, filled(texels)];
  const texture = (size: number[], usage = STORAGE_BINDING) => device.createTexture({ size, format: 'rgba16float', usage: usage | TEXTURE_BINDING });
  const hard = texture([256, 256, 2]).createView(), soft = texture([256, 256, 2]).createView(), wall = texture([256, 192]).createView(), maps = texture([79, 45, 6]).createView();
  const linear = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  type Bound = Record<number, GPUBindingResource>;
  const entries = (bound: Bound) => Object.entries(bound).map(([binding, resource]) => ({ binding: Number(binding), resource }));
  // `used` are the buffers a stage touches, `to` the texture it writes and `from` those it reads.
  const stage = async (name: string, used: number[], to: Bound = {}, from?: Bound) => {
    const target = { build: 'rgba16float' as const, draw: format }[name];
    const pipeline: GPUComputePipeline | GPURenderPipeline = target
      ? await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module }, fragment: { module, entryPoint: name, targets: [{ format: target }] } })
      : await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: name } });
    const bind = (group: number, bound: Bound) => device.createBindGroup({ layout: pipeline.getBindGroupLayout(group), entries: entries(bound) });
    const groups = [bind(0, { ...Object.fromEntries(used.map((i) => [i, { buffer: own[i]! }])), ...to })];
    if (from) groups.push(bind(1, from));
    return Object.assign((pass: GPUComputePassEncoder | GPURenderPassEncoder) => { pass.setPipeline(pipeline as never); groups.forEach((group, i) => pass.setBindGroup(i, group)); }, { read: (bound: Bound) => { groups[1] = bind(1, bound); } });
  };
  const [outline, soften, sweep, light, gather, bake, paint, build, picture] = await Promise.all([
    stage('outline', [0, 1], { 11: hard }), stage('soften', [0], { 11: soft }, { 0: hard, 1: linear }), stage('sweep', [0, 2, 6, 7, 8]),
    stage('light', [0, 3, 4, 6], {}, { 0: soft, 1: linear }), stage('gather', [2, 3, 4, 6, 7]), stage('bake', [0, 4, 9], { 10: maps }),
    stage('paint', [0], { 5: wall }, { 0: soft, 1: linear, 2: maps }), stage('build', [0]), stage('draw', [0]),
  ]);
  // Look around a few directions at a time, so that a slow GPU can still scroll the page meanwhile.
  for (let part = 0; part < rays / 16; part++) {
    device.queue.writeBuffer(uniform, 28, new Float32Array([part]));
    const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass();
    sweep(pass); pass.dispatchWorkgroups(Math.ceil(points.length / 64), 8); pass.end();
    device.queue.submit([encoder.finish()]);
    await device.queue.onSubmittedWorkDone();
  }
  room.destroy();

  let pending = 0, done = 0, sent = 0, pace = 16, detail = 1, still = 0, last = new Float32Array(), surface: GPUTexture | undefined;
  // `sides` is the part of the width that can be seen, and `tops` of the height. Says whether there was anything to draw.
  const render = (scene: Scene, { bounces = 1, sides = [0, 1], tops = [0, 1] } = {}) => {
    const { sun = [0, 1, 0], tint = [0, 0, 0], shade = [], lamps = [], open: [l, r, b, t, corner] = EVERYTHING, pieces = [], day = lamps.length ? 0 : 1, beyond = 0 } = scene, { width, height } = canvas;
    const all = [...pieces, ...shade].slice(0, MOST), before = Math.min(pieces.length, MOST);
    const at = [0, 1].flatMap((i) => (lamps[i] ? [-3.4 + lamps[i].at[0], 1.6 + lamps[i].at[1], 8.7, lamps[i].soft] : [0, 0, 0, 0]));
    const colour = [0, 1].flatMap((i) => (lamps[i] ? [...lamps[i].light.map((v) => v * 3.1 * (1 - day)), 0] : [0, 0, 0, 0]));
    // A wall has a thickness, which narrows what the lamp sees through it.
    const cut = [l, r - 0.011 * (r + 3.4), b, t];
    const [left, right, top, bottom] = [...sides.map((v) => v * width), ...tops.map((v) => v * height)].map((v, i) => (i % 2 ? Math.ceil(v) : Math.floor(v)));
    const now = new Float32Array([width, height, corner, day, ...sun, 0, ...tint, 0, ...at, ...colour, ...cut, before, all.length, 0.005, beyond * (1 - day), left, right, top, bottom, ...all.flatMap(([ax, ay, bx, by, from, to, round, ink, blur]) => {
      const long = Math.hypot(bx - ax, by - ay), along = long > 1e-5 ? [(bx - ax) / long, (by - ay) / long] : [1, 0];
      return [ax, ay, ...along, long, from, to, round, ink, 0.011 + blur, 1 / Math.hypot(1, long > 1e-5 ? (from - to) / long : 0), 0];
    })]);
    // Light bounces once a frame. A while after the last change it has settled, and the picture on the canvas is still right.
    still = now.length === last.length && now.every((v, i) => v === last[i]) ? still + 1 : 0;
    last = now;
    if (still > 16) return false;
    device.queue.writeBuffer(uniform, 0, now, 0, 36);
    device.queue.writeBuffer(list, 0, now, 40);
    const encoder = device.createCommandEncoder();
    const fill = (view: GPUTextureView) => encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
    if (surface?.width !== width) {
      surface?.destroy();
      surface = texture([width, height], RENDER_ATTACHMENT);
      const view = surface.createView(), pass = fill(view);
      build(pass); pass.draw(3); pass.end();
      picture.read({ 0: soft, 1: linear, 2: maps, 3: wall, 4: view });
    }
    const pass = encoder.beginComputePass();
    for (const cut of [outline, soften]) { cut(pass); pass.dispatchWorkgroups(32, 32, 2); }
    for (let i = 0; i < bounces; i++) { light(pass); pass.dispatchWorkgroups(Math.ceil(patches / 64)); gather(pass); pass.dispatchWorkgroups(Math.ceil(points.length / 64)); }
    bake(pass); pass.dispatchWorkgroups(Math.ceil(texels.length / 256));
    paint(pass); pass.dispatchWorkgroups(32, 24);
    pass.end();
    const target = fill(context.getCurrentTexture().createView());
    target.setScissorRect(left, top, right - left, bottom - top);
    picture(target); target.draw(3); target.end();
    device.queue.submit([encoder.finish()]);
    pending++;
    // The first few always take long, and after a rest there is no pace to speak of.
    const gap = performance.now() - sent;
    sent += gap;
    if (done > 12 && gap < 200) pace += (gap - pace) / 40;
    void device.queue.onSubmittedWorkDone().then(() => { pending--; done++; });
    return true;
  };
  // Never a queue of frames. The browser can be slow to say that one is done, so a few may be on their way.
  const busy = () => pending > 5;
  // Sets the canvas up to be shown at a width, with fewer pixels, a step at a time, on a device that is too slow for them all: one
  // that manages less than 25 frames a second for a few seconds.
  const fit = (width: number) => {
    if (pace > 40 && detail > 0.6) { detail *= 0.8; pace = 16; }
    const size = Math.min(1200, Math.round(width * Math.min(devicePixelRatio || 1, 2) * detail)) || 1;
    if (canvas.width !== size) canvas.width = canvas.height = size;
  };
  return Object.assign(render, { lost: device.lost, busy, fit });
}
