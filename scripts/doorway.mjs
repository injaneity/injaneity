// Takes the still of each article's shadow that its page opens with: public/doorway/<slug>.webp, and daylight.webp.
// Pages without an image of their own also get a card for links to them, <slug>.card.jpg; home's is daylight.card.jpg.
//   npm run doorway                 everything that is missing
//   npm run doorway eytzinger       one again
// The light itself is src/doorway/light.ts, the same one the home page runs. Needs a GPU, ffmpeg with libwebp
// and Playwright's Chromium.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const only = process.argv.slice(2), out = path.join(import.meta.dirname, '../public/doorway');
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : { channel: 'chromium' }), args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.goto(new URL('/signin/', server.resolvedUrls.local[0]).href);
  const names = await page.evaluate(async () => {
    const [{ createLight }, { default: shadows, sceneOf }] = await Promise.all([import('/src/doorway/light.ts'), import('/src/doorway/shadows.ts')]);
    const canvas = Object.assign(document.createElement('canvas'), { width: 1000, height: 1000 });
    const render = await createLight(canvas);
    if (!render) throw new Error('WebGPU is not available here');
    globalThis.still = (name) => {
      render(sceneOf(name, name === 'daylight' ? 0 : 1), { bounces: 24 });
      return canvas.toDataURL('image/png');
    };
    return ['daylight', ...Object.keys(shadows)];
  });
  // Companies only ever cast theirs on the home page, live.
  const paged = names.filter((name) => name === 'daylight' || existsSync(path.join(import.meta.dirname, `../src/content/${name}.md`)));
  for (const name of only) if (!names.includes(name)) throw new Error(`No shadow for ${name} in src/doorway/shadows.ts`);
  for (const name of only.length ? only : paged) {
    const file = path.join(out, `${name}.webp`);
    if (!only.length && existsSync(file)) continue;
    const png = Buffer.from((await page.evaluate((name) => still(name), name)).split(',')[1], 'base64');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'pipe:0', '-c:v', 'libwebp', '-quality', '80', '-compression_level', '6', file], { input: png });
    console.log(path.relative(process.cwd(), file));
    const source = path.join(import.meta.dirname, `../src/content/${name}.md`);
    if (existsSync(source) && /^image:/m.test(readFileSync(source, 'utf8').split('\n---')[0])) continue;
    // The first screen as a picture: the doorway in the middle, the name above it.
    await page.setViewportSize({ width: 1200, height: 630 });
    await page.evaluate(async (src) => {
      document.body.innerHTML = `<div style="position:fixed;inset:0;overflow:hidden;background:var(--background)"><img src="${src}" style="position:absolute;left:240px;top:-122px;width:720px"><p style="position:absolute;inset:34px 0 auto;margin:0;text-align:center;color:var(--foreground);font:22px/1 var(--font)">⎇ zanechee.dev</p></div>`;
      await Promise.all([document.fonts.load('22px "Departure Mono"'), document.querySelector('img').decode()]);
    }, `data:image/png;base64,${png.toString('base64')}`);
    await page.screenshot({ path: file.replace('.webp', '.card.jpg'), type: 'jpeg', quality: 88 });
    console.log(path.relative(process.cwd(), file.replace('.webp', '.card.jpg')));
  }
} finally { await browser.close(); await server.close(); }
