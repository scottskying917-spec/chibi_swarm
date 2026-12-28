import { LOOK_SLOTS, type Look } from '../contracts/looks.ts';
import type { Dots } from './cut-out.ts';
import { isSized } from './head-size.ts';
import { facesWrong, small, turned, type Place } from './look-alike.ts';
import { faceOf } from './looks.ts';
import { isSitting } from './pose-words.ts';

/**
 * How large one who sits is to be shown. Every picture of a look is shown as tall as the figure standing. That is right
 * for the four and for all who are built like them: with a head as tall as the rest they are as tall sitting as standing. One with long
 * legs is not: shown as tall as it stands it would be a giant on its chair, with its hands over the desk and not at the
 * keys. It is told by the head, which is as large sitting as standing: the top of the one is looked for in the other.
 */

/** So tall the figure standing is looked at: a head that is a seventh of it still has its hair and its brow. */
const TALL = 160;
/** The other one is made this small first, once, so that each size of it is quick to come by. */
const FINE = 400;
/** So much of the figure standing is looked for, from its top: of anybody no more than the head. */
const CROWN = 0.14;
/** How far down it may be in the other, as a part of that one: an arm that is up is over the head. */
const DOWN = 0.45;
/** A column of the picture is of the body when so much of it is there, from the figure's top to its chest: a staff that is held out stands by itself, and may be higher than the head. */
const FULL = 0.4;
const CHEST = 0.47;
/** What is around the crown belongs to it: there is nothing there. */
const AIR = 3;
/** The sizes that are tried: so many hundredths of the figure standing. */
const SIZES = Array.from({ length: 16 }, (_, i) => 56 + 4 * i);
/** One is taken only if it is that much smaller, that much like it, and that much more like it than at its full height. */
const SMALLER = 0.9;
const LIKE = 0.5;
const MORE = 0.08;
/** It faces the other way only when its head is at least that much more like the head turned round. */
const SURE = 0.03;

/** The top of the figure's head by itself, with a little air around it, and without what is held up beside it; null where there is nothing. */
function crownOf({ data, width }: Dots): Dots | null {
  const isThere = (x: number, y: number): boolean => data[(y * width + x) * 4 + 3]! >= 128;
  const isIn = (x: number, from: number, to: number, least: number): boolean => {
    let count = 0;
    for (let y = from; y < to && count < least; y++) if (isThere(x, y)) count++;
    return count >= least;
  };
  const chest = Math.round(TALL * CHEST);
  let body = { from: 0, wide: 0 };
  for (let x = 0, from = 0; x < width; x++) {
    if (!isIn(x, 0, chest, chest * FULL)) from = x + 1;
    else if (x + 1 - from > body.wide) body = { from, wide: x + 1 - from };
  }
  // No column that is full enough: one that is thin from head to foot, or bends. Then all of it is looked at.
  const within = body.wide === 0 ? { from: 0, wide: width } : body;
  const columns = Array.from({ length: within.wide }, (_, i) => within.from + i);
  let top = 0;
  while (top < TALL && !columns.some((x) => isThere(x, top))) top++;
  if (top === TALL) return null;
  const rows = Math.min(Math.round(TALL * CROWN), TALL - top);
  const isHead = (x: number): boolean => x >= 0 && x < width && isIn(x, top, top + rows, 1);
  const own = columns.filter(isHead);
  // Outwards from there as far as the hair goes: what is behind a gap is something else.
  let [left, right] = [own[0]!, own.at(-1)! + 1];
  while (isHead(left - 1)) left--;
  while (isHead(right)) right++;
  const [wide, high] = [right - left + 2 * AIR, rows + AIR];
  const out = new Uint8ClampedArray(wide * high * 4);
  for (let y = 0; y < rows; y++) out.set(data.subarray(((top + y) * width + left) * 4, ((top + y) * width + right) * 4), ((y + AIR) * wide + AIR) * 4);
  return { data: out, width: wide, height: high };
}

