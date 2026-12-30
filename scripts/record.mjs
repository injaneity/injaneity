// Films what happens in the doorway, framed like home's first screen: the door alone, in the middle. That is how each film starts and
// ends, so that it loops.
//   npm run record koala                 an animation: src/doorway/animations.ts has them all, and is where to add one
//   npm run record cua-ai                or the shadow of a company or an article, by its name in src/doorway/shadows.ts
//   npm run record cua-ai openai koala   one after another
//   npm run record koala 1080x1920       any size; an upright one is framed as on a phone
// Makes recordings/<names>.mp4, sixty frames a second however long each takes to draw. The koala is a little different every time.
// Needs a GPU, ffmpeg with libx264 and Playwright's Chromium.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { openLightPage } from './light-page.mjs';

const args = process.argv.slice(2), size = args.find((arg) => /^\d+x\d+$/.test(arg)), names = args.filter((arg) => arg !== size);
const [width, height] = (size ?? '1920x1080').split('x').map((v) => 2 * Math.round(v / 2)), scale = width < height ? width / 432 : 1;
if (!names.length) throw new Error('Name an animation or a shadow, like: npm run record koala');
const file = path.join(import.meta.dirname, '../recordings', `${[...names, ...(size ? [size] : [])].join('-')}.mp4`);
mkdirSync(path.dirname(file), { recursive: true });

const { page, close } = await openLightPage({ viewport: { width: Math.round(width / scale), height: Math.round(height / scale) }, deviceScaleFactor: scale });
try {
  const known = await page.evaluate(async () => {
    const [{ createLight }, { createStage }, { default: animations }, { default: shadows }] = await Promise.all(['light', 'stage', 'animations', 'shadows'].map((name) => import(`/src/doorway/${name}.ts`)));
    document.body.innerHTML = '<div class="doorway doorway-open"><div class="doorway-picture"><canvas></canvas></div></div>';
    const canvas = document.querySelector('canvas');
    canvas.width = canvas.height = Math.round(canvas.getBoundingClientRect().width * devicePixelRatio);
    const render = await createLight(canvas), stage = createStage();
    if (!render) throw new Error('WebGPU is not available here');
    let playing, frame = 0;
    // The next frame of an animation, a shadow or plain daylight. Says whether there is more to come, and whether the koala, among the
    // companies, is `here`, or `due` to wave.
    globalThis.next = (name, turn, bounces = 1) => {
      if (playing?.turn !== turn) { playing = { turn, ...animations[name]?.() }; frame = 0; }
      if (playing.at) {
        const seconds = Math.min(playing.long, ++frame / 60);
        render(playing.at(seconds), { bounces });
        return { moving: seconds < playing.long };
      }
      const { light, moving, wait } = stage({ dt: 1000 / 60, pointed: name || null, sun: 0, near: 0, ready: true });
      render(light, { bounces });
      return { moving, koala: wait <= 0 ? 'here' : wait < Infinity && 'due' };
    };
    next('', 0, 24);
    return { animations: Object.keys(animations), shadows: Object.keys(shadows) };
  });
  for (const name of names) if (!Object.values(known).flat().includes(name)) throw new Error(`There is no ${name}. The animations are ${known.animations.join(', ')}; the shadows are ${known.shadows.join(', ')}`);

  const film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-r', '60', '-i', 'pipe:0', '-vf', `scale=${width}:${height}:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-g', '1200', '-x264-params', 'aq-mode=3', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const finished = once(film, 'close');
  // Playwright's own screenshots take twice as long.
  const camera = await page.context().newCDPSession(page);
  const photograph = async () => Buffer.from((await camera.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64');
  // Each plays out and holds for a second. An animation ends in daylight, but a shadow leaves only for another one or for daylight ('').
  const leaves = (name, i) => known.shadows.includes(name) && !known.shadows.includes(names[i + 1]);
  for (const [turn, name] of ['', ...names.flatMap((name, i) => (leaves(name, i) ? [name, ''] : [name]))].entries()) {
    for (let still = 0, met = false; still < 60; still++) {
      const { moving, koala } = await page.evaluate(([name, turn]) => next(name, turn), [name, turn]);
      met ||= koala === 'here';
      if (moving || koala === 'here' || (koala && !met)) still = 0;
      if (!film.stdin.write(await photograph())) await once(film.stdin, 'drain');
    }
  }
  film.stdin.end();
  if ((await finished)[0]) throw new Error('ffmpeg could not make the film');
  console.log(path.relative(process.cwd(), file));
} finally { await close(); }
