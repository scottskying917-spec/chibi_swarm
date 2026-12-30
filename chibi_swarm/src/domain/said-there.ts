import type { Vendor } from '../contracts/activity.ts';
import type { ChatRecord } from '../contracts/chat.ts';
import type { Exchange, Heard } from '../contracts/host.ts';

/** What was said to a vendor's own program in a terminal, on its way into the conversation it belongs to: which of it is new there. */

/** How the app's own words to the models begin: what the person types begins with none of these. */
const APPS = ['[A note from the app', '[From the app, not from the person.]', '[Instructions from the app'];

const plain = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** What the person said to a vendor in a conversation of its own, by the app's record, the oldest first. */
export type Told = {
  readonly told: readonly string[];
  /** What was said in the chat again after the terminal was over, and all since then. */
  readonly later: readonly string[];
  /** Nothing came for these, and they may never have gone out. */
  readonly lost: readonly string[];
  /** The last turn of all there is on the record, when it was in a terminal and is one of `told`: what stands there as its answer. */
  readonly last: { readonly turn: number; readonly text: string; readonly answer: string } | null;
  /** More was said in the chat since the terminal was opened, to whomever. */
  readonly wentOn: boolean;
  /** The conversation of its own that it goes on with by now. */
  readonly own: string | null;
};

/** What the record says was told to `vendor` in its own conversation `session`. `since`: when the terminal was opened that is asked about. */
export function toldIn(records: readonly ChatRecord[], vendor: Vendor, session: string, since: number): Told {
  type Turn = { readonly turn: number; readonly text: string; readonly at: number; readonly there: boolean; own: string | null; answer: string; heard: boolean; failed: boolean; over: boolean };
  const texts = new Map<string, string>();
  const turns: Turn[] = [];
  let led: Vendor | null = null;
  let own: string | null = null;
  let newest: Turn | null = null;
  let wentOn = false;
  for (const record of records) {
    if (record.type === 'created' || record.type === 'led') led = record.vendor;
    else if (record.type === 'prompt') {
      texts.set(record.message, record.text);
      if (record.anew === vendor) own = null;
    }
    if (record.type !== 'event') continue;
    const { event } = record;
    if (event.type === 'turn-started' && Date.parse(event.at) > since && !(led === vendor && event.inTerminal === true)) wentOn = true;
    if (event.type === 'turn-started') newest = led !== vendor ? null : { turn: event.turn!, text: texts.get(event.prompt) ?? '', at: Date.parse(event.at), there: event.inTerminal === true, own, answer: '', heard: false, failed: false, over: false };
    if (led !== vendor) continue;
    const turn = turns.findLast((one) => one.turn === event.turn);
    if (event.type === 'session' && event.vendorSession !== null) {
      own = event.vendorSession;
      // The name of one that begins comes after the turn it began with.
      for (const one of turns) if (one.own === null || !one.over) one.own = own;
    } else if (event.type === 'turn-started') turns.push(newest!);
    else if (turn !== undefined && (event.type === 'text' || event.type === 'tool')) Object.assign(turn, { heard: true, answer: turn.answer + (event.type === 'text' ? event.text : '') });
    else if (turn !== undefined && event.type === 'turn-ended') {
      Object.assign(turn, { failed: event.reason === 'failed', over: true });
      if (event.trouble === 'session-missing') own = null;
    }
  }
  const mine = turns.filter((one) => one.own === null || one.own === session);
  const isLost = (one: Turn): boolean => one.failed && !one.heard;
  const all = mine.filter((one) => !isLost(one));
  // Nothing is said in the chat while the terminal is there: this came after it.
  const next = all.findIndex((one) => !one.there && one.at > since);
  const first = next < 0 ? all : all.slice(0, next);
  const end = first.at(-1);
  return {
    told: first.map((one) => one.text),
    later: all.slice(first.length).map((one) => one.text),
    lost: mine.filter(isLost).map((one) => one.text),
    last: end !== undefined && end === newest && end.there ? { turn: end.turn, text: end.text, answer: end.answer } : null,
    wentOn,
    own,
  };
}

/** What the app sent ends with the person's words. */
const isOf = (one: Exchange, words: string): boolean => plain(words) !== '' && plain(one.text).endsWith(plain(words));
/** How far `told` goes in `said`: the two go along with each other from the beginning. */
function pastOf(said: readonly Exchange[], told: readonly string[]): number {
  let at = 0;
  for (const text of told) {
    // Not found: the vendor has put the beginning together to make room, and does not hold that one any more.
    const found = said.findIndex((one, index) => index >= at && isOf(one, text));
    if (found >= 0) at = found + 1;
  }
  return at;
}

