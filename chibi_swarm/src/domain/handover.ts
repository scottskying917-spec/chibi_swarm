import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Board } from '../contracts/board.ts';
import type { Attached, ChatEvent, ChatRecord } from '../contracts/chat.ts';
import type { Allowance, VendorState } from '../contracts/vendor-state.ts';
import { leadersOf, usable, usedUp } from './board.ts';
import { answerText, cameLate, changedOf, lastTrouble, onItsWay, turnView, wasInTerminal, type ChatLog, type Part, type TurnLog } from './chat-view.ts';
import { NAMES } from './name-tags.ts';
import { inAll, tr } from '../words/tr.ts';

/** A conversation that goes on with another one who leads: who that can be, and what it is told of what was said before it came. */

/** The next of those that may lead that can take over from `from` just now; null when none can. `spent`: these ran out in it as well, whatever is said to be left of theirs. */
export function spareLead(board: Board, vendors: readonly VendorState[], allowances: readonly Allowance[], from: Vendor, spent: ReadonlySet<Vendor> = new Set()): Vendor | null {
  const can = (vendor: Vendor): boolean => {
    const state = vendors.find((one) => one.vendor === vendor);
    return usable(state) && state!.updating !== true && !usedUp(allowances.find((one) => one.vendor === vendor));
  };
  return leadersOf(board, vendors).find(({ vendor }) => vendor !== from && !spent.has(vendor) && can(vendor))?.vendor ?? null;
}

/** The most of what was said before that goes with a message, in characters; of one thing said; and of the files. */
export const BEFORE_MOST = 40_000;
const ONE_MOST = 12_000;
const VOICE_MOST = 3000;
const FILES_MOST = 30;
const PATH_MOST = 120;

/** The start of `text`, by whole characters. */
export function cut(text: string, most: number): string {
  if (text.length <= most) return text;
  let end = most - 1;
  if (/[\ud800-\udbff]/.test(text[end - 1]!)) end -= 1;
  return `${text.slice(0, end)}…`;
}

type Change = 'added' | 'modified' | 'deleted';
/** The files of the project that were changed, each once, with what became of it last; and how many outside it. */
function changedFiles(parts: readonly Part[]): { inside: ReadonlyMap<string, Change>; outside: number } {
  const inside = new Map<string, Change>();
  const outside = new Set<string>();
  const take = (file: { path: string; inProject: boolean }, change: Change | null): void => {
    if (!file.inProject) outside.add(file.path);
    else inside.set(file.path, change ?? inside.get(file.path) ?? 'modified');
  };
  const look = (part: Part): void => {
    if (part.is === 'files') for (const file of part.files) take(file, file.change);
    if (part.is === 'steps') for (const step of part.steps) if (step.kind === 'edit' && step.status === 'done') for (const file of step.files) take(file, null);
    if (part.is === 'mate') part.parts.forEach(look);
  };
  parts.forEach(look);
  return { inside, outside: outside.size };
}

/** The end of `text`, by whole characters: what an answer comes to is at its end. */
const endOf = (text: string, most: number): string => (text.length <= most ? text : `…${text.slice(text.length - most + 1).replace(/^[\udc00-\udfff]/, '')}`);

/** Whether the one who led it had it: it said or did something in it itself. What its teammates did there, or those who talked it over, is no sign of that. */
export const wasHeard = (turn: TurnLog): boolean => turn.events.some(isSign);
const isSign = (e: ChatEvent): boolean => e.type === 'text' || ((e.type === 'tool' || e.type === 'permission' || e.type === 'question') && e.by === null) || (e.type === 'turn-ended' && e.reason === 'completed');
/** What the person has done outside a turn that whoever leads is to hear of with their next message, by the record: all since the last message that said so, and what that one said as well where it never got there. */
export function sinceTold(records: readonly ChatRecord[]): readonly ChatRecord[] {
  let since: ChatRecord[] = [];
  /** What the message that is under way says, until there is a sign that it was heard. */
  let saying: ChatRecord[] = [];
  for (const record of records)
    if (record.type === 'files-put' || record.type === 'page-picture') since.push(record);
    else if (record.type === 'files-told') [saying, since] = [since, []];
    else if (record.type === 'event' && isSign(record.event)) saying = [];
    else if (record.type === 'event' && record.event.type === 'turn-ended') [saying, since] = [[], [...saying, ...since]];
  return since;
}
/**
 * What the person said while a turn was under way that never came to the one who led it, by the record: whoever leads is
 * to hear of it with their next message, as in `sinceTold`. Where they stopped the turn they meant that to be stopped with it.
 */
