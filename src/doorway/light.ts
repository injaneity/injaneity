// The doorway, lit live. Direct light is worked out exactly for each pixel. Light bouncing around the room is
// 3D radiance sweeping (after https://jason.today/radiance-sweeping-post): the room is a grid of air cells, and
// for each of K directions every line of cells is walked once. A cell sees what the cell before it saw, unless a
// surface stands between them. What is swept is which surface that is, not its light; the room never changes,
// so it is swept once, and moving a lamp or a shadow only means looking the surfaces up again.
const G = [30, 41, 75], K = 192, CELL = 0.8 / 3; // 27 cm cells: x -4…4, y 0…11, z -2…18

export const EVERYTHING = [-3, 3, -1.9, 3.8]; // an opening wider than the door can show

export type Scene = { sun?: number[]; tint?: number[]; lamps?: { at: number[]; light: number[]; soft: number }[]; open?: number[]; boards?: number[][]; day?: number }; // day: 1 is the sun alone, 0 the lamps alone

const shader = /* wgsl */ `
const G = vec3i(${G.join()}); const K = ${K}; const CELL = ${CELL};
const DOOR = .8; const LINTEL = 2.15; const FAR = 18.;
const L0 = vec3f(-3.4, 1.6, 8.7);
struct Scene { res: vec2f, boards: f32, day: f32, sun: vec4f, tint: vec4f, at: array<vec4f, 2>, light: array<vec4f, 2> }
@group(0) @binding(0) var<uniform> S: Scene;
@group(0) @binding(1) var<storage, read> boards: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> seen: array<u32>;     // per cell and direction: the surface in sight
@group(0) @binding(3) var<storage, read_write> glow: array<vec4f>;   // per cell and face: light leaving that surface
@group(0) @binding(4) var<storage, read_write> air: array<vec4f>;    // per cell and face: light arriving from that side
@group(0) @binding(5) var stencilOut: texture_storage_2d<rgba16float, write>;
@group(1) @binding(0) var stencils: texture_2d<f32>;
@group(1) @binding(1) var linear: sampler;

fn band(x: f32, a: f32, b: f32, w: f32) -> f32 { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }

// Whatever stands beside the door, first as a hard outline where its shadow falls on the far wall…
@compute @workgroup_size(8, 8) fn outline(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec2f(id.xy) + .5) / 256. * 5.6 - vec2f(2.8, 1.8); let w = .011;
  var dark = 0.;
  for (var i = 0u; i < u32(S.boards) && dark < 1.; i++) { let b = boards[i]; dark += band(p.x, b.x - .011 * (b.x + 3.4), b.y, w) * band(p.y, b.z, b.w, w); }
  textureStore(stencilOut, id.xy, vec4f((1. - min(dark, 1.)) * band(p.x, -2.6, 2.6, w) * band(p.y, -1.5, 3.4, w)));
}
// …then as soft as the lamp is wide.
@compute @workgroup_size(8, 8) fn soften(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec2f(id.xy) + .5) / 256.; var sum = 0.;
  for (var i = 0; i < 48; i++) {
    let a = f32(i) * 2.399963; let r = sqrt((f32(i) + .5) / 48.) * S.at[0].w * 5.64 / 5.6;
    sum += textureSampleLevel(stencils, linear, p + r * vec2f(cos(a), sin(a)), 0.).r / 48.;
  }
  textureStore(stencilOut, id.xy, vec4f(sum));
}

fn direct(p: vec3f, n: vec3f) -> vec3f {
  var e = vec3f(0);
  if (S.day > 0.) {
    let sun = normalize(S.sun.xyz); let s = (11.4 - p.y) / sun.y; let q = p + sun * s; let top = q + sun * .6 / sun.y;
    // The lower the sun, the softer its edges, and the redder: blue and green give out first.
    let dusk = smoothstep(.1, .56, -sun.x); let w = .007 * s * (1. + 9. * dusk);
    let k = band(q.z, 16.2, 18.2 + 2. * dusk, w) * band(top.x, -7.35, 4., w);
    // The last of it stays on the wall: a sliver on the floor beneath looks like a strip light.
    let rests = 1. - smoothstep(0., .5, dusk) * step(.5, n.y);
    e = S.tint.rgb * 15. * S.day * rests * max(dot(n, sun), 0.) * pow(vec3f(k), 1. + dusk * vec3f(0., .55, 1.1));
    for (var i = 0; i < 6; i++) {
      let v = vec3f(f32(i % 3) * 2.67 - 2.67, 11.4, 16.65 + .9 * f32(i / 3)) - p; let d = length(v); let c = max(dot(v, n) / d, 0.);
      e += min(c * v.y / d * 14.4 / (3.14 * d * d), 4.) / 6. * S.day * mix(vec3f(1.05, 1.26, 1.53), vec3f(.95, .72, 1.05), dusk);
    }
    e *= 3.52; // the sun is let in brighter than the lamps
  }
  if (S.day == 1.) { return e; }
  for (var i = 0; i < 2; i++) {
    let v = S.at[i].xyz - p; let d = length(v); let q = p + v * (10.1 - p.z) / v.z;
    let w = L0 + (q - L0) * (FAR - L0.z) / (10.1 - L0.z);
    let k = textureSampleLevel(stencils, linear, (w.xy + vec2f(2.8, 1.8)) / 5.6, 0.).r * step(10.1, p.z);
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
fn facing(f: i32) -> vec3f { var n = vec3f(0); n[f / 2] = select(1., -1., f % 2 == 1); return n; }

// Directions are snapped to whole steps between cells, so a line passes exactly through cell centres.
fn stride(k: i32) -> vec3i {
  let y = 1. - 2. * (f32(k) + .5) / f32(K); let a = f32(k) * 2.399963 + 2.22; let r = sqrt(1. - y * y);
  let d = vec3f(r * cos(a), y, r * sin(a)); let long = max(abs(d.x), max(abs(d.y), abs(d.z)));
  var best = vec3i(0); var close = 0.;
  for (var i = 1; i <= 7; i++) { let s = round(d / long * f32(i)); let c = dot(d, normalize(s)); if (c > close + 1e-5) { close = c; best = vec3i(s); } }
  return best;
}
// One lane per line, starting from each cell with nothing before it and walking away from the light.
@compute @workgroup_size(64) fn sweep(@builtin(global_invocation_id) id: vec3u) {
  let k = i32(id.y) + i32(S.sun.w) * 16; let to = stride(k); let i = i32(id.x);
  var c = vec3i(i % G.x, (i / G.x) % G.y, i / (G.x * G.y));
  if (i >= G.x * G.y * G.z || (all(c + to >= vec3i(0)) && all(c + to < G))) { return; }
  let long = max(abs(to.x), max(abs(to.y), abs(to.z))); var sight = 0u;
  while (all(c >= vec3i(0)) && all(c < G)) {
    if (!solid(c)) {
      var at = c; var hit = false;
      for (var j = 1; j <= long && !hit; j++) {
        let next = c + vec3i(round(vec3f(to * j) / f32(long)));
        for (var x = 0; x < 3 && !hit; x++) {
          var try_ = at; try_[x] = next[x];
          if (any(try_ != at) && solid(try_)) { hit = true; sight = u32(index(at) * 6 + x * 2 + select(1, 0, to[x] > 0)); } else { at = try_; }
        }
      }
      seen[index(c) * K + k] = sight;
    }
    c -= to;
  }
}
// Cells can be shared out over several frames: every tint.w-th one, starting from sun.w.
fn cellOf(i: u32) -> vec3i { let j = i32(i * u32(S.tint.w) + u32(S.sun.w)); return vec3i(j % G.x, (j / G.x) % G.y, j / (G.x * G.y)); }
// Each surface: what falls on it directly, plus what the air in front of it carries.
@compute @workgroup_size(64) fn light(@builtin(global_invocation_id) id: vec3u) {
  let c = cellOf(id.x); if (c.z >= G.z || solid(c)) { return; }
  for (var f = 0; f < 6; f++) {
    let out = facing(f); if (!solid(c + vec3i(out))) { continue; }
    let p = middle(c) + out * CELL * .49; var e = air[index(c) * 6 + (f ^ 1)].rgb;
    if (p.z > 8.) { e += direct(p, -out); }
    var grey = .45; if (f == 3) { grey = .29; } if (p.z > 8. && f != 3 && f != 4) { grey = mix(.08, .45, S.day); }
    if (p.z < -1.7) { grey = 0.; }
    glow[index(c) * 6 + f] = vec4f(e * grey, 0.);
  }
}
@compute @workgroup_size(64) fn gather(@builtin(global_invocation_id) id: vec3u) {
  let c = cellOf(id.x); if (c.z >= G.z || solid(c)) { return; }
  var sum: array<vec4f, 6>; let i = index(c);
  for (var k = 0; k < K; k++) {
    let d = normalize(vec3f(stride(k))); let l = glow[seen[i * K + k]].rgb;
    for (var x = 0; x < 3; x++) { let f = x * 2 + select(1, 0, d[x] > 0.); sum[f] += vec4f(l, 1.) * abs(d[x]); }
  }
  for (var f = 0; f < 6; f++) { air[i * 6 + f] = vec4f(sum[f].rgb / max(sum[f].w, 1e-4), 1.); }
}
fn roughly(p: vec3f, n: vec3f) -> vec3f { // the nearest cell, for blurred reflections
  let c = vec3i(floor((p + n * CELL * .5 + vec3f(4, 0, 2)) / CELL));
  return air[index(clamp(c, vec3i(0), G - 1)) * 6 + select(select(4, 2, abs(n.y) > .5), 0, abs(n.x) > .5) + select(1, 0, n.x + n.y + n.z > 0.)].rgb;
}
fn bounce(p: vec3f, n: vec3f) -> vec3f {
  let q = (p + n * CELL * .5 + vec3f(4, 0, 2)) / CELL - .5; let b = vec3i(floor(q)); let t = fract(q);
  let f = select(select(4, 2, abs(n.y) > .5), 0, abs(n.x) > .5) + select(1, 0, n.x + n.y + n.z > 0.);
  // A cubic blend over the wall, so the grid does not show.
  let w = array(pow(1. - t, vec3f(3)) / 6., (3. * t * t * t - 6. * t * t + 4.) / 6., (-3. * t * t * t + 3. * t * t + 3. * t + 1.) / 6., t * t * t / 6.);
  var sum = vec4f(0);
  for (var i = 0; i < 64; i++) {
    let o = vec3i(i & 3, (i >> 2) & 3, i >> 4); let c = b + o - 1; let k = w[o.x].x * w[o.y].y * w[o.z].z;
    if (k > 1e-3 && !solid(c)) { sum += vec4f(air[index(c) * 6 + f].rgb, 1.) * k; }
  }
  return sum.rgb / max(sum.w, 1e-5);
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

struct Hit { p: vec3f, n: vec3f, floor_: bool }
fn trace(r: vec3f, d: vec3f) -> Hit {
  var h = Hit(r + d * ((FAR - r.z) / d.z), vec3f(0, 0, -1), false); var t = (FAR - r.z) / d.z;
  let side = (sign(d.x) * DOOR - r.x) / d.x; let top = (LINTEL - r.y) / d.y; let down = -r.y / d.y;
  if (d.x != 0. && side > 0. && side < t && r.z + d.z * side < 8.) { t = side; h.n = vec3f(-sign(d.x), 0, 0); }
  if (top > 0. && top < t && r.z + d.z * top < 8.) { t = top; h.n = vec3f(0, -1, 0); }
  if (down > 1e-3 && down < t) { t = down; h.n = vec3f(0, 1, 0); h.floor_ = true; }
  h.p = r + d * t; return h;
}
fn arriving(h: Hit, near: bool) -> vec3f {
  var e: vec3f; if (near) { e = bounce(h.p, h.n); } else { e = roughly(h.p, h.n); }
  if (h.p.z > 8.) { e += direct(h.p, h.n); }
  return e;
}

@vertex fn full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1., 0, 1); }
@fragment fn draw(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = vec2f(at.x, S.res.y - at.y) / S.res;
  let eye = vec3f(0, 1.5, -1.5); let d = normalize(vec3f((uv * 2. - 1.) * .3 + vec2f(0, -.03), 1.));
  let h = trace(eye, d);
  var c = arriving(h, true);
  if (h.floor_) {
    c *= vec3f(.36, .35, .335) * concrete(h.p.xz, false);
    let shine = .035 + .6 * pow(1. - max(dot(-d, h.n), 0.), 5.); let rough = .05 + .06 * fbm(h.p.xz * 2.);
    var seen = vec3f(0);
    let first = vec3f(hash(at.xy * .37), hash(at.yx * .41 + 3.3), hash(at.xy * .53 + 5.7));
    for (var i = 1; i <= 24; i++) {
      let j = fract(first + f32(i) * vec3f(.8191725, .6710436, .5497005)) * 2. - 1.;
      let v = reflect(d, h.n) + rough * j;
      seen += arriving(trace(h.p, normalize(vec3f(v.x, max(v.y, .004), v.z))), false) * vec3f(.45, .44, .42) / 24.;
    }
    c = mix(c, seen, shine);
  } else { c *= vec3f(.56, .545, .52) * concrete(select(h.p.xy, h.p.zy, abs(h.n.x) > .5), true); }
  c *= 1.25;
  c = c * (1. + c / 9.) / (1. + c * .82);
  c = max(pow(clamp(c, vec3f(0), vec3f(1)), vec3f(1. / 2.2)) - .035, vec3f(0)) / .965;
  let u = abs(uv - .5);
  c *= (1. - smoothstep(.3, .5, u.x)) * (1. - smoothstep(.36, .5, u.y));
  return vec4f(mix(c, c * c * (3. - 2. * c), .35) + (hash(at.xy) - .5) / 255., 1.);
}`;

