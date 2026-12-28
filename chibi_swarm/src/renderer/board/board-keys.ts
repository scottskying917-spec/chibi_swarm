import { SEATS_MOST, VOICES_MOST, type Board, type Seat } from '../../contracts/board.ts';
import { canCopy, copyAdded, helperRemoved, isOwn, switched, type NoMore } from '../../domain/board-edit.ts';
import { tr } from '../../words/tr.ts';

/** The few keys the board has beside those that go about on it: a seat is copied, put there once more and taken off, and what was done last is taken back. */
export type Asks = 'copy' | 'paste' | 'remove' | 'back';
const LETTERS: Readonly<Record<string, Asks>> = { c: 'copy', v: 'paste', z: 'back' };
/** What a key asks of the board; null for one that is not for it. By the letter that is written, wherever the keyboard has it. */
export function askedByKey({ key, ctrl, shift, alt }: { readonly key: string; readonly ctrl: boolean; readonly shift: boolean; readonly alt: boolean }): Asks | null {
  if (shift || alt) return null;
  const letter = key.toLowerCase();
  if (ctrl) return Object.hasOwn(LETTERS, letter) ? LETTERS[letter]! : null;
  return key === 'Delete' ? 'remove' : null;
}

/** Where something is written these keys are for the writing. */
const WRITTEN = 'input, textarea, select, [contenteditable="true"]';
/** What is open over a page and waits for a press of its own. */
const OPEN = '[role="menu"], [role="dialog"], [role="alertdialog"]';
/** Something is in the hand: a block, the board itself, or one of those that take over. */
const HELD = '[data-held], [data-dragged]';
const hasNow = (within: ParentNode, what: string): boolean => [...within.querySelectorAll(what)].some((one) => one.closest('[inert]') === null);

/** Whether a key pressed now comes to the board's page: that is there to be used, and nothing is written. */
export const comesToBoard = (board: Element, target: EventTarget | null): boolean => board.closest('[inert]') === null && !(target instanceof Element && target.closest(WRITTEN) !== null);
/** Whether it is for the board itself: nothing is open over it or in the hand. */
export const isFree = (board: Element): boolean => !hasNow(document, OPEN) && !hasNow(board, HELD);

/** The block that has the keyboard, where the person sees that it does: one that only the mouse was at shows nothing of it. */
export const shownAtKeyboard = (board: Element): HTMLElement | null => board.querySelector<HTMLElement>('.board-map [data-seat]:focus-visible');

/** Whether words of this part of the page are marked: it is those that are to be copied then. */
export function hasMarked(part: Element): boolean {
  const marked = getSelection();
  return marked !== null && part.contains(marked.anchorNode) && String(marked) !== '';
}

/** What is told of a seat that was to be copied. */
export const copyWords = (seat: Seat): string =>
  canCopy(seat) ? tr`已經複製「${seat.name}」，按 Ctrl+V 貼上` : seat.kind === 'controller' ? tr`主控只能有一位，不能複製` : tr`「${seat.name}」是一整組，只能複製裡面的席位`;

/** What came of a key: the board as it is then, the very same where nothing could be done, what is told of it, and a new seat that is picked now, by its id. */
export type Done = { readonly board: Board; readonly words: string; readonly seat: string | null };

const NO_MORE: Readonly<Record<NoMore, string>> = { full: tr`分工板最多放 ${SEATS_MOST} 個方塊`, voices: tr`「一起討論」最多 ${VOICES_MOST} 位，不能再貼`, 'no-talk': tr`板子上沒有「一起討論」，沒有地方貼` };
/** The seat that was copied, once more beside the one that is picked. */
export function pastedOn(board: Board, copied: Seat, picked: string | null): Done {
  const more = copyAdded(board, copied, picked);
  if ('no' in more) return { board, words: NO_MORE[more.no], seat: null };
  return { board: more.board, words: tr`已經貼上「${more.board.seats.find(({ id }) => id === more.id)!.name}」`, seat: more.id };
}

/** Takes a seat off the board; one that came with it cannot be, and is switched off instead. */
export function removedFromBoard(board: Board, seat: Seat): Done {
  if (seat.kind === 'controller') return { board, words: tr`主控不能刪除，只能換人`, seat: null };
  if (isOwn(seat) || seat.kind === 'talk') return { board: helperRemoved(board, seat.id), words: tr`已經移除「${seat.name}」`, seat: null };
  const off = switched(board, seat.id, false);
  return { board: off, words: off === board ? tr`「${seat.name}」原本就有，不能刪除，現在是關掉的` : tr`「${seat.name}」原本就有，不能刪除，已經先關掉`, seat: null };
}
