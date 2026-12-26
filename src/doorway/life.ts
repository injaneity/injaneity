// How things move by themselves: never quite the same way twice, and differently on every visit. All of it is 0 at time 0, the
// moment of the still.
const { sin, floor } = Math, luck = Math.random() * 1000;

export const clamp = (value: number) => Math.max(0, Math.min(1, value));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const from = (a: number, b: number, t: number) => a + (b - a) * ease(t);

// A number from 0 to 1 for the i-th of a kind, the same whenever it is asked for.
export const chance = (i: number, kind: number) => { const v = sin(i * 127.1 + kind * 311.7 + luck) * 43758.5453; return v - floor(v); };
const place = (i: number, kind: number) => (i ? chance(i, kind) * 2 - 1 : 0);
const walk = (x: number, kind: number) => from(place(floor(x), kind), place(floor(x) + 1, kind), x - floor(x));
// To and fro between -1 and 1.
export const wander = (x: number, kind: number) => 0.7 * walk(x, kind) + 0.3 * walk(x * 2.3, kind + 0.5);
// Time that hurries and dawdles.
export const flow = (now: number) => now + 0.7 * wander(now * 0.3, 7);
