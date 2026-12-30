// A page that can import the light, src/doorway/light.ts, and has the site's styles. Needs a GPU and Playwright's Chromium.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

export async function openLightPage(options) {
  const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : { channel: 'chromium' }), args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const close = async () => { await browser.close(); await server.close(); };
  const page = await browser.newPage(options);
  await page.goto(new URL('/signin/', server.resolvedUrls.local[0]).href);
  return { page, close };
}
