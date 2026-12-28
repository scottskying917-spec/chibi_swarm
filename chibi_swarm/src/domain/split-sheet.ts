import { clearBehind, isOpen, type Dots } from './cut-out.ts';

/**
 * Takes a picture with several figures apart, one figure to a piece: between two of them there is a strip where only
 * what is behind them is seen, near where the picture would be divided evenly.
 */

/** At least this strong, and a dot is of a figure. */
const THERE = 48;
/** The strip is looked for this far to either side of the even line, as a part of a piece's length. */
const ASIDE = 0.3;
/** So much of the line may be of a figure: a speck, or what a JPEG leaves. More, and two of them touch. */
const CROSSED = 0.01;

/** The middle of the longest stretch from one of these numbers to another that has the least there is: a hair that reaches into the gap is not cut through as long as there is a place beyond it. */
function emptiest(counts: Uint32Array, from: number, to: number): number {
  const least = counts.subarray(from, to + 1).reduce((a, b) => Math.min(a, b));
  let [best, at]: [number, number] = [-1, from];
  for (let i = from; i <= to; i++) {
    if (counts[i] !== least) continue;
    let end = i;
    while (end < to && counts[end + 1] === least) end++;
    if (end - i > best) [best, at] = [end - i, Math.round((i + end) / 2)];
    i = end;
  }
  return at;
}

/** Where to divide what these numbers tell of into so many: in the widest strip near each even line that is empty enough; null where there is none. */
function lines(counts: Uint32Array, into: number, most: number): readonly number[] | null {
  const each = counts.length / into;
  const found: number[] = [];
  for (let n = 1; n < into; n++) {
    const [from, to] = [Math.round(each * (n - ASIDE)), Math.round(each * (n + ASIDE))];
    let [best, at]: [number, number] = [-1, 0];
    // The widest strip is the one between two figures; a narrow one may be between a figure and what floats beside it.
    for (let i = from; i <= to; ) {
      if (counts[i]! > most) {
        i++;
        continue;
      }
      let end = i;
      while (end < to && counts[end + 1]! <= most) end++;
      if (end - i > best) [best, at] = [end - i, emptiest(counts, i, end)];
      i = end + 1;
    }
    if (best < 0) return null;
    found.push(at);
  }
  return found;
}

function piece({ data, width }: Dots, left: number, top: number, right: number, bottom: number): Dots {
  const [w, h] = [right - left, bottom - top];
  const its = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) its.set(data.subarray(((top + y) * width + left) * 4, ((top + y) * width + right) * 4), y * w * 4);
  return { data: its, width: w, height: h };
}

/**
 * The pieces, from the top row to the lowest and in each from the left, with what was behind them taken away. In the
 * place of a piece `touch`: it cannot be told apart from the one beside it; `busy`: there is no telling what is behind them all.
 */
export function splitSheet(sheet: Dots, rows: number, columns: number): readonly (Dots | 'touch' | 'busy')[] {
  const { width, height } = sheet;
  const dots = { data: sheet.data.slice(), width, height };
  const none = (why: 'touch' | 'busy', count: number): readonly (typeof why)[] => new Array<typeof why>(count).fill(why);
  // All of it at once: what is behind is one and the same, and is known best by the whole rim.
  if (!isOpen(dots) && !clearBehind(dots, false, [])) return none('busy', rows * columns);
  const isFigure = (x: number, y: number): boolean => dots.data[(y * width + x) * 4 + 3]! >= THERE;
  const down = new Uint32Array(height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (isFigure(x, y)) down[y]! += 1;
  const cuts = lines(down, rows, width * CROSSED);
  if (cuts === null) return none('touch', rows * columns);
  const levels = [0, ...cuts, height];
  return Array.from({ length: rows }).flatMap((_, row): readonly (Dots | 'touch' | 'busy')[] => {
    const [top, bottom] = [levels[row]!, levels[row + 1]!];
    const across = new Uint32Array(width);
    for (let y = top; y < bottom; y++) for (let x = 0; x < width; x++) if (isFigure(x, y)) across[x]! += 1;
    const its = lines(across, columns, (bottom - top) * CROSSED);
    if (its === null) return none('touch', columns);
    const sides = [0, ...its, width];
    return Array.from({ length: columns }, (_, column) => piece(dots, sides[column]!, top, sides[column + 1]!, bottom));
  });
}
