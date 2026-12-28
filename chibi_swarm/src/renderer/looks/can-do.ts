import type { Vendor } from '../../contracts/activity.ts';
import { PAINTERS, type Hand } from '../../contracts/drawing.ts';
import type { Allowance, VendorState } from '../../contracts/vendor-state.ts';
import { usable, usedUp } from '../../domain/board.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { tr } from '../../words/tr.ts';

/** Who can do something for the person just now. */

/**
 * Who is not offered for now where a picture, a character or a room is made: the person's word of 27 December 2026.
 * Grok took two and a half minutes for a character, and had no room after six. What it drew before stays, and its seat
 * on the board is the person's own.
 */
const NOT_NOW: readonly Vendor[] = ['grok'];
export const isAskable = (hand: Vendor | Hand): boolean => hand === 'gemini-web' || !NOT_NOW.includes(hand);
/** The programs of theirs that draw. */
const DRAWING = PAINTERS.filter(isAskable);

type Now = { readonly vendors: readonly VendorState[]; readonly allowances: readonly Allowance[] };
/** Its state, once that has been looked at. */
const knownOf = (vendor: Vendor, vendors: readonly VendorState[]): VendorState | undefined => vendors.find((one) => one.vendor === vendor && one.checkedAt !== null);

/** Why this one cannot do anything just now; null: nothing speaks against it. */
export function cannotDo(vendor: Vendor, vendors: readonly VendorState[], allowances: readonly Allowance[]): string | null {
  const state = knownOf(vendor, vendors);
  if (state === undefined) return tr`確認中`;
  if (!usable(state)) return tr`還沒串接`;
  if (state.updating === true) return tr`更新中`;
  return usedUp(allowances.find((one) => one.vendor === vendor)) ? tr`額度用完` : null;
}
/** The same of drawing. The page on the web is always there: the person can press on it themselves. */
export const cannotDraw = (hand: Hand, vendors: readonly VendorState[], allowances: readonly Allowance[]): string | null => (hand === 'gemini-web' ? null : cannotDo(hand, vendors, allowances));

export const HAND_NAMES: Readonly<Record<Hand, string>> = { gemini: NAMES.gemini, gpt: NAMES.gpt, grok: NAMES.grok, 'gemini-web': tr`Gemini 網頁版` };
/** A sentence with one of these names in it: after one that ends in the app's own language there is no gap, as there is after a foreign one. */
export const closed = (sentence: string): string => sentence.replace(/(網頁版|ウェブ版) (?=[^\s\w])/g, '$1');

/** None of the programs can: the page on the web is what is left. */
export const onlyPage = ({ vendors, allowances }: Now): boolean => DRAWING.every((one) => knownOf(one, vendors) !== undefined && cannotDo(one, vendors, allowances) !== null);
/** Whether one of them could, once the person has it ready. */
export const canGetReady = ({ vendors }: Now): boolean => DRAWING.some((one) => !usable(knownOf(one, vendors)));
/** The one the person chose, if that one can; else the first of the programs that can; else the page on the web, which is there for that. Null: it is still being looked at who can. */
export function handOf(chosen: Hand | null, now: Now): Hand | null {
  if (chosen !== null && isAskable(chosen) && cannotDraw(chosen, now.vendors, now.allowances) === null) return chosen;
  return DRAWING.find((one) => cannotDraw(one, now.vendors, now.allowances) === null) ?? (onlyPage(now) ? 'gemini-web' : null);
}