/**
 * What of `said`, all that a vendor's own conversation holds, is not on the record yet: it lies between what was told
 * before the terminal was opened, or came from there already, and what was told after it. Of that, what the app itself
 * said to the model is not the person's, and what was lost on its way is on the record already.
 */
export function newIn(said: readonly Exchange[], { told, later, lost }: Told): readonly Exchange[] {
  const from = pastOf(said, told);
  let to = said.length;
  // From the end: the same words may have been said in the terminal and after it.
  for (const text of later.toReversed()) {
    const found = said.findLastIndex((one, index) => index >= from && index < to && isOf(one, text));
    if (found >= 0) to = found;
  }
  return said.slice(from, to).filter((one) => plain(one.text) !== '' && !APPS.some((mark) => one.text.trimStart().startsWith(mark)) && !(one.answer === '' && lost.some((text) => isOf(one, text))));
}
/** What the model has said since to the last thing that came from a terminal: it had only stopped for a moment, for the person to allow something. Null: nothing. */
export function moreOf(said: readonly Exchange[], { told, last }: Told): string | null {
  const one = said[pastOf(said, told) - 1];
  return last !== null && one !== undefined && isOf(one, last.text) && one.answer.length > last.answer.length && one.answer.startsWith(last.answer) ? one.answer.slice(last.answer.length) : null;
}

/** How far the record has what was heard in a terminal, and the turn that has the last of it; null: it says nothing of that terminal. */
export function heardOn(records: readonly ChatRecord[], terminal: string): (Heard & { readonly turn: number }) | null {
  let [taken, answered, turn] = [0, 0, 0];
  for (const record of records) {
    if (record.type !== 'event') continue;
    const { event } = record;
    if (event.type === 'turn-started' && event.heard?.terminal === terminal) {
      // What was added to an answer later can be a turn of its own, at the same place.
      if (event.heard.place !== taken) answered = 0;
      [taken, turn] = [event.heard.place, event.turn!];
    } else if (event.type === 'text' && taken > 0 && event.turn === turn) answered += event.text.length;
  }
  return taken === 0 ? null : { terminal, taken, answered, turn };
}
/** The message on the record that was to begin a turn, where the app went down before that was written: told again, `text` is that one, and no second. More may have been said after it. Null: there is none since the terminal was opened, or it says something else. */
export function cutShort(records: readonly ChatRecord[], text: string, since: number): string | null {
  const [begun, failed] = [new Set<string>(), new Set<string>()];
  for (const record of records) {
    if (record.type === 'event' && record.event.type === 'turn-started') begun.add(record.event.prompt);
    else if (record.type === 'prompt-state' && record.state === 'failed') failed.add(record.message);
  }
  const it = records.findLast((record) => record.type === 'prompt' && record.text === text && Date.parse(record.at) >= since && record.attached === undefined && record.instead === undefined && !begun.has(record.message) && !failed.has(record.message));
  return it?.type === 'prompt' ? it.message : null;
}
/** What of that the record does not have yet: `said` and `more` go on after `heard`, and the record is as far as `on`, or further than that. */
export function stillToTake(said: readonly Exchange[], more: Exchange | null, heard: Heard, on: Heard): { readonly said: readonly Exchange[]; readonly more: Exchange | null } {
  const past = on.taken - heard.taken;
  const last = past === 0 ? more : (said[past - 1] ?? null);
  const rest = last?.answer.slice(past === 0 ? Math.max(0, on.answered - heard.answered) : on.answered) ?? '';
  return { said: said.slice(past), more: last === null || rest === '' ? null : { ...last, answer: rest } };
}

/** A line of what the hook of a terminal heard (`src/hook/said.ts`). */
export type SaidLine = { readonly by: 'person' | 'model'; readonly text: string };
/** Those lines as what was said and answered. What is answered with nothing said before it goes on from the last one. */
export function exchangesOf(lines: readonly SaidLine[]): readonly Exchange[] {
  const all: Exchange[] = [];
  for (const { by, text } of lines) {
    const last = all.at(-1);
    if (by === 'person') {
      // Another word from the person, and nothing came for the one before: it was stopped.
      if (last?.over === false) all[all.length - 1] = { ...last, over: true };
      all.push({ text, answer: '', over: false });
    } else if (last !== undefined) all[all.length - 1] = { ...last, answer: [last.answer, text].filter((part) => part.trim() !== '').join('\n\n'), over: true };
  }
  return all;
}
