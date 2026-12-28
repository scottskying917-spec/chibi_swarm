import type { Dots } from './cut-out.ts';
import { AS_IT_CAME, FIRST_SLOTS, type Look, type LookSlot } from '../contracts/looks.ts';
import { small, turned } from './look-alike.ts';
import { faceSlotOf } from './looks.ts';
import { facingAs, isBack, isHand, isSitting, setOf, viewOf } from './pose-words.ts';
import type { Seen } from './sitting-size.ts';

/**
 * How large the head of a figure is beside its head as it stands: how wide, and how tall, each by itself. Whoever draws
 * one pose after the other does not keep to one shape: one draws all of it a little narrower, another a little wider,
 * and the head changes its shape from one pose to the next. No size sets that right, for the one is as tall as the
 * other. (Measured 2026-12-26 on a look of 44 pictures: heads as tall as the one standing, but 0.90 to 0.95 as wide from
 * one that draws, and 1.08 to 1.14 from another. By the figure's irises, measured by hand, this is off by 1 to 2 in a hundred.)
 *
 * It is told by laying the top of the one standing over the other, as wide and as tall as it is the most like it.
 */

export type HeadBeside = { readonly wide: number; readonly tall: number };

/** So tall the figure standing is looked at, first in the rough and then closely. */
const [ROUGH, CLOSE] = [100, 200] as const;
/**
 * So much of the figure standing is laid over the other, from its top, and how alike the two have to be for it to be
 * believed: first down to the chin of one that is half head; then less of it, for a face that is another one in this
 * pose. By the hair alone (`hair`) it is told how wide a head is and not how tall.
 */
const PARTS = [{ part: 0.4, alike: 0.6 }, { part: 0.33, alike: 0.7 }, { part: 0.25, alike: 0.7, hair: true }] as const;
/** One that sits and is shown lower than it stands has long legs and a small head: under its hair there is its body, which is another one sitting. `size`: so many times as large as the one standing it came. */
export const isLow = (slot: LookSlot, size: number): boolean => isSitting(slot) && size < 0.9;
const OF_SMALL = [{ part: 0.25, alike: 0.8, hair: true }] as const;
/** From behind there is hair alone, and where it is long it falls another way with every step. */
const FROM_BEHIND = [{ part: 0.25, alike: 0.7, hair: true }] as const;
/** What is tried. A head at the end of it is not one that was drawn a little wider: it was not found. */
const WIDE = [0.8, 0.86, 0.92, 0.98, 1.04, 1.1, 1.16, 1.22] as const;
const TALL = [0.86, 0.92, 0.98, 1.04, 1.1, 1.16] as const;
const [WIDE_LEAST, WIDE_MOST, TALL_LEAST, TALL_MOST] = [0.79, 1.23, 0.85, 1.17] as const;
/** So much more or less is what this measuring cannot tell, and nobody sees. */
const NOTHING = 0.02;
/** And from so much on it is worth setting right a picture that is there already. */
const SEEN = 0.03;

/** The colours over a grey, one after the other: where there is nothing it is unlike both light and dark. */
type Flat = { readonly data: Float32Array; readonly width: number; readonly height: number };
const GREY = 128;
function flat({ data, width, height }: Dots): Flat {
  const out = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const alpha = data[i * 4 + 3]! / 255;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = (data[i * 4 + c]! - GREY) * alpha;
  }
  return { data: out, width, height };
}

/** Where the top of the one standing lies on the other: its middle there, and so many times as wide and as tall as it is. */
type Laid = { readonly x: number; readonly y: number; readonly wide: number; readonly tall: number };

