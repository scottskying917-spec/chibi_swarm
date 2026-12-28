import type { Vendor } from '../contracts/activity.ts';
import type { Board } from '../contracts/board.ts';
import { isFilm, type Attached, type ChatEventOf, type ChatRecord } from '../contracts/chat.ts';
import { DRAW_WORDS_MOST } from '../contracts/drawing.ts';
import { hasAddress, hasWholePath } from '../contracts/plain-text.ts';
import type { TurnLog } from './chat-view.ts';
import { ranOutIn, sinceTold } from './handover.ts';
import { NAMES } from './name-tags.ts';
import { backAfter, type Spent } from './pictures-spent.ts';
import { sentences, tr } from '../words/tr.ts';

/**
 * A picture for a conversation made on Gemini's page on the web, where the one who was to make it has no allowance for
 * pictures left: whether that is offered under the last turn, with what, and what is said of it. Nobody tells the app of
 * that allowance, so it is read off the turn as it is on record: who was to make a picture, and in what words they gave it up.
 */

/** The tools for making pictures of those who lead, as their programs name them (`acp.ts`, `codex.ts`). */
const PICTURE_TOOLS: ReadonlySet<string | null> = new Set(['generate_image', 'image_gen', 'image_edit', 'ImageGen', 'ImageEdit']);