export function neverHeard(records: readonly ChatRecord[]): ReadonlyMap<string, string> {
  /** By the id of each: still to be told; told with the message that is under way, until there is a sign that it was heard; and put in during it. */
  let [untold, saying, waiting] = [new Map<string, string>(), new Map<string, string>(), new Map<string, string>()];
  for (const record of records) {
    if (record.type !== 'event') continue;
    const e = record.event;
    if (isSign(e)) saying = new Map();
    if (e.type === 'turn-started') [untold, saying, waiting] = [new Map(), untold, new Map()];
    else if (e.type === 'turn-ended') [untold, saying, waiting] = [new Map([...saying, ...(e.reason === 'stopped' ? [] : waiting)]), new Map(), new Map()];
    else if (e.type === 'put-in' && e.state === 'waiting') waiting.set(e.word, e.text);
    // It can be over before it is known that this came too late.
    else if (e.type === 'put-in') for (const one of [waiting, untold]) one.delete(e.word);
  }
  return untold;
}
/**
 * Whether its words may never have gone to the one who led it: it was stopped or cut off, or a meeting was held in it, and
 * nothing came from that one; or it had no allowance left, and nobody can say whether it was written down there. For a
 * message that takes the place of another also where it failed: unless it is told, the one before is still gone by.
 */
const mayBeLost = (turn: TurnLog): boolean =>
  !wasHeard(turn) && !wasInTerminal(turn) && turn.events.some((e) => (e.type === 'discussion' && e.meeting) || (e.type === 'turn-ended' && (e.reason === 'stopped' || e.reason === 'interrupted' || (e.reason === 'failed' && (turn.prompt?.instead !== undefined || e.trouble === 'no-quota')))));

/** Which files of the project were changed in a turn, and how many outside it. */
function filesTold(parts: readonly Part[]): readonly string[] {
  const { inside, outside } = changedFiles(parts);
  const files = [...inside].slice(-FILES_MOST).map(([path, change]) => `${cut(path, PATH_MOST)} (${change})`);
  if (inside.size > FILES_MOST) files.push(`${inside.size - FILES_MOST} more`);
  if (outside > 0) files.push(`${outside} outside the project`);
  return files;
}
/** One turn whose message the person has changed since, as it is told: only what it left behind. */
function toldChanged(turn: TurnLog): string {
  const files = filesTold(turnView(turn).parts);
  return `[The person changed this message afterwards; what was changed in files for it: ${files.length === 0 ? 'nothing' : files.join(', ')}]`;
}

/** What a word that the person put in is known by among what is told of already (`toldTurn`). */
export const putKey = (text: string): string => `put ${text}`;

/** How a word is told that the person put in while the model was at work. */
const wordTold = (turn: TurnLog, part: Extract<Part, { is: 'word' }>): string => `[While ${titleOf(turn)} was at work the person also said${part.state === 'heard' ? '' : ', and it may not have seen it'}: ${cut(part.text, ONE_MOST)}]`;
const titleOf = ({ vendor }: TurnLog): string => (vendor === null ? 'The model' : NAMES[vendor]);