/** How alike the two are where the one lies so on the other, 1 being the same. */
function alikeAt(one: Flat, rows: number, other: Flat, { x: middle, y: down, wide, tall }: Laid): number {
  let [count, both, ones, others] = [0, 0, 0, 0];
  let [one0, one1, one2, its0, its1, its2] = [0, 0, 0, 0, 0, 0];
  const { data, width, height } = other;
  for (let y = 0; y < rows; y += 2) {
    const fy = down + (y + 0.5 - rows / 2) * tall - 0.5;
    const y0 = Math.floor(fy);
    const [ky1, ky0] = [fy - y0, 1 - fy + y0];
    for (let x = 0; x < one.width; x += 2) {
      const fx = middle + (x + 0.5 - one.width / 2) * wide - 0.5;
      const x0 = Math.floor(fx);
      const kx1 = fx - x0;
      const i = (y * one.width + x) * 3;
      let [a, b, c] = [0, 0, 0];
      // Between the four dots it falls among; outside there is nothing.
      for (let step = 0; step < 4; step++) {
        const [px, py] = [x0 + (step & 1), y0 + (step >> 1)];
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const k = ((step & 1) === 1 ? kx1 : 1 - kx1) * (step >> 1 === 1 ? ky1 : ky0);
        const j = (py * width + px) * 3;
        a += data[j]! * k;
        b += data[j + 1]! * k;
        c += data[j + 2]! * k;
      }
      const [p, q, r] = [one.data[i]!, one.data[i + 1]!, one.data[i + 2]!];
      count++;
      one0 += p;
      one1 += q;
      one2 += r;
      its0 += a;
      its1 += b;
      its2 += c;
      both += p * a + q * b + r * c;
      ones += p * p + q * q + r * r;
      others += a * a + b * b + c * c;
    }
  }
  both -= (one0 * its0 + one1 * its1 + one2 * its2) / count;
  ones -= (one0 * one0 + one1 * one1 + one2 * one2) / count;
  others -= (its0 * its0 + its1 * its1 + its2 * its2) / count;
  return ones > 0 && others > 0 ? both / Math.sqrt(ones * others) : -1;
}

/** The figure's own columns: without a staff or a hand held out beside it, which is somewhere else in the next pose. */
function bodyOf({ data, width, height }: Dots, rows: number): Dots {
  const reach = Math.round(height * 0.47);
  const isIn = (x: number, to: number, least: number): boolean => {
    let count = 0;
    for (let y = 0; y < to && count < least; y++) if (data[(y * width + x) * 4 + 3]! >= 128) count++;
    return count >= least;
  };
  let best = { from: 0, wide: 0 };
  for (let x = 0, from = 0; x < width; x++) {
    if (!isIn(x, reach, reach * 0.4)) from = x + 1;
    else if (x + 1 - from > best.wide) best = { from, wide: x + 1 - from };
  }
  // None that is full enough: one that is thin from head to foot, or bends. Then all of it is looked at.
  if (best.wide === 0) return { data, width, height };
  let [left, right] = [best.from, best.from + best.wide];
  while (left > 0 && isIn(left - 1, rows, 1)) left--;
  while (right < width && isIn(right, rows, 1)) right++;
  const out = new Uint8ClampedArray((right - left) * height * 4);
  for (let y = 0; y < height; y++) out.set(data.subarray((y * width + left) * 4, (y * width + right) * 4), y * (right - left) * 4);
  return { data: out, width: right - left, height };
}

type Found = Laid & { readonly is: number };
/** Where, how wide and how tall a part of the one standing is the most like the other: `rough` made as small as ROUGH, `close` as CLOSE. It is a long look: `rest` is waited for every few hundredths of a second. */
async function found(stands: Record<'rough' | 'close', Dots>, other: Record<'rough' | 'close', Flat>, part: number, rest: () => Promise<void>): Promise<Found> {
  const its = (size: number, dots: Dots): readonly [Flat, number] => [flat(bodyOf(dots, Math.round(size * part))), Math.round(size * part)];
  const [far, farRows] = its(ROUGH, stands.rough);
  let best: Found = { x: 0, y: 0, wide: 1, tall: 1, is: -1 };
  const look = (one: Flat, rows: number, on: Flat, laid: Laid): void => {
    const is = alikeAt(one, rows, on, laid);
    if (is > best.is) best = { ...laid, is };
  };
  const middle = other.rough.width / 2;
  for (const wide of WIDE) {
    for (const tall of TALL)
      for (let down = -4; down <= 20; down += 3) for (let aside = -24; aside <= 24; aside += 3) look(far, farRows, other.rough, { wide, tall, x: middle + aside, y: down + (farRows / 2) * tall });
    await rest();
  }
  const by = CLOSE / ROUGH;
  const [near, rows] = its(CLOSE, stands.close);
  best = { ...best, x: best.x * by, y: best.y * by, is: -1 };
  for (const [step, reach] of [[0.03, 3], [0.03, 2], [0.015, 2], [0.0075, 1]] as const) {
    const from = best;
    for (const w of [-1, 0, 1]) {
      for (const t of [-1, 0, 1])
        for (let down = -reach; down <= reach; down++) for (let aside = -reach; aside <= reach; aside++) look(near, rows, other.close, { wide: from.wide + w * step, tall: from.tall + t * step, x: from.x + aside, y: from.y + down });
      await rest();
    }
  }
  return best;
}

