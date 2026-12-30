// Short animations with the door as their frame, to film with `npm run record <name>` (scripts/record.mjs). The site does not play them.
// Each is home's first screen when it starts and when it ends. To add one, say how many seconds it is and give the scene at any of
// them: `daylight(0, …)` is that screen's own light, with whatever stands in it, and `sceneOf` is any other shadow.
import { clamp, ease } from './ease';
import { visit } from './koala';
import type { Scene } from './light';
import { daylight } from './shadows';

export type Animation = { long: number; at: (seconds: number) => Scene };
const animations: Record<string, () => Animation> = {
  // Peeks around the shadow's edge, waves, and goes again: never twice the same. The light is narrower here than beside the intro,
  // and widest at the top, so it stands a little higher and leans further over, for all of its head to fit between the edge and the door.
  koala: () => {
    const { long, pieces } = visit(true, { foot: 0.5, size: 0.85, reach: 0.54, bend: 0.6 });
    return { long, at: (seconds) => daylight(0, (edge) => pieces(seconds, edge, 0)) };
  },
  // The sun goes down as it does on the way to the writing, and comes back up.
  sunset: () => ({ long: 8, at: (seconds) => daylight(ease(clamp(seconds / 3.5)) - ease(clamp((seconds - 4.5) / 3.5))) }),
};
export default animations;
