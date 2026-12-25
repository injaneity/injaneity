// The doorway on the home page: scrolling slides it right and moves the sun behind the wall;
// pointing at an article throws that article's shadow, and pointing at another rearranges what throws it. Left alone, the page scrolls itself to the intro.
// The light is live (light.ts). Without WebGPU the picture in the page stays, and still slides.
import { createLight, type Scene } from './light';
import shadows, { between, daylight, rayOf, sceneOf } from './shadows';

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (t: number) => t * t * (3 - 2 * t);

// What scrolls: the article frame on wide screens, the page itself on narrow ones.
const boxOf = (frame: HTMLElement) => (getComputedStyle(frame).overflowY === 'auto' ? frame : document.scrollingElement!);

// A visit or a refresh starts at the door. Coming back from a link followed here returns to where the reader was.
function returnTo(frame: HTMLElement) {
  history.scrollRestoration = 'manual';
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  // Without storage, or with it full, coming back starts at the door too.
  const attempt = (work: () => void) => { try { work(); } catch { /* nothing kept */ } };
  if (visit?.type === 'reload') boxOf(frame).scrollTop = 0;
  attempt(() => {
    if (visit?.type === 'back_forward') boxOf(frame).scrollTop = Number(sessionStorage.getItem('doorway'));
    sessionStorage.removeItem('doorway');
  });
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a[href]')) attempt(() => sessionStorage.setItem('doorway', String(boxOf(frame).scrollTop)));
  });
}

// How far down the intro is all in view, but never past its first line, nor on phones with its title behind the door.
function introAt(frame: HTMLElement, opening: HTMLElement) {
  const box = boxOf(frame), article = opening.nextElementSibling!, intro = article.getBoundingClientRect(), title = article.querySelector('h1');
  const view = box === frame ? frame.getBoundingClientRect() : { top: 0, bottom: opening.offsetHeight };
  const first = title ? title.getBoundingClientRect().top - parseFloat(getComputedStyle(title).scrollMarginTop) : intro.top;
  return box.scrollTop + Math.min(intro.top - view.top, first - view.top, intro.bottom - view.bottom);
}

// Hold a moment and then scroll to the intro. Anything the reader does ends it for good.
// It runs with Reduce Motion on too: the owner wants the same opening for everyone.
function arrive(frame: HTMLElement, opening: HTMLElement, set: () => void, done: () => void) {
  const box = boxOf(frame);
  if (box.scrollTop > 1 || location.hash || document.body.hasAttribute('data-drafting')) { done(); return; }
  const stop = new AbortController();
  stop.signal.addEventListener('abort', done);
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'focusin']) addEventListener(type, () => stop.abort(), { passive: true, capture: true, signal: stop.signal });
  let spent = -1100, time = 0, at = box.scrollTop, rest = 0;
  // Phones scroll by whole pixels, which ticks when slow. The page itself carries the fraction left over.
  const carry = (part: number) => { rest = part; frame.style.translate = part ? `0 ${-part}px` : ''; };
  stop.signal.addEventListener('abort', () => carry(0));
  const step = (now: number) => {
    // A position we did not set means something else is scrolling: a scrollbar, or a reader who began before this loaded.
    if (Math.abs(box.scrollTop - at) > 24 || document.body.hasAttribute('data-drafting')) stop.abort();
    if (stop.signal.aborted) return;
    spent += time ? Math.min(50, now - time) : 0;
    time = now;
    // The height of the screen may only be known once the browser's bars are in place.
    if (spent <= 0) set();
    else {
      const to = (introAt(frame, opening) + rest) * ease(clamp(spent / 2400));
      box.scrollTop = box === frame ? to : Math.floor(to);
      at = box.scrollTop;
      if (box !== frame) carry(to - at);
    }
    if (spent < 2400) requestAnimationFrame(step); else stop.abort();
  };
  requestAnimationFrame(step);
}

