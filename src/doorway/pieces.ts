// What shadows are made of. A piece runs from [ax, ay] to [bx, by], `from` wide on each side at one end and `to` at the other.
// `round` 0 cuts its ends square and 1 rounds them, `ink` is how dark it is (below 0 it is a hole in the others) and
// `blur` softens its edge. Metres, where the shadow falls on the far wall: x 0 is the middle and about ±1.6 is
// visible, y 0 is the floor line and the lintel about 2.7. Below 0 falls on the floor.
export type Piece = [ax: number, ay: number, bx: number, by: number, from: number, to: number, round: number, ink: number, blur: number];
export type Point = [number, number];

export const bar = (ax: number, ay: number, bx: number, by: number, width: number, end = width): Piece => [ax, ay, bx, by, width / 2, end / 2, 0, 1, 0];
export const rod = (ax: number, ay: number, bx: number, by: number, width: number, end = width): Piece => [ax, ay, bx, by, width / 2, end / 2, 1, 1, 0];
export const disc = (x: number, y: number, radius: number): Piece => [x, y, x, y, radius, radius, 1, 1, 0];
// An upright board, seen from the lamp with a little of its side.
export const board = ([left, right, bottom, top]: number[]): Piece => {
  const [l, r, b, t] = [Math.max(left - 0.011 * (left + 3.4), -3), Math.min(right, 3), Math.max(bottom, -1.9), Math.min(top, 3.8)];
  return bar(l, (b + t) / 2, r, (b + t) / 2, t - b);
};
export const line = (points: Point[], width: number, end = width) => points.slice(1).map(([x, y], i) => {
  const at = (k: number) => width + (end - width) * k / (points.length - 1);
  return rod(...points[i], x, y, at(i), at(i + 1));
});
export const leaf = (x: number, y: number, angle: number, length: number, width = length * 0.42): Piece[] => {
  const to = (k: number): Point => [x + Math.cos(angle) * length * k, y + Math.sin(angle) * length * k];
  return [rod(x, y, ...to(0.44), width * 0.15, width), rod(...to(0.44), ...to(1), width, 0)];
};
export const faint = (pieces: Piece[], ink: number, blur: number) => pieces.map(([ax, ay, bx, by, from, to, round, own]): Piece => [ax, ay, bx, by, from, to, round, own * ink, blur]);
export const hole = (pieces: Piece[]) => faint(pieces, -1, 0);
export const moved = (pieces: Piece[], x: number, y: number, angle = 0, size = 1) => {
  const [c, s] = [Math.cos(angle) * size, Math.sin(angle) * size];
  return pieces.map(([ax, ay, bx, by, from, to, ...rest]): Piece => [x + ax * c - ay * s, y + ax * s + ay * c, x + bx * c - by * s, y + bx * s + by * c, from * size, to * size, ...rest]);
};
