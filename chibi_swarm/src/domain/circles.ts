import { tr } from '../words/tr.ts';

/**
 * The circles the person draws on a picture to say what is to be other there. All of them are in the picture's own
 * points, so they stay on their place however large it is shown, and are where they were when they are drawn into it.
 * Each goes by its number: which one it is from the first.
 */

export type Point = { readonly x: number; readonly y: number };
export type Size = { readonly width: number; readonly height: number };
/** One circle, as wide and as high as it was drawn. `id`: its own for good; its number changes when one before it is taken away. */
export type Circle = { readonly id: number; readonly x: number; readonly y: number; readonly rx: number; readonly ry: number };
/** The circles as they are, how they were before each thing the person did, the last first, and what the next one goes by. */
export type Circles = { readonly now: readonly Circle[]; readonly before: readonly (readonly Circle[])[]; readonly next: number };

export const NO_CIRCLES: Circles = { now: [], before: [], next: 1 };

/** How thick the line of a circle is, and how large its number: on a large picture, which is shown smaller, they are larger. */
export const lineOf = ({ width, height }: Size): number => Math.max(2, Math.max(width, height) / 220);
export const badgeOf = (size: Size): number => lineOf(size) * 4;

const between = (least: number, value: number, most: number): number => Math.min(most, Math.max(least, value));

/** The circle in the box from where the pointer went down to where it is, no farther than the picture goes; null: it was hardly moved, and none was meant. */
export function circleFrom(from: Point, to: Point, size: Size): Omit<Circle, 'id'> | null {
  const [x1, x2] = [between(0, from.x, size.width), between(0, to.x, size.width)];
  const [y1, y2] = [between(0, from.y, size.height), between(0, to.y, size.height)];
  const [rx, ry] = [Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2];
  const least = badgeOf(size) / 2;
  if (Math.max(rx, ry) < least) return null;
  // One drawn along a line is still one that can be seen.
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, rx: Math.max(rx, least), ry: Math.max(ry, least) };
}

/** Where the middle of its number is: on the line, up on the left, and whole in the picture. */
export function badgeAt({ x, y, rx, ry }: Omit<Circle, 'id'>, size: Size): Point {
  const edge = badgeOf(size) + lineOf(size);
  return { x: between(edge, x - rx * Math.SQRT1_2, size.width - edge), y: between(edge, y - ry * Math.SQRT1_2, size.height - edge) };
}

/** The circle that is taken hold of at `at`: by its line or its number, the last one drawn first. What lies within is free, so that one can be drawn in another. */
export function circleAt(circles: readonly Circle[], at: Point, size: Size): Circle | null {
  const near = lineOf(size) * 3;
  const holds = (one: Circle): boolean => {
    const badge = badgeAt(one, size);
    if (Math.hypot(at.x - badge.x, at.y - badge.y) <= badgeOf(size) + near) return true;
    const far = Math.hypot((at.x - one.x) / one.rx, (at.y - one.y) / one.ry);
    return Math.abs(far - 1) * Math.min(one.rx, one.ry) <= near;
  };
  return circles.findLast(holds) ?? null;
}

/** The same circle so much farther on, with its middle still in the picture. */
export const movedBy = (one: Circle, by: Point, size: Size): Circle => ({ ...one, x: between(0, one.x + by.x, size.width), y: between(0, one.y + by.y, size.height) });

const done = (circles: Circles, now: readonly Circle[]): Circles => ({ ...circles, now, before: [circles.now, ...circles.before] });
export const withCircle = (circles: Circles, one: Omit<Circle, 'id'>): Circles => ({ ...done(circles, [...circles.now, { ...one, id: circles.next }]), next: circles.next + 1 });
export const withMoved = (circles: Circles, moved: Circle): Circles => done(circles, circles.now.map((one) => (one.id === moved.id ? moved : one)));
export const withoutCircle = (circles: Circles, id: number): Circles => done(circles, circles.now.filter((one) => one.id !== id));
/** How it was before the last thing that was done. */
export const undone = (circles: Circles): Circles => (circles.before.length === 0 ? circles : { ...circles, now: circles.before[0]!, before: circles.before.slice(1) });

/** What goes into the message with the picture: what was written at each number, each on its line. */
export function remarksOf(circles: readonly Circle[], notes: ReadonlyMap<number, string>): string {
  const lines = circles.map(({ id }, at) => `${at + 1}. ${(notes.get(id) ?? '').replace(/\s+/g, ' ').trim() || tr`圈起來的這裡`}`);
  return [tr`請照圖上的圈和號碼改：`, ...lines].join('\n');
}
