import type { MiniView, MiniWear } from './engine/mini.js';
import { drawSheet, type MiniSheet } from './sheet.ts';

/** Draws the parts of the little ones away from the page, which never stands still for it. It needs no more than its own small drawing program. */
export type SheetAsked = { readonly n: number; readonly look: MiniWear; readonly view: MiniView };
export type SheetSaid = { readonly n: number; readonly sheet: MiniSheet | null };

type Outside = { onmessage: ((event: MessageEvent<SheetAsked>) => void) | null; postMessage(said: SheetSaid, given: Transferable[]): void };
const outside = globalThis as unknown as Outside;

outside.onmessage = ({ data: { n, look, view } }) => {
  try {
    const sheet = drawSheet(look, view);
    outside.postMessage({ n, sheet }, [sheet.picture]);
  } catch (error) {
    console.error(error);
    outside.postMessage({ n, sheet: null }, []);
  }
};