// The door, the intro and the writing each hold the page (scroll-snap in index.css, once data-stops is set).
// Snapping would fight the scroll in arrive(), so it starts after that.
function holdStops(frame: HTMLElement, sections: HTMLElement[]) {
  const wide = () => getComputedStyle(frame).overflowY === 'auto';
  const stops = () => sections.map((section) => Math.round(section.getBoundingClientRect().top - frame.getBoundingClientRect().top + frame.scrollTop));
  const glide = (top: number) => frame.scrollTo({ top, behavior: 'smooth' });
  let idle = 0;
  const rest = () => {
    clearTimeout(idle);
    idle = window.setTimeout(() => {
      // Turning snapping on between two stops would jump, so go to the nearer one first.
      const near = stops().reduce((a, b) => (Math.abs(b - frame.scrollTop) < Math.abs(a - frame.scrollTop) ? b : a));
      if (wide() && frame.scrollTop < stops().at(-1)! && Math.abs(near - frame.scrollTop) > 2 && !document.body.hasAttribute('data-drafting')) { glide(near); rest(); return; }
      for (const box of [frame, window]) box.removeEventListener('scroll', rest);
      document.documentElement.dataset.stops = '';
    }, 160);
  };
  for (const box of [frame, window]) box.addEventListener('scroll', rest, { passive: true });
  rest();
  // One notch of a mouse wheel is too short to leave a stop and would spring back, so a notch goes to the next one.
  let until = 0;
  frame.addEventListener('wheel', (event) => {
    const { wheelDeltaY = 0 } = event as WheelEvent & { wheelDeltaY?: number };
    if (Math.abs(wheelDeltaY) < 120 || wheelDeltaY === -3 * event.deltaY || event.ctrlKey || !wide() || document.body.hasAttribute('data-drafting')) return;
    const down = event.deltaY > 0, at = frame.scrollTop, all = stops();
    const next = down ? all.find((top) => top > at + 4) : all.filter((top) => top < at - 4).at(-1);
    // Inside a long list the wheel scrolls as usual.
    if (next === undefined || at > all.at(-1)! + 4) return;
    event.preventDefault();
    if (event.timeStamp < until) return;
    until = event.timeStamp + 600;
    glide(next);
  }, { passive: false });
}

