import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runnerImport } from 'vite';

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');
const palette = Object.fromEntries([...(await read('src/theme.css')).matchAll(/--([\w-]+): (#[\da-f]{6});/g)].map(([, name, value]) => [name, value]));
// The wash behind links is mixed from the light, which each scene sets for itself.
const wash = (ray) => `#${[1, 3, 5].map((i) => Math.round(parseInt(ray.slice(i, i + 2), 16) * 0.25).toString(16).padStart(2, '0')).join('')}`;
const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test('every colour the CSS uses comes from src/theme.css', async () => {
  const other = ['font', 'sans', 'reading', 'text', 'small', 'screen', 'size', 'intro', 'hold', 'door', 'rise', 'slide', 'optical-lift'];
  for (const file of ['src/index.css', 'src/editor/editor.css']) {
    const css = await read(file);
    assert.deepEqual(css.match(/#[\da-f]{3,8}\b|rgba?\(/gi) ?? [], [], `${file}: hard-coded colour`);
    for (const [, name] of css.matchAll(/var\(--([\w-]+)/g)) assert.ok(other.includes(name) || name === 'selected-bg' || name in palette, `${file}: --${name} is not defined`);
  }
});

test('text stays readable on the page, in the light and on its wash', async () => {
  for (const token of ['foreground', 'bright', 'muted', 'dim', 'warm', 'cool', 'rose']) assert.ok(contrast(palette[token], palette.background) >= 4.5, `${token} on background`);
  assert.match(await read('src/theme.css'), /--selected-bg: color-mix\(in srgb, var\(--ray\) 25%, var\(--background\)\);/);
  const { module: { default: shadows, daylight, rayOf, sceneOf } } = await runnerImport('src/doorway/shadows.ts', { configFile: false, logLevel: 'error' });
  const hex = (ray) => `#${ray.match(/\d+/g).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
  const rays = [palette.ray, ...Object.keys(shadows).map((name) => hex(rayOf(sceneOf(name, 1)))), ...[0, 0.55, 1].map((t) => hex(rayOf(daylight(t))))];
  for (const ray of rays) {
    assert.ok(contrast(ray, palette.background) >= 4.5, `background on ${ray}`);
    for (const token of ['foreground', 'bright', 'warm', 'cool', 'rose']) assert.ok(contrast(palette[token], wash(ray)) >= 4.5, `${token} on the wash of ${ray}`);
  }
});

test('the light goes from cool straight to the sunset', async () => {
  const { module: { daylight } } = await runnerImport('src/doorway/shadows.ts', { configFile: false, logLevel: 'error' });
  const { tint: sunset } = daylight(1);
  for (let t = 0; t < 1; t += 0.005) {
    const { tint: [red, green, blue] } = daylight(t);
    assert.ok(red <= blue || red <= sunset[0], `warm daylight at ${t.toFixed(3)}: ${[red, green, blue]}`);
  }
});

test('the koala comes and goes, each time differently, and only by day', async () => {
  const load = (file) => runnerImport(file, { configFile: false, logLevel: 'error' }).then(({ module }) => module);
  const { default: shadows, daylight, sceneOf } = await load('src/doorway/shadows.ts'), { greeting, koala, visit } = await load('src/doorway/koala.ts');
  const seen = (one, at, t = 0.555, near = 1) => daylight(t, (edge) => one.pieces(at, edge, t, near)).shade;
  const visits = Array.from({ length: 300 }, (_, i) => visit(!i));
  for (const one of visits) {
    assert.ok(one.wait >= 1 && one.wait <= 15 && one.long < 8, 'it comes soon enough, and leaves');
    for (const at of [0, one.long, one.long + 1e-9]) assert.deepEqual(seen(one, at), [], 'it starts and ends out of sight');
    const moments = Array.from({ length: 200 }, (_, i) => seen(one, (one.long * i) / 199));
    assert.ok(moments.some((pieces) => pieces.length), 'it is seen');
    assert.ok(moments.flat(2).every(Number.isFinite), 'every piece is whole');
    // Only ever peeking: some of it stays behind the shadow's edge. But both ears come out, the two biggest rounds, or it could be anyone.
    let ears = 0;
    for (let at = 0.1; at < one.long; at += 0.1) {
      let edge;
      const { shade } = daylight(0.555, (e) => { edge = e; return one.pieces(at, e, 0.555); });
      assert.ok(!shade.length || shade.some(([ax, ay, bx, by, a, b]) => ax + a > edge(ay) || bx + b > edge(by)), `it is all the way out at ${at}`);
      ears = Math.max(ears, shade.filter(([ax, ay, bx, by, a]) => ax === bx && ay === by && a > 0.2 && ax + a < edge(ay) + 0.05).length);
    }
    assert.equal(ears, 2, 'both ears show');
    for (const t of [0.71, 0.8, 1]) assert.deepEqual(seen(one, one.long / 2, t), [], `it is in the sunset at ${t}`);
    assert.deepEqual(seen(one, one.long / 2, 0, 0.6), [], 'it is on the first screen');
    // A frame moves no part of it by more than a hand's width, or it would seem to jump.
    for (let at = 0; at < one.long; at += 1 / 60) { const [a, b] = [seen(one, at), seen(one, at + 1 / 60)]; if (a.length && b.length) assert.ok(a.every((piece, i) => Math.hypot(piece[2] - b[i][2], piece[3] - b[i][3]) < 0.12), `it jumps at ${at}`); }
  }
  assert.ok(new Set(visits.map(({ wait }) => Math.round(wait))).size > 5 && new Set(visits.map(({ long }) => Math.round(long * 2))).size > 4, 'no two are alike');
  const hello = greeting(true), sizes = (pieces) => pieces.map(([ax, ay, bx, by, a, b]) => [Math.hypot(bx - ax, by - ay), a, b].map((size) => size.toFixed(6)));
  for (let at = 0; at < hello.long; at += 0.05) assert.deepEqual(sizes(koala(hello.pose(at))), sizes(koala()), `part of it stretches at ${at}`);
  for (let at = 0; at < hello.long; at += 0.05) assert.equal(sceneOf('cua-ai', 1, hello.pose(at)).pieces.slice(0, 2).filter(([, y, , , r]) => y - r < -0.05).length, 2, `a foot is off the floor at ${at}`);
  for (const at of [0, hello.long]) assert.deepEqual(sceneOf('cua-ai', 1, hello.pose(at)), sceneOf('cua-ai', 1), 'a wave starts and ends at rest');
  for (const name of Object.keys(shadows)) assert.ok((sceneOf(name, 1).pieces ?? []).length <= 256, `${name}: more pieces than are drawn`);
});

test('one shadow turns into another and back into daylight, a frame at a time', async () => {
  const load = (file) => runnerImport(file, { configFile: false, logLevel: 'error' }).then(({ module }) => module);
  const { createStage } = await load('src/doorway/stage.ts'), { daylight, sceneOf } = await load('src/doorway/shadows.ts');
  const stage = createStage(), next = (pointed, sun = 0, near = 0) => stage({ dt: 1000 / 60, pointed, sun, near, ready: true });
  const settle = (...asked) => { for (let i = 0; i < 200; i++) { const now = next(...asked); if (!now.moving) return { ...now, frames: i }; } assert.fail(`${asked[0]} never settles`); };
  const still = ({ light: { day, ...light } }, scene, message) => { assert.equal(day, scene.lamps ? 0 : 1, message); for (const part of ['pieces', 'shade', 'lamps']) assert.deepEqual(light[part] ?? [], scene[part] ?? [], message); if (!day) assert.equal(light.beyond ?? 0, scene.beyond ?? 0, message); };
  const first = settle(null);
  assert.deepEqual([first.frames, first.wait], [0, Infinity], 'the first screen is still, and the koala stays away');
  still(first, daylight(0), 'it starts in daylight');
  for (const name of ['openai', 'it-takes-a-village', 'jpmorganchase', 'eytzinger']) {
    const there = settle(name);
    assert.ok(there.frames > 30 && there.wait === Infinity, `${name} takes its time, and nothing is left to wait for`);
    still(there, sceneOf(name, 1), `${name} settles`);
  }
  // The koala arrives, waves, and is still again until the next time.
  settle('cua-ai');
  const waits = Array.from({ length: 420 }, () => next('cua-ai').wait);
  assert.ok(waits.some((wait) => wait <= 0) && waits.at(-1) > 0 && waits.at(-1) < Infinity, 'it waves once');
  still(next('cua-ai'), sceneOf('cua-ai', 1), 'it stands still');
  const last = settle(null);
  still({ light: { ...last.light, pieces: [], lamps: [] } }, daylight(0), 'it ends in daylight');
  assert.equal(last.wait, Infinity, 'the koala is gone');
  assert.ok(settle(null, 0.555, 1).wait < Infinity, 'it is due beside the intro');
});

test('an animation starts and ends as the first screen, and stays inside the door', async () => {
  const load = (file) => runnerImport(file, { configFile: false, logLevel: 'error' }).then(({ module }) => module);
  const { default: animations } = await load('src/doorway/animations.ts'), { daylight } = await load('src/doorway/shadows.ts');
  const plain = ({ shade = [], ...scene }) => ({ ...scene, shade });
  for (const [name, start] of Object.entries(animations)) for (let i = 0; i < 50; i++) {
    const { long, at } = start();
    for (const seconds of [0, long]) assert.deepEqual(plain(at(seconds)), plain(daylight(0)), `${name} at ${seconds}`);
    for (let seconds = 0; seconds < long; seconds += 0.05) {
      const { pieces = [], shade = [] } = at(seconds);
      assert.ok(pieces.length + shade.length <= 256, `${name}: more pieces than are drawn`);
      // The opening shows the wall from -1.76 to 1.76.
      if (name === 'koala') assert.ok(shade.every(([ax, , bx, , a, b]) => Math.min(ax - a, bx - b) > -1.76), `the door frame cuts the koala off at ${seconds}`);
    }
  }
});
