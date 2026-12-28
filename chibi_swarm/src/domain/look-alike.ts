import type { Dots } from './cut-out.ts';

/**
 * What is told of a picture that was drawn without asking anybody: whether the figure faces the way it was to, and
 * whether its feet go when it walks. A picture maker gets both wrong now and then, and a look with such a picture
 * walks backwards, or glides. Both are told from pictures of the same figure, made small.
 */

/** As far as chance goes: heads that are nearly the same from both sides are told of no way at all. */
const SURE = 0.05;
/** Feet that are less another way than this are the same feet, drawn twice. */
const SAME = 0.1;
/** Both feet reach as far, so one step is as tall as the other: one that is lower than this beside the other was drawn to another scale. */
const SCALED = 0.93;
/** So tall a figure is looked at: small enough to be quick, and its face and feet are still there. */
const TALL = 120;
/** Of its height: the head, without what may stand on top of it, and what is under the hem. */
const HEAD = [0.05, 0.47] as const;
const FEET = [0.8, 1] as const;

/** Where the figure is in its dots, from its top to its soles, and the whole of it from side to side. */
export type Place = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };

/** The figure by itself, made small: so tall. Each dot is the mean of those it stands for, what is seen through counting less. */
export function small({ data, width, height }: Dots, { left, right, top, bottom }: Place, tall: number = TALL): Dots {
  const by = tall / (bottom - top);
  const wide = Math.max(1, Math.round((right - left) * by));
  const out = new Uint8ClampedArray(wide * tall * 4);
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < wide; x++) {
      const [x0, y0] = [Math.floor(left + x / by), Math.floor(top + y / by)];
      const [x1, y1] = [Math.max(x0 + 1, Math.floor(left + (x + 1) / by)), Math.max(y0 + 1, Math.floor(top + (y + 1) / by))];
      const sum = [0, 0, 0, 0];
      let count = 0;
      for (let py = Math.max(0, y0); py < Math.min(height, y1); py++)
        for (let px = Math.max(0, x0); px < Math.min(width, x1); px++) {
          const at = (py * width + px) * 4;
          const alpha = data[at + 3]!;
          for (let i = 0; i < 3; i++) sum[i]! += data[at + i]! * alpha;
          sum[3]! += alpha;
          count++;
        }
      const to = (y * wide + x) * 4;
      if (sum[3]! > 0) for (let i = 0; i < 3; i++) out[to + i] = sum[i]! / sum[3]!;
      out[to + 3] = count === 0 ? 0 : sum[3]! / count;
    }
  return { data: out, width: wide, height: tall };
}

/** The same the other way round. */
export function turned({ data, width, height }: Dots): Dots {
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out.set(data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4), (y * width + width - 1 - x) * 4);
  return { data: out, width, height };
}

/** A column of the picture is of the head when so much of it is there, from the head's top to its chin. */
const FULL = 0.4;
/** The figure without what sticks out beside its head, a staff or a wing: that stays on its side when the head turns, and would be taken for the face. Null: there is no telling where the head is. */
function headOf({ data, width, height }: Dots): Dots | null {
  const [from, to] = HEAD.map((part) => Math.round(part * height)) as [number, number];
  const isFull = (x: number): boolean => {
    let count = 0;
    for (let y = from; y < to; y++) if (data[(y * width + x) * 4 + 3]! >= 128) count++;
    return count >= (to - from) * FULL;
  };
  let best = { left: 0, wide: 0 };
  for (let x = 0, left = 0; x < width; x++) {
    if (!isFull(x)) left = x + 1;
    else if (x + 1 - left > best.wide) best = { left, wide: x + 1 - left };
  }
  const { left, wide } = best;
  if (wide < TALL / 8) return null;
  const out = new Uint8ClampedArray(wide * height * 4);
  for (let y = 0; y < height; y++) out.set(data.subarray((y * width + left) * 4, (y * width + left + wide) * 4), y * wide * 4);
  return { data: out, width: wide, height };
}

/** How alike two heads are, 1 being the same, with one laid over the other where they are the most alike. */
function alike(one: Dots, other: Dots): number {
  const [from, to] = HEAD.map((part) => Math.round(part * TALL)) as [number, number];
  let best = -1;
  for (let down = -6; down <= 6; down += 2)
    for (let aside = -24; aside <= 24; aside++) {
      const across = Math.round((one.width - other.width) / 2) + aside;
      const [first, last] = [Math.min(0, across), Math.max(one.width, other.width + across)];
      let [count, both, ones, others] = [0, 0, 0, 0];
      const [sumOne, sumOther] = [[0, 0, 0], [0, 0, 0]];
      for (let y = from; y < to; y += 2)
        for (let x = first; x < last; x += 2) {
          const [ox, oy] = [x - across, y - down];
          const i = x >= 0 && x < one.width ? (y * one.width + x) * 4 : -1;
          const j = ox >= 0 && ox < other.width && oy >= 0 && oy < TALL ? (oy * other.width + ox) * 4 : -1;
          const [a, b] = [i === -1 ? 0 : one.data[i + 3]! / 255, j === -1 ? 0 : other.data[j + 3]! / 255];
          if (a < 0.5 && b < 0.5) continue;
          count++;
          for (let c = 0; c < 3; c++) {
            // Where there is nothing of one of them, a grey: it is unlike both light and dark.
            const p = (i === -1 ? 0 : one.data[i + c]!) * a + 128 * (1 - a);
            const q = (j === -1 ? 0 : other.data[j + c]!) * b + 128 * (1 - b);
            sumOne[c]! += p;
            sumOther[c]! += q;
            both += p * q;
            ones += p * p;
            others += q * q;
          }
        }
      if (count === 0) continue;
      for (let c = 0; c < 3; c++) {
        both -= (sumOne[c]! * sumOther[c]!) / count;
        ones -= (sumOne[c]! * sumOne[c]!) / count;
        others -= (sumOther[c]! * sumOther[c]!) / count;
      }
      if (ones > 0 && others > 0) best = Math.max(best, both / Math.sqrt(ones * others));
    }
  return best;
}

