import { ASIDE_MOST, HAND_SLOTS, SIZE_LEAST, SIZE_MOST, type Fit, type HandSlot, type LookPicture } from '../contracts/looks.ts';
import type { CutOut, Dots } from './cut-out.ts';
import type { PoseArt } from './figure-view.ts';

/**
 * The hands of one at the keys, in a look of the person's own. They are pictures by themselves, for they lie over the
 * desk and the keyboard, and whoever sits behind it is hidden by it up to the chest. All eight are drawn after the
 * forearms of Gemini, in the square every pose is drawn in: the keyboard is in the same place for everyone.
 */

/** Where Gemini's hands lie: the middle of each, and how wide it is. By the width a hand is made as large: a bare arm is as long as one in a wide sleeve, and not as thick. */
export const HANDS_AT: Readonly<Record<HandSlot, { readonly x: number; readonly y: number; readonly w: number }>> = {
  'handl0@dl': { x: 149.9, y: 271.3, w: 95 },
  'handr0@dl': { x: 242.1, y: 290.5, w: 101 },
  'handl1@dl': { x: 148.4, y: 265.5, w: 99 },
  'handr1@dl': { x: 241.0, y: 286.0, w: 103 },
  'handl0@dr': { x: 237.9, y: 301.4, w: 118 },
  'handr0@dr': { x: 333.3, y: 269.7, w: 89 },
  'handl1@dr': { x: 235.0, y: 298.3, w: 113 },
  'handr1@dr': { x: 334.6, y: 265.3, w: 89 },
};
/** Where the elbow of each is, down or up: the end of the forearm, and the middle of what is seen of it there. It does not move when the hand does. */
const ELBOWS: Readonly<Record<string, { readonly x: number; readonly y: number }>> = {
  'handl@dl': { x: 197.6, y: 261.5 },
  'handr@dl': { x: 292.6, y: 284.0 },
  'handl@dr': { x: 178.7, y: 298.3 },
  'handr@dr': { x: 289.4, y: 262.9 },
};
/** How wide all eight of Gemini's are together: by this the drawn ones are made as large. */
const WIDE = 807;
/** So much of a forearm, from its end, is told to be the elbow. */
const ELBOW = 0.2;
/** A dot is of the hand when it is at least this strong. */
const THERE = 128;
/** A hand that is more than this the same down and up does not go. (Of the four's own it is 0.33 to 0.69.) */
const SAME = 0.88;

const within = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));
export const isHandSlot = (slot: string): slot is HandSlot => (HAND_SLOTS as readonly string[]).includes(slot);
const wayOf = (slot: HandSlot): 'dl' | 'dr' => slot.slice(-2) as 'dl' | 'dr';
const elbowOf = (slot: HandSlot): { readonly x: number; readonly y: number } => ELBOWS[`${slot.slice(0, 5)}@${wayOf(slot)}`]!;

/** A picture of a hand lower than this, in dots, is none that could be shown: it lies flat, and is lower than any figure. */
export const HAND_LEAST = 16;

/** How wide a hand is shown. */
export const wideAt = (slot: HandSlot, { size }: Pick<Fit, 'size'>): number => HANDS_AT[slot].w * size;
/** Where a picture of a hand lies; undefined for a picture of anything else. */
export function handArt(slot: string, { w, h, middle, top, bottom, fit }: Pick<LookPicture, 'w' | 'h' | 'middle' | 'top' | 'bottom' | 'fit'>): PoseArt | undefined {
  if (!isHandSlot(slot)) return undefined;
  const at = HANDS_AT[slot];
  const by = wideAt(slot, fit) / w;
  return { w: w * by, h: h * by, ox: at.x - middle * by + fit.x, oy: at.y - ((top + bottom) / 2) * by + fit.y };
}

/** The hand on the other side when the figure is turned round: the left one of the picture is the right one then. */
export const handAcross = (slot: HandSlot): HandSlot => `hand${slot[4] === 'l' ? 'r' : 'l'}${slot[5]}@${wayOf(slot) === 'dl' ? 'dr' : 'dl'}` as HandSlot;
/** How a hand is to be set right that is the one across turned round: as large as that one, and with its elbow as near to where it is to be, so that it goes with the others on its side. */
export function fitAcross(slot: HandSlot, fit: Fit): Fit {
  const from = handAcross(slot);
  const [at, its] = [HANDS_AT[slot], HANDS_AT[from]];
  const [elbow, turned] = [elbowOf(slot), elbowOf(from)];
  const size = within(wideAt(from, fit) / at.w, SIZE_LEAST, SIZE_MOST);
  // Where it cannot be as large as that one it is held by the elbow, and not by its middle.
  const held = ((wayOf(slot) === 'dl' ? 1 : -1) * (wideAt(from, fit) - at.w * size)) / 2;
  return { size, x: within(elbow.x + turned.x - its.x - fit.x - at.x + held, -ASIDE_MOST, ASIDE_MOST), y: within(elbow.y - turned.y + its.y + fit.y - at.y, -ASIDE_MOST, ASIDE_MOST) };
}