/** How alike the crown and what is under it are, 1 being the same, with its corner laid at this place of the other. Where there is nothing, a grey: it is unlike both light and dark. */
function alikeAt(crown: Dots, other: Dots, left: number, top: number): number {
  let [count, both, ones, others] = [0, 0, 0, 0];
  const [sumOne, sumOther] = [[0, 0, 0], [0, 0, 0]];
  for (let y = 0; y < crown.height; y += 2)
    for (let x = 0; x < crown.width; x += 2) {
      const [ox, oy] = [left + x, top + y];
      const i = (y * crown.width + x) * 4;
      const j = ox >= 0 && oy >= 0 && ox < other.width && oy < other.height ? (oy * other.width + ox) * 4 : -1;
      const [a, b] = [crown.data[i + 3]! / 255, j === -1 ? 0 : other.data[j + 3]! / 255];
      count++;
      for (let c = 0; c < 3; c++) {
        const p = crown.data[i + c]! * a + 128 * (1 - a);
        const q = (j === -1 ? 0 : other.data[j + c]!) * b + 128 * (1 - b);
        sumOne[c]! += p;
        sumOther[c]! += q;
        both += p * q;
        ones += p * p;
        others += q * q;
      }
    }
  for (let c = 0; c < 3; c++) {
    both -= (sumOne[c]! * sumOther[c]!) / count;
    ones -= (sumOne[c]! * sumOne[c]!) / count;
    others -= (sumOther[c]! * sumOther[c]!) / count;
  }
  return ones > 0 && others > 0 ? both / Math.sqrt(ones * others) : -1;
}

/** How alike they are where they are the most alike: looked for in steps, and then around the best of them. */
function likest(crown: Dots, other: Dots): number {
  let best = { is: -1, left: 0, top: 0 };
  const look = (left: number, top: number): void => {
    const is = alikeAt(crown, other, left, top);
    if (is > best.is) best = { is, left, top };
  };
  // One with a wide hat can have a head that is wider than all of it sitting.
  const [first, last] = [-AIR - 1, other.width - crown.width + AIR + 1];
  for (let top = -AIR - 1; top <= other.height * DOWN; top += 3) for (let left = Math.min(first, last); left <= Math.max(first, last); left += 3) look(left, top);
  const { left, top } = best;
  for (let down = -2; down <= 2; down++) for (let aside = -2; aside <= 2; aside++) look(left + aside, top + down);
  return best.is;
}

/** A figure in its dots, and where it is in them. */
export type Seen = { readonly dots: Dots; readonly at: Place };

/**
 * `size`: so many times as tall as the figure standing the one who sits is to be shown, 1 where it is as tall; null where
 * there is no telling. `wrong`: whether it plainly faces the other way than it was to. All there is of it has to say so,
 * and its head may not say otherwise: a bow on one side of the hair stays on its side when the head turns, and an arm
 * that is up or legs that are bent tell nothing of the face. `same`: both are to face the same way.
 */
export function seated(sitting: Seen, standing: Seen, same: boolean): { readonly size: number | null; readonly wrong: boolean } {
  const whole = facesWrong(small(sitting.dots, sitting.at), { of: small(standing.dots, standing.at), same });
  const stands = small(standing.dots, standing.at, TALL);
  const fine = small(sitting.dots, sitting.at, FINE);
  const all = { left: 0, right: fine.width, top: 0, bottom: FINE };
  const seen = SIZES.map((size) => ({ size: size / 100, dots: small(fine, all, Math.round((TALL * size) / 100)) }));
  const best = (stand: Dots): { readonly size: number; readonly is: number; readonly full: number } | null => {
    const crown = crownOf(stand);
    if (crown === null) return null;
    const tried = seen.map(({ size, dots }) => ({ size, is: likest(crown, dots) }));
    return { ...tried.reduce((one, other) => (other.is > one.is ? other : one)), full: tried.find(({ size }) => size === 1)!.is };
  };
  const [asIs, round] = [best(stands), best(turned(stands))];
  if (asIs === null || round === null) return { size: null, wrong: whole };
  const { size, is, full } = asIs.is >= round.is ? asIs : round;
  if (is < LIKE) return { size: null, wrong: whole };
  // Of a head that large the top alone says nothing of the way it faces.
  if (size >= SMALLER || is - full < MORE) return { size: 1, wrong: whole };
  return { size, wrong: whole && (asIs.is - round.is) * (same ? 1 : -1) < -SURE };
}

/**
 * How large the ones of a look that sit are shown already, beside the figure standing: for one more of which there is no
 * telling, an arm being over its brow. Only where that is of its long legs: what a head was set right by, a few in a
 * hundred, is of that one picture.
 */
export function seatedIn(look: Look): number {
  const face = faceOf(look).fit.size;
  // One that says nothing of how it came, and that nobody has sized, is as it came; one that somebody has counts as large as the one standing.
  const its = LOOK_SLOTS.filter((slot) => isSitting(slot) && look.pictures[slot] !== undefined).map((slot) => look.pictures[slot]!.came?.size ?? (isSized(look, slot) ? face : look.pictures[slot]!.fit.size)).toSorted((a, b) => a - b);
  const size = its.length === 0 ? 1 : its[Math.floor(its.length / 2)]! / face;
  return size < SMALLER ? size : 1;
}