const leans = (one: Dots, other: Dots): number => alike(one, other) - alike(one, turned(other));
/** How much more a figure's head is like that of another one than like the same turned round: over 0, both face one way; 0 as well where there is no telling. */
export function leansAs(one: Dots, other: Dots): number {
  const [head, its] = [headOf(one), headOf(other)];
  return head === null || its === null ? 0 : leans(head, its);
}

/**
 * Whether a figure plainly faces the other way than it was to. `like`: another picture of it, and whether that one is to
 * face the same way. Its head has to say so, and all there is at that height: what is taken for the head can be one of
 * two great wings, and what is beside it a staff; a good picture turned away costs more than a wrong one taken.
 */
export const facesWrong = (one: Dots, { of, same }: { readonly of: Dots; readonly same: boolean }): boolean => [leansAs, leans].every((told) => told(one, of) * (same ? 1 : -1) < -SURE);

/** How much of what is under the hem is another way in two pictures of a figure, 0 to 1, with one laid over the other by their heads' middle. */
export function feetApart(one: Dots, other: Dots): number {
  const [from, to] = FEET.map((part) => Math.round(part * TALL)) as [number, number];
  const across = Math.round(headMiddle(one) - headMiddle(other));
  let [seen, off] = [0, 0];
  for (let y = from; y < to; y++)
    for (let x = Math.min(0, across); x < Math.max(one.width, other.width + across); x++) {
      const [i, j] = [x >= 0 && x < one.width ? (y * one.width + x) * 4 : -1, x - across >= 0 && x - across < other.width ? (y * other.width + x - across) * 4 : -1];
      const [a, b] = [i === -1 ? 0 : one.data[i + 3]! / 255, j === -1 ? 0 : other.data[j + 3]! / 255];
      if (a < 0.5 && b < 0.5) continue;
      seen++;
      if (Math.abs(a - b) > 0.5 || [0, 1, 2].some((c) => Math.abs(one.data[i + c]! * a - other.data[j + c]! * b) > 60)) off++;
    }
  return seen === 0 ? 0 : off / seen;
}

/** Whether the feet stay where they are all through a stride. Of a pair of shoes that are the same one foot before looks much like the other: then it is told by the step between, where they pass. */
export const feetStay = ([one, passing, other]: readonly [Dots, Dots, Dots]): boolean => feetApart(one, other) < SAME && feetApart(one, passing) < SAME;

/**
 * The pictures of a stride laid over one another by their heads, for legs and arms that swing move the middle of the
 * whole; and one as large as the other, for a figure in mid-step is not quite as tall. One much smaller than the
 * same step with the other foot was drawn to another scale, and is shown as tall as the largest. `middle` and `head`: from the left, `tall`: from its top to its
 * soles, all in the dots of the one picture they were drawn in.
 */
export function steady(frames: readonly { readonly middle: number; readonly head: number; readonly tall: number }[]): readonly { readonly middle: number; readonly size: number }[] {
  const tallest = Math.max(...frames.map(({ tall }) => tall));
  const sizes = frames.map(({ tall }, i) => (tall / frames[(i + frames.length / 2) % frames.length]!.tall < SCALED ? 1 : tall / tallest));
  /** So many of its dots are one of the largest one's: 1 but for one of another scale. */
  const by = frames.map(({ tall }, i) => tall / tallest / sizes[i]!);
  const aside = frames.reduce((sum, { middle, head }, i) => sum + (middle - head) / by[i]!, 0) / frames.length;
  return frames.map(({ head }, i) => ({ middle: head + aside * by[i]!, size: sizes[i]! }));
}

/** Where the middle of the head is, from the left, by what is there of it and not by its colours. */
export function headMiddle({ data, width, height }: Dots): number {
  let [sum, weight] = [0, 0];
  for (let y = Math.round(HEAD[0] * height); y < Math.round(HEAD[1] * height); y++)
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3]!;
      sum += (x + 0.5) * alpha;
      weight += alpha;
    }
  return weight === 0 ? width / 2 : sum / weight;
}
