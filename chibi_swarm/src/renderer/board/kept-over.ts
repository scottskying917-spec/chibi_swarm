import type { Vendor } from '../../contracts/activity.ts';
import { VENDORS } from '../../contracts/activity.ts';
import { Board } from '../../contracts/board.ts';
import { inOurs } from '../../domain/board.ts';
import { NO_WISH } from '../../domain/proposal.ts';
import type { Left } from './board-draft.ts';
import type { Wished } from './wish-drawer.tsx';

/**
 * What the person has not saved of the board, over the page being opened anew, as it is for another language: until the
 * window closes. The board's own names come back in the language of now.
 */
export type OnBoard = { readonly left: Left | null; readonly wished: Wished };
export const NOTHING_WISHED: Wished = { wish: NO_WISH, leftOut: new Set() };

export const printOnBoard = ({ left, wished }: OnBoard): string | null => (left === null && wished === NOTHING_WISHED ? null : JSON.stringify({ left, wish: wished.wish, leftOut: [...wished.leftOut] }));

export function parseOnBoard(text: string | null): OnBoard {
  try {
    const { left, wish, leftOut } = JSON.parse(text ?? '') as { readonly left: Left | null; readonly wish: Wished['wish']; readonly leftOut: readonly Vendor[] };
    return {
      left: left === null ? null : { id: String(left.id), board: inOurs(Board.parse(left.board)), saved: inOurs(Board.parse(left.saved)) },
      wished: { wish: { ...NO_WISH, ...wish }, leftOut: new Set(VENDORS.filter((vendor) => leftOut.includes(vendor))) },
    };
  } catch {
    return { left: null, wished: NOTHING_WISHED };
  }
}