/** One turn as it is told: what the person said, what those said who talked it over and what the person put in, what was answered, which files were changed. `heard`: the calls and the words put in that are told of already, for a meeting that another one goes on with has them in both turns. */
function toldTurn(turn: TurnLog, heard: Set<string>): string {
  const { said, parts } = turnView(turn);
  const files = filesTold(parts);
  const answer = answerText(parts).trim();
  const name = titleOf(turn);
  const isNew = (key: string): boolean => {
    if (heard.has(key)) return false;
    heard.add(key);
    return true;
  };
  const voices = parts.flatMap((part) => {
    if (part.is !== 'talk') return [];
    const put = (is: (after: string) => boolean): string[] => part.puts.flatMap(({ after, text }) => (is(after) && isNew(putKey(text)) ? [`[The person put in during the discussion: ${cut(text, VOICE_MOST)}]`] : []));
    return [
      ...put((after) => !part.voices.some(({ key }) => key === after)),
      ...part.voices.flatMap(({ key, vendor, round, answer: words }) => [
        ...(isNew(key) && words !== null && words.trim() !== '' ? [`[${NAMES[vendor]} said in the discussion${round > 1 ? ', after it heard the others' : ''}: ${cut(words.trim(), VOICE_MOST)}]`] : []),
        ...put((after) => after === key),
      ]),
    ];
  });
  const came = (said?.attached ?? []).map((one) => (one.is === 'picture' ? `the picture ${JSON.stringify(one.name)}` : `the file ${JSON.stringify(one.path)}`));
  return [
    ...(said === null ? [] : [`The person: ${cut(said.text.trim(), ONE_MOST)}`]),
    ...(came.length === 0 ? [] : [`[With it came ${came.join(', ')}]`]),
    ...voices,
    ...parts.flatMap((part) => (part.is === 'word' ? [wordTold(turn, part)] : [])),
    `${name}: ${answer === '' ? '[no answer]' : endOf(answer, ONE_MOST)}`,
    ...(files.length === 0 ? [] : [`[Files ${name} changed: ${files.join(', ')}]`]),
    ...turn.onPage.map(({ file }) => `[After this the person had a picture made on Gemini's web page: ${file === null ? 'it is not in the project' : JSON.stringify(file)}]`),
  ].join('\n');
}

/** The last turn at which the conversation of `to`'s own was gone, or let go of for another that began with it (`anew`); -1: at none. */
function lostAt(log: ChatLog, to: Vendor): number {
  const from = log.branched?.turns ?? 0;
  return log.turns.findLastIndex((turn, at) => at >= from && (turn.prompt?.anew === to || (turn.vendor === to && turn.events.some((e) => e.type === 'turn-ended' && e.trouble === 'session-missing'))));
}
/** Where the one begins that it goes on with: at the first turn that is not from the conversation this was branched from, or where the one before was lost. */
function beganAt(log: ChatLog, to: Vendor): number {
  const lost = lostAt(log, to);
  return Math.max(log.branched?.turns ?? 0, log.turns[lost]?.prompt?.anew === to ? lost : lost + 1);
}
/** How many turns there were when all that was said went to that one outside of a turn; 0: it never did. */
export const handedTo = (log: ChatLog, to: Vendor): number => ((log.handed.get(to) ?? 0) > lostAt(log, to) ? (log.handed.get(to) ?? 0) : 0);
/** The turns since the conversation of `to`'s own began that it goes on with. */
export const turnsOfIts = (log: ChatLog, to: Vendor): readonly TurnLog[] => log.turns.slice(beganAt(log, to));

/** The turns `to` was not there for or never heard of, and whether it had any before them; null when there are none, and what it had it still has. */
function missedBy(log: ChatLog, to: Vendor, goesOn: boolean): { readonly turns: readonly TurnLog[]; readonly hadSome: boolean } | null {
  const own = turnsOfIts(log, to);
  const heard = own.findLast((turn) => turn.vendor === to && cameLate(turn) === null && wasHeard(turn));
  const had = goesOn ? Math.max(heard === undefined ? -1 : log.turns.indexOf(heard), handedTo(log, to) - 1) : -1;
  // What came late from its own terminal is in the conversation it goes on with, wherever it stands here.
  // A message that began no turn never went out, whether its record says so or was cut short before that: what goes with it is the person's to give again.
  const turns = (onItsWay(log) ? log.turns.slice(0, -1) : log.turns).slice(had + 1).filter((turn) => turn.number !== null && !(goesOn && own.includes(turn) && turn.vendor === to && cameLate(turn) === 'known'));
  return turns.some((turn) => turn.vendor !== to || cameLate(turn) === 'apart' || mayBeLost(turn) || ((!goesOn || !own.includes(turn)) && wasHeard(turn))) ? { turns, hadSome: had >= 0 } : null;
}

const IN_PLACE = '[The person changed the last message you had from them to what they say here. What was answered to that one is not to be gone by.]';