export async function createLight(canvas: HTMLCanvasElement) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice(), context = canvas.getContext('webgpu')!, format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format });
  const module = device.createShaderModule({ code: shader });
  const { UNIFORM, STORAGE, COPY_DST } = GPUBufferUsage, cells = G[0] * G[1] * G[2];
  const buffer = (size: number, usage: number) => device.createBuffer({ size, usage });
  const uniform = buffer(112, UNIFORM | COPY_DST), boards = buffer(256 * 16, STORAGE | COPY_DST);
  const seen = buffer(cells * K * 4, STORAGE), glow = buffer(cells * 6 * 16, STORAGE), air = buffer(cells * 6 * 16, STORAGE);
  const texture = () => device.createTexture({ size: [256, 256], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const hard = texture(), soft = texture();
  const linear = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const own: GPUBindingResource[] = [{ buffer: uniform }, { buffer: boards }, { buffer: seen }, { buffer: glow }, { buffer: air }];
  const stage = async (name: string, used: number[], from?: GPUTextureView, to?: GPUTextureView) => {
    const pipeline: GPUComputePipeline | GPURenderPipeline = name === 'draw'
      ? await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module }, fragment: { module, entryPoint: 'draw', targets: [{ format }] } })
      : await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: name } });
    const bind = (group: number, entries: GPUBindGroupEntry[]) => device.createBindGroup({ layout: pipeline.getBindGroupLayout(group), entries });
    const groups = [bind(0, [...used.map((binding) => ({ binding, resource: own[binding] })), ...(to ? [{ binding: 5, resource: to }] : [])])];
    if (from) groups.push(bind(1, [{ binding: 0, resource: from }, { binding: 1, resource: linear }]));
    return (pass: GPUComputePassEncoder | GPURenderPassEncoder) => { pass.setPipeline(pipeline as never); groups.forEach((group, i) => pass.setBindGroup(i, group)); };
  };
  const [outline, soften, sweep, light, gather, picture] = await Promise.all([stage('outline', [0, 1], undefined, hard), stage('soften', [0], hard, soft), stage('sweep', [0, 2]), stage('light', [0, 3, 4], soft), stage('gather', [0, 2, 3, 4]), stage('draw', [0, 4], soft)]);
  const groups = Math.ceil(cells / 64);
  // Sweep a few directions at a time, so that a slow GPU can still scroll the page meanwhile.
  for (let part = 0; part < K / 16; part++) {
    device.queue.writeBuffer(uniform, 28, new Float32Array([part]));
    const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass();
    sweep(pass); pass.dispatchWorkgroups(groups, 16); pass.end();
    device.queue.submit([encoder.finish()]);
    await device.queue.onSubmittedWorkDone();
  }

  let turn = 0, pending = 0;
  // `share` is how many frames one bounce is spread over, `sides` the part of the width that can be seen.
  const render = (scene: Scene, { bounces = 1, share = 1, sides = [0, 1] } = {}) => {
    const { sun = [0, 1, 0], tint = [0, 0, 0], lamps = [], open: [l, r, b, t] = EVERYTHING, boards: pieces = [], day = lamps.length ? 0 : 1 } = scene;
    const list = [[-30, l, -30, 30], [r, 30, -30, 30], [l, r, t, 30], [l, r, -30, b], ...pieces];
    const at = [0, 1].flatMap((i) => (lamps[i] ? [-3.4 + lamps[i].at[0], 1.6 + lamps[i].at[1], 8.7, lamps[i].soft] : [0, 0, 0, 0]));
    const colour = [0, 1].flatMap((i) => (lamps[i] ? [...lamps[i].light.map((v) => v * 3.1 * (1 - day)), 0] : [0, 0, 0, 0]));
    device.queue.writeBuffer(uniform, 0, new Float32Array([canvas.width, canvas.height, list.length, day, ...sun, turn++ % share, ...tint, share, ...at, ...colour]));
    device.queue.writeBuffer(boards, 0, new Float32Array(list.flat()));
    const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass();
    if (day < 1) for (const cut of [outline, soften]) { cut(pass); pass.dispatchWorkgroups(32, 32); }
    for (let i = 0; i < bounces; i++) { light(pass); pass.dispatchWorkgroups(Math.ceil(groups / share)); gather(pass); pass.dispatchWorkgroups(Math.ceil(groups / share)); }
    pass.end();
    const target = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] });
    const left = Math.floor(sides[0] * canvas.width), right = Math.ceil(sides[1] * canvas.width);
    target.setScissorRect(left, 0, right - left, canvas.height);
    picture(target); target.draw(3); target.end();
    device.queue.submit([encoder.finish()]);
    pending++;
    void device.queue.onSubmittedWorkDone().then(() => { pending--; });
  };
  return Object.assign(render, { lost: device.lost, busy: () => pending > 1 });
}
