// What stands out of sight beside the doorway for each article, keyed by slug (companies.ts has one for each company).
// Only its shadow is seen.
//
// Keep it grounded: things that could really be in a room (a window, a chair, a tree), in light a room
// could really have, with soft edges. The link to the article should land on second thought.
//
// `t` runs 0 → 1 as the light settles, and then all is still: only the koala (koala.ts) moves by itself. `lamps` are
// { at: [dx, dy], light: [r, g, b], soft }, `open` is the opening the light comes through, if it is not simply open, and `pieces`
// (see pieces.ts) are what stands in it.
import companies from './companies';
import { from } from './ease';
import type { Pose } from './koala';
import { EVERYTHING, type Scene } from './light';
import { COOL, DAY, LATE, lamp, lit, ROSE, WARM } from './lamps';
import { bar, board, disc, line, moved, rod, type Piece, type Point } from './pieces';
import { LAMPS, village } from './village';

const FAR = 30;

// A bonsai. One pad of leaves on top, then two, then four: a tree laid out level by level, if you happen to be looking for one.
function bonsai(t: number): Piece[] {
  const grown = from(0.45, 1, t);
  const limb = (points: Point[], width: number, end: number) => line(points.map(([x, y]) => [x * grown, y]), width, end);
  const pads = ([[0.06, 2.06, 0.62], [-0.56, 1.72, 0.66], [0.64, 1.64, 0.62], [-1.06, 1.2, 0.54], [-0.42, 1.3, 0.44], [0.46, 1.2, 0.46], [1.1, 1.1, 0.5]] as const).flatMap(([x, y, wide]) => {
    const cx = x * grown, w = wide * grown, puff = (dx: number, dy: number, r: number) => disc(cx + dx * w, y + dy * w, r * w);
    return [rod(cx - w * 0.36, y, cx + w * 0.36, y - 0.01, w * 0.3), puff(-0.26, 0.09, 0.17), puff(0.02, 0.15, 0.22), puff(0.27, 0.08, 0.16)];
  });
  return moved([
    ...limb([[0.2, -0.5], [0.14, 0.12], [-0.02, 0.5], [-0.17, 0.78], [-0.08, 1.06], [0.13, 1.36], [0.06, 1.7], [0.06, 2.0]], 0.34, 0.04),
    ...limb([[-0.09, 1.04], [-0.42, 1.24]], 0.09, 0.05), ...limb([[-0.42, 1.24], [-0.72, 1.06], [-1.06, 1.16]], 0.055, 0.03), ...limb([[0.1, 1.32], [-0.24, 1.5], [-0.56, 1.68]], 0.08, 0.04),
    ...limb([[0.0, 1.18], [0.46, 1.14]], 0.08, 0.045), ...limb([[0.46, 1.14], [0.8, 0.98], [1.1, 1.06]], 0.05, 0.03), ...limb([[0.11, 1.44], [0.36, 1.48], [0.64, 1.6]], 0.075, 0.04),
    ...pads,
  ], from(-0.8, -0.04, t), -0.42, 0, 1.36);
}

// A wheel of a clock: a rim with its teeth, and spokes. The first tooth points along `turn`.
const wheel = (x: number, y: number, radius: number, teeth: number, turn: number, spokes: number): Piece[] => {
  const at = (angle: number, r: number): Point => [x + r * Math.cos(turn + angle), y + r * Math.sin(turn + angle)], full = 2 * Math.PI, rim = radius - 0.06;
  return [
    ...Array.from({ length: teeth }, (_, i) => rod(...at((i / teeth) * full, rim), ...at(((i + 1) / teeth) * full, rim), 0.12)),
    ...Array.from({ length: teeth }, (_, i) => bar(...at((i / teeth) * full, radius - 0.03), ...at((i / teeth) * full, radius + 0.08), 0.13, 0.055)),
    ...Array.from({ length: spokes }, (_, i) => rod(...at((i / spokes + 0.03) * full, 0), ...at((i / spokes + 0.03) * full, rim), 0.08 + radius * 0.08, 0.07)),
    disc(x, y, 0.07 + radius * 0.09),
  ];
};
// Another that it drives, `teeth` big, in the direction `way`: its teeth fall into the gaps of the first.
const driven = ([x, y, radius, count, turn]: number[], teeth: number, way: number, spokes: number) => {
  const size = (radius * teeth) / count, apart = radius + size + 0.045, pitch = (2 * Math.PI) / count, into = (((way - turn) % pitch) / pitch + 1) % 1;
  return wheel(x + apart * Math.cos(way), y + apart * Math.sin(way), size, teeth, way + Math.PI + (into + 0.5) * ((2 * Math.PI) / teeth), spokes);
};

