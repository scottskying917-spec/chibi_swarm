import { cutOut, type Dots, type NoCut } from './cut-out.ts';
import { footOf, standOn, type Stand } from './stand.ts';

/**
 * A piece of furniture out of the picture an image AI made of it: what is behind it taken away, and how it is to stand
 * on its tiles. Nothing here draws or reads: it is told the dots.
 */

/** `rim`: it goes on beyond the picture. `no-foot`: it does not stand on a floor that is seen as the room's is. */
export type NoPiece = NoCut | 'rim' | 'no-foot';
/** The piece by itself, nothing around it, and how it is drawn. */
export type CutPiece = { readonly dots: Dots; readonly stand: Stand };

/** So far a dot's green is over its other colours, and so large a part of it that is: of the green of the ground, and of no plant's. */
const [OVER, PART] = [60, 0.6];
/** So many dots around such a one still have some of it. */
const NEAR = 2;
const overIn = (data: Uint8ClampedArray, dot: number): number => data[dot * 4 + 1]! - Math.max(data[dot * 4]!, data[dot * 4 + 2]!);

/**
 * What is left of a green ground in the narrow gaps of a thing, between legs or bars, is taken away. Of a figure that
 * could be the green of a dress and stays (`cut-out.ts`); a piece of furniture is asked for without any such green.
 */
function withoutGreen({ data, width, height }: Dots): void {
  const left: number[] = [];
  for (let dot = 0; dot < width * height; dot++) if (data[dot * 4 + 3]! > 0 && overIn(data, dot) > Math.max(OVER, PART * data[dot * 4 + 1]!)) left.push(dot);
  for (const dot of left) data[dot * 4 + 3] = 0;
  for (const dot of left) {
    const [x, y] = [dot % width, Math.floor(dot / width)];
    for (let ny = Math.max(0, y - NEAR); ny <= Math.min(height - 1, y + NEAR); ny++)
      for (let nx = Math.max(0, x - NEAR); nx <= Math.min(width - 1, x + NEAR); nx++) {
        const near = ny * width + nx;
        const over = overIn(data, near);
        if (over > 0) data[near * 4 + 1] = data[near * 4 + 1]! - over;
      }
  }
}
/** Whether the ground of the picture is such a green: only then none of it belongs to the piece. */
function isOnGreen({ data, width, height }: Dots): boolean {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1];
  return corners.filter((dot) => data[dot * 4 + 3]! > 0 && overIn(data, dot) > Math.max(OVER, PART * data[dot * 4 + 1]!)).length >= 3;
}

/** The dots given are changed. `tiles`: what it is to stand on. */
export function pieceIn(dots: Dots, tiles: readonly [number, number]): CutPiece | NoPiece {
  const onGreen = isOnGreen(dots);
  const cut = cutOut(dots);
  if (typeof cut === 'string') return cut;
  const { x, y, w, h } = cut.box;
  if (x === 0 || y === 0 || x + w >= dots.width || y + h >= dots.height) return 'rim';
  if (onGreen) withoutGreen(dots);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) data.set(dots.data.subarray(((y + row) * dots.width + x) * 4, ((y + row) * dots.width + x + w) * 4), row * w * 4);
  const alone = { data, width: w, height: h };
  const foot = footOf(alone);
  return foot === null ? 'no-foot' : { dots: alone, stand: standOn(alone, foot, tiles) };
}
