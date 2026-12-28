import type { RoomTemplate } from '../contracts/office-data.ts';
import type { Box } from './room-view.ts';
import { kindsIn } from './room.ts';
import type { Affine } from './room-lights.ts';

/**
 * What the app draws on a piece's picture because it moves: the hands of a clock whose picture is an empty dial, the
 * fire in a fireplace, and what is on a screen (which that is: `screens.ts`). Ported from the approved sample's
 * `hands`, `fire` and `lit`.
 */
export type Live = 'dial' | 'fire' | 'screen';

/** What is drawn on the picture of this kind in this room, if anything. */
export function liveOn(room: RoomTemplate, kind: string): Live | undefined {
  if (kind === 'clock' && room.dial !== null) return 'dial';
  if (kind === 'arcade' && room.fire !== null) return 'fire';
  return Object.hasOwn(kindsIn(room), kind) && kindsIn(room)[kind]!.screen !== undefined ? 'screen' : undefined;
}

type Dial = NonNullable<RoomTemplate['dial']>;
/** How much narrower than high a round dial is when seen on a wall at a slant. */
const SLANT = 0.894;
/**
 * Where a clock's dial is: what is drawn on it is drawn upright around (0, 0), one unit to the edge of its picture,
 * and this puts it on the wall. The two walls slant either way.
 */
export function dialAt(box: Box, flipped: boolean): Affine {
  const r = box.w / (2 * SLANT);
  return [r * SLANT, (flipped ? 1 : -1) * r * (SLANT / 2), 0, r, box.x + box.w / 2, box.y + box.h / 2];
}

/** One hand of a clock: how far it is turned (in turns, from twelve), how long (in units of the dial), how wide in points, and its colour. */
export type Hand = { turn: number; length: number; width: number; colour: string };
/** The hands of the clock at a moment by the person's own time, the first drawn first. `still`: none that moves while one looks. */
export function handsAt(dial: Dial, now: number, still: boolean): Hand[] {
  const time = new Date(now);
  const seconds = time.getSeconds() + time.getMilliseconds() / 1000;
  const hour = ((time.getHours() % 12) * 60 + time.getMinutes()) / 720;
  const minute = time.getMinutes() / 60 + (still ? 0 : seconds / 3600);
  const r = dial.radius;
  return [
    { turn: hour, length: r * 0.62, width: 2.6, colour: dial.color },
    { turn: minute, length: r * 0.92, width: 1.8, colour: dial.color },
    ...(dial.highlight === undefined ? [] : [
      { turn: hour, length: r * 0.5, width: 0.8, colour: dial.highlight },
      { turn: minute, length: r * 0.78, width: 0.7, colour: dial.highlight },
    ]),
    ...(dial.second === undefined || still ? [] : [{ turn: seconds / 60, length: r * 0.95, width: 0.8, colour: dial.second }]),
  ];
}

/** Where a fireplace's fire is in points of the room: the middle of its foot, and how wide and high it burns. */
export function hearthOf(fire: NonNullable<RoomTemplate['fire']>, box: Box, flipped: boolean): { x: number; y: number; w: number; h: number } {
  return { x: box.x + box.w * (flipped ? 1 - fire.x : fire.x), y: box.y + box.h * fire.y, w: box.w * fire.w, h: box.h * fire.h };
}
/** The four tongues of the fire, the farthest first: how far from the middle (a share of its width), how large, and its colours at the foot and the tip. */
export const TONGUES = [
  { beside: -0.3, size: 1, foot: '#E8562A', tip: '#FFB347' },
  { beside: 0.28, size: 0.9, foot: '#E8562A', tip: '#FFB347' },
  { beside: -0.08, size: 0.8, foot: '#FF8A3D', tip: '#FFE38A' },
  { beside: 0.1, size: 0.55, foot: '#FFB347', tip: '#FFF3C4' },
] as const;
/** How high each tongue stands (a share of its full height) and how far its tip leans (a share of its width) at a moment: they shoot up by turns. */
export const tongueAt = (beside: number, seconds: number): { high: number; lean: number } => ({
  high: 0.78 + 0.22 * Math.sin(seconds * 9 + beside * 13) * Math.sin(seconds * 5.3 + beside * 7),
  lean: 0.35 * Math.sin(seconds * 6 + beside * 9),
});