const shadows: Record<string, (t: number, pose?: Pose) => Scene> = {
  ...companies,
  // Two weak lights, bright only where they fall on the same place.
  'astra-is-a-superhuman-model-in-the-hands-of-neon': (t) => {
    const apart = from(0.17, 0.055, t);
    return { lamps: [lamp(lit(ROSE, 0.62), [-apart, 0.012], 0.016), lamp(lit(COOL, 0.62), [apart, -0.012], 0.016)], open: [-0.72, 0.72, -0.9, 2.05, 0] };
  },
  // A shutter: every slat opens at the same moment.
  'batching-parallelism-computer-use': (t) => ({
    lamps: [lamp(lit(WARM, 1.15), [0, 0], 0.014)],
    pieces: Array.from({ length: 15 }, (_, i) => { const y = -1.6 + i * 0.34; return board([-FAR, FAR, y, y + from(0.33, 0.17, t)]); }),
  }),
  // A desk, a chair, a cool light. Nobody is sitting there.
  'what-exactly-is-computer-use': (t) => {
    const x = from(-0.5, 0, t), back = x - 0.96;
    return {
      lamps: [lamp(lit(COOL, 0.95), [0, 0], 0.017)],
      pieces: [[x + 0.05, FAR, 0.86, 0.95], [x + 0.2, x + 0.27, -FAR, 0.9], [x + 0.62, x + 0.68, 0.95, 1.12], [x + 0.32, x + 1.02, 1.1, 1.62],
        [back + 0.01, back + 0.09, -FAR, 1.0], [x - 0.42, x - 0.35, -FAR, 0.58], [back + 0.01, x - 0.35, 0.52, 0.61], [back - 0.01, back + 0.1, 1.0, 1.44]].map(board),
    };
  },
  // The works of a clock, with its back off.
  'the-internals-of-computer-use': (t) => {
    const main = [-0.72, 0.98, 1.3, 36, from(-0.5, 0.1, t)];
    return { lamps: [lamp(lit(COOL, 1.05), [0, 0], 0.008)], pieces: [...wheel(main[0], main[1], main[2], main[3], main[4], 5), ...driven(main, 14, 0.74, 4), ...driven(main, 20, -0.27, 5)] };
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
  // A plinth with nothing on it.
  'not-all-hackathons': (t) => {
    const x = from(0.55, 0.12, t);
    return { lamps: [lamp(lit(LATE, 1.1), [0, 0], 0.019)], pieces: [[x - 0.34, x + 0.34, -FAR, 1.02], [x - 0.41, x + 0.41, 1.02, 1.12]].map(board) };
  },
  // A few houses in two weak lights, and somebody who is hardly there without them. The lamps are too weak to light the passage.
  'it-takes-a-village': (t) => ({
    lamps: [lamp(lit([1, 0.6, 0.5], 0.75), [-LAMPS, 0], 0.009), lamp(lit([0.56, 0.86, 1], 0.75), [LAMPS, 0], 0.009)],
    pieces: village(from(0.8, 0, t)), beyond: 1,
  }),
  eytzinger: (t) => ({ lamps: [lamp(lit(DAY, 1.05), [0, 0], 0.01)], pieces: bonsai(t) }),
};

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

// The sun behind the wall crosses the roof light and goes down: cool and steep until the intro is past, with the shadow's
// edge still on the wall, then fading, still cool, until the sunset takes over, low and red, its light sliding off the wall the
// other way. There is no warm daylight in between: it turns where it is dimmest.
const PATH = [[0, 0.42], [0.62, 0.285], [0.8, -0.3], [1, -0.7]];
const SKY = [[0, 0.8, 0.93, 1.08], [0.3, 0.6, 0.71, 0.85], [0.62, 0.5, 0.6, 0.73], [0.77, 0.13, 0.16, 0.21], [0.83, 0.19, 0.08, 0.042], [1, 0.6, 0.2, 0.065]];
const along = (stops: number[][], t: number) => {
  const next = Math.max(1, stops.findIndex(([at]) => at >= t)), [a, b] = [stops[next - 1], stops[next]];
  return mix(a, b, (t - a[0]) / (b[0] - a[0])).slice(1);
};
// `visitor` is who stands in it, given how far along the wall the shadow ends at a height.
export function daylight(t: number, visitor?: (edge: (y: number) => number) => Piece[]): Scene {
  const [sun] = along(PATH, t);
  return { sun: [sun, 1, -0.17], tint: along(SKY, t), shade: visitor?.((y) => Math.min(2.3, 4 - sun * (12 - y))) };
}
export const sceneOf = (name: string, t: number, pose?: Pose): Scene => (name in shadows ? shadows[name](t, pose) : daylight(t));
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
    beyond: mix([a.beyond ?? 0], [b.beyond ?? 0], t)[0],
    pieces: was.flatMap((_, kind) => {
      const from = was[kind].length ? was[kind] : thin(will[kind]), to = will[kind].length ? will[kind] : thin(was[kind]), count = Math.max(from.length, to.length);
      const [old, next] = [shared(from, count), shared(to, count)];
      // Widths change by proportion, or something broad on its way to something long would cover everything.
      return old.map((piece, i) => mix(piece, next[i], t).map((v, k) => (k === 4 || k === 5 ? Math.max(piece[k], 0.004) ** (1 - t) * Math.max(next[i][k], 0.004) ** t : v)) as Piece);
    }),
  };
}
export default shadows;
