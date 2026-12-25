// What stands out of sight beside the doorway for each article, keyed by slug. Only its shadow is seen.
//
// Keep it grounded: things that could really be in a room (a window, a chair, a tree), in light a room
// could really have, with soft edges. The link to the article should land on second thought.
//
// `t` runs 0 → 1 as the light settles. `lamps` are { at: [dx, dy], light: [r, g, b], soft }.
// `open` is the opening the light comes through, if it is not simply open, and `boards` are what stands in it: [left, right, bottom, top] in metres where the shadow falls on the far wall: 0 is the
// middle, about ±1.6 is visible, the floor line is 0 and the lintel about 2.7. Below 0 falls on the floor.
import { EVERYTHING, type Scene } from './light';

type Rgb = [number, number, number];
const FAR = 30;
const ease = (t: number) => t * t * (3 - 2 * t);
const from = (a: number, b: number, t: number) => a + (b - a) * ease(t);
const DAY: Rgb = [1, 0.93, 0.82], WARM: Rgb = [1, 0.8, 0.56], LATE: Rgb = [1, 0.66, 0.38], COOL: Rgb = [0.72, 0.88, 1], ROSE: Rgb = [1, 0.72, 0.66];
const lit = (light: Rgb, k = 1) => light.map((v) => v * k);
const lamp = (light: number[], at = [0, 0], soft = 0.02) => ({ at, light, soft });

function tree(t: number) {
  const cell = 0.062, filled = new Map<number, number[][]>();
  const limb = (x: number, y: number, angle: number, length: number, width: number, depth: number) => {
    const x1 = x + Math.sin(angle) * length, y1 = y + Math.cos(angle) * length, steps = Math.ceil(length / cell);
    for (let i = 0; i <= steps; i++) {
      const at = i / steps, half = (width * (1 - at * 0.35)) / 2, row = Math.round((y + (y1 - y) * at) / cell), centre = x + (x1 - x) * at;
      const runs = filled.get(row) ?? filled.set(row, []).get(row)!;
      runs.push([centre - half, centre + half]);
    }
    // Every branch forks in two: a search tree, if you happen to be looking for one.
    if (depth) for (const side of [-1, 1]) limb(x1, y1, angle * 0.55 + side * (0.5 + (depth % 2) * 0.12) + 0.05, length * (depth === 4 ? 0.42 : 0.74), width * 0.66, depth - 1);
  };
  limb(from(-0.75, -0.2, t), -1.2, 0.04, 1.95, 0.17, 4);
  return [...filled].flatMap(([row, runs]) => {
    const merged: number[][] = [];
    for (const run of runs.sort((a, b) => a[0] - b[0])) {
      const previous = merged.at(-1);
      if (previous && run[0] <= previous[1]) previous[1] = Math.max(previous[1], run[1]); else merged.push([...run]);
    }
    // Nothing past the edges of the door can be seen, so leave it out.
    return row * cell > 2.9 ? [] : merged.filter(([l, r]) => r > -1.8 && l < 1.8).map(([l, r]) => [l, r, row * cell, (row + 1) * cell]);
  });
}