export function startDoorway(doorway: HTMLElement) {
  const picture = doorway.querySelector<HTMLElement>('.doorway-picture')!;
  const canvas = document.createElement('canvas');
  const frame = document.querySelector<HTMLElement>('.article-frame')!, opening = document.querySelector<HTMLElement>('.landing-open')!;
  let render: Awaited<ReturnType<typeof createLight>> = null;
  let scene = '', day = 1, slide = 0, rise = 0, sun = 0, shown = 1, moved = 1, pointed: string | null = null;
  let before: Scene = {}, behind: Scene = {};
  let running = false, time = 0, settle = 0, detail = 1, warm = 0, ray = '';

  // Some phone browsers lay a bar over the end of the page, which then has less to show than its full height.
  // And some change that height as their bars hide, which takes a scroll.
  // So once the page has moved, keep the height it had until the phone is turned.
  const root = document.documentElement.style, title = opening.nextElementSibling!.querySelector('h1');
  let width = 0, seen = 0, begun = false;
  const measure = () => {
    begun ||= scrollY > 1;
    const { clientWidth } = document.documentElement, height = innerHeight;
    if (clientWidth === width && (begun || height === seen)) return;
    [width, seen] = [clientWidth, height];
    for (const name of ['--screen', '--intro']) root.removeProperty(name);
    const screen = Math.min(opening.offsetHeight, height);
    if (!matchMedia('(max-width: 767px)').matches || !screen || !title) return;
    const intro = opening.nextElementSibling!.getBoundingClientRect().bottom - title.getBoundingClientRect().top;
    root.setProperty('--screen', `${screen}px`);
    root.setProperty('--intro', `${Math.ceil(intro) + 4}px`);
  };
  measure();
  void document.fonts.ready.then(() => { seen = 0; measure(); go(); });
  returnTo(frame);

  // Screens scrolled. The article frame scrolls on wide screens, the page itself on narrow ones.
  const passed = () => (frame.scrollTop || scrollY) / (opening.offsetHeight || innerHeight);
  // On phones the door stays above the list, and the title that has come up to it is the one pointed at.
  const narrow = matchMedia('(max-width: 767px)'), heading = document.querySelector<HTMLElement>('.landing-writing h2')!;
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.landing-writing a')], slugOf = (link: HTMLAnchorElement) => link.pathname.replaceAll('/', '');
  // How far down the screen the writing and its titles stop, just below the door.
  const stopAt = () => parseFloat(getComputedStyle(heading).scrollMarginTop);
  // How much of the way to the intro the page has come, by the height the screen had at first.
  const riseAt = () => clamp(scrollY / Math.max(1, introAt(frame, opening)));
  // The sun is down just before the writing stops.
  const sunAt = () => clamp(narrow.matches ? scrollY / (heading.getBoundingClientRect().top + scrollY - stopAt()) / 0.95 : passed() / 1.8);

  const tick = (now: number) => {
    const dt = Math.min(50, time ? now - time : 16), follow = 1 - Math.exp(-dt / 120);
    let moving = false;
    time = now;
    const toward = (from: number, to: number) => {
      if (to === from) return to;
      moving = true;
      if (Math.abs(to - from) < 0.0004) return to;
      return from + (to - from) * follow;
    };
    const step = (from: number, to: number, ms: number) => {
      if (from === to) return to;
      moving = true;
      return to > from ? Math.min(to, from + dt / ms) : Math.max(to, from - dt / ms);
    };
    // Alone on the screen the doorway stays in the middle; it makes way once the intro starts to show.
    slide = toward(slide, ease(clamp((passed() - 0.2) / 0.7)));
    sun = toward(sun, sunAt());
    doorway.style.setProperty('--slide', slide.toFixed(4));
    if (narrow.matches) { rise = toward(rise, riseAt()); doorway.style.setProperty('--rise', rise.toFixed(5)); }
    if (render) {
      if (pointed && pointed !== scene) {
        // Out of daylight the shadow settles on its own; from another shadow, start wherever that one has got to.
        shown = day === 1 ? 0 : 1;
        moved = 1 - shown;
        before = behind;
        scene = pointed;
      }
      day = step(day, pointed ? 0 : 1, 700);
      shown = step(shown, 1, 1600);
      moved = step(moved, 1, 1100);
      if (day === 1) scene = ''; else behind = between(before, sceneOf(scene, shown), ease(moved));
      const light: Scene = { ...daylight(sun), ...behind, day: ease(day) };
      // What the page highlights is the colour of the light at that moment.
      if (ray !== (ray = rayOf(light))) root.setProperty('--ray', ray);
      const box = picture.getBoundingClientRect(), first = warm < 8 && box.width > 0;
      // A device that keeps falling behind gets fewer pixels, a step at a time, and never a queue of frames.
      if (first) render.lag = 0;
      if (render.lag > 50 && detail > 0.6) { detail *= 0.8; render.lag = 0; }
      // Nothing to draw while the editor hides it, or while it is scrolled away.
      if (!render.busy() && (first || (box.width && box.bottom > -200 && box.top < innerHeight + 200))) {
        const size = Math.min(1200, Math.round(picture.offsetWidth * Math.min(devicePixelRatio || 1, 2) * detail)) || 1;
        if (canvas.width !== size) canvas.width = canvas.height = size;
        render(light, { sides: [clamp(-box.left / box.width), clamp((innerWidth - box.left) / box.width)] });
        // Shown once the light has had time to bounce; until then the picture in the page stands in.
        if (first && ++warm === 8) picture.append(canvas);
      }
      // Light bounces once a frame, so let the last few settle.
      if (moving || first) { settle = 16; moving = true; } else if (settle-- > 0) moving = true;
    }
    if (moving) requestAnimationFrame(tick); else { running = false; time = 0; }
  };
  const go = () => { if (!running) { running = true; requestAnimationFrame(tick); } };

  const point = (slug: string | null) => { pointed = slug; doorway.dataset.shadow = slug ?? ''; go(); };

  for (const link of links) {
    const slug = slugOf(link);
    if (!(slug in shadows)) continue;
    // Resting on a title counts; crossing one on the way elsewhere does not, nor does one scrolling under a still mouse.
    let resting = 0;
    const leave = () => { clearTimeout(resting); resting = 0; };
    link.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) resting ||= window.setTimeout(() => point(slug), 90);
    });
    link.addEventListener('pointerleave', leave);
    frame.addEventListener('scroll', leave, { passive: true });
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) point(slug); });
  }
  // Where the page is scrolled to decides the sun, the same every time: on the way to or from the writing, no shadow stays.
  const scrolled = () => {
    if (narrow.matches) {
      const line = stopAt() + opening.offsetHeight * 0.047, lit = links.filter((link) => link.getBoundingClientRect().top < line).at(-1);
      for (const link of links) link.toggleAttribute('data-lit', link === lit);
      const slug = lit && slugOf(lit) in shadows ? slugOf(lit) : null;
      if (slug !== pointed) { point(slug); return; }
    } else if (pointed && sunAt() < 1) { point(null); return; }
    go();
  };
  frame.addEventListener('scroll', scrolled, { passive: true });
  addEventListener('scroll', scrolled, { passive: true });
  addEventListener('resize', () => { measure(); go(); });
  go();
  // Nothing waits for the light: until it is ready the picture in the page moves on its own.
  createLight(canvas).then((light) => { render = light; light?.lost.then(() => { render = null; canvas.remove(); }); go(); }, () => {});
  arrive(frame, opening, measure, () => holdStops(frame, [opening, opening.nextElementSibling as HTMLElement, document.querySelector<HTMLElement>('.landing-writing')!]));
}
