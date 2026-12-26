// The colours of the lamps, and how to hang one: `at` is how far from its usual place, `soft` how wide it is.
export const DAY = [1, 0.93, 0.82], WARM = [1, 0.8, 0.56], LATE = [1, 0.66, 0.38], COOL = [0.72, 0.88, 1], ROSE = [1, 0.72, 0.66], SEA = [0.62, 0.95, 0.97], GREEN = [0.86, 1, 0.7];
export const lit = (light: number[], k = 1) => light.map((v) => v * k);
export const lamp = (light: number[], at = [0, 0], soft = 0.02) => ({ at, light, soft });
