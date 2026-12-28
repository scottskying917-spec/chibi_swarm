import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { ChatEventOf, Subject } from '../contracts/chat.ts';
import { CALL_TEXTS, type Call } from './character.ts';
import { isUnseen } from './chat-log.ts';
import { filesOf, onlyLooks } from './chat-view.ts';
import { NAMES } from './name-tags.ts';
import type { DeskView } from './office.ts';
import { ANSWERS, type Answer } from './tryout.ts';
import { tr } from '../words/tr.ts';

/**
 * What waits for the person: one card for each of the four whose desk calls, with what it says and the answers that
 * fit. The answers are the try-out's (`ANSWERS`), and which of them fit is decided here and nowhere else.
 */

/** One answer on a card: its id and name from `ANSWERS`, how it is shown, and in plain words what pressing it does. */
export type PendingAnswer = { readonly id: string; readonly name: string; readonly tone: 'confirm' | 'reject' | 'plain'; readonly does: string };
export type PendingCard = {
  readonly vendor: Vendor;
  /** `NAMES[vendor]`. */
  readonly name: string;
  /** The room's name as given. */
  readonly room: string;
  /** The desk's own words. */
  readonly reason: string;
  readonly answers: readonly PendingAnswer[];
  /** Which asking this is: an answer says it, and one for an asking that is over does nothing. Real requests bring their own id here. */
  readonly ask: string;
  /** The askings that are answered as one here, when it is several: `ask` stands for just these, so that one more of them makes it another card. */
  readonly asks?: readonly string[];
  /** Made-up work of the try-out: the card is marked 「試玩」. */
  readonly tryout: boolean;
  /** What a conversation of the app's chat asks for, in full; no other card has it. */
  readonly wants?: Wants;
};

/** `helper`: the seat of the teammate that asks; null when it is the leading one. `questions`: something to be answered in words and choices, in place of the buttons. */
export type Wants = Subject & {
  readonly helper: string | null;
  /** The person cannot be shown the whole of what they would allow: it can only be refused. */
  readonly unseen: boolean;
  /** The command does more than one thing. */
  readonly chained: boolean;
  readonly questions: ChatEventOf<'question'>['items'] | null;
};

/** For each answer: the call it answers, how it is shown, and what pressing it does. */
const OF_ANSWER: Readonly<Record<string, { call: Call; tone: PendingAnswer['tone']; does: string }>> = {
  allow: { call: 'need', tone: 'confirm', does: tr`讓它執行這個指令` },
  deny: { call: 'need', tone: 'reject', does: tr`不讓它做，工作停下來` },
  seen: { call: 'done', tone: 'plain', does: tr`知道了，讓它回座位` },
  confirm: { call: 'need', tone: 'plain', does: tr`讓它直接睡覺` },
};

/**
 * The answers that fit a desk whose call is `call`, after the run or answer `lastRun` (an id of RUNS or ANSWERS, or
 * null). An answer fits when it can follow that run and answers that call: after the run `limit` the call is `need`,
 * and its one answer is 「確認」. The one place this rule lives.
 */
export function answersFor(call: Call | null, lastRun: string | null): readonly Answer[] {
  if (call === null || lastRun === null) return [];
  return ANSWERS.filter((answer) => answer.follows.includes(lastRun) && call === OF_ANSWER[answer.id]?.call);
}

/**
 * The answer that a click on the bubble over a head gives by itself, or null when the click only leads to the card:
 * one whose allowance ran out has nothing to be decided, so its one answer is given at once and it goes on.
 */
export function answerByBubble({ call, allowanceGone }: DeskView, lastRun: string | null): Answer | null {
  const fits = answersFor(call, lastRun);
  return allowanceGone && fits.length === 1 ? fits[0]! : null;
}

/** One card for each of the four whose desk has a call, in the order of VENDORS. Every card is of the try-out's made-up work. `asks`: which asking each one's is, when the caller tells them apart. */
export function pendingOf(
  views: Readonly<Record<Vendor, DeskView>>,
  lastRuns: Readonly<Partial<Record<Vendor, string | null>>>,
  room: string,
  asks: Readonly<Partial<Record<Vendor, string>>> = {},
): readonly PendingCard[] {
  return VENDORS.flatMap((vendor): PendingCard[] => {
    const { call, text } = views[vendor];
    if (call === null) return [];
    const answers = answersFor(call, lastRuns[vendor] ?? null).map(({ id, name }): PendingAnswer => ({ id, name, tone: OF_ANSWER[id]!.tone, does: OF_ANSWER[id]!.does }));
    return [{ vendor, name: NAMES[vendor], room, reason: text ?? CALL_TEXTS[call], answers, ask: asks[vendor] ?? '', tryout: true }];
  });
}

type Asked = ChatEventOf<'permission'> | ChatEventOf<'question'>;
/** The key of a card of the chat: its connection, its turn and its request, for each connection numbers its requests afresh. */
export const askOf = ({ connection, turn, request }: Pick<Asked, 'connection' | 'turn' | 'request'>): string => JSON.stringify([connection, turn, request]);

