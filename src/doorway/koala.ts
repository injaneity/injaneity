// The koala, the only thing here that moves by itself. It peeks into the intro's daylight now and then, and waves from its place
// among the companies. Each time is different: when, how fast, how far, and whether it thinks twice.
//
// It is only ever given somewhere to go. Each part gets there like something with a weight, as a spring does, so the body leads, the
// head comes after it and the ears after that, and nothing starts, stops or turns all at once.
import { clamp, ease } from './ease';
import { faint, line, moved, rod, type Piece, type Point } from './pieces';

const { sin, cos } = Math;
const some = (a: number, b: number) => a + (b - a) * Math.random();

// It stands with its feet at 0, nearly all head and ears. `lean` bends it at the hips and `tilt` at the neck, `ears` is how far they
// trail behind the head, `arm` goes from 0, hanging, to 1, held up, `wave` swings it and `paw` is how far its end has followed.
export type Pose = { lean?: number; tilt?: number; ears?: number; arm?: number; wave?: number; paw?: number };
export const koala = ({ lean = 0, tilt = 0, ears = 0, arm = 0, wave = 0, paw = 0 }: Pose = {}): Piece[] => {
  const legs = [-1, 1].map((side) => rod(side * 0.135, 0.13, side * 0.135, 0.4, 0.25, 0.27));
  // Short, soft arms: three lengths that bend along a curve, not at an elbow.
  const arms = [-1, 1].flatMap((side) => {
    const [up, swing, end] = side < 0 ? [arm, wave, paw] : [0, 0, 0], long = 0.114 + 0.07 * up, points: Point[] = [[side * 0.17, 0.68]];
    for (const angle of [1.1 * up + 0.3 * swing, 1.35 * up + 0.5 * swing + 0.2 * end, 1.6 * up + 0.5 * swing + 0.6 * end]) {
      const [x, y] = points.at(-1)!;
      points.push([x + side * long * sin(0.42 + angle), y - long * cos(0.42 + angle)]);
    }
    return line(points, 0.2, 0.21 + 0.03 * up);
  });
  // An ear hangs from where it meets the head.
  const both = [-1, 1].flatMap((side) => moved(moved([
    rod(side * 0.1, -0.03, side * 0.07, 0.1, 0.62, 0.64), rod(side * 0.24, 0.2, side * 0.45, 0.13, 0.22, 0.05), rod(side * 0.22, 0.02, side * 0.42, -0.1, 0.22, 0.05),
  ], side * 0.2, 0.08), side * 0.32, 0.12, ears));
  const head = moved([rod(-0.03, 0.32, 0.03, 0.32, 0.99), ...moved(both, 0, 0.3)], 0, 0.86, tilt);
  return [...legs, ...moved(moved([...arms, rod(0, 0.42, 0, 0.7, 0.52, 0.44), ...head], 0, -0.35), 0, 0.35, lean)];
};

// A part on its way to wherever it is told to be: the `quick`er the sooner, and with little `hold` it swings past and back.
const STEP = 1 / 120;
const spring = (quick: number, hold: number) => {
  let at = 0, speed = 0, aim = 0;
  return (goal: number) => {
    aim += (goal - aim) * 16 * STEP;
    speed += ((aim - at) * quick - 2 * hold * speed) * quick * STEP;
    return (at += speed * STEP);
  };
};
// What it means to do at a moment: how far `out` to be, how to hold its head, whether its arm is up, and which way the paw goes.
type Aim = { out: number; tilt: number; arm: number; wave: number };
type Move = Required<Pose> & { out: number };
// The whole of it worked out beforehand, until it is `over`, since a spring depends on all that came before.
function act(aim: (at: number) => Aim, over: (at: number, out: number) => boolean, lively: number) {
  const body = spring(6.2 * lively, 0.82), neck = spring(7.5 * lively, 0.52), shoulder = spring(10 * lively, 0.62), hand = spring(13 * lively, 0.7), trail = spring(17 * lively, 0.5), flop = spring(19, 0.24), sway = spring(8, 0.6);
  const frames: Move[] = [{ out: 0, lean: 0, tilt: 0, ears: 0, arm: 0, wave: 0, paw: 0 }];
  let turned = 0;
  for (let at = STEP; at < 12 && !over(at, frames.at(-1)!.out); at += STEP) {
    const goal = aim(at), out = body(goal.out), wave = hand(goal.wave), tilt = neck(goal.tilt), lean = sway(0.05 * goal.arm + 0.05 * goal.wave);
    // The ears drag behind however fast the head goes.
    const turning = (tilt - 0.5 * out - turned) / STEP;
    turned = tilt - 0.5 * out;
    frames.push({ out, lean, tilt, ears: flop(-0.14 * Math.max(-3, Math.min(3, turning))), arm: shoulder(goal.arm), wave, paw: trail(wave) });
  }
  return {
    long: (frames.length - 1) * STEP,
    move(at: number): Move {
      const i = Math.max(0, Math.min(frames.length - 1.001, at / STEP)), [a, b] = [frames[Math.floor(i)], frames[Math.floor(i) + 1]], part = i % 1;
      return Object.fromEntries(Object.entries(a).map(([key, value]) => [key, value + (b[key as keyof Move] - value) * part])) as Move;
    },
  };
}
// Once or twice, out and back, each swing its own size and a little smaller than the last. From `start`; ends at `end`.
function swings(start: number) {
  const turns = [start];
  for (let i = Math.random() < 0.5 ? 2 : 4; i > 0; i--) turns.push(turns.at(-1)! + some(0.25, 0.33));
  const sizes = turns.map((_, i) => (i % 2 ? -1 : 1) * some(0.48, 0.62) * 0.9 ** i);
  return { end: turns.at(-1)!, wave: (at: number) => (at < start || at >= turns.at(-1)! ? 0 : sizes[turns.filter((turn) => turn <= at).length - 1]) };
}

