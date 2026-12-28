import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Board, Pick } from '../contracts/board.ts';
import type { Conclusion } from '../contracts/chat.ts';
import { plainLine } from '../contracts/plain-text.ts';
import type { Allowance, VendorState } from '../contracts/vendor-state.ts';
import { aloneOf, atMeeting, leadersOf, leadPick, offeredPick, usedUp } from './board.ts';
import { NAMES } from './name-tags.ts';
import { backAt, resetWords } from './quota-words.ts';
import { inAll, tr } from '../words/tr.ts';

/** A meeting the person calls (「開會」): who can come to it, what it is called, and what it came to in plain words. */

/** What there is to know of the four for that; `now` is the time it is told at. */
export type Standing = { readonly vendors: readonly VendorState[]; readonly allowances: readonly Allowance[]; readonly now: number };

/** Why one of the four cannot do anything just now. `out`: that much is known; otherwise it has not been looked at yet. */
export type Trouble = { readonly out: boolean; readonly short: string; readonly whole: string };
export function troubleOf(vendor: Vendor, { vendors, allowances, now }: Standing): Trouble | null {
  const state = vendors.find((one) => one.vendor === vendor);
  if (state === undefined || state.checkedAt === null) return { out: false, short: tr`還在檢查`, whole: tr`還在檢查 ${NAMES[vendor]} 能不能用` };
  if (!state.installed) return { out: true, short: tr`還沒安裝`, whole: tr`這台電腦還沒安裝 ${NAMES[vendor]} 的程式` };
  if (state.signedIn === 'no') return { out: true, short: tr`還沒登入`, whole: tr`${NAMES[vendor]} 的程式還沒登入` };
  if (state.updating === true) return { out: true, short: tr`更新中`, whole: tr`${NAMES[vendor]} 正在換成新版，好了會自己回來` };
  const allowance = allowances.find((one) => one.vendor === vendor);
  if (!usedUp(allowance)) return null;
  const back = backAt(allowance);
  return { out: true, short: tr`額度用完`, whole: back === null ? tr`${NAMES[vendor]} 的額度用完了` : tr`${NAMES[vendor]} 的額度用完了，${resetWords(back, now)} 恢復` };
}

/** One of the four who may come, with the model it comes with. `trouble`: why it cannot. */
export type Guest = { readonly pick: Pick; readonly trouble: Trouble | null };
/** Who may come to a meeting on this board, always in the same order: whoever leads on it is one like the others there, and need not come (the person's word, 2026-12-28). */
export function calledOn(board: Board, standing: Standing): { readonly lead: Vendor; readonly guests: readonly Guest[] } {
  const lead = (leadPick(board, standing.vendors, standing.allowances) ?? leadersOf(board, standing.vendors)[0]!).vendor;
  const guests = VENDORS.map((vendor) => ({ pick: offeredPick(atMeeting(board, vendor), standing.vendors), trouble: troubleOf(vendor, standing) }));
  return { lead, guests };
}
/** Those who come: every one who can and whom the person has not left out. */
export const comingOf = (guests: readonly Guest[], leftOut: ReadonlySet<Vendor>): readonly Vendor[] => guests.flatMap(({ pick, trouble }) => (trouble === null && !leftOut.has(pick.vendor) ? [pick.vendor] : []));
/** Who of those who come puts together what was said. They take turns, for a meeting has no fixed lead (the person's word, 2026-12-28): the next of them after `last`, who did it the last time; null while nobody comes. */
export function hostOf(coming: readonly Vendor[], last: Vendor | null): Vendor | null {
  const after = last === null ? 0 : VENDORS.indexOf(last) + 1;
  return [...VENDORS.slice(after), ...VENDORS.slice(0, after)].find((vendor) => coming.includes(vendor)) ?? null;
}
/** `host`: who of those who come puts together what they say; `lead`: whom the board has lead, who need not be there and is asked again once it is over. */
export type Led = { readonly host: Vendor; readonly lead: Vendor };
/** So many have to come: one alone has nobody to talk with. */
export const COME_LEAST = 2;
/** Why there is no meeting where too few can come: with one vendor alone that does not pass by itself. */
export const tooFewWords = (vendors: readonly VendorState[]): string => (aloneOf(vendors) === null ? tr`現在能參加的不到兩位，開不成會` : tr`要兩家以上的 AI 才能一起討論。到「串接 AI」再接一家就可以了。`);
/** Whether too few can come, as far as is known. */
export const tooFew = (guests: readonly Guest[]): boolean => guests.filter(({ trouble }) => trouble?.out !== true).length < COME_LEAST;