/** Whether a command does several things one after the other or one inside another, or sends what it does somewhere else. A `&` at its beginning is how PowerShell calls a program. */
export const isChained = (command: string): boolean => /[|;>\n`]|\$\(|(?<!^|<)&/.test(command.trim());

/** What is asked for, in the app's own words, and what agreeing to it does. */
function wanted({ kind, subject }: Pick<ChatEventOf<'permission'>, 'kind' | 'subject'>): { reason: string; does: string } {
  if (subject.begins !== undefined) return { reason: tr`想請 ${NAMES[subject.begins.vendor]} 開始「${subject.begins.seatName}」，可以嗎？`, does: tr`讓 ${NAMES[subject.begins.vendor]} 開始做` };
  if (subject.plan === true) return { reason: tr`計畫寫好了，要照著做嗎？`, does: tr`結束規劃，讓它照這個計畫開始做` };
  if (subject.command !== null) return { reason: tr`想執行這個指令`, does: tr`讓它執行這個指令` };
  if (subject.url !== null) return { reason: tr`想打開這個網址`, does: tr`讓它打開這個網址` };
  if (subject.uses !== undefined) return { reason: subject.uses.from === null ? tr`想用一個工具` : tr`想用外掛的工具`, does: tr`讓它照下面的內容用這一次` };
  const files = filesOf(subject).length;
  if (files === 0) return { reason: tr`它沒有說要做什麼`, does: tr`讓它做這一次` };
  const what = `${kind === 'edit' ? tr`改` : kind === 'read' || kind === 'search' ? tr`看` : tr`用`}${files === 1 ? tr`這個檔案` : tr`這 ${files} 個檔案`}`;
  return { reason: tr`想${what}`, does: tr`讓它${what}` };
}

/** How many files are on one card at the most when several asked: as many as are seen there at once. */
export const FILES_AT_ONCE = 6;

/**
 * Those that ask for no more than a look at files, and wait at the same time for the same one, as one that asks for all
 * of these files: they came of one thought, and one after the other they look all the same. Never what changes or runs
 * something, nothing that is not shown whole, and no more files than are seen without scrolling. Those outside the
 * project come first, as they do in one call (`subjectOf`).
 */
function looksTogether(asked: readonly Asked[]): readonly (Asked & { readonly asks?: readonly string[] })[] {
  const all: (Asked & { asks?: readonly string[] })[] = [];
  for (const e of asked) {
    const answers = (of: ChatEventOf<'permission'>): string => JSON.stringify(of.options.map(({ id, kind }) => [id, kind]));
    const filesIn = (one: ChatEventOf<'permission'>, more: ChatEventOf<'permission'>) => [...new Map([...filesOf(one.subject), ...filesOf(more.subject)].map((file) => [`${file.inProject} ${file.path}`, file])).values()].toSorted((a, b) => Number(a.inProject) - Number(b.inProject));
    const at = e.type !== 'permission' || !onlyLooks(e) ? -1 : all.findIndex((one) => one.type === 'permission' && onlyLooks(one) && one.connection === e.connection && one.turn === e.turn && one.by === e.by && answers(one) === answers(e) && filesIn(one, e).length <= FILES_AT_ONCE);
    const first = all[at];
    if (first?.type !== 'permission' || e.type !== 'permission') all.push(e);
    else {
      const files = filesIn(first, e);
      all[at] = { ...first, subject: { ...first.subject, file: files[0]!, also: files.slice(1) }, asks: [...(first.asks ?? [askOf(first)]), askOf(e)] };
    }
  }
  return all;
}

/**
 * The cards for what a conversation of the app's chat waits for. `mates`: the teammates at work, by the call that
 * brought them; what one of them asks for is on a card of its own vendor. Only agreeing this once and refusing are
 * offered, and only when the vendor offers them; of what cannot be shown whole, only refusing.
 */
export function chatCards(asked: readonly Asked[], of: { readonly vendor: Vendor; readonly room: string; readonly mates: ReadonlyMap<string, Pick<ChatEventOf<'teammate'>, 'vendor' | 'seatName'>> }): readonly PendingCard[] {
  return looksTogether(asked).map((e): PendingCard => {
    const mate = e.by === null ? undefined : of.mates.get(e.by);
    const vendor = mate?.vendor ?? of.vendor;
    const card = { vendor, name: NAMES[vendor], room: of.room, ask: e.asks === undefined ? askOf(e) : JSON.stringify(e.asks), ...(e.asks !== undefined && { asks: e.asks }), tryout: false };
    if (e.type === 'question') return { ...card, reason: tr`有問題想問你`, answers: [], wants: { helper: mate?.seatName ?? null, file: null, also: [], partly: false, command: null, url: null, unseen: false, chained: false, questions: e.items } };
    const { reason, does } = wanted(e);
    const unseen = isUnseen(e);
    const answers = (['allow-once', 'reject-once'] as const).flatMap((kind): PendingAnswer[] => {
      const option = e.options.find((one) => one.kind === kind);
      if (option === undefined || (unseen && kind === 'allow-once')) return [];
      const [yes, no, not] = e.subject.begins !== undefined ? [tr`可以開始`, tr`先不要`, tr`先停在這裡，主控會告訴你做到哪了`] : e.subject.plan ? [tr`照計畫做`, tr`再改一下`, tr`先不要做，繼續規劃`] : [tr`這次同意`, tr`拒絕`, tr`這次不讓它做`];
      return [kind === 'allow-once' ? { id: option.id, name: yes, tone: 'confirm', does } : { id: option.id, name: no, tone: 'reject', does: not }];
    });
    return { ...card, reason, answers, wants: { ...e.subject, helper: mate?.seatName ?? null, unseen, chained: e.subject.command !== null && isChained(e.subject.command), questions: null } };
  });
}

/** Whether two cards stand for one and the same asking: a card for several is another one with each that comes or goes. */
export const standsFor = (card: PendingCard, other: PendingCard): boolean => card.vendor === other.vendor && (card.asks ?? [card.ask]).some((ask) => (other.asks ?? [other.ask]).includes(ask));
/** Which card is which, among those of all vendors. */
export const cardKey = (card: Pick<PendingCard, 'vendor' | 'ask'>): string => `${card.vendor}:${card.ask}`;
/** The cards in the order of the four; several of one stay as they came. */
export const inOrder = (cards: readonly PendingCard[]): readonly PendingCard[] => VENDORS.flatMap((vendor) => cards.filter((card) => card.vendor === vendor));
