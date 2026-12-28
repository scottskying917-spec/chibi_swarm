import { drawPart, partsOf, type MiniPart, type MiniView, type MiniWear } from './engine/mini.js';

/** All the parts of one of the little ones, seen one way, on one picture: drawn once, and put together anew for every frame (`renderer/mini-figures.ts`). */

/** Where a part is on the picture. Its drawings (the mouth has many) lie wherever there was room: `at` has the corner of each. In dots. */
export type SheetPart = { readonly at: readonly (readonly [x: number, y: number])[]; readonly w: number; readonly h: number; /** The point it turns about, from its corner. */ readonly px: number; readonly py: number };
export type SheetPlan = { readonly w: number; readonly h: number; readonly parts: Readonly<Partial<Record<MiniPart, SheetPart>>> };
export type MiniSheet = SheetPlan & { readonly picture: ImageBitmap };

/** How many dots a point of the figure has (it is 300 high): in the largest room on a fine screen it is not seen larger. */
export const DOTS = 1;
/** Clear ground between two parts: a picture seen small mixes what lies side by side. */
const CLEAR = 6;
const WIDE = 512;

/** Where everything goes: rows from the top, the highest first. */
export function planOf(look: MiniWear, view: MiniView, dots: number = DOTS): SheetPlan {
  const all = partsOf(look, view).flatMap(({ part, w, h, px, py, frames }) => Array.from({ length: frames }, (_, frame) => ({ part, frame, w: Math.ceil(w * dots), h: Math.ceil(h * dots), px: px * dots, py: py * dots })));
  const parts: Partial<Record<MiniPart, { at: [number, number][]; w: number; h: number; px: number; py: number }>> = {};
  let [x, y, row] = [CLEAR, CLEAR, 0];
  let wide = 0;
  for (const { part, frame, w, h, px, py } of all.sort((a, b) => b.h - a.h || a.frame - b.frame)) {
    if (x > CLEAR && x + w + CLEAR > WIDE) [x, y, row] = [CLEAR, y + row + CLEAR, 0];
    (parts[part] ??= { at: [], w, h, px, py }).at[frame] = [x, y];
    x += w + CLEAR;
    wide = Math.max(wide, x);
    row = Math.max(row, h);
  }
  return { w: wide, h: y + row + CLEAR, parts };
}

export function drawSheet(look: MiniWear, view: MiniView, dots: number = DOTS): MiniSheet {
  const plan = planOf(look, view, dots);
  const canvas = new OffscreenCanvas(plan.w, plan.h);
  // The page need not wait for the graphics card while somebody walks.
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  for (const [part, { at, w, h }] of Object.entries(plan.parts) as [MiniPart, SheetPart][])
    for (const [frame, [x, y]] of at.entries()) {
      pen.save();
      pen.beginPath();
      pen.rect(x, y, w, h);
      pen.clip();
      pen.translate(x, y);
      pen.scale(dots, dots);
      drawPart(pen, look, view, part, frame);
      pen.restore();
    }
  return { ...plan, picture: canvas.transferToImageBitmap() };
}
