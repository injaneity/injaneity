// A sculpture for each company on the home page, keyed by its name. Each takes something from the company's own mark and
// makes it a thing that could stand or hang in the room; none is the logo. The rules of shadows.ts hold here too.
import { chance, clamp, ease, flow, from, wander } from './life';
import { COOL, DAY, GREEN, LATE, lamp, lit, ROSE, SEA, WARM } from './lamps';
import type { Scene } from './light';
import { bar, disc, hole, leaf, line, moved, rod, type Piece, type Point } from './pieces';

const { sin, cos, PI } = Math;

// A small koala standing up, nearly all head and ears, its feet at 0. `tilt` leans its head, `ear` lifts one ear, `arm` goes from
// 0, hanging, to 1, held out, and `step` is how far it has walked.
export const koala = ({ tilt = 0, ear = 0, arm = 0, step = 0 } = {}): Piece[] => {
  const sides = [-1, 1].flatMap((side) => {
    const lift = 0.07 * Math.max(0, side * sin(step * PI)), up = side < 0 ? arm : 0, out = 0.42 + 1.15 * up, long = 0.34 + 0.1 * up;
    return [
      rod(side * 0.135, 0.13 + lift, side * 0.135, 0.4, 0.25, 0.27),
      rod(side * 0.17, 0.68, side * (0.17 + long * sin(out)), 0.68 - long * cos(out), 0.2, 0.21),
    ];
  });
  const ears = [-1, 1].flatMap((side) => moved([
    rod(side * 0.1, -0.03, side * 0.07, 0.1, 0.62, 0.64), rod(side * 0.24, 0.2, side * 0.45, 0.13, 0.22, 0.05), rod(side * 0.22, 0.02, side * 0.42, -0.1, 0.22, 0.05),
  ], side * 0.52, 0.2, side < 0 ? -ear : 0));
  return [...sides, rod(0, 0.42, 0, 0.7, 0.52, 0.44), ...moved([rod(-0.03, 0.02, 0.03, 0.02, 0.99), ...ears], 0, 1.16, tilt)];
};
// An ear that lifts at odd moments.
export const twitch = (now: number, kind: number) => { const i = Math.floor(now / 1.7); return chance(i, kind) < 0.4 ? 0.16 * sin((now / 1.7 - i) * PI) ** 8 : 0; };

