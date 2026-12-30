// Which shadow is up, and how it gets there. Home moves this a frame at a time, and so does scripts/record.mjs.
import { ease } from './ease';
import { greeting, visit, type Greeting, type Visit } from './koala';
import type { Scene } from './light';
import { between, daylight, sceneOf } from './shadows';

// A frame `dt` long, in milliseconds, `spent` since the one before it. `pointed` is the shadow asked for, or null for the sun alone;
// `sun` how low that is, `near` how far the page has come from the first screen to the intro, and `ready` whether the koala may come.
type Frame = { dt: number; spent?: number; pointed: string | null; sun: number; near: number; ready: boolean };
export function createStage() {
  let scene = '', day = 1, shown = 1, moved = 1;
  let before: Scene = {}, behind: Scene = {};
  // What the koala does next, `clock` seconds in, where it can be seen: beside the intro by day, or as the company it stands for.
  let guest: Visit | null = null, host: Greeting | null = null, clock = 0;
  // Gives the scene to draw, whether it is on its way to another, and the seconds until the koala is due: none left while it is there.
  return ({ dt, spent = dt, pointed, sun, near, ready }: Frame) => {
    let moving = false;
    const step = (from: number, to: number, ms: number) => {
      if (from === to) return to;
      moving = true;
      return to > from ? Math.min(to, from + dt / ms) : Math.max(to, from - dt / ms);
    };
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
    const intro = ready && day === 1 && sun < 0.71 && near > 0.6, among = ready && scene === 'cua-ai', act = intro ? guest : among ? host : null;
    // Waiting takes as long as it takes; what it does is only ever a frame at a time, so that it never jumps.
    if (act) clock += clock < act.wait ? Math.min(spent / 1000, act.wait - clock) : dt / 1000;
    if (!act || clock >= act.wait + act.long) {
      clock = 0;
      guest = intro ? visit(!guest) : null;
      host = among ? greeting(!host) : null;
    }
    const next = guest ?? host, wait = next ? next.wait - clock : Infinity, into = Math.max(0, -wait);
    if (scene) behind = between(before, sceneOf(scene, shown, host?.pose(into)), ease(moved));
    const light: Scene = { ...daylight(sun, (edge) => guest?.pieces(into, edge, sun, near) ?? []), ...behind, day: ease(day) };
    return { light, moving, wait };
  };
}
