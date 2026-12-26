// What stands out of sight beside the doorway for each article, keyed by slug (companies.ts has one for each company).
// Only its shadow is seen.
//
// Keep it grounded: things that could really be in a room (a window, a chair, a tree), in light a room
// could really have, with soft edges. The link to the article should land on second thought.
//
// `t` runs 0 → 1 as the light settles. `now` is a clock in seconds, for what never quite stands still: keep it slow, and
// arrange that 0 is a good picture, for that is the still. `lamps` are { at: [dx, dy], light: [r, g, b], soft }, `open` is
// the opening the light comes through, if it is not simply open, and `pieces` (see pieces.ts) are what stands in it.
import companies, { koala } from './companies';
import { EVERYTHING, type Scene } from './light';
import { COOL, DAY, LATE, lamp, lit, ROSE, WARM } from './lamps';
import { board, faint, moved, rod, type Piece } from './pieces';

const FAR = 30;
const ease = (t: number) => t * t * (3 - 2 * t);
const from = (a: number, b: number, t: number) => a + (b - a) * ease(t);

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

const shadows: Record<string, (t: number, now: number) => Scene> = {
  ...companies,
  // Two weak lights, bright only where they fall on the same place.
  'astra-is-a-superhuman-model-in-the-hands-of-neon': (t, now) => {
    const apart = from(0.17, 0.055, t) + 0.022 * Math.sin(now * 0.45);
    return { lamps: [lamp(lit(ROSE, 0.62), [-apart, 0.012], 0.016), lamp(lit(COOL, 0.62), [apart, -0.012], 0.016)], open: [-0.72, 0.72, -0.9, 2.05, 0] };
  },
  // A shutter: every slat opens at the same moment.
  'batching-parallelism-computer-use': (t, now) => ({
    lamps: [lamp(lit(WARM, 1.15), [0, 0], 0.014)],
    pieces: Array.from({ length: 15 }, (_, i) => { const y = -1.6 + i * 0.34; return board([-FAR, FAR, y, y + from(0.33, 0.17 + 0.05 * Math.sin(now * 0.5), t)]); }),
  }),
  // A desk, a chair, a cool light. Nobody is sitting there, though the chair still turns a little.
  'what-exactly-is-computer-use': (t, now) => {
    const x = from(-0.5, 0, t), back = x - 0.96 + 0.1 * (1 - Math.cos(now * 0.4));
    return {
      lamps: [lamp(lit(COOL, 0.95), [0, 0], 0.017)],
      pieces: [[x + 0.05, FAR, 0.86, 0.95], [x + 0.2, x + 0.27, -FAR, 0.9], [x + 0.62, x + 0.68, 0.95, 1.12], [x + 0.32, x + 1.02, 1.1, 1.62],
        [back + 0.01, back + 0.09, -FAR, 1.0], [x - 0.42, x - 0.35, -FAR, 0.58], [back + 0.01, x - 0.35, 0.52, 0.61], [back - 0.01, back + 0.1, 1.0, 1.44]].map(board),
    };
  },
  // One plain window.
  'the-future-is-html': (t) => {
    const x = from(-0.7, 0, t);
    return { lamps: [lamp(lit(DAY, 1.1), [0, 0], 0.016)], open: [x - 0.85, x + 0.85, 0.45, 2.3, 0], pieces: [[x - 0.045, x + 0.045, 0.45, 2.3], [x - 0.85, x + 0.85, 1.42, 1.5]].map(board) };
  },
  // An opening with another opening wrapped around it.
  'python-decorators': (t) => {
    const g = from(0.02, 0.3, t), [l, r, b, h] = [-0.48, 0.48, 0.62, 1.95], w = 0.2;
    return {
      lamps: [lamp(lit(WARM, 1.1), [0, 0], 0.015)],
      open: [l - w - g, r + w + g, b - w - g, h + w + g, 0],
      pieces: [[l - w, l, b - w, h + w], [r, r + w, b - w, h + w], [l, r, h, h + w], [l, r, b - w, b]].map(board),
    };
  },
  // A plinth with nothing on it, and a light still looking for what was.
  'not-all-hackathons': (t, now) => {
    const x = from(0.55, 0.12, t);
    return { lamps: [lamp(lit(LATE, 1.1), [0.05 * Math.sin(now * 0.35), 0], 0.019)], pieces: [[x - 0.34, x + 0.34, -FAR, 1.02], [x - 0.41, x + 0.41, 1.02, 1.12]].map(board) };
  },
  // A bare tree outside.
  eytzinger: (t) => ({ lamps: [lamp(lit(DAY, 1.05), [0, 0], 0.02)], pieces: tree(t).map(board) }),
};

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

