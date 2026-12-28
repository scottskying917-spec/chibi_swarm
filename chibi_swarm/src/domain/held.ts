import { floorAt } from './room-view.ts';

/**
 * A character in the person's hand: where it hangs from the pointer and where it would come down, how hard it is
 * being shaken (shaken hard enough it gets dizzy), and how it swings behind the hand. Ported from the approved
 * sample's `shake` and the held step of its `step`.
 */

/** A press becomes a pick-up once the pointer has moved this far, in screen points. */
export const PICK_UP_AFTER = 6;
/** One held hangs with its feet this far below the pointer, in room points, and comes down this much lower still. */
export const HELD_BELOW = 122;
export const DROP_BELOW = 44;

/** Where one held is and where it would come down, for a pointer at the room point (px, py). */
export function heldAt(px: number, py: number): { readonly spot: readonly [number, number]; readonly over: readonly [number, number] } {
  const spot = [px, py + HELD_BELOW] as const;
  return { spot, over: floorAt(spot[0], spot[1] + DROP_BELOW) };
}

/**
 * How hard it is being shaken: this many changes of direction within `window` milliseconds make it dizzy, and a
 * change only counts when the pointer went `far` times the figure's width, and at least `least` screen points, since
 * the one before.
 */
export const SHAKE = { turns: 4, window: 1600, far: 0.7, least: 40 } as const;
/** How wide a figure is on the picture, in room points. */
export const FIGURE_WIDTH = 100;
/** A move of the pointer smaller than this, in screen points, is not a move. */
export const STILL = 0.5;

export type Shake = {
  /** Where the pointer was last seen, in screen points. */
  readonly last: number | null;
  /** Where the pointer last changed direction. */
  readonly from: number | null;
  /** Which way it is going: left, right, or not yet. */
  readonly way: -1 | 0 | 1;
  /** When the wide changes of direction came, in milliseconds. */
  readonly turns: readonly number[];
  readonly dizzy: boolean;
};
export const NO_SHAKE: Shake = { last: null, from: null, way: 0, turns: [], dizzy: false };

/** The shaking after the pointer is seen at screen x `x` at `now` milliseconds. `scale` is how many screen points one room point is. */
export function shaken(shake: Shake, x: number, now: number, scale: number): Shake {
  const { last } = shake;
  const seen = { ...shake, last: x };
  if (last === null || Math.abs(x - last) < STILL) return seen;
  const way = Math.sign(x - last) as -1 | 1;
  let { from, turns } = shake;
  if (from === null) from = last;
  else if (way !== shake.way) {
    if (Math.abs(last - from) >= Math.max(SHAKE.least, SHAKE.far * FIGURE_WIDTH * scale)) turns = [...turns.filter((t) => now - t < SHAKE.window), now];
    from = last;
  }
  return { last: x, from, way, turns, dizzy: shake.dizzy || turns.length >= SHAKE.turns };
}

/**
 * How one held swings behind the hand, as a damped spring. The hand's sideways pull keeps `keep` of itself at each
 * move and gains `gain` for each room point moved; the angle it leans to is `lean` of the pull, at most `most`; the
 * spring pulls with `spring` and brakes with `brake`; the pull fades to `fade` of itself each second; one step is
 * never longer than `longest` seconds.
 */
export const SWING = { keep: 0.6, gain: 4, lean: 0.02, most: 0.55, spring: 90, brake: 7, fade: 0.02, longest: 1 / 20 } as const;

/** How one held swings: its angle in radians, how fast the angle changes, and how hard the hand pulls it sideways. */
export type Swing = { readonly angle: number; readonly speed: number; readonly pull: number };
export const NO_SWING: Swing = { angle: 0, speed: 0, pull: 0 };

/** The swing after the pointer moved `dx` room points sideways. */
export function pulled(swing: Swing, dx: number): Swing {
  return { ...swing, pull: swing.pull * SWING.keep + dx * SWING.gain };
}

/** The swing `seconds` later with the pointer left alone. */
export function swung(swing: Swing, seconds: number): Swing {
  const dt = Math.min(seconds, SWING.longest);
  const want = Math.min(SWING.most, Math.max(-SWING.most, -swing.pull * SWING.lean));
  const speed = swing.speed + ((want - swing.angle) * SWING.spring - swing.speed * SWING.brake) * dt;
  return { angle: swing.angle + speed * dt, speed, pull: swing.pull * Math.pow(SWING.fade, dt) };
}
