import type { Allowance, AllowanceWindow } from '../contracts/vendor-state.ts';
import type { Vendor } from '../contracts/activity.ts';
import { NAMES } from './name-tags.ts';
import { quotaSaid } from './quota.ts';
import { ours, sentences, tr } from '../words/tr.ts';

/**
 * What the list over the room says of a vendor's real allowance: in a word beside the bar where there is no number,
 * and whole, with each of its windows and when it is full again, for whoever hears it and for the hint.
 */

/** In place of a number, in few words. */
const SHORT: Readonly<Record<Exclude<Allowance['state'], 'known'>, string>> = { stale: tr`？`, checking: tr`讀取中`, unknown: tr`讀不到`, 'cut-off': tr`連不上`, 'not-installed': tr`沒安裝`, 'signed-out': tr`沒登入` };
const WHOLE: Readonly<Record<Exclude<Allowance['state'], 'known' | 'stale'>, string>> = {
  checking: tr`正在讀額度`,
  unknown: tr`這次讀不到額度，等一下會再試`,
  'cut-off': tr`連不到它的服務，可能是這個網路擋住了，等一下會再試`,
  'not-installed': tr`這台電腦還沒安裝它的程式`,
  'signed-out': tr`它的程式還沒登入`,
};

/** The time of the day, as the clocks have it. */
export const clock = (at: Date): string => `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;

/** When a window is full again, as people say it: the time today, or the day and the time. */
export function resetWords(resetsAt: string, now: number): string {
  const at = new Date(resetsAt);
  const time = clock(at);
  const today = new Date(now);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (at.toDateString() === today.toDateString()) return time;
  return at.toDateString() === tomorrow.toDateString() ? tr`明天 ${time}` : `${at.getMonth() + 1}/${at.getDate()} ${time}`;
}

const leftOf = ({ label, left }: AllowanceWindow): string => tr`${ours(label)}剩 ${Math.round(left)}%`;
const windowWords = (window: AllowanceWindow, now: number): string =>
  window.resetsAt === null ? leftOf(window) : tr`${ours(window.label)}剩 ${Math.round(window.left)}%（${resetWords(window.resetsAt, now)} 補滿）`;

/** It said that nothing is left, though none of its windows says so: what those tell is from before that. */
const isOver = ({ left, windows }: Pick<Allowance, 'left' | 'windows'>): boolean => left !== null && left <= 0 && !windows.some((window) => window.left <= 0);

/** What a number stands for where it is not the five hours. */
const SPANS: Readonly<Record<AllowanceWindow['id'], string>> = { '5h': '', week: tr`週`, month: tr`月`, other: '' };

/**
 * What the lists show of a vendor's windows. The number is that of the five hours, which says whether one can go on
 * now; what is left of the week is told beside it, in small (`aside`), where the person asks for more. A longer window
 * that is used up stops everything, whatever the five hours say: then there is a word in place of the number (`short`),
 * and beside it which one that is and when it is full again. One without five hours (Grok) shows the least it has, and
 * which it is (`span`).
 */
export function shownOf({ left, windows }: Pick<Allowance, 'left' | 'windows'>, now: number): { readonly left: number; readonly short: string | null; readonly span: string; readonly aside: string | null } {
  if (isOver({ left, windows })) return { left: 0, short: null, span: '', aside: null };
  const least = (all: readonly AllowanceWindow[]): AllowanceWindow | undefined => all.reduce<AllowanceWindow | undefined>((a, b) => (a === undefined || b.left < a.left ? b : a), undefined);
  const hours = windows.find((window) => window.id === '5h');
  const longer = windows.filter((window) => window.id !== '5h');
  const next = least(longer);
  const told = (...parts: (string | null)[]): string | null => parts.filter((part) => part !== null).join(tr`，`) || null;
  if (next !== undefined && next.left <= 0) return { left: 0, short: tr`用完`, span: '', aside: told(tr`${ours(next.label)}用完`, next.resetsAt === null ? null : tr`${resetWords(next.resetsAt, now)} 補滿`) };
  if (hours === undefined) return next === undefined ? { left: left ?? 0, short: null, span: '', aside: null } : { left: next.left, short: null, span: SPANS[next.id], aside: tr`只有${ours(next.label)}額度` };
  // Within five hours the time alone says which day it is.
  const back = hours.left <= 0 && hours.resetsAt !== null ? tr`${clock(new Date(hours.resetsAt))} 補滿` : null;
  return { left: hours.left, short: null, span: '', aside: told(back, next === undefined ? null : leftOf(next)) };
}

/** `short`: null where the number says it; an old number is not known to be so any more, and is told of in `whole` alone. `whole`: one sentence. */
export function allowanceWords(allowance: Allowance, now: number): { short: string | null; whole: string } {
  const { vendor, state, left, windows } = allowance;
  if (state !== 'known' && state !== 'stale') return { short: SHORT[state], whole: tr`${NAMES[vendor]}，${WHOLE[state]}` };
  const each = isOver(allowance) ? [] : windows.map((window) => windowWords(window, now));
  if (state === 'known') return { short: null, whole: [quotaSaid(vendor, shownOf(allowance, now).left), ...each].join(tr`，`) };
  return { short: SHORT.stale, whole: tr`${NAMES[vendor]}，現在剩多少讀不到，比較早之前是${each.length === 0 ? tr`剩 ${Math.round(left ?? 0)}%` : each.join(tr`，`)}` };
}

/** The window that ran out and is full again last, when one is known to have run out: when the vendor can be used again. */
export function backAt(allowance: Allowance | undefined): string | null {
  const out = (allowance?.state === 'known' ? allowance.windows : []).filter((window) => window.left <= 0 && window.resetsAt !== null).map((window) => window.resetsAt!);
  return out.length === 0 ? null : out.reduce((a, b) => (Date.parse(a) > Date.parse(b) ? a : b));
}

/** Which of these that have nothing left has some again first, and when: null where that is not known of any. */
export function firstBack(vendors: readonly Vendor[], allowances: readonly Allowance[]): { readonly vendor: Vendor; readonly at: string } | null {
  const back = vendors.flatMap((vendor) => {
    const at = backAt(allowances.find((one) => one.vendor === vendor));
    return at === null ? [] : [{ vendor, at }];
  });
  return back.length === 0 ? null : back.reduce((a, b) => (Date.parse(b.at) < Date.parse(a.at) ? b : a));
}

/** That a vendor has nothing left, and when it has again. */
export function outWords(vendor: Vendor, allowance: Allowance | undefined, now: number): string {
  const back = backAt(allowance);
  return back === null ? tr`${NAMES[vendor]} 額度用完了，補滿的時間不清楚` : tr`${NAMES[vendor]} 額度用完了，預計 ${resetWords(back, now)} 補滿`;
}

/** That `lead` works by itself, for those who could help (`missed` in `board.ts`) have nothing left; and which of them is back first, where that is known. */
export function aloneWords(lead: Vendor, missed: readonly Vendor[], allowances: readonly Allowance[], now: number): string {
  const first = firstBack(missed, allowances);
  return sentences(tr`隊友的額度都用完了，先由 ${NAMES[lead]} 自己做。`, first !== null && tr`${NAMES[first.vendor]} 預計 ${resetWords(first.at, now)} 補滿。`);
}

/** The allowances of the list with the one who leads first, then the others in their own order. */
export const leadFirst = <T extends { vendor: Vendor }>(rows: readonly T[], lead: Vendor): T[] => [...rows.filter((row) => row.vendor === lead), ...rows.filter((row) => row.vendor !== lead)];