const companies: Record<string, (t: number, now: number) => Scene> = {
  // A small koala, waiting. It shifts from foot to foot, and sometimes it waves.
  'cua-ai': (t, now) => {
    const i = Math.floor(now / 7), at = now % 7, hand = chance(i, 21) < 0.75 ? ease(clamp(at - 1)) - ease(clamp((at - 3.6) * 1.4)) : 0;
    return {
      lamps: [lamp(lit(LATE, 1.12), [0, 0], 0.007)],
      pieces: moved(koala({ tilt: -0.09 + 0.13 * wander(now * 0.3, 22), ear: twitch(now, 23), arm: hand * (1 + 0.28 * sin((at - 1) * 8)) }),
        from(0.9, 0.04, t) + 0.05 * wander(now * 0.24, 24), 0.06, 0.035 * wander(now * 0.4, 25), 1.22),
    };
  },
  // Four slabs leaning in around an empty square, on one leg. Each keeps its own balance.
  jpmorganchase: (t, now) => {
    const apart = from(0.6, 0.09, t);
    const slabs = [0, 1, 2, 3].flatMap((k) => moved(moved([bar(-0.42, 0, 0.3, 0, 0.44), bar(0.52, 0, 0.3, -0.22, Math.SQRT2 * 0.44, 0)], 0.04, 0.58 + apart, 0.1 * wander(now * 0.27, 30 + k) + [0.05, -0.09, 0.03, -0.04][k]), 0, 0, k * PI / 2));
    return {
      lamps: [lamp(lit(COOL, 1.05), [0, 0], 0.009)],
      pieces: [...moved(slabs, 0, 1.5, from(-1.1, -0.3, t) + 0.24 * wander(now * 0.17, 34), 1.02), bar(0.14, -2, 0.1, 0.62, 0.06)],
    };
  },
  // A blossom bent from three loops of rod, on its stem.
  openai: (t, now) => {
    const [long, wide, count] = [0.5, 0.33, 8], lean = 0.08 * wander(now * 0.3, 40);
    const loop = Array.from({ length: count * 2 + 1 }, (_, i): Point => {
      const k = i % (count * 2), end = k < count ? 1 : -1, a = ((k % count) / (count - 1) - 0.5) * PI;
      return [end * (long + wide * cos(a)), end * wide * sin(a)];
    });
    const stem: Point[] = [[0.24, -1.6], [0.2, -0.4], [0.14, 0.3], [0.05 + lean, 0.98]];
    return {
      lamps: [lamp(lit(DAY, 1.1), [0, 0], 0.007)],
      pieces: [
        ...moved([0, 1, 2].flatMap((k) => moved(line(loop, 0.105), 0, 0, k * PI / 3)), lean, 1.66, from(-1.4, 0, t) + PI / 6 + 0.07 * flow(now), 0.94),
        ...line(stem, 0.08, 0.06), ...leaf(0.17, 0.12, 0.6 + lean, 0.72, 0.24), ...leaf(0.14, 0.34, 2.6 - lean, 0.6, 0.2),
      ],
    };
  },
  // The sea through a porthole.
  'sea-group': (t, now) => {
    const time = flow(now);
    const swell = (y: number, high: number, speed: number, phase: number, deep: number) => Array.from({ length: 18 }, (_, i) => {
      const tall = high * (1 + 0.6 * wander(now * 0.2, 50 + phase)), at = (k: number) => y + tall * sin(k * 0.34 + phase + time * speed), wide = (k: number) => deep * (0.62 + 0.38 * sin(k * 0.21 + phase * 2 - time * speed * 0.6));
      return bar(-1.35 + i * 0.15, at(i), -1.35 + (i + 1) * 0.15, at(i + 1), wide(i), wide(i + 1));
    });
    const r = from(0.5, 1.1, t);
    return {
      lamps: [lamp(lit(SEA, 1.05), [0, 0], 0.009)],
      open: [-r, r, 1.4 - r, 1.4 + r, r],
      pieces: [...swell(1.72, 0.1, 0.5, 0.4, 0.13), ...swell(1.3, 0.12, -0.38, 2, 0.2), ...swell(0.82, 0.09, 0.62, 4, 0.34)],
    };
  },
  // A sail set corner to corner across a window: two sides and what joins them.
  'hypotenuse-ai': (t, now) => {
    const s = 0.84, slack = 0.06 * (1 + wander(now * 0.4, 60)), shift = from(0.8, 0, t);
    return {
      lamps: [lamp(lit(WARM, 1.12), [0, 0], 0.009)],
      open: [-1.05, 1.05, 0.35, 2.45, 0.09],
      pieces: moved([bar(0, 0, s, -s, Math.SQRT2 * 2 * s, 0)], shift * 0.7 + slack * 0.6, 1.4 - shift * 0.7 - slack * 0.6, 0.06 * wander(now * 0.3, 61)),
    };
  },
  // A trellis, some of its squares still closed, one of them flagged, and a vine that has got past them all.
  vinesweeper: (t, now) => {
    const cell = 0.62, grid = [-2, -1, 0, 1, 2].flatMap((k) => [bar((k + 0.5) * cell, -3.4, (k + 0.5) * cell, 2.6, 0.032), bar(-1.9, k * cell, 1.9, k * cell, 0.032)]);
    const closed = [[1, 0], [1, -1], [-2, 1]].map(([x, y]) => bar((x + 0.5) * cell + 0.05, (y + 0.5) * cell, (x + 1.5) * cell - 0.05, (y + 0.5) * cell, cell - 0.1));
    const flag = [bar(-0.93 - cell * 0.3, -0.9, -0.93 - cell * 0.3, -0.42, 0.04), bar(-0.93 - cell * 0.3, -0.52, -0.82, -0.52, 0.22, 0), bar(-1.24, -0.92, -0.98, -0.92, 0.05)];
    const reach = from(0.2, 1, t), stem = Array.from({ length: 19 }, (_, i): Point => [-0.35 + i * 0.045 * reach + 0.3 * sin(i * 0.62), -1.7 + i * 0.17 * reach]);
    const leaves = stem.slice(1).flatMap(([x, y], i) => leaf(x, y, (i % 2 ? 0.3 : 2.85) + 0.45 * sin(i * 2.1) + 0.2 * wander(now * 0.5 - i * 0.2, 70), (0.42 + 0.07 * sin(i * 3)) * reach, (0.27 + 0.03 * sin(i * 5)) * reach));
    return { lamps: [lamp(lit(GREEN, 1.05), [0, 0], 0.006)], pieces: moved([...grid, ...closed, ...flag, ...line(stem, 0.055, 0.02), ...leaves], 0, 1.4) };
  },
  // A mobile of discs in two lights, one with the square hole of an old coin.
  'global-partners-consulting': (t, now) => {
    const open = from(0.3, 1, t), turn = (speed: number, phase: number) => cos(phase + 1.1 * wander(now * speed, 80 + phase)) * open, pieces: Piece[] = [];
    const hang = (x: number, y: number, drop: number) => { pieces.push(bar(x, y, x, y - drop, 0.026)); return y - drop; };
    const arm = (x: number, y: number, left: number, right: number, tilt: number, spin: number) => {
      const [l, r] = [x - left * spin, x + right * spin];
      pieces.push(rod(l, y - tilt, r, y + tilt, 0.036));
      return [[l, y - tilt], [r, y + tilt]];
    };
    const [a, b] = arm(0.05, hang(0.05, 4, 1.62), 0.68, 0.62, 0.08, turn(0.21, 0.2));
    const [c, d] = arm(a[0], hang(a[0], a[1], 0.3), 0.42, 0.45, -0.06, turn(0.34, -0.3)), [e, f] = arm(b[0], hang(b[0], b[1], 0.78), 0.36, 0.44, 0.07, turn(0.29, 0.5));
    ([[c, 0.2, 0.25], [d, 0.62, 0.33], [e, 0.34, 0.2], [f, 0.12, 0.27], [b, 0, 0.1]] as const).forEach(([[x, y], drop, r], i) => {
      const at = drop ? hang(x, y, drop) - r : y;
      pieces.push(disc(x, at, r));
      if (i === 1) pieces.push(...hole(moved([bar(-0.1, 0, 0.1, 0, 0.2)], x, at, 0.2 * wander(now * 0.3, 81))));
      if (i === 3) pieces.push(...hole([disc(x, at, r - 0.06)]));
    });
    return { lamps: [lamp(lit(ROSE, 0.66), [-0.009, 0], 0.007), lamp(lit(COOL, 0.66), [0.009, 0.003], 0.007)], pieces };
  },
};
export default companies;