/**
 * So many times as wide and as tall the head is as that of the figure standing, with both shown as tall as they are to
 * be: `shown`, so many times as tall as the one standing. `same`: they face the same way; `back`: both are seen from
 * behind; `low`: it sits lower than it stands (`isLow`). Null where there is no telling.
 */
export type HowSeen = { readonly same: boolean; readonly back?: boolean; readonly low?: boolean; readonly shown?: number; /** Lets whoever looks do something else for a moment. */ rest?(): Promise<void> };
export async function headBeside(one: Seen, standing: Seen, { same, back = false, low = false, shown = 1, rest = async () => {} }: HowSeen): Promise<HeadBeside | null> {
  const made = (size: number): Dots => (same ? small(standing.dots, standing.at, size) : turned(small(standing.dots, standing.at, size)));
  const stands = { rough: made(ROUGH), close: made(CLOSE) };
  const other = { rough: flat(small(one.dots, one.at, Math.round(ROUGH * shown))), close: flat(small(one.dots, one.at, Math.round(CLOSE * shown))) };
  for (const { part, alike, ...by } of back ? FROM_BEHIND : low ? OF_SMALL : PARTS) {
    const { wide, tall, is } = await found(stands, other, part, rest);
    if (is < alike || wide <= WIDE_LEAST || wide >= WIDE_MOST || tall <= TALL_LEAST || tall >= TALL_MOST) continue;
    if (!('hair' in by)) return { wide, tall };
    // How tall it is by its hair is only so much as a guess, up to 8 in a hundred off. But where it seems to be as much taller as it is wider, it has its right shape, and is not to be pressed together.
    return { wide: (tall - 1) * (wide - 1) > 0 && Math.abs(tall - 1) >= Math.abs(wide - 1) - NOTHING ? 1 : wide, tall: 1 };
  }
  return null;
}

/** How a picture is set right, so that its head is that of the one standing: to be shown so many times as large, and drawn so many times as wide for its height. */
export type SetRight = { readonly size: number; readonly wider: number };
export const AS_IT_IS: SetRight = { size: 1, wider: 1 };
/** Nothing is done where there is no telling, or where it is as good as the same. */
export function setRight(head: HeadBeside | null): SetRight {
  if (head === null) return AS_IT_IS;
  const [wide, tall] = [head.wide, head.tall].map((one) => (Math.abs(one - 1) > NOTHING ? one : 1)) as [number, number];
  return { size: 1 / tall, wider: tall / wide };
}
/** Whether the person sees by themselves that it is not the same head. */
export const isOff = (head: HeadBeside | null): boolean => head !== null && (Math.abs(head.wide - 1) > SEEN || Math.abs(head.tall - 1) > SEEN);

/** The one in the middle of several: of a set, which is set right as one. */
export function middleOf(heads: readonly (HeadBeside | null)[]): HeadBeside | null {
  const known = heads.filter((one) => one !== null);
  // Fewer than half of them say nothing of the others.
  if (known.length * 2 < heads.length || known.length === 0) return null;
  const mid = (of: 'wide' | 'tall'): number => {
    const all = known.map((one) => one[of]).toSorted((a, b) => a - b);
    return (all[Math.floor((all.length - 1) / 2)]! + all[Math.ceil((all.length - 1) / 2)]!) / 2;
  };
  return { wide: mid('wide'), tall: mid('tall') };
}

/** How many times as large a picture of a look is shown as the one that shows it. */
export const besideFace = (look: Pick<Look, 'pictures'>, slot: LookSlot): number => look.pictures[slot]!.fit.size / look.pictures[faceSlotOf(look)]!.fit.size;
/**
 * How large a picture is beside the one standing (`by`): as both are shown now, and as it would be had nobody sized that
 * one. Where the person has, one of the two is how large it was drawn beside it, by whether it came before that or
 * after; and only so large the two can be compared. What the person has sized is known, and is not to be measured.
 */