// Something it does: seconds to wait before it, and how long it takes. The first of them comes soon.
export type Act = { wait: number; long: number };

// Peeking around the shadow's edge: an ear first, then most of its face, a wave, and gone again. It never comes all the way out.
// `edge` is how far along the wall the shadow ends at a height. `t` is the way down to the writing, as it is gone before the light turns,
// and `near` the way from the first screen to the intro, as it leaves the door to itself there.
export type Visit = Act & { pieces: (at: number, edge: (y: number) => number, t: number, near?: number) => Piece[] };
export function visit(first: boolean): Visit {
  const lively = some(0.9, 1.15), look = some(0.42, 0.56), shy = !first && Math.random() < 0.3 ? some(0.5, 0.7) : 0;
  const seen = (shy ? 2 * shy : 0) + some(0.7, 1.15), raise = seen + some(0.12, 0.3), { end, wave } = swings(raise + some(0.28, 0.36)), leave = end + some(0.25, 0.5);
  const [curious, glad, phase] = [some(0.1, 0.24), some(-0.32, -0.2), some(0, 6)], reach = some(0.24, 0.34), size = 0.86, foot = 0.5;
  const { long, move } = act((at) => ({
    // It looks before it comes, and just before it goes it leans the other way.
    out: at < seen ? (shy && at > shy && at < 2 * shy ? look * 0.35 : look * ease(clamp(at / 0.55))) : at < leave ? 1 : at < leave + 0.12 ? 1.05 : -0.12,
    tilt: (at < seen ? curious : at < leave ? glad : 0.1) + 0.025 * sin(at * 2.1 + phase),
    arm: at > raise && at < end ? 1.08 : 0,
    wave: wave(at),
  }), (at, out) => at > leave + 0.3 && out < 0.01, lively);
  return {
    wait: first ? some(1.2, 2.4) : some(5, 15),
    long,
    pieces(at, edge, t, near = 1) {
      const may = ease(clamp((0.71 - t) / 0.1)) * ease(clamp((near - 0.6) / 0.3));
      if (at <= 0 || at >= long || may <= 0) return [];
      const { out, lean, tilt, ...rest } = move(at), come = out * may, bent = 0.08 + 0.1 * come + lean, high = 0.83 * size;
      // The head is what shows, wherever the feet are.
      const head = edge(foot + (0.35 + 0.83 * cos(bent)) * size) + 0.86 - (0.86 + reach) * come;
      return faint(moved(koala({ ...rest, lean: bent, tilt: tilt - 0.1 }), head + high * sin(bent), foot, 0, size), 1, 0.014);
    },
  };
}

// Where it stands among the companies it only waves, and holds still in between.
export type Greeting = Act & { pose: (at: number) => Pose };
export function greeting(first: boolean): Greeting {
  const nod = some(-0.16, -0.06), { end, wave } = swings(some(0.4, 0.5));
  const { long, move } = act((at) => ({ out: 0, tilt: at < end + 0.15 ? nod : 0, arm: at > 0.1 && at < end ? 1 : 0, wave: wave(at) }), (at) => at > end + 1.1, some(0.9, 1.1));
  return {
    wait: first ? some(0.3, 1) : some(8, 20),
    long,
    pose(at) {
      const { lean, tilt, ears, arm, wave, paw } = move(at), still = ease(clamp((long - at) / 0.4));
      return { lean: lean * still, tilt: tilt * still, ears: ears * still, arm: arm * still, wave: wave * still, paw: paw * still };
    },
  };
}
