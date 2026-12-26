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
  const other = ['font', 'sans', 'reading', 'text', 'small', 'screen', 'size', 'intro', 'door', 'rise', 'slide', 'optical-lift'];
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

test('the light stands still, and the koala only comes out by day', async () => {
  const { module: { default: shadows, daylight, sceneOf } } = await runnerImport('src/doorway/shadows.ts', { configFile: false, logLevel: 'error' });
  const minutes = Array.from({ length: 3000 }, (_, i) => i / 10), day = minutes.map((now) => daylight(0.555, now));
  for (const { shade, ...light } of day) assert.deepEqual(light, (({ shade: none, ...rest }) => rest)(daylight(0.555)));
  const out = day.filter(({ shade }) => shade.length).length / day.length;
  assert.ok(out > 0.05 && out < 0.4, `the koala is out ${Math.round(out * 100)}% of the time`);
  assert.deepEqual(daylight(0.555).shade, [], 'the still is empty');
  for (const t of [0.72, 0.8, 1]) for (const now of minutes) assert.equal(daylight(t, now).shade.length, 0, `the koala is in the sunset at ${t}`);
  for (const name of Object.keys(shadows)) for (const now of [0, 7, 100]) {
    const { lamps, pieces = [] } = sceneOf(name, 1, now);
    assert.deepEqual(lamps, sceneOf(name, 1).lamps, `${name}: the lamps moved`);
    assert.ok(pieces.length <= 256 && pieces.flat().every(Number.isFinite), `${name}: more pieces than are drawn, or a broken one`);
  }
});