/** An allowance for pictures, or how many there may be. How large one may be, or how long the words, is another matter. */
const ALLOWANCE = /quota|resource.?exhausted|\b429\b|exhausted your capacity|rate.?limit|usage limit|\bcredits?\b|\b(?:image|picture|generation|daily|weekly|monthly) limit|額度|额度|配額|配额|次[數数]|(?:圖|图|畫|画|產生|生成|每日|今日)(?:(?!大小|尺寸|檔案|文件|長度|字數|解析度|サイズ|文字)[^，。]){0,8}上限|利用枠|クォータ/i;
/** That there is nothing left of it. That it was only spoken of, as 「這次用掉一點額度」 or "a limit of 10 a minute", is not enough. */
const AT_ITS_END = /用[完盡尽光]|耗[盡尽]|不[夠够足]|[沒没]有?[^，。]{0,6}(?:額度|额度|配額|配额|次[數数])|(?:額度|额度|配額|配额|次[數数])[^，。]{0,4}[沒没]有?了|[達达]到|已?達|已[滿满]|到[^，。]{0,8}上限|超[過过出]|剩\s*0|exhaust|exceed|\breach|\bhit\b|\b(?:out|short) of\b|\bran out\b|used up|rate.?limited|\bno (?:\w+ ){0,3}(?:left|remaining)\b|\bno (?:more|remaining)\b|\benough\b|insufficient|\b429\b|使い切|達し|超え|足り/i;
/** Or that it is back only later: with a time, for every allowance comes back some day. */
const BACK_LATER = /(?:\d|才|後|后|明[天日]|稍|tomorrow|\bafter\b|\buntil\b|\bin\b|まで|あと).*(?:恢[復复]|重置|補滿|\breset|リセット|回復)|(?:恢[復复]|重置|補滿|\breset|リセット|回復).*(?:\d|明[天日]|tomorrow|\bafter\b|\bin\b)/i;
/** An allowance is spoken of here because there is some of it left, because it was not touched or is not the reason, or as what may be one day. */
const NOT_SPENT = new RegExp(
  [
    /還(?:很)?夠|还(?:很)?够|(?<!不|沒有|没有)足[夠够]|充足|還有很多|还有很多|還剩(?!\s*0)|还剩(?!\s*0)/,
    /[沒没未]有?(?:用|耗|超|[達达]|碰|到|扣|消耗|使用|動|动|花|影[響响])|不(?:會|会|算|計|计)?(?:用[^完盡尽光]|扣|消耗|使用|占|佔|影[響响]|[計计]入)/,
    /不是.{0,8}(?:額度|额度|配額|配额)|(?:額度|额度|配額|配额).{0,4}(?:無關|无关|正常)|[沒没]有?[^，。]{0,6}(?:額度|额度|配額|配额)的?(?:問題|问题)/,
    /如果|假如|[萬万]一|要是|若(?![無无干])|(?:快|即將|即将|差點|差点|差不多|接近)[^，。]{0,3}(?:用[完盡尽光]|耗[盡尽]|[達达]到)|每[^，。\d]{0,3}\d*[^，。]{0,6}(?:重置|恢[復复]|補滿)/,
    /まだ(?:残|余)|残って|十分|もし|場合|(?:使い切っ|達し|超え|切れ)たら|(?:使い切って|達して|超えて|消費して|使って)い?(?:ない|ません)/,
    /(?<!(?:\bnot|n['’]t)\b.{0,20})\benough\b|\bplenty\b|\bnot (?:because of |due to |about |over )?(?:a |the |your |any )?(?:\w+ )?(?:quota|rate.?limit|usage limit)|\bwithin (?:the |your )?(?:\w+ )?(?:quota|limit)/,
    /(?:\bnot|n['’]t|\bnever)\b (?:\w+ )?(?:hit|reach|count|use[ds]?|exceed|touch|affect|consum|take)\w*\b(?:(?!\b(?:because|as|since|but)\b).){0,40}(?:quota|limit|allowance|credit)/,
    /\bif\b|\bin case\b|\b(?:almost|nearly|close to|about to)\b|\bresets? (?:every|each|daily|weekly|monthly)|\b(?:every|each) .{0,20}\bresets?\b/,
  ]
    .map(({ source }) => source)
    .join('|'),
  'i',
);
/** What was said of the allowance for pictures that is used up, but for the parts of sentences that say it is not: 「聊天的額度還夠，畫圖的額度用完了」. Null: nothing of the kind in any one sentence. */
export function saidSpent(words: string, at: number): Spent | null {
  const said = words.split(/(?<=[。．！!？?；;\n]|\.(?=\s|$))/).map((sentence) =>
    sentence
      .split(/(?<=[，,、])/)
      .filter((part) => !NOT_SPENT.test(part))
      .join(''),
  );
  return said.some((sentence) => ALLOWANCE.test(sentence) && (AT_ITS_END.test(sentence) || BACK_LATER.test(sentence))) ? backAfter(said.join(''), at) : null;
}

/** What is offered. `until`: when the allowance is back, where that was said. `words`: what was to be made. `pictures`: what the person sent with their message. */
export type PageOffer = { readonly turn: number; readonly vendor: Vendor; readonly until: string | null; readonly words: string; readonly pictures: readonly PersonsPicture[] };
export type PersonsPicture = Extract<Attached, { is: 'picture' }>;
/** Where nobody said when it is back, it is taken to be so after this long: none of the four counts pictures by more than a week. */
const BACK_AFTER = 7 * 86_400_000;

type SpentBy = Spent & { readonly vendor: Vendor; readonly at: string; readonly task: string | null };
/** By a teammate whose part of the work is pictures: what it came back with. */
function bySeat({ events }: TurnLog, board: Board): SpentBy | null {
  const voices = new Set(events.flatMap((e) => (e.type === 'discussion' ? e.voices.map(({ ask }) => ask) : [])));
  // Each call is told of anew whenever something of it changes: the last word counts.
  const calls = new Map<string, ChatEventOf<'teammate'>>();
  for (const e of events) if (e.type === 'teammate' && !voices.has(e.ask)) calls.set(e.ask, e);
  for (const { seat, state, answer, vendor, at, task } of [...calls.values()].toReversed()) {
    if ((state !== 'done' && state !== 'failed') || answer === null || board.seats.find(({ id }) => id === seat)?.kind !== 'picture') continue;
    const spent = saidSpent(answer, Date.parse(at));
    if (spent !== null) return { vendor, at, ...spent, task };
  }
  return null;
}
/** By the one who leads: it went for its own tool, and says after that why nothing came of it. */
function byLead({ events, vendor }: TurnLog): SpentBy | null {
  const from = events.findIndex((e) => e.type === 'tool' && e.by === null && PICTURE_TOOLS.has(e.name));
  if (from < 0 || vendor === null) return null;
  const said = events.slice(from + 1).flatMap((e) => (e.type === 'text' ? [e] : []));
  const at = said.at(-1)?.at;
  if (at === undefined) return null;
  const spent = saidSpent(said.map(({ text, message }, i) => (i > 0 && said[i - 1]!.message !== message ? `\n${text}` : text)).join(''), Date.parse(at));
  return spent === null ? null : { vendor, at, ...spent, task: null };
}

/**
 * What Gemini's page on the web is offered for: the last turn is over, it was to make a picture and shows none, and what
 * was said of that is that the allowance for pictures is used up. Null: nothing. A film is no picture.
 */
export function pageOffer(turns: readonly TurnLog[], board: Board, now: number): PageOffer | null {
  const turn = turns.at(-1);
  if (turn === undefined || turn.number === null || !turn.events.some((e) => e.type === 'turn-ended')) return null;
  if (turn.onPage.length > 0 || turn.events.some((e) => e.type === 'pictures' && e.pictures.some(({ type }) => !isFilm(type)))) return null;
  const spent = bySeat(turn, board) ?? byLead(turn);
  if (spent === null || now >= (spent.until === undefined ? Date.parse(spent.at) + BACK_AFTER : Date.parse(spent.until))) return null;
  // What a turn begins with that was to take over from another one is no word of the person's: that is in the one before. Of any other turn, words that are gone are gone.
  const asked = turns.findLast(({ prompt }) => prompt === null || ranOutIn(prompt.text) === null)?.prompt;
  // A place on this computer or an address that a model wrote down for its teammate does not go out by itself: the person's own words stand there then.
  const task = spent.task === null || hasWholePath(spent.task) || hasAddress(spent.task) ? null : spent.task;
  const words = task ?? asked?.text ?? '';
  return { turn: turn.number, vendor: spent.vendor, until: spent.until ?? null, words: words.slice(0, DRAW_WORDS_MOST), pictures: (asked?.attached ?? []).filter((one) => one.is === 'picture') };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** In about how long that is, in one number. */
function inAbout(until: string, now: number): string {
  const left = Math.max(0, Date.parse(until) - now);
  if (left >= 36 * HOUR) return tr`約 ${Math.round(left / (24 * HOUR))} 天後`;
  return left >= 90 * MINUTE ? tr`約 ${Math.round(left / HOUR)} 小時後` : tr`約 ${Math.max(1, Math.round(left / MINUTE))} 分鐘後`;
}
/** Whose allowance is used up, and what can be done about it. */
export const offerWords = ({ vendor, until }: Pick<PageOffer, 'vendor' | 'until'>, now: number): string =>
  sentences(until === null ? tr`${NAMES[vendor]} 的畫圖額度用完了。` : tr`${NAMES[vendor]} 的畫圖額度用完了，${inAbout(until, now)}恢復。`, tr`要改用 Gemini 網頁版畫嗎？它的額度分開算。`);

/** Where those pictures lie in the project that the model was not told of yet, by the record; null for one that is not there. */
export const untoldOf = (records: readonly ChatRecord[]): readonly (string | null)[] => sinceTold(records).flatMap((record) => (record.type === 'page-picture' ? [record.file] : []));
