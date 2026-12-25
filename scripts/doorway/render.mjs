// Renders the doorway pictures into public/doorway/<slug>/00.webp …
//   npm run doorway                 everything that is missing
//   npm run doorway eytzinger       one article again
//   npm run doorway eytzinger -- --draft   last frame only, small and fast, into the temp folder
// Needs a GPU, ffmpeg with libwebp, and Playwright's Chromium.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import stencils from './stencils.mjs';

const args = process.argv.slice(2), draft = args.includes('--draft'), only = args.filter((arg) => !arg.startsWith('--'));
const here = import.meta.dirname, out = draft ? path.join(tmpdir(), 'doorway') : path.join(here, '../../public/doorway');
const FRAMES = 13, scenes = ['daylight', ...Object.keys(stencils)];
for (const name of only) if (!scenes.includes(name)) throw new Error(`No stencil for ${name}`);

const browser = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : { channel: 'chromium' }), args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(here, 'tracer.html')).href);
  const last = (name) => (name === 'daylight' ? 11 : FRAMES) - 1;
  // Final frames first: they are the ones the articles show.
  const names = only.length ? only : scenes;
  const jobs = names.map((name) => [name, last(name)]);
  if (!draft) for (const name of names) for (let i = 0; i < last(name); i++) jobs.push([name, i]);
  for (const [name, i] of jobs) {
    const dir = path.join(out, name);
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${String(i).padStart(2, '0')}.webp`);
    if (!draft && !only.length && existsSync(file)) continue;
    // Daylight runs from white to amber and stops before the red.
    const t = name === 'daylight' ? i / 16 : i / last(name);
    // The boards depend only on t, so each scene is worked out here and handed over as plain data.
    const drawn = name === 'daylight' ? null : stencils[name](t);
    await page.evaluate(([name, t, scale, drawn]) => { globalThis.STENCILS = { [name]: () => drawn }; start(name, t, scale); }, [name, t, draft ? 0.5 : 1, drawn]);
    for (let n = 0; n < (draft ? 10 : 24); n++) await page.evaluate(() => more(4));
    const png = path.join(dir, 'raw.png');
    writeFileSync(png, Buffer.from((await page.evaluate(() => done(1, 'image/png'))).split(',')[1], 'base64'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', 'vaguedenoiser=threshold=4:percent=85', '-c:v', 'libwebp', '-quality', '76', '-compression_level', '5', file]);
    rmSync(png);
    console.log(path.relative(process.cwd(), file));
  }
} finally { await browser.close(); }
