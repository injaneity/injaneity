// The koala, the only thing here that moves by itself. It comes into the intro's daylight now and then, and waves from its place
// among the companies. Each time is different: when, how fast, how long, and whether it thinks twice.
import { clamp, ease, from } from './ease';
import { faint, moved, rod, type Piece } from './pieces';

const { sin, cos, PI } = Math;
const some = (a: number, b: number) => a + (b - a) * Math.random();

// It stands with its feet at 0, nearly all head and ears. `tilt` leans its head, `ear` lifts one ear, `arm` goes from 0, hanging, to
// 1, held out, and `step` is how far it has walked.
export type Pose = { tilt?: number; ear?: number; arm?: number; step?: number };
export const koala = ({ tilt = 0, ear = 0, arm = 0, step = 0 }: Pose = {}): Piece[] => {
  const limbs = [-1, 1].flatMap((side) => {
    const lift = 0.07 * Math.max(0, side * sin(step * PI)), up = side < 0 ? arm : 0, out = 0.42 + 1.15 * up, long = 0.34 + 0.1 * up;
    return [
      rod(side * 0.135, 0.13 + lift, side * 0.135, 0.4, 0.25, 0.27),
      rod(side * 0.17, 0.68, side * (0.17 + long * sin(out)), 0.68 - long * cos(out), 0.2, 0.21),
    ];
  });
  const ears = [-1, 1].flatMap((side) => moved([
    rod(side * 0.1, -0.03, side * 0.07, 0.1, 0.62, 0.64), rod(side * 0.24, 0.2, side * 0.45, 0.13, 0.22, 0.05), rod(side * 0.22, 0.02, side * 0.42, -0.1, 0.22, 0.05),
  ], side * 0.52, 0.2, side < 0 ? -ear : 0));
  return [...limbs, rod(0, 0.42, 0, 0.7, 0.52, 0.44), ...moved([rod(-0.03, 0.02, 0.03, 0.02, 0.99), ...ears], 0, 1.16, tilt)];
};

// Something it does: seconds to wait before it, and how long it takes. The first of them comes soon.
export type Act = { wait: number; long: number };
// Its arm goes up, waves once or twice, and comes down.
const wave = () => {
  const speed = some(8, 10.5), rise = some(0.3, 0.4), long = 2 * rise + ((Math.random() < 0.5 ? 1 : 2) * 2 * PI) / speed;
  return { long, arm: (at: number) => ease(clamp(at / rise)) * ease(clamp((long - at) / rise)) * (1 + 0.35 * sin(clamp((at - rise) / (long - 2 * rise)) * (long - 2 * rise) * speed)) };
};

// Coming out of the shadow into the light only to wave, and going back. Mostly it leans in from the edge; it may also waddle right out.
// `edge` is how far along the wall the shadow ends at a height. `t` is the way down to the writing, as it is gone before the light turns,
// and `near` the way from the first screen to the intro, as it leaves the door to itself there.
export type Visit = Act & { pieces: (at: number, edge: (y: number) => number, t: number, near?: number) => Piece[] };
export function visit(first: boolean): Visit {
  const leans = first || Math.random() < 0.75, hello = wave(), beats = [[0, 0]];
  const go = (out: number, seconds: number) => beats.push([beats.at(-1)![0] + seconds, out]);
  // Sometimes it thinks twice on the way.
  if (!first && Math.random() < 0.35) { const half = some(0.4, 0.6); go(half, some(0.4, 0.7)); go(half, some(0.2, 0.6)); }
  go(1, leans ? some(0.7, 1.2) : some(1.3, 1.9));
  const start = beats.at(-1)![0];
  go(1, hello.long);
  go(0, leans ? some(0.6, 1.1) : some(1.2, 1.8));
  const [phase, spare] = [some(0, 6), some(0, 0.12)], size = 0.86, foot = 0.5;
  return {
    wait: first ? some(1.2, 2.4) : some(5, 15),
    long: beats.at(-1)![0],
    pieces(at, edge, t, near = 1) {
      const next = beats.findIndex(([time]) => time > at);
      if (next < 1) return [];
      const [[t0, a], [t1, b]] = [beats[next - 1], beats[next]];
      const come = Math.min(from(a, b, clamp((at - t0) / (t1 - t0))), clamp((0.71 - t) / 0.1), clamp((near - 0.6) / 0.3));
      if (come <= 0) return [];
      const step = come * 5, lean = leans ? 0.38 * come : 0.04 + 0.07 * sin(step * PI);
      // The head is what has to clear the shadow's edge, wherever the feet are, and stay inside the door.
      const high = 1.16 * size, reach = leans ? 0.76 : 0.62, head = Math.max(-0.7, edge(foot + high * cos(lean)) + 0.95 - (0.95 + reach + spare) * come);
      const pose = { tilt: (leans ? -0.6 * lean : -0.1) + 0.08 * sin(at * 1.7 + phase), ear: 0.16 * Math.max(0, sin(at * 1.9 + phase)) ** 12, arm: hello.arm(at - start), step: leans ? 0 : step };
      return faint(moved(koala(pose), head + high * sin(lean), foot, lean, size), 1, 0.014);
    },
  };
}

// Where it stands among the companies it only waves, and holds still in between.
export type Greeting = Act & { pose: (at: number) => Pose };
export function greeting(first: boolean): Greeting {
  const { long, arm } = wave(), nod = some(-0.1, 0.16);
  return { wait: first ? some(0.3, 1) : some(8, 20), long, pose: (at) => ({ tilt: nod * ease(clamp(at * 2)) * ease(clamp((long - at) * 2)), ear: 0.16 * Math.max(0, sin((at / long) * PI)) ** 12, arm: arm(at) }) };
}