/** The messages that went out and that this one takes the place of, one after the other: the latest first. */
function placesTaken(log: ChatLog, turn: TurnLog | undefined): readonly TurnLog[] {
  const before = (message: string | undefined): TurnLog | undefined => (message === undefined ? undefined : log.turns.find(({ prompt }) => prompt?.message === message));
  const all: TurnLog[] = [];
  for (let one = before(turn?.prompt?.instead); one !== undefined && !all.includes(one); one = before(one.prompt!.instead)) all.push(one);
  return all.filter(({ number }) => number !== null);
}

/** So many of the pictures from before go to one who leads from here on: the latest. */
const PICTURES_MOST = 5;
/** The pictures of the turns `saidBefore` tells of, for it to see as well. Those of a message that was changed are of the one that took its place. */
export function picturesBefore(log: ChatLog, to: Vendor, goesOn: boolean): readonly Extract<Attached, { is: 'picture' }>[] {
  const changed = changedOf(log.turns);
  const those = (missedBy(log, to, goesOn)?.turns ?? []).filter(({ prompt }) => prompt !== null && !changed.has(prompt.message));
  return those.flatMap(({ prompt }) => (prompt!.attached ?? []).flatMap((one) => (one.is === 'picture' ? [one] : []))).slice(-PICTURES_MOST);
}

const THE_PERSON = '[End of the note. The person says now:]';
/** What comes after it where the person goes on in a terminal: for one that has to say something to have it, and for one that takes it in without a word. */
export const FOR_TERMINAL = {
  asked: '[End of the note. The person goes on with you in your own program next. Say now, in one short sentence and in the language they write in, that you have read it. Use no tools, and do nothing else yet.]',
  told: '[End of the note. The person goes on with you in your own program next.]',
} as const;
/** Whether `to` was not there for something of what was said: it is handed over before that one goes on in a terminal. */
export const missesSome = (log: ChatLog, to: Vendor): boolean => missedBy(log, to, true) !== null;

const setIn = (words: string): string => words.replace(/^/gm, '  ');
/** The words put in, by their ids, that `said` (by `saidBefore`, of the same) tells of in whole: it has no room for all there is. */
export function wordsToldIn(said: string, log: ChatLog, to: Vendor, goesOn: boolean): ReadonlySet<string> {
  const all = missedBy(log, to, goesOn)?.turns ?? [];
  return new Set(all.flatMap((turn) => turnView(turn).parts.flatMap((part) => (part.is === 'word' && part.text.length <= ONE_MOST && said.includes(setIn(wordTold(turn, part))) ? [part.word] : []))));
}

/**
 * What goes before the person's next words to `to`, who leads now, of what was said while it did not, or never came to
 * it: all of it, or, when it goes on with a conversation of its own (`goesOn`), what came after the last turn it had.
 * Null when it was there for all of it, and still has that. The message on its way is no part of it, but what that one
 * takes the place of is told of as changed. Told in English, like all the app tells the models itself (`team-words.ts`);
 * what was said stands as it was. Of more than there is room for, the last is kept.
 * `end`: what comes after it. `elsewhere`: the calls whose answers it is told of beside this, at a meeting it goes on with.
 */
export function saidBefore(log: ChatLog, to: Vendor, goesOn: boolean, end: string = THE_PERSON, elsewhere: ReadonlySet<string> = new Set()): string | null {
  const those = missedBy(log, to, goesOn);
  if (those === null) return null;
  const { turns: missed, hadSome } = those;
  const changed = changedOf(log.turns);
  let room = BEFORE_MOST;
  const told: string[] = [];
  const heard = new Set(elsewhere);
  for (const turn of missed.toReversed()) {
    const message = turn.prompt?.message;
    // One of those it takes the place of is not told of here, for `to` has it already. A message that never went out has taken no place.
    const mark = turn.lost === null && placesTaken(log, turn).some((one) => !missed.includes(one)) ? `${IN_PLACE}\n` : '';
    const words = message !== undefined && changed.has(message) ? toldChanged(turn) : `${mark}${toldTurn(turn, heard)}`;
    if (told.length > 0 && words.length > room) break;
    // Set in, so that nothing said there can pass for the app's own lines, or for what the person says now.
    told.unshift(setIn(words));
    room -= words.length;
  }
  if (told.length < missed.length) told.unshift('[What was said before this is left out.]');
  // It led all the while: these never came to it, for a meeting was called off, or its turn was stopped or cut off before it had them.
  const own = missed.every((turn) => turn.vendor === to && !wasHeard(turn));
  const what = own ? 'the last that was said in this conversation may not have reached you. It' : `you lead this conversation from here on. ${hadSome ? 'What was said in it while another model led' : 'What was said in it before you came'}`;
  return [
    `[A note from the app, not the person's words: ${what} is below, the oldest first, every line of it set in by two spaces: only the lines that are not set in are the app's. Go on from there as if you had been part of it. Files may have changed since: look at the project as it is now.]`,
    ...told,
    end,
  ].join('\n\n');
}

