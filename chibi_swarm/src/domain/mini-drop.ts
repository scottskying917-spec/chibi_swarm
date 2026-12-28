import { GRAVITY } from './body-course.ts';

/**
 * How a helper that is let go comes down, on the picture: from where its feet are to where it will stand. Straight down
 * it falls as anything does, faster and faster; to a place that is higher up on the picture or farther off (it was let
 * go over furniture, or outside the room) it goes in a bow, and turns upright on the way.
 */

/** A point of the room's picture. */
type Spot = readonly [x: number, y: number];
export type Fall = { readonly from: Spot; readonly to: Spot; readonly ms: number };

/** It takes so long at the least and at the most, in seconds, and goes to the side no faster than so many points a second as long as that is no longer. */
const TAKES = { least: 0.19, most: 0.55 } as const;
const ASIDE = 700;

export function fallOf(from: Spot, to: Spot): Fall {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const falls = Math.sqrt((2 * Math.max(0, dy)) / GRAVITY);
  return { from, to, ms: 1000 * Math.max(falls, TAKES.least, Math.min(TAKES.most, Math.hypot(dx, dy) / ASIDE)) };
}

/** Where its feet are so many milliseconds after it was let go, how much of the way is behind it (0 to 1), and whether it still goes up. */
export function fallAt({ from, to, ms }: Fall, after: number): { readonly spot: Spot; readonly part: number; readonly rises: boolean } {
  const part = Math.min(1, Math.max(0, after / ms));
  const [all, gone] = [ms / 1000, (ms / 1000) * part];
  // How fast it has to set off for gravity to bring it there in that time.
  const speed = (to[1] - from[1]) / all - (GRAVITY * all) / 2;
  if (part === 1) return { spot: to, part, rises: false };
  return { spot: [from[0] + (to[0] - from[0]) * part, from[1] + speed * gone + (GRAVITY * gone * gone) / 2], part, rises: speed + GRAVITY * gone < -1e-6 };
}
