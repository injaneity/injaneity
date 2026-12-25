// The doorway on the home page: scrolling slides it right and moves the sun behind the wall;
// pointing at an article throws that article's shadow. Without this script it is a still picture.
const LAST: Record<string, number> = { daylight: 10 };
const last = (scene: string) => LAST[scene] ?? 12;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (t: number) => t * t * (3 - 2 * t);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function startDoorway(doorway: HTMLElement) {
  const picture = doorway.querySelector<HTMLElement>('.doorway-picture')!;
  const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
  const frame = document.querySelector<HTMLElement>('.article-frame')!, opening = document.querySelector<HTMLElement>('.landing-open')!;
  if (!context) return;
  const before = document.createElement('canvas');
  const frames = new Map<string, HTMLImageElement[]>();
  let scene = 'daylight', t = 0, fade = 1, slide = 0, sun = 0, pointed: string | null = null, shown = 0;
  let running = false, time = 0, drawn = '';

  const load = (name: string) => {
    if (frames.has(name)) return;
    const list: HTMLImageElement[] = [];
    frames.set(name, list);
    // First the end, then every fourth, then the rest, so a shadow is never missing, only coarser.
    const order = [...new Set([last(name), ...[4, 2, 1].flatMap((step) => Array.from({ length: Math.ceil((last(name) + 1) / step) }, (_, i) => i * step))])];
    for (const i of order) {
      const image = new Image();
      image.src = `/doorway/${name}/${String(i).padStart(2, '0')}.webp`;
      image.decode().then(() => { list[i] = image; drawn = ''; go(); }, () => {});
    }
  };
  const nearest = (list: HTMLImageElement[], i: number) => {
    for (let d = 0; d < 13; d++) { if (list[i - d]) return i - d; if (list[i + d]) return i + d; }
    return -1;
  };
  const draw = () => {
    const size = Math.round(picture.clientWidth * Math.min(devicePixelRatio || 1, 2));
    const key = [scene, t, fade, size].join();
    const list = frames.get(scene) ?? [], position = t * last(scene), i = Math.floor(position), a = nearest(list, i);
    if (!size || key === drawn || a < 0) return;
    drawn = key;
    if (canvas.width !== size) canvas.width = canvas.height = size;
    context.globalAlpha = 1;
    context.drawImage(list[a], 0, 0, size, size);
    if (a === i && list[i + 1] && position > i) { context.globalAlpha = position - i; context.drawImage(list[i + 1], 0, 0, size, size); }
    if (fade < 1 && before.width === size) { context.globalAlpha = 1 - ease(fade); context.drawImage(before, 0, 0); }
    if (!canvas.isConnected) picture.append(canvas);
  };
  const change = (next: string) => {
    if (next === scene) return;
    before.width = before.height = canvas.width;
    if (canvas.width) before.getContext('2d')!.drawImage(canvas, 0, 0);
    scene = next; fade = calm ? 1 : 0; shown = calm ? 1 : 0;
    load(next);
  };
  const tick = (now: number) => {
    const dt = Math.min(50, time ? now - time : 16), follow = 1 - Math.exp(-dt / 120);
    let moving = false;
    time = now;
    const toward = (from: number, to: number) => {
      if (calm || Math.abs(to - from) < 0.0008) return to;
      moving = true;
      return from + (to - from) * follow;
    };
    // The article frame scrolls on wide screens, the page itself on narrow ones.
    const passed = frame.scrollTop || scrollY, height = opening.offsetHeight || innerHeight;
    slide = toward(slide, ease(clamp(passed / (height * 0.9))));
    sun = toward(sun, clamp(passed / (height * 1.8)));
    doorway.style.setProperty('--slide', slide.toFixed(4));
    if (pointed && passed < height * 0.5) pointed = null;
    change(pointed ?? 'daylight');
    if (fade < 1) { fade = Math.min(1, fade + dt / 420); moving = true; }
    if (pointed && shown < 1) { shown = Math.min(1, shown + dt / 1100); moving = true; }
    t = pointed ? shown : sun;
    draw();
    if (moving) requestAnimationFrame(tick); else { running = false; time = 0; }
  };
  const go = () => { if (!running) { running = true; requestAnimationFrame(tick); } };

  for (const link of document.querySelectorAll<HTMLElement>('[data-shadow]')) {
    const point = () => { pointed = link.dataset.shadow!; go(); };
    link.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') point(); });
    link.addEventListener('focus', point);
  }
  load('daylight');
  frame.addEventListener('scroll', go, { passive: true });
  addEventListener('scroll', go, { passive: true });
  addEventListener('resize', () => { drawn = ''; go(); });
  go();
}
