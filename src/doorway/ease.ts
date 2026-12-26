export const clamp = (value: number) => Math.max(0, Math.min(1, value));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const from = (a: number, b: number, t: number) => a + (b - a) * ease(t);