const shadows: Record<string, (t: number) => Scene> = {
  // Two weak lights, bright only where they fall on the same place.
  'astra-is-a-superhuman-model-in-the-hands-of-neon': (t) => ({
    lamps: [lamp(lit(ROSE, 0.62), [from(-0.17, -0.055, t), 0.012], 0.016), lamp(lit(COOL, 0.62), [from(0.17, 0.055, t), -0.012], 0.016)],
    open: [-0.72, 0.72, -0.9, 2.05],
  }),
  // A shutter: every slat opens at the same moment.
  'batching-parallelism-computer-use': (t) => ({
    lamps: [lamp(lit(WARM, 1.15), [0, 0], 0.014)],
    boards: Array.from({ length: 15 }, (_, i) => { const y = -1.6 + i * 0.34; return [-FAR, FAR, y, y + from(0.33, 0.17, t)]; }),
  }),
  // A desk, a chair, a cool light. Nobody is sitting there.
  'what-exactly-is-computer-use': (t) => {
    const x = from(-0.5, 0, t);
    return {
      lamps: [lamp(lit(COOL, 0.95), [0, 0], 0.017)],
      boards: [[x + 0.05, FAR, 0.86, 0.95], [x + 0.2, x + 0.27, -FAR, 0.9], [x + 0.62, x + 0.68, 0.95, 1.12], [x + 0.32, x + 1.02, 1.1, 1.62],
        [x - 0.95, x - 0.87, -FAR, 1.0], [x - 0.42, x - 0.35, -FAR, 0.58], [x - 0.95, x - 0.35, 0.52, 0.61], [x - 0.97, x - 0.86, 1.0, 1.44]],
    };
  },
  // One plain window.
  'the-future-is-html': (t) => {
    const x = from(-0.7, 0, t);
    return { lamps: [lamp(lit(DAY, 1.1), [0, 0], 0.016)], open: [x - 0.85, x + 0.85, 0.45, 2.3], boards: [[x - 0.045, x + 0.045, 0.45, 2.3], [x - 0.85, x + 0.85, 1.42, 1.5]] };
  },
  // An opening with another opening wrapped around it.
  'python-decorators': (t) => {
    const g = from(0.02, 0.3, t), [l, r, b, h] = [-0.48, 0.48, 0.62, 1.95], w = 0.2;
    return {
      lamps: [lamp(lit(WARM, 1.1), [0, 0], 0.015)],
      open: [l - w - g, r + w + g, b - w - g, h + w + g],
      boards: [[l - w, l, b - w, h + w], [r, r + w, b - w, h + w], [l, r, h, h + w], [l, r, b - w, b]],
    };
  },
  // A plinth with nothing on it.
  'not-all-hackathons': (t) => {
    const x = from(0.55, 0.12, t);
    return { lamps: [lamp(lit(LATE, 1.1), [0, 0], 0.019)], boards: [[x - 0.34, x + 0.34, -FAR, 1.02], [x - 0.41, x + 0.41, 1.02, 1.12]] };
  },
  // A bare tree outside.
  eytzinger: (t) => ({ lamps: [lamp(lit(DAY, 1.05), [0, 0], 0.02)], boards: tree(t) }),
};

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
// The sun behind the wall crosses the roof light and goes down: cool and steep on the first screen, plain daylight by
// the intro, and at the writing low and red, its light sliding off the wall the other way.
const SKY: Rgb[] = [[0.8, 0.93, 1.08], [1, 0.8, 0.52], [0.6, 0.2, 0.065]];
export const daylight = (t: number): Scene => ({ sun: [0.42 - 1.12 * t, 1, -0.17], tint: t < 0.55 ? mix(SKY[0], SKY[1], t / 0.55) : mix(SKY[1], SKY[2], (t - 0.55) / 0.45) });
export const sceneOf = (name: string, t: number) => (shadows[name] ?? daylight)(t);
// The colour of a scene's light, as bright as a screen can show it: what the page highlights with. Of two lamps, the first.
export function rayOf({ lamps = [], tint = [1, 1, 1], day = lamps.length ? 0 : 1 }: Scene) {
  const light = mix(lamps[0]?.light ?? tint, tint, day), most = Math.max(...light);
  return `rgb(${light.map((v) => Math.round(255 * (v / most) ** (1 / 2.2))).join(' ')})`;
}

// On the way from one arrangement to another the opening widens or narrows and the pieces slide into place.
// Where there are more of one than the other they split or join; with nothing to become, they thin away.
const inOrder = (boards: number[][] = []) => boards
  .map(([l, r, b, t]) => [Math.max(l, -3), Math.min(r, 3), Math.max(b, -1.9), Math.min(t, 3.8)])
  .sort((a, b) => a[2] + a[3] - b[2] - b[3] || a[0] - b[0]);
const thin = (boards: number[][]) => boards.map(([l, r, b, t]) => (r - l < t - b ? [(l + r) / 2, (l + r) / 2, b, t] : [l, r, (b + t) / 2, (b + t) / 2]));
const pair = ({ lamps = [] }: Scene) => (lamps.length === 1 ? [0, 1].map(() => ({ ...lamps[0], light: lit(lamps[0].light as Rgb, 0.5) })) : lamps);
export function between(a: Scene, b: Scene, t: number): Scene {
  if (t >= 1) return b;
  let [from, to] = [inOrder(a.boards), inOrder(b.boards)];
  if (!from.length) from = thin(to);
  if (!to.length) to = thin(from);
  const [old, next] = [pair(a), pair(b)], count = Math.max(from.length, to.length);
  return {
    lamps: next.map((lamp, i) => ({ at: mix(old[i].at, lamp.at, t), light: mix(old[i].light, lamp.light, t), soft: mix([old[i].soft], [lamp.soft], t)[0] })),
    open: mix(a.open ?? EVERYTHING, b.open ?? EVERYTHING, t),
    boards: Array.from({ length: count }, (_, i) => mix(from[Math.floor((i * from.length) / count)], to[Math.floor((i * to.length) / count)], t)),
  };
}
export default shadows;