export function besideOf(look: Pick<Look, 'pictures'>, slot: LookSlot, by: LookSlot): { readonly now: number; readonly then: number } {
  const [{ fit }, stands] = [look.pictures[slot]!, look.pictures[by]!];
  return { now: fit.size / stands.fit.size, then: fit.size / (stands.came ?? AS_IT_CAME).size };
}
/** That of the two which is nearer to how large it is by itself: 1 for all who stand. */
export const nearerTo = (size: number, { now, then }: ReturnType<typeof besideOf>): number => (Math.abs(now - size) <= Math.abs(then - size) ? now : then);
/** The one from behind by which the others from behind are measured, and which nothing is compared with itself. */
export const backOne = (look: Pick<Look, 'pictures'>): LookSlot | null => (['stand@ul', 'stand@ur'] as const).find((slot) => look.pictures[slot] !== undefined) ?? null;
/** How many there are of which there is nothing to go by: those from behind, where none stands so. */
export const alone = (look: Pick<Look, 'pictures'>): number => (backOne(look) !== null ? 0 : (Object.keys(look.pictures) as LookSlot[]).filter((slot) => isBack(slot) && !isHand(slot)).length);
/**
 * The picture by which all the others of a look are measured: the one it was made with. Where nothing is written of that,
 * it is the first that stands: the pictures are in the order they came in, and what is drawn comes after the person's own.
 */
export const measureOf = (look: Look): LookSlot =>
  look.from !== undefined && look.pictures[look.from.slot] !== undefined ? look.from.slot : (Object.keys(look.pictures) as LookSlot[]).find((slot) => (FIRST_SLOTS as readonly LookSlot[]).includes(slot))!;
/**
 * The picture of the character that is given for a pose: it standing as the pose is to face, or else the one it was made
 * with. `hasDrawing`: the drawing of that one is there still, which is finer (`isDrawing`: that is the one to give).
 * `toRight`: it faces right there, or did at first: who began so may well do it in the one to the left as well. `but`:
 * these are not wanted as they are.
 */
export function shownFor(look: Look, to: LookSlot, hasDrawing = false, but?: ReadonlySet<LookSlot>): { readonly slot: LookSlot; readonly isDrawing: boolean; readonly toRight: boolean } {
  const first = hasDrawing ? look.from!.slot : measureOf(look);
  const slot = facingAs(look, to, but) ?? first;
  return { slot, isDrawing: hasDrawing && slot === first, toRight: slot === 'stand@dr' || first === 'stand@dr' };
}
/**
 * Whether the person has made a picture larger or smaller themselves: then it is as they want it. One that came larger or
 * smaller than its picture says so (`came`). Before 0.28 one that came as large as the one standing said nothing, and
 * neither did those of a set, which come in sizes of their own: of such a set nobody can say.
 */
export function isSized(look: Look, slot: LookSlot): boolean {
  const { fit, came } = look.pictures[slot]!;
  if (came !== undefined) return fit.size !== came.size;
  const face = faceSlotOf(look);
  return setOf(slot) === null && fit.size !== AS_IT_CAME.size && (slot === face || fit.size !== look.pictures[face]!.fit.size);
}
/** The figure standing by which the head in another picture of it is measured: seen from the same side, facing the same way if there is that one. Null where there is none. */
export function standingFor(look: Pick<Look, 'pictures'>, slot: LookSlot): LookSlot | null {
  const sides: readonly LookSlot[] = isBack(slot) ? ['stand@ul', 'stand@ur'] : ['stand@dl', 'stand@dr'];
  const there = sides.filter((side) => side !== slot && look.pictures[side] !== undefined);
  return there.find((side) => side.endsWith(viewOf(slot))) ?? there[0] ?? null;
}
/** The pictures of a look that are measured, in the order it is done: those that stand first, for the others are measured by them; and a stride as one. */
export function measured(look: Look): readonly (readonly LookSlot[])[] {
  const [by, back, groups] = [measureOf(look), backOne(look), new Map<string, LookSlot[]>()];
  for (const slot of (Object.keys(look.pictures) as LookSlot[]).toSorted((a, b) => Number(b.startsWith('stand')) - Number(a.startsWith('stand')))) {
    if (slot === by || slot === back || isHand(slot) || standingFor(look, slot) === null) continue;
    const its = setOf(slot)?.join() ?? slot;
    groups.set(its, [...(groups.get(its) ?? []), slot]);
  }
  return [...groups.values()];
}