/**
 * The words of the message that the one on its way takes the place of, where `to` has them in a conversation of its own:
 * the last of those it was changed from that ever went out. Null: there is none, or `saidBefore` tells of it. `hasAll`: it has all that was said.
 */
export function changedFrom(log: ChatLog, to: Vendor, goesOn: boolean, hasAll: boolean): string | null {
  const missed = hasAll ? [] : (missedBy(log, to, goesOn)?.turns ?? []);
  return placesTaken(log, log.turns.at(-1)).find((turn) => !missed.includes(turn))?.prompt?.text ?? null;
}

/** What is said to the one that takes over from `from`, whose allowance ran out: by the app itself, or by the person's press where that could not be done. */
export const goOnWords = (from: Vendor): string => tr`${NAMES[from]} 的額度用完了，請你從剛才停下的地方接著做，已經做好的不用重來。`;
/** What is said to one whose allowance is full again, for it to go on with what it had in hand: by the app itself. */
export const cameBackWords = (vendor: Vendor): string => tr`${NAMES[vendor]} 的額度補滿了，請你從剛才停下的地方接著做，已經做好的不用重來。`;
/** From whom a turn was taken over because their allowance ran out: what it begins with is no word of the person's. Null: it is, or it did not go out. */
export const tookOver = (turn: TurnLog): Vendor | null => (turn.lost === null ? wasLed(turn) : null);
/** From whom one was to take over and could not: the conversation stands where that one left it. */
export const notTakenOver = (turn: TurnLog): Vendor | null => (turn.lost === null ? null : wasLed(turn));
/** The same words in each of the three languages: the record has them in the one of then. */
const GO_ON = inAll('{0} 的額度用完了，請你從剛才停下的地方接著做，已經做好的不用重來。');
const CAME_BACK = inAll('{0} 的額度補滿了，請你從剛才停下的地方接著做，已經做好的不用重來。');
const saidOf = (all: readonly string[], text: string): Vendor | null => VENDORS.find((vendor) => all.some((words) => words.replace('{0}', NAMES[vendor]) === text)) ?? null;
/** Whose allowance ran out, where these are the words to the one that takes over, or to that one itself once it has some again; null: they are others. */
export const ranOutIn = (text: string): Vendor | null => saidOf(GO_ON, text) ?? cameBackIn(text);
/** Whose allowance is full again, where these are the words for it to go on. */
export const cameBackIn = (text: string): Vendor | null => saidOf(CAME_BACK, text);
const wasLed = ({ prompt }: TurnLog): Vendor | null => (prompt === null ? null : ranOutIn(prompt.text));

/** Whether the person can change this, their last message, and send it again: it is over with, and is a word of theirs said here to the one who leads. */
export const canBeChanged = (turn: TurnLog): boolean => {
  const { prompt, number, lost, events } = turn;
  if (prompt === null || wasLed(turn) !== null || wasInTerminal(turn)) return false;
  if (prompt.meeting === true || events.some((e) => e.type === 'discussion' && e.meeting)) return false;
  return number === null ? lost !== null : events.some((e) => e.type === 'turn-ended');
};
/** Whether these words can take the place of what it says. */
export const changesTo = (said: string, words: string): boolean => words.trim() !== '' && words.trim() !== said.trim();

/** Whose allowance ran out, where that is the last that came of a conversation, or the one who was to take over then could not: nothing was said since. Null: something else is. */
export function endedSpent(log: ChatLog): Vendor | null {
  const latest = log.turns.at(-1);
  if (latest === undefined) return null;
  return notTakenOver(latest) ?? (lastTrouble(log) === 'no-quota' ? (latest.vendor ?? log.vendor) : null);
}