const TITLE_MOST = 40;
/** No title of a conversation is longer, as a computer counts: one sign of several joined together counts for many. */
const TITLE_UNITS_MOST = 120;
const signs = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' });
/** What the conversation of a meeting is called: the first words of what is asked, on one line. */
export function meetingTitle(question: string): string {
  const whole = [...signs.segment(plainLine(question).trim())].map(({ segment }) => segment);
  const titled = (count: number): string => tr`會議：${count === whole.length ? whole.join('') : `${whole.slice(0, count).join('').trimEnd()}…`}`;
  let count = whole.length <= TITLE_MOST ? whole.length : TITLE_MOST - 1;
  while (count > 0 && titled(count).length > TITLE_UNITS_MOST) count -= 1;
  return titled(count);
}

const line = (text: string): string => text.replace(/\s+/g, ' ').trim();
/** What the person says when they choose one of the ways the four do not agree on. */
export const choiceWords = (about: string, name: string): string => tr`關於「${line(about)}」：用「${name}」，照這個做。`;
/** The same in each of the three languages: the conversation has it in the one of then. */
const CHOICES = inAll('關於「{0}」：用「{1}」，照這個做。');
/** Which way was chosen for each thing they did not agree on, by the message that followed; null where it says nothing of it. */
export function chosenIn(differ: Conclusion['differ'], message: string): readonly (number | null)[] {
  const said = new Set(message.split('\n').map((one) => one.trim()));
  return differ.map(({ about, ways }) => {
    const at = ways.findIndex(({ name }) => CHOICES.some((words) => said.has(words.replace(/\{([01])\}/g, (_, which) => (which === '0' ? line(about) : name)))));
    return at < 0 ? null : at;
  });
}

/** So long a time, as a clock counts it: minutes and seconds. */
export function clockWords(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The advice in two: as far as its first sentence, and what comes after. */
export function firstSentence(text: string): readonly [string, string] {
  const end = /[。！？!?]+[」』）)]*|\.(?=\s|$)|\n/.exec(text);
  const at = end === null ? text.length : end.index + end[0].length;
  return [text.slice(0, at), text.slice(at)];
}

export const AGREED = tr`大家都同意`;
export const DIFFERS = tr`意見不同，你來選`;
/** The name of a way, and whether the leading one would take it. */
export const wayName = ({ name, advised }: { readonly name: string; readonly advised: boolean }): string => (advised ? tr`${name}（建議）` : name);

/** All a discussion came to as plain lines: for copying it, for looking for words in it, and for another one who leads. */
export function conclusionWords({ advice, agreed, differ }: Conclusion): string {
  const ways = differ.flatMap(({ about, ways: each }) => [
    line(about),
    ...each.flatMap((way) => [`- ${wayName(way)}${way.who.length === 0 ? '' : tr`：${way.who.map((vendor) => NAMES[vendor]).join(tr`、`)}`}`, ...way.good.map((one) => tr`  ＋ ${line(one)}`), ...way.bad.map((one) => tr`  － ${line(one)}`)]),
  ]);
  return [advice.trim(), ...(agreed.length === 0 ? [] : ['', AGREED, ...agreed.map((one) => `- ${line(one)}`)]), ...(ways.length === 0 ? [] : ['', DIFFERS, ...ways])].join('\n');
}
