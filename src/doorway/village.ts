// Somebody among houses. On their own there is hardly a trace of them, and the houses are thin too, but where enough of the houses fall
// on them they are really there.
//
// Two lamps hang so far apart that each lights its own side of the wall and they only meet in the middle, so there is a row of houses
// for each. Neither row is shaped around anybody.
import { bar, disc, faint, moved } from './pieces';

// How far a lamp is from its usual place, and how far that moves what stands in its light.
export const LAMPS = 0.348;
const LANDS = 1.93;

type Home = [left: number, right: number, eaves: number, slope?: number];
const homes = (row: Home[]) => faint(row.flatMap(([left, right, eaves, slope = 0.5]) => {
  const middle = (left + right) / 2, wide = right - left;
  return [bar(middle, -1.6, middle, eaves, wide), ...(slope ? [bar(middle, eaves, middle, eaves + (slope * wide) / 2, wide, 0)] : [])];
}), 0.26, 0);
const COOL: Home[] = [[-0.34, 0.85, 1.72], [-0.5, 0.5, 1.12], [0.35, 1.3, 0.82], [1, 1.72, 1.35], [-0.62, 0.15, 0.6, 0]];
const WARM: Home[] = [[-0.95, 0.3, 1.78], [-0.42, 0.62, 0.98], [-1.35, -0.3, 0.9], [-1.72, -1.1, 1.45], [-0.1, 0.68, 0.5, 0]];

// A head, two shoulders, and one long line down to the feet. Soft, and faint enough to see the houses through.
const somebody = faint([disc(0, 1.57, 0.138), bar(0, 1.14, 0, 1.42, 0.55, 0.1), bar(0, -0.35, 0, 1.14, 0.22, 0.55)], 0.41, 0.045);

// `away` is how far the houses still have to come, from either side. The two lights do not quite agree on where somebody stands.
export const village = (away: number) => [
  ...moved([...moved(homes(COOL), away, 0), ...somebody], -LANDS - 0.03, 0),
  ...moved([...moved(homes(WARM), -away, 0), ...somebody], LANDS + 0.03, 0),
];
