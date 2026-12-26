// On an article's own page the picture it opens with comes to life, if what throws its shadow can move (generate-site.mjs marks
// those). It moves while it is in view, for a couple of minutes at a time, and starts from the moment of the picture it replaces.
import { createLight } from './light';
import { sceneOf } from './shadows';

export async function startShadow(doorway: HTMLElement) {
  const picture = doorway.querySelector<HTMLElement>('.doorway-picture')!, name = doorway.dataset.shadow!, canvas = document.createElement('canvas');
  const render = await createLight(canvas);
  if (!render) return;
  let seen = false, waiting = 0, queued = 0, time = 0, clock = 0, until = 0, warm = 0;
  const tick = (now: number) => {
    if (!seen || now > until || render.tired()) { time = 0; return; }
    if (warm === 8) clock += (time ? Math.min(100, now - time) : 0) / 1000;
    time = now;
    if (!render.busy()) {
      render.fit(picture.offsetWidth);
      render(sceneOf(name, 1, clock));
      // Shown once the light has had time to bounce, and only then does anything move.
      if (warm < 8 && ++warm === 8) picture.append(canvas);
    }
    waiting = window.setTimeout(() => { queued = requestAnimationFrame(tick); }, 22);
  };
  new IntersectionObserver((entries) => {
    const { isIntersecting } = entries.at(-1)!;
    if (isIntersecting === seen) return;
    seen = isIntersecting;
    until = performance.now() + 120000;
    clearTimeout(waiting);
    cancelAnimationFrame(queued);
    if (seen) queued = requestAnimationFrame(tick);
  }).observe(doorway);
  void render.lost.then(() => { seen = false; canvas.remove(); });
}
