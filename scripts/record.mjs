// Films shadows arriving and leaving, framed like home's first screen: the door alone, in the middle.
//   npm run record cua-ai                daylight, the koala comes and waves, daylight again, so that it loops
//   npm run record cua-ai openai         one shadow after another
//   npm run record intro                 the koala peeking into the daylight beside the intro; `sunset` is the light on the writing
//   npm run record cua-ai 1080x1920      any size; an upright one is framed as on a phone
// Makes recordings/<names>.mp4, sixty frames a second however long each takes to draw. The koala is a little different every time.
// The motion is src/doorway/stage.ts, the same one the home page runs. Needs a GPU, ffmpeg with libx264 and Playwright's Chromium.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { openLightPage } from './light-page.mjs';

const args = process.argv.slice(2), size = args.find((arg) => /^\d+x\d+$/.test(arg)), names = args.filter((arg) => arg !== size);
const [width, height] = (size ?? '1920x1080').split('x').map((v) => 2 * Math.round(v / 2)), scale = width < height ? width / 432 : 1;
if (!names.length) throw new Error('Name a shadow, like: npm run record cua-ai');
const file = path.join(import.meta.dirname, '../recordings', `${[...names, ...(size ? [size] : [])].join('-')}.mp4`);
mkdirSync(path.dirname(file), { recursive: true });

const { page, close } = await openLightPage({ viewport: { width: Math.round(width / scale), height: Math.round(height / scale) }, deviceScaleFactor: scale });
try {
  const known = await page.evaluate(async () => {
    const [{ createLight }, { createStage }, { default: shadows }, { ease }] = await Promise.all(['light', 'stage', 'shadows', 'ease'].map((name) => import(`/src/doorway/${name}.ts`)));
    document.body.innerHTML = '<div class="doorway doorway-open"><div class="doorway-picture"><canvas></canvas></div></div>';
    const canvas = document.querySelector('canvas');
    canvas.width = canvas.height = Math.round(canvas.getBoundingClientRect().width * devicePixelRatio);
    const render = await createLight(canvas), stage = createStage();
    if (!render) throw new Error('WebGPU is not available here');
    // How low the sun is, and how far the page has come from the first screen to the intro.
    const lights = { daylight: [0, 0], intro: [1 / 1.8, 1], sunset: [1, 1] };
    let to = 'daylight', from = lights[to], sky = from, way = 1;
    globalThis.next = (name, bounces = 1) => {
      if (name !== to) { from = sky; way = 0; to = name; }
      way = Math.min(1, way + 1 / 108);
      if (lights[to]) sky = from.map((v, i) => v + (lights[to][i] - v) * ease(way));
      const { light, moving, wait } = stage({ dt: 1000 / 60, pointed: lights[to] ? null : to, sun: sky[0], near: sky[1], ready: true });
      render(light, { bounces });
      // Whether something is on its way, and whether the koala is here, or due (null: it does not come).
      return { moving: moving || way < 1, koala: wait === Infinity ? null : wait <= 0 ? 'here' : 'due' };
    };
    next(to, 24);
    return [...Object.keys(lights), ...Object.keys(shadows)];
  });
  for (const name of names) if (!known.includes(name)) throw new Error(`No shadow for ${name}. There are ${known.join(', ')}`);

  const film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-r', '60', '-i', 'pipe:0', '-vf', `scale=${width}:${height}:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-g', '1200', '-x264-params', 'aq-mode=3', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const finished = once(film, 'close');
  // Playwright's own screenshots take twice as long.
  const camera = await page.context().newCDPSession(page);
  const photograph = async () => Buffer.from((await camera.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64');
  // Each one plays out, the koala once if it comes, and then holds for a second.
  for (const name of ['daylight', ...names, 'daylight']) {
    for (let still = 0, met = false; still < 60; still++) {
      const { moving, koala } = await page.evaluate((name) => next(name), name);
      met ||= koala === 'here';
      if (moving || koala === 'here' || (koala && !met)) still = 0;
      if (!film.stdin.write(await photograph())) await once(film.stdin, 'drain');
    }
  }
  film.stdin.end();
  if ((await finished)[0]) throw new Error('ffmpeg could not make the film');
  console.log(path.relative(process.cwd(), file));
} finally { await close(); }