/** One hand cut out of the sheet, still in the frame of its place there. */
export type CutHand = { readonly dots: Dots; readonly cut: CutOut };
const tallOf = ({ top, bottom }: CutOut): number => bottom - top;
/** How far down the middle of its elbow is, from its top. */
function elbowDown({ dots: { data, width }, cut: { box, top, bottom } }: CutHand, way: 'dl' | 'dr'): number {
  const wide = Math.max(1, Math.round(box.w * ELBOW));
  let [sum, count] = [0, 0];
  for (let y = 0; y < bottom - top; y++)
    for (let x = 0; x < wide; x++) {
      const at = (box.y + top + y) * width + box.x + (way === 'dl' ? box.w - 1 - x : x);
      if (data[at * 4 + 3]! < THERE) continue;
      sum += y + 0.5;
      count++;
    }
  return count === 0 ? (bottom - top) / 2 : sum / count;
}

/**
 * How each of the eight is to be set right, in the order of `HAND_SLOTS`: all by one measure, for they are of one
 * figure, and each with its elbow where Gemini's is, so that it stays there when the hand goes up.
 */
export function layHands(hands: readonly CutHand[]): readonly Fit[] {
  const by = WIDE / hands.reduce((sum, { cut }) => sum + cut.box.w, 0);
  return hands.map((hand, i) => {
    const slot = HAND_SLOTS[i]!;
    const [at, elbow] = [HANDS_AT[slot], elbowOf(slot)];
    const size = within((hand.cut.box.w * by) / at.w, SIZE_LEAST, SIZE_MOST);
    // As large as it will really be shown: an elbow laid by another measure would jump.
    const its = (at.w * size) / hand.cut.box.w;
    const x = elbow.x + ((wayOf(slot) === 'dl' ? -1 : 1) * at.w * size) / 2;
    const y = elbow.y + (tallOf(hand.cut) / 2 - elbowDown(hand, wayOf(slot))) * its;
    return { size, x: within(x - at.x, -ASIDE_MOST, ASIDE_MOST), y: within(y - at.y, -ASIDE_MOST, ASIDE_MOST) };
  });
}

/** How much of a hand is in the same place down and up, 0 to 1, with one laid over the other by the elbow. */
export function handSame(down: CutHand, up: CutHand, way: 'dl' | 'dr'): number {
  const from = ({ cut: { box, top } }: CutHand, elbow: number): readonly [number, number] => [way === 'dl' ? box.x + box.w : box.x, Math.round(box.y + top + elbow)];
  const [[dx, dy], [ux, uy]] = [from(down, elbowDown(down, way)), from(up, elbowDown(up, way))];
  const isThere = ({ dots: { data, width, height } }: CutHand, x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3]! >= THERE;
  const [wide, tall] = [Math.max(down.cut.box.w, up.cut.box.w), Math.max(tallOf(down.cut), tallOf(up.cut))];
  let [any, both] = [0, 0];
  for (let y = -tall; y <= tall; y++)
    for (let n = 0; n < wide; n++) {
      const x = way === 'dl' ? -1 - n : n;
      const [one, other] = [isThere(down, dx + x, dy + y), isThere(up, ux + x, uy + y)];
      if (one || other) any++;
      if (one && other) both++;
    }
  return any === 0 ? 1 : both / any;
}

/**
 * What is plainly wrong of the eight, in the order of `HAND_SLOTS`. `facing`: turned to the left, the left hand is the
 * farther one, and lies higher; turned to the right it lies lower. `still`: down and up it is the same, and does not type.
 */
export function handsWrong(hands: readonly CutHand[]): readonly ('facing' | 'still' | null)[] {
  const middle = ({ cut: { box, top, bottom } }: CutHand): number => box.y + (top + bottom) / 2;
  return hands.map((hand, i) => {
    const way = wayOf(HAND_SLOTS[i]!);
    const [left, right] = [hands[i - (i % 2)]!, hands[i - (i % 2) + 1]!];
    if ((middle(left) < middle(right)) !== (way === 'dl')) return 'facing';
    const [down, up] = i % 4 < 2 ? [hand, hands[i + 2]!] : [hands[i - 2]!, hand];
    return handSame(down, up, way) > SAME ? 'still' : null;
  });
}
