// The doorway on the home page: scrolling slides it right and moves the sun behind the wall;
// pointing at an article or reading about a company throws its shadow, and the next one rearranges what throws it.
// Left alone, the page scrolls itself to the intro. After that the koala (koala.ts) comes by now and then, the only thing that moves
// by itself. While nothing changes nothing is drawn.
// The light is live (light.ts). Without WebGPU the picture in the page stays, and still slides.
import { clamp, ease } from './ease';
import { greeting, visit, type Greeting, type Visit } from './koala';
import { createLight, type Scene } from './light';
import { between, daylight, rayOf, sceneOf } from './shadows';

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
      const to = Math.round(introAt(frame, opening) + rest) * ease(clamp(spent / 2400));
      box.scrollTop = box === frame ? to : Math.floor(to);
      at = box.scrollTop;
      if (box !== frame) carry(to - at);
    }
    if (spent < 2400) requestAnimationFrame(step); else stop.abort();
  };
  requestAnimationFrame(step);
}

// The door, the intro, the writing and the experience each hold the page, and on phones so does each title
// (scroll-snap in index.css, once data-stops is set). Snapping would fight the scroll in arrive(), so it starts after that.
function holdStops(frame: HTMLElement, sections: HTMLElement[]) {
  const wide = () => getComputedStyle(frame).overflowY === 'auto', drafting = () => document.body.hasAttribute('data-drafting');
  const titles = [...sections.slice(0, 2), ...sections.slice(2).flatMap((part) => [...part.querySelectorAll<HTMLElement>('h2, article, h2 ~ a')])];
  const stops = () => {
    const box = boxOf(frame), from = box.scrollTop - (box === frame ? frame.getBoundingClientRect().top : 0), end = box.scrollHeight - box.clientHeight;
    const topOf = (stop: HTMLElement) => stop.getBoundingClientRect().top + from - parseFloat(getComputedStyle(stop).scrollMarginTop);
    return (wide() ? sections : titles).map((stop) => Math.round(Math.max(0, Math.min(end, topOf(stop)))));
  };
  const glide = (top: number) => boxOf(frame).scrollTo({ top, behavior: 'smooth' });
  const listening = new AbortController(), listen = { passive: true, signal: listening.signal };
  let idle = 0, held: number | null = null;
  const hold = () => { listening.abort(); clearTimeout(idle); document.documentElement.dataset.stops = ''; };
  // Turning snapping on between two stops jumps, so once the page rests go to the nearer one first.
  const settle = () => {
    const at = boxOf(frame).scrollTop, all = stops(), near = all.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
    if (at >= all.at(-1)! || Math.abs(near - at) <= 2 || drafting()) { hold(); return; }
    glide(near);
    rest();
  };
  const rest = () => {
    clearTimeout(idle);
    if (held === null) idle = window.setTimeout(settle, 160);
    // While a finger moves the page nothing jumps, and letting go is held already.
    else if (Math.abs(boxOf(frame).scrollTop - held) > 4) hold();
  };
  for (const box of [frame, window]) box.addEventListener('scroll', rest, listen);
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) addEventListener(type, (event) => { held = event.touches.length ? boxOf(frame).scrollTop : null; rest(); }, listen);
  // Touched before the opening has begun, the door is where it is: the very first swipe is held too.
  if (boxOf(frame).scrollTop < 1) hold(); else rest();
  // One notch of a mouse wheel is too short to leave a stop and would spring back, so a notch goes to the next one.
  let until = 0;
  frame.addEventListener('wheel', (event) => {
    const { wheelDeltaY = 0 } = event as WheelEvent & { wheelDeltaY?: number };
    if (Math.abs(wheelDeltaY) < 120 || wheelDeltaY === -3 * event.deltaY || event.ctrlKey || !wide() || drafting()) return;
    const down = event.deltaY > 0, at = frame.scrollTop, all = stops();
    const next = down ? all.find((top) => top > at + 4) : all.filter((top) => top < at - 4).at(-1);
    // Inside a part longer than the screen the wheel scrolls as usual, until its end.
    const inside = sections[all.filter((top) => top <= at + 4).length - 1]?.getBoundingClientRect(), view = frame.getBoundingClientRect();
    if (next === undefined || (inside && (down ? inside.bottom > view.bottom + 8 : inside.top < view.top - 8))) return;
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
  let queued = 0, waiting = 0, time = 0, drawn = 0, warm = 0, ray = '';
  let awake = false, scrolled = false;
  // What the koala does next, `clock` seconds in, where it can be seen: beside the intro by day, or as the company it stands for.
  let guest: Visit | null = null, host: Greeting | null = null, clock = 0;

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
  // Where the intro stops on phones, which its stop is measured from (--hold).
  const article = opening.nextElementSibling as HTMLElement;
  const holdIntro = new ResizeObserver(() => {
    const margin = article.getBoundingClientRect().top + scrollY - Math.round(introAt(frame, opening));
    article.style.setProperty('--hold', `${margin}px`);
  });
  for (const box of [opening, article]) holdIntro.observe(box);

  // Screens scrolled. The article frame scrolls on wide screens, the page itself on narrow ones.
  const passed = () => (frame.scrollTop || scrollY) / (opening.offsetHeight || innerHeight);
  // On phones the door stays above the list, and the title that has come up to it is the one pointed at.
  const narrow = matchMedia('(max-width: 767px)'), heading = document.querySelector<HTMLElement>('.landing-writing h2')!;
  const parts = [...document.querySelectorAll<HTMLElement>('.landing-part')], experience = parts.at(-1)!, titles = parts.map((part) => part.querySelector('h2')!);
  const entries = [...document.querySelectorAll<HTMLElement>('.landing-writing > a, .landing-experience > article')], jobs = entries.filter((entry) => experience.contains(entry));
  // How far down the screen the writing and its titles stop, just below the door.
  const stopAt = () => parseFloat(getComputedStyle(heading).scrollMarginTop);
  // How much of the way to the intro the page has come, by the height the screen had at first.
  const riseAt = () => clamp(scrollY / Math.max(1, introAt(frame, opening)));
  // The sun is down just before the writing stops.
  const sunAt = () => clamp(narrow.matches ? scrollY / (heading.getBoundingClientRect().top + scrollY - stopAt()) / 0.95 : passed() / 1.8);

  // What the page highlights is the colour of the light. A change restyles the whole page, so it is made once and not on the way.
  const highlight = (light: Scene) => { if (render && ray !== (ray = rayOf(light))) root.setProperty('--ray', ray); };

  const tick = (now: number) => {
    const spent = time ? now - time : 16, dt = Math.min(50, spent), follow = 1 - Math.exp(-dt / 120);
    let moving = false;
    clearTimeout(waiting);
    queued = 0;
    time = now;
    // Everything is measured before anything is changed, so that the page is laid out once a frame.
    if (scrolled) { scrolled = false; look(); }
    const at = passed(), low = sunAt(), up = narrow.matches ? riseAt() : 0, box = picture.getBoundingClientRect();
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
    slide = toward(slide, ease(clamp((at - 0.2) / 0.7)));
    sun = toward(sun, low);
    doorway.style.setProperty('--slide', slide.toFixed(4));
    if (narrow.matches) { rise = toward(rise, up); doorway.style.setProperty('--rise', rise.toFixed(5)); }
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
      if (day === 1) scene = '';
      const ready = awake && warm === 8 && box.width > 0, near = narrow.matches ? rise : slide, intro = ready && day === 1 && sun < 0.71 && near > 0.6, among = ready && scene === 'cua-ai', act = intro ? guest : among ? host : null;
      // Waiting takes as long as it takes; what it does is only ever a frame at a time, so that it never jumps.
      if (act) clock += clock < act.wait ? Math.min(spent / 1000, act.wait - clock) : dt / 1000;
      if (!act || clock >= act.wait + act.long) {
        clock = 0;
        guest = intro ? visit(!guest) : null;
        host = among ? greeting(!host) : null;
      }
      const next = guest ?? host, wait = next ? next.wait - clock : 0, into = Math.max(0, -wait);
      if (scene) behind = between(before, sceneOf(scene, shown, host?.pose(into)), ease(moved));
      const light: Scene = { ...daylight(sun, (edge) => guest?.pieces(into, edge, sun, near) ?? []), ...behind, day: ease(day) }, first = warm < 8 && box.width > 0;
      if (!pointed && !moving) highlight(daylight(sun));
      // Nothing to draw while the editor hides it, or while it is scrolled away. Sixty times a second is enough on any screen.
      let drawing = now - drawn <= 11 || render.busy();
      if (!drawing && (first || (box.width && box.bottom > -200 && box.top < innerHeight + 200))) {
        render.fit(box.width);
        // The part in view, and a little more, since it may move before the next one.
        const part = (start: number, long: number, view: number) => [clamp(-start / long - 0.03), Math.max(0.01, clamp((view - start) / long + 0.03))];
        drawing = render(light, { sides: part(box.left, box.width, innerWidth), tops: part(box.top, box.height, innerHeight) });
        drawn = now;
        // Shown once the light has had time to bounce; until then the picture in the page stands in.
        if (first && ++warm === 8) picture.append(canvas);
      }
      if (first) moving = true;
      // Light bounces once a frame, so it takes a few more to settle. After that, sleep until the koala is due.
      if (drawing || (next && wait <= 0)) moving = true;
      else if (!moving && next) { waiting = window.setTimeout(go, wait * 1000); return; }
    }
    if (moving) go(); else time = 0;
  };
  const go = () => { clearTimeout(waiting); queued ||= requestAnimationFrame(tick); };
  // The editor hides the doorway while a draft is open, and shows it again.
  new ResizeObserver(go).observe(picture);

  const point = (entry: HTMLElement | null) => {
    for (const other of entries) other.toggleAttribute('data-lit', other === entry);
    pointed = entry?.dataset.shadow ?? null;
    doorway.dataset.shadow = pointed ?? '';
    if (pointed) highlight(sceneOf(pointed, 1));
    go();
  };

  for (const entry of entries) {
    if (!entry.dataset.shadow) continue;
    // Resting on a title counts; crossing one on the way elsewhere does not, nor does one scrolling under a still mouse.
    let resting = 0;
    const leave = () => { clearTimeout(resting); resting = 0; };
    entry.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) resting ||= window.setTimeout(() => point(entry), 90);
    });
    entry.addEventListener('pointerleave', leave);
    frame.addEventListener('scroll', leave, { passive: true });
    entry.addEventListener('focusin', (event) => { if ((event.target as Element).matches(':focus-visible')) point(entry); });
  }
  // Where the page is scrolled to decides the sun, the same every time: on the way to or from the writing, no shadow stays.
  // It also decides which company is being read about, and on phones, where nothing hovers, which article.
  let read: HTMLElement | null = null;
  const reading = () => {
    if (narrow.matches) {
      const line = stopAt() + opening.offsetHeight * 0.047;
      const risen = (all: HTMLElement[]) => all.filter((one) => one.getBoundingClientRect().top < line).at(-1);
      // The experience opens on its first company, as it does on wide screens.
      return risen(jobs) ?? (risen(titles) === titles[1] ? jobs[0] : risen(entries)) ?? null;
    }
    const part = experience.getBoundingClientRect(), view = frame.getBoundingClientRect();
    if (part.top > view.top + view.height * 0.45) return null;
    // As the part goes by, so does the list, from its first line to its last: each gets a turn as long as it is tall.
    const tops = jobs.map((job) => job.getBoundingClientRect().top), end = jobs.at(-1)?.getBoundingClientRect().bottom ?? 0;
    const line = tops[0] + (end - tops[0]) * clamp((view.top - part.top) / Math.max(1, part.height - view.height));
    return jobs[tops.filter((top) => top <= line).length - 1] ?? null;
  };
  const look = () => {
    const next = reading();
    if (next !== read) { read = next; point(next); } else if (!next && pointed && sunAt() < 1) point(null);
  };
  for (const box of [frame, window]) box.addEventListener('scroll', () => { scrolled = true; go(); }, { passive: true });
  addEventListener('resize', () => { measure(); go(); });
  go();
  // Nothing waits for the light: until it is ready the picture in the page moves on its own.
  createLight(canvas).then((light) => { render = light; light?.lost.then(() => { render = null; canvas.remove(); }); go(); }, () => {});
  // The links to the parts of this page slide there. Arriving from another page they are simply where it opens, and the
  // address goes back to being home's, so that a refresh starts at the door.
  const show = (part: HTMLElement, behavior: ScrollBehavior) => (narrow.matches ? part.querySelector('h2')! : part).scrollIntoView({ behavior });
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('.reader-footer a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || document.body.hasAttribute('data-drafting')) return;
    const part = parts.find(({ id }) => link.hash === `#${id}`);
    event.preventDefault();
    if (part) show(part, 'smooth'); else boxOf(frame).scrollTo({ top: introAt(frame, opening), behavior: 'smooth' });
  });
  const asked = parts.find(({ id }) => location.hash === `#${id}`);
  if (asked) {
    show(asked, 'instant');
    void document.fonts.ready.then(() => { show(asked, 'instant'); history.replaceState(history.state, '', location.pathname + location.search); });
  }
  arrive(frame, opening, measure, () => { awake = true; go(); holdStops(frame, [opening, opening.nextElementSibling as HTMLElement, ...parts]); });
}
