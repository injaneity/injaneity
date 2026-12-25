// Takes the still of each article's shadow that its page opens with: public/doorway/<slug>.webp, and daylight.webp.
//   npm run doorway                 everything that is missing
//   npm run doorway eytzinger       one again
// The light itself is src/doorway/light.ts, the same one the home page runs. Needs a GPU, ffmpeg with libwebp
// and Playwright's Chromium.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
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
      render(sceneOf(name, name === 'daylight' ? 0 : 1), 24);
      return canvas.toDataURL('image/png');
    };
    return ['daylight', ...Object.keys(shadows)];
  });
  for (const name of only) if (!names.includes(name)) throw new Error(`No shadow for ${name} in src/doorway/shadows.ts`);
  for (const name of only.length ? only : names) {
    const file = path.join(out, `${name}.webp`);
    if (!only.length && existsSync(file)) continue;
    const png = Buffer.from((await page.evaluate((name) => still(name), name)).split(',')[1], 'base64');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'pipe:0', '-c:v', 'libwebp', '-quality', '80', '-compression_level', '6', file], { input: png });
    console.log(path.relative(process.cwd(), file));
  }
} finally { await browser.close(); await server.close(); }