// How far along the wall the sun's light ends at a height: on the right by day, on the left by evening.
const edge = (sun: number, y: number, evening: boolean) => (evening ? Math.max(-2.3, -7.35 - sun * (12 - y)) : Math.min(2.3, 4 - sun * (12 - y)));
// Once in a while a koala leans out of the shadow into the light, has a look around and goes back in.
function visitor(sun: number, evening: boolean, now: number): Piece[] {
  const at = now % 19, step = (start: number, long: number) => ease(Math.max(0, Math.min(1, (at - start) / long))), come = step(4.8, 1.5) - step(9.4, 1);
  if (!come) return [];
  const side = evening ? 1 : -1, y = [1.5, 1.95, 1.2][Math.floor(now / 19) % 3], x = edge(sun, y, evening) + side * from(-1.1, 0.42, come);
  const look = 0.13 * Math.sin((at - 6.3) * 1.6) * come, ear = 0.05 * (step(7.4, 0.12) - step(7.55, 0.2) + step(7.9, 0.12) - step(8.05, 0.2));
  return faint(moved([...moved(koala(ear), 0, 0, look), rod(0, -0.45, 0.05, -1.6, 0.6, 0.9)], x, y - 0.25 * (1 - come), -side * 0.5 * come, 1.05), 0.95, 0.03);
}
// The sun behind the wall crosses the roof light and goes down: cool and steep until the intro is past, with the shadow's
// edge still on the wall, then gold, and at the writing low and red, its light sliding off the wall the other way.
// The edge never rests: it wanders a little, back and forth.
const PATH = [[0, 0.42], [0.62, 0.285], [1, -0.7]], SKY = [[0, 0.8, 0.93, 1.08], [0.3, 0.6, 0.71, 0.85], [0.62, 0.5, 0.6, 0.73], [0.8, 0.85, 0.62, 0.38], [1, 0.6, 0.2, 0.065]];
const along = (stops: number[][], t: number) => {
  const next = Math.max(1, stops.findIndex(([at]) => at >= t)), [a, b] = [stops[next - 1], stops[next]];
  return mix(a, b, (t - a[0]) / (b[0] - a[0])).slice(1);
};
export function daylight(t: number, now = 0): Scene {
  const sun = along(PATH, t)[0] + 0.017 * Math.sin(now * 0.4) + 0.006 * Math.sin(now * 0.93);
  return { sun: [sun, 1, -0.17], tint: along(SKY, t), shade: visitor(sun, t > 0.8, now) };
}
// Lamps hang, so they swing a little, and every shadow with them.
export const sceneOf = (name: string, t: number, now = 0): Scene => {
  const scene = (shadows[name] ?? daylight)(t, now);
  return { ...scene, lamps: scene.lamps?.map((lamp, i) => ({ ...lamp, at: [lamp.at[0] + 0.013 * Math.sin(now * 0.4 + i * 0.3), lamp.at[1] + 0.004 * Math.sin(now * 0.57 + i)] })) };
};
// The colour of a scene's light, as bright as a screen can show it: what the page highlights with. Of two lamps, the first.
export function rayOf({ lamps = [], tint = [1, 1, 1], day = lamps.length ? 0 : 1 }: Scene) {
  const light = mix(lamps[0]?.light ?? tint, tint, day), most = Math.max(...light);
  return `rgb(${light.map((v) => Math.round(255 * (v / most) ** (1 / 2.2))).join(' ')})`;
}

// On the way from one arrangement to another the opening widens or narrows and the pieces slide into place.
// Where there are more of one than the other they are cut in lengths, or joined; with nothing to become, they thin away.
const inOrder = (pieces: Piece[] = []) => [true, false].map((solid) => pieces.filter((piece) => piece[7] > 0 === solid)
  .map(([ax, ay, bx, by, from, to, ...rest]): Piece => (ax > bx ? [bx, by, ax, ay, to, from, ...rest] : [ax, ay, bx, by, from, to, ...rest]))
  .sort((a, b) => a[1] + a[3] - b[1] - b[3] || a[0] - b[0]));
const thin = (pieces: Piece[]) => pieces.map(([ax, ay, bx, by, , , round, , blur]): Piece => [ax, ay, bx, by, 0, 0, round, 0, blur]);
const shared = (pieces: Piece[], count: number) => Array.from({ length: count }, (_, i): Piece => {
  const which = Math.floor((i * pieces.length) / count), first = Math.ceil((which * count) / pieces.length), cuts = Math.ceil(((which + 1) * count) / pieces.length) - first;
  const [ax, ay, bx, by, from, to, ...rest] = pieces[which], [a, b] = [0, 1].map((end) => mix([ax, ay, from], [bx, by, to], (i - first + end) / cuts));
  return [a[0], a[1], b[0], b[1], a[2], b[2], ...rest];
});
const pair = ({ lamps = [] }: Scene) => (lamps.length === 1 ? [0, 1].map(() => ({ ...lamps[0], light: lit(lamps[0].light, 0.5) })) : lamps);
export function between(a: Scene, b: Scene, t: number): Scene {
  if (t >= 1) return b;
  const [lit, next] = [pair(a), pair(b)], [was, will] = [inOrder(a.pieces), inOrder(b.pieces)];
  return {
    lamps: next.map((lamp, i) => ({ at: mix(lit[i].at, lamp.at, t), light: mix(lit[i].light, lamp.light, t), soft: mix([lit[i].soft], [lamp.soft], t)[0] })),
    open: mix(a.open ?? EVERYTHING, b.open ?? EVERYTHING, t),
    pieces: was.flatMap((_, kind) => {
      const from = was[kind].length ? was[kind] : thin(will[kind]), to = will[kind].length ? will[kind] : thin(was[kind]), count = Math.max(from.length, to.length);
      const [old, next] = [shared(from, count), shared(to, count)];
      // Widths change by proportion, or something broad on its way to something long would cover everything.
      return old.map((piece, i) => mix(piece, next[i], t).map((v, k) => (k === 4 || k === 5 ? Math.max(piece[k], 0.004) ** (1 - t) * Math.max(next[i][k], 0.004) ** t : v)) as Piece);
    }),
  };
}
export default shadows;
