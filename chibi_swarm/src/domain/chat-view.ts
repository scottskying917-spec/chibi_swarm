import type { ToolKind, Vendor } from '../contracts/activity.ts';
import type { ChatRow } from '../contracts/app-api.ts';
import type { Proposal } from '../contracts/board.ts';
import { ATTACHED_MOST, type Attached, type ChatEvent, type ChatEventOf, type ChatRecord, type MeetsAbout, type Subject, type TurnEnd } from '../contracts/chat.ts';
import { isCompact } from './commands.ts';
import type { HostRefusal } from '../contracts/host.ts';
import { QUEUE_MOST } from '../contracts/queue.ts';
import { MOOD_SHOWS } from './character.ts';
import { changedIn, isUnseen, openCards } from './chat-log.ts';
import { conclusionWords } from './meeting.ts';
import { MOVE_NOTES } from './move-words.ts';
import { NAMES } from './name-tags.ts';
import type { Applied, Better } from '../contracts/better.ts';
import type { Laters } from '../contracts/later.ts';
import { betterWords } from './better.ts';
import { laterWords } from './queue-words.ts';
import { proposalWords } from './proposal.ts';
import { ours, tr } from '../words/tr.ts';

/**
 * A conversation as the page follows it, and what of it is shown. The page reads the conversation once and goes on by
 * what is told of it from then on (`record` and `passing` in `contracts/host.ts`); `follow` puts both together so that
 * nothing is there twice and nothing is missing, in whatever order they come. `turnView` makes of one turn what is drawn.
 */

type AnswerRecord = Extract<ChatRecord, { type: 'answer-permission' | 'answer-question' }>;
type Text = ChatEventOf<'text'>;
/** Why something asked of the app was not done. */
export type Why = HostRefusal | 'refused';
export type ChatNews = { readonly type: 'record'; readonly record: ChatRecord } | { readonly type: 'passing'; readonly event: ChatEvent };

/** `number`: null while no turn has begun for the message. */
export type TurnLog = {
  /** Who led when it began; null where that is not known yet. */
  readonly vendor: Vendor | null;
  readonly prompt: { readonly message: string; readonly text: string; readonly attached?: readonly Attached[] | undefined; readonly at: string; /** It calls a meeting. */ readonly meeting?: boolean; /** Whom, over what, and whether they are to answer one another. */ readonly called?: readonly Vendor[]; readonly about?: MeetsAbout; readonly mutual?: true; /** This vendor begins a new conversation of its own with it. */ readonly anew?: Vendor; /** The message it takes the place of. */ readonly instead?: string } | null;
  /** The message started no turn: it was not taken, or nobody can say. */
  readonly lost: { readonly how: 'failed' | 'unsure'; readonly why: Why | null } | null;
  readonly number: number | null;
  /** By their place on the connection. */
  readonly events: readonly ChatEvent[];
  /** Pieces of text the record does not have yet, by their place. */
  readonly pieces: readonly Text[];
  readonly answers: readonly AnswerRecord[];
  /** Which of the changes it came to the person has made to their board; none of them: they have none of it, or took it back. Null: they have not said. */
  readonly applied: Applied | null;
  /** The pictures the person had made on Gemini's page on the web, where this turn could not make one. */
  readonly onPage: readonly Pick<Extract<ChatRecord, { type: 'page-picture' }>, 'picture' | 'file' | 'works'>[];
};

export type ChatLog = {
  /** Who leads it now. */
  readonly vendor: Vendor | null;
  readonly turns: readonly TurnLog[];
  readonly connections: readonly ChatEventOf<'connection'>[];
  /** What the app was told when a message was not taken, by the message. */
  readonly refusals: ReadonlyMap<string, Why>;
  /** The messages this page sent to call a meeting, known to be that before anything of the meeting is heard. */
  readonly called: ReadonlySet<string>;
  /** To whom all that was said went outside of a turn, and how many turns there were by then. */
  readonly handed: ReadonlyMap<Vendor, number>;
  /** The conversation it was branched from: what that was called, and how many of the turns here are from there. */
  readonly branched: { readonly title: string; readonly turns: number } | null;
};
export const NO_LOG: ChatLog = { vendor: null, turns: [], connections: [], refusals: new Map(), called: new Set(), handed: new Map(), branched: null };

const EMPTY_TURN: TurnLog = { vendor: null, prompt: null, lost: null, number: null, events: [], pieces: [], answers: [], applied: null, onPage: [] };

/** Nothing of these is shown in the conversation. */
const NOT_SHOWN: ReadonlySet<ChatEvent['type']> = new Set<ChatEvent['type']>(['session', 'thinking', 'usage', 'quota', 'next', 'message-started']);

/** Puts an event at its place among those of its connection, unless it is there. One that passed is whole (`whole`): it takes the place of the record's, which leaves out what is for the card alone, and the record's never takes the place of it. */
function put<T extends ChatEvent>(events: T[], e: T, whole: boolean): void {
  let at = events.length;
  while (at > 0 && events[at - 1]!.connection === e.connection && events[at - 1]!.seq > e.seq) at -= 1;
  const there = events[at - 1];
  if (there === undefined || there.connection !== e.connection || there.seq !== e.seq) return void events.splice(at, 0, e);
  if (whole && 'subject' in e) events[at - 1] = e;
}

const sameMessage = (a: Text, b: Text): boolean => a.connection === b.connection && a.message === b.message;

/** What was heard of the conversation, added to what is known of it. Turns nothing was heard of stay the same objects. */
export function follow(log: ChatLog, heard: readonly ChatNews[]): ChatLog {
  type Open = { -readonly [K in keyof TurnLog]: TurnLog[K] extends readonly (infer T)[] ? T[] : TurnLog[K] };
  const turns = [...log.turns];
  const connections = [...log.connections];
  let { vendor, handed, branched } = log;
  const mine = new Set<TurnLog>();
  /** The turn at `index`, to be written in. */
  const open = (index: number): Open => {
    const was = turns[index]!;
    if (mine.has(was)) return was as Open;
    const now = { ...was, events: [...was.events], pieces: [...was.pieces], answers: [...was.answers], onPage: [...was.onPage] };
    turns[index] = now;
    mine.add(now);
    return now;
  };
  const add = (turn: TurnLog): number => turns.push({ ...turn, vendor }) - 1;
  const byNumber = (number: number): number => turns.findLastIndex((turn) => turn.number === number);
  const byMessage = (message: string): number => turns.findLastIndex((turn) => turn.prompt?.message === message);

  /** The turn an event is of. One whose beginning is still on its way stands by itself until that is told. */
  function turnOf(e: ChatEvent): number {
    const known = byNumber(e.turn!);
    if (e.type !== 'turn-started') return known >= 0 ? known : add({ ...EMPTY_TURN, number: e.turn });
    const asked = byMessage(e.prompt);
    if (asked < 0 || asked === known) return known >= 0 ? known : add({ ...EMPTY_TURN, number: e.turn });
    if (known < 0) {
      open(asked).number = e.turn;
      return asked;
    }
    turns[asked] = { ...turns[known]!, vendor: turns[asked]!.vendor, prompt: turns[asked]!.prompt };
    turns.splice(known, 1);
    return byMessage(e.prompt);
  }

  function hear(e: ChatEvent, passing: boolean): void {
    if (e.replay || NOT_SHOWN.has(e.type)) return;
    if (e.type === 'connection') return put(connections, e, passing);
    if (e.turn === null) return;
    const turn = open(turnOf(e));
    if (e.type === 'turn-started') turn.lost = null;
    if (e.type !== 'text') return put(turn.events, e, passing);
    if (!passing) {
      turn.pieces = turn.pieces.filter((piece) => !(sameMessage(piece, e) && piece.seq <= e.seq));
      return put(turn.events, e, false);
    }
    // The record has it already, in a text put together of several pieces.
    if (turn.events.some((had) => had.type === 'text' && sameMessage(had, e) && had.seq >= e.seq)) return;
    put(turn.pieces, e, true);
  }

  for (const news of heard) {
    if (news.type === 'passing') {
      hear(news.event, true);
      continue;
    }
    const { record } = news;
    switch (record.type) {
      case 'created':
      case 'led':
        vendor = record.vendor;
        break;
      case 'handed':
        handed = new Map(handed).set(record.vendor, turns.length);
        break;
      case 'branched':
        branched = { title: record.title, turns: turns.length };
        break;
      case 'event':
        hear(record.event, false);
        break;
      case 'prompt': {
        if (byMessage(record.message) >= 0) break;
        const why = log.refusals.get(record.message);
        add({ ...EMPTY_TURN, prompt: { message: record.message, text: record.text, attached: record.attached, at: record.at, ...((record.meeting === true || log.called.has(record.message)) && { meeting: true }), ...(record.called !== undefined && { called: record.called }), ...(record.about !== undefined && { about: record.about }), ...(record.mutual === true && { mutual: true as const }), ...(record.anew !== undefined && { anew: record.anew }), ...(record.instead !== undefined && { instead: record.instead }) }, lost: why === undefined ? null : { how: 'failed', why } });
        break;
      }
      case 'prompt-state': {
        const index = byMessage(record.message);
        if (index < 0 || turns[index]!.number !== null) break;
        const turn = open(index);
        // The program that could not be started said why, just before.
        const last = connections.at(-1);
        const told = last?.state === 'unavailable' && Date.parse(last.at) >= Date.parse(turn.prompt!.at) ? last.trouble : null;
        turn.lost = { how: record.state, why: record.state === 'failed' ? (log.refusals.get(record.message) ?? told) : null };
        break;
      }
      case 'answer-permission':
      case 'answer-question': {
        const index = byNumber(record.turn);
        if (index < 0) break;
        if (turns[index]!.answers.some((had) => had.connection === record.connection && had.request === record.request)) break;
        open(index).answers.push(record);
        break;
      }
      case 'changes-applied': {
        const index = byNumber(record.applied.turn);
        if (index >= 0) open(index).applied = record.applied;
        break;
      }
      case 'page-picture': {
        const index = byNumber(record.turn);
        if (index >= 0 && !turns[index]!.onPage.some(({ picture }) => picture.id === record.picture.id)) open(index).onPage.push({ picture: record.picture, file: record.file, works: record.works });
        break;
      }
      case 'renamed':
      case 'files-put':
      case 'files-told':
        break;
    }
  }
  return { ...log, vendor, turns, connections, handed, branched };
}

/** The app was told that a message was not taken, and why. */
export function refused(log: ChatLog, message: string, why: Why): ChatLog {
  const turns = log.turns.map((turn): TurnLog => (turn.prompt?.message === message && turn.number === null ? { ...turn, lost: { how: 'failed', why } } : turn));
  return { ...log, turns, refusals: new Map(log.refusals).set(message, why) };
}

const has = (turn: TurnLog, type: ChatEvent['type']): boolean => turn.events.some((e) => e.type === type);
/** Whether it was said in a terminal, and came from there. */
export const wasInTerminal = (turn: TurnLog): boolean => turn.events.some((e) => e.type === 'turn-started' && e.inTerminal === true);
/** Whether it came from there only after more had been said here: where it stands says nothing of what its vendor has heard of the others then. Null: it did not. */
export const cameLate = (turn: TurnLog): 'known' | 'apart' | null => turn.events.flatMap((e) => (e.type === 'turn-started' && e.late !== undefined ? [e.late] : []))[0] ?? null;
/** The turn under way: its number, and whether it is being stopped. */
export function underWay(log: ChatLog): { readonly number: number; readonly stopping: boolean } | null {
  const turn = log.turns.at(-1);
  return turn === undefined || turn.number === null || has(turn, 'turn-ended') ? null : { number: turn.number, stopping: has(turn, 'turn-stopping') };
}
/** Whether the last message is on its way and no turn has begun for it. */
export const onItsWay = (log: ChatLog): boolean => {
  const turn = log.turns.at(-1);
  return turn !== undefined && turn.prompt !== null && turn.number === null && turn.lost === null;
};

/** The messages the person has changed since: others took the place of them. */
export const changedOf = (turns: readonly TurnLog[]): ReadonlySet<string> => changedIn(turns.flatMap(({ prompt, lost }) => (prompt === null ? [] : [{ message: prompt.message, instead: prompt.instead, lost: lost !== null }])));

/** What of a conversation an answer can still be sent to. */
export function openAsks(log: ChatLog): ReturnType<typeof openCards> {
  const turn = log.turns.at(-1);
  if (turn === undefined || !turn.events.some((e) => e.type === 'permission' || e.type === 'question')) return [];
  const kept = (event: ChatEvent): ChatRecord => ({ v: 1, at: event.at, chat: event.chat, type: 'event', event });
  return openCards([...log.connections.map(kept), ...turn.events.map(kept), ...turn.answers]);
}
/** The teammates called on in the turn under way, by the call: whose request it is. */
export const matesOf = (log: ChatLog): ReadonlyMap<string, ChatEventOf<'teammate'>> => new Map((log.turns.at(-1)?.events ?? []).flatMap((e) => (e.type === 'teammate' ? [[e.ask, e] as const] : [])));

// What is drawn.

export type Step = { readonly call: string; readonly kind: ToolKind; readonly status: 'running' | 'done' | 'failed' | 'cancelled'; readonly passed: boolean; readonly files: readonly { readonly path: string; readonly inProject: boolean }[]; readonly command: string | null };
export type AskState = 'waiting' | 'allowed' | 'refused' | 'replied' | 'cancelled' | 'expired' | 'unconfirmed';
/** A picture of a model's, kept with the conversation. */
export type ShownPicture = Pick<ChatEventOf<'pictures'>['pictures'][number], 'id' | 'type' | 'name'>;
type Mate = Pick<ChatEventOf<'teammate'>, 'seatName' | 'vendor' | 'state' | 'passedOver' | 'task' | 'answer'>;
/** One who speaks in a discussion. `at`: since when it has been at it. */
export type Voice = Omit<Mate, 'task'> & { readonly key: string; readonly round: number; readonly at: string };
export type Part =
  | { readonly is: 'text'; readonly key: string; readonly text: string; /** Nothing more is coming for it. */ readonly whole: boolean; /** What its words show, by the places as they stand there. */ readonly pictures?: ReadonlyMap<string, ShownPicture> }
  /** What the turn has made and no words showed. */
  | { readonly is: 'pictures'; readonly key: string; readonly pictures: readonly ShownPicture[]; readonly more: number }
  /** One the person had made on Gemini's page on the web instead; `file`: where it lies in the project, null where it could not be put there. */
  | { readonly is: 'page-picture'; readonly key: string; readonly picture: ShownPicture; readonly file: string | null }
  /** Some of what it made is in the person's documents as well. */
  | { readonly is: 'works'; readonly key: string }
  /** What the person said while the turn was under way. `waiting`: the one who leads has not come to it yet; `stopped`: the person stopped the turn before that; `missed`: it ended otherwise before that, and this is told with the next message. */
  | { readonly is: 'word'; readonly key: string; readonly word: string; readonly text: string; readonly state: 'waiting' | 'heard' | 'stopped' | 'missed' }
  | { readonly is: 'steps'; readonly key: string; readonly steps: readonly Step[] }
  | { readonly is: 'ask'; readonly key: string; readonly question: boolean; readonly state: AskState; /** It was for no more than a look at files. */ readonly looks?: true }
  | ({ readonly is: 'mate'; readonly key: string; readonly parts: readonly Part[] } & Mate)
  /** A question talked over by several at once. `calledOff`: it is the person who stopped it, not something that went wrong. */
  | ({ readonly is: 'talk'; readonly key: string; readonly voices: readonly Voice[]; readonly calledOff: boolean; /** They answer one another, one at a time. */ readonly mutual: boolean; /** What the person put in meanwhile, each after the call it came after. */ readonly puts: readonly { readonly after: string; readonly text: string }[] } & Pick<ChatEventOf<'discussion'>, 'meeting' | 'topic' | 'state' | 'conclusion'>)
  | { readonly is: 'plan'; readonly key: string; readonly steps: ChatEventOf<'plan'>['steps'] }
  /** What a vendor said its turn changed: not shown where the app has looked itself. */
  | { readonly is: 'files'; readonly key: string; readonly files: ChatEventOf<'files-changed'>['files'] }
  /** What is different in the project's files after the turn, and can be put back. */
  | ({ readonly is: 'changed'; readonly key: string } & Pick<ChatEventOf<'turn-files'>, 'files' | 'more' | 'kept'>)
  /** Another division of the work, to be looked at; null: a meeting that was to come to one came to none. */
  | { readonly is: 'board'; readonly key: string; readonly proposal: Proposal | null }
  /** Changes to the board in use, to be ticked; null: a meeting that was to come to some came to none. `applied`: which of them the person has made. */
  | { readonly is: 'better'; readonly key: string; readonly better: Better | null; readonly applied: Applied | null }
  /** What is to be said at another time, once the person has pressed the button for it. */
  | { readonly is: 'later'; readonly key: string; readonly laters: Laters }
  /** Another conversation has changed files that were known here. */
  | { readonly is: 'clash'; readonly key: string; readonly other: string; readonly files: ChatEventOf<'clash'>['files'] };

export type TurnView = {
  readonly said: { readonly text: string; readonly attached: readonly Attached[]; readonly state: 'sending' | 'taken' | 'failed' | 'unsure'; readonly why: Why | null; /** It called a meeting. */ readonly meeting?: true } | null;
  readonly parts: readonly Part[];
  /** Under way, with nothing on screen that shows it. */
  readonly thinking: boolean;
  /** The person has what was said so far put in short; `done` once it is, with nothing said to it. */
  readonly compact: 'doing' | 'done' | null;
  /** The app is still looking at the project's files, and the words have not gone out. */
  readonly remembering: boolean;
  readonly end: { readonly reason: TurnEnd; readonly why: Why | null } | null;
};

/** No person reads a card this fast: it takes no press in its first half second. */
export const FIRST_PRESS_AFTER = 500;

/** A message as it is shown from the press that sent it until the record has it. */
export const onTheWay = ({ message, text, attached, meeting = false, instead }: { readonly message: string; readonly text: string; readonly attached?: readonly Attached[] | undefined; readonly meeting?: boolean; readonly instead?: string }): TurnLog => ({ ...EMPTY_TURN, prompt: { message, text, attached, at: '', meeting, ...(instead !== undefined && { instead }) } });
/** Whether the conversation began with a meeting. */
export const beganWithMeeting = (turns: readonly TurnLog[]): boolean => turns.find((turn) => turn.number !== null)?.events.some((e) => e.type === 'discussion' && e.meeting) === true;
/** Whether a meeting is under way in it: what is there to stop is the meeting. */
export const inMeeting = (turns: readonly TurnLog[]): boolean => {
  const last = turns.at(-1)?.events.findLast((e) => e.type === 'discussion' || e.type === 'turn-ended');
  return last?.type === 'discussion' && last.meeting && (last.state === 'talking' || last.state === 'summing');
};
/** The files a call is about, the first and the others. */
export const filesOf = ({ file, also }: Pick<Subject, 'file' | 'also'>): readonly NonNullable<Subject['file']>[] => (file === null ? also : [file, ...also]);

/** Whether what is asked for is a look at files and nothing besides, and all of it is said. */
export const onlyLooks = (e: Pick<ChatEventOf<'permission'>, 'kind' | 'subject'>): boolean => {
  const { command, url, uses, plan, begins } = e.subject;
  return (e.kind === 'read' || e.kind === 'search') && filesOf(e.subject).length > 0 && command === null && url === null && uses === undefined && plan === undefined && begins === undefined && !isUnseen(e);
};

const ofTurn = (turn: TurnLog): readonly ChatEvent[] => (turn.pieces.length === 0 ? turn.events : [...turn.events, ...turn.pieces].sort((a, b) => a.seq - b.seq));

/** Those who speak in the discussions of a turn, by the call of each: how they are now, and since when they have been at it. One that has nothing told of it yet is not among them. */
function voicesIn(events: readonly ChatEvent[]): { readonly calls: ReadonlySet<string>; readonly told: ReadonlyMap<string, Omit<Voice, 'round'>> } {
  const calls = new Set(events.flatMap((e) => (e.type === 'discussion' ? e.voices.map((voice) => voice.ask) : [])));
  const told = new Map<string, Omit<Voice, 'round'>>();
  for (const e of events) {
    if (e.type !== 'teammate' || !calls.has(e.ask)) continue;
    const { ask: key, vendor, state, passedOver, answer } = e;
    const before = told.get(key);
    told.set(key, { key, seatName: ours(e.seatName), vendor, state, passedOver, answer, at: before === undefined || before.state === 'waiting' ? e.at : before.at });
  }
  return { calls, told };
}

/** One who spoke in a discussion, with each time it did: once, or once more after it heard the others. */
export type Speaker = Pick<Voice, 'key' | 'seatName' | 'vendor'> & { readonly rounds: readonly Voice[] };
export function speakersOf(voices: readonly Voice[]): readonly Speaker[] {
  const first = voices.filter((voice) => voice.round === 1);
  const again = voices.filter((voice) => voice.round > 1);
  const row = (voice: Voice, more: readonly Voice[] = []): Speaker => ({ key: voice.key, seatName: voice.seatName, vendor: voice.vendor, rounds: [voice, ...more] });
  const rows = first.map((voice) => {
    const at = again.findIndex((one) => one.seatName === voice.seatName && one.vendor === voice.vendor);
    return row(voice, at < 0 ? [] : again.splice(at, 1));
  });
  // In a meeting that another one goes on with there is only what each said last.
  return [...rows, ...again.map((voice) => row(voice))];
}

/** Looks at files that were asked for one after the other, and were answered alike, are one row of steps and one line that says how: they came as one card. */
function together(parts: readonly Part[]): readonly Part[] {
  const all: Part[] = [];
  for (const part of parts) {
    const [row, ask, more] = all.slice(-3);
    const last = all.at(-1);
    // Asked for all at once.
    if (part.is === 'ask' && part.looks && last?.is === 'ask' && last.looks && last.state === part.state) continue;
    if (part.is === 'ask' && part.looks && all.length > 2 && row?.is === 'steps' && ask?.is === 'ask' && ask.looks && ask.state === part.state && more?.is === 'steps') all.splice(-3, 3, { ...row, steps: [...row.steps, ...more.steps] }, ask);
    else all.push(part.is === 'mate' ? { ...part, parts: together(part.parts) } : part);
  }
  return all;
}

type Writing<T> = T extends unknown ? { -readonly [K in keyof T]: T[K] } : never;
/** A part while it is put together. */
type Building = Writing<Part>;

export function turnView(turn: TurnLog): TurnView {
  const parts: Building[] = [];
  const inMate = new Map<string, Building[]>();
  const events = ofTurn(turn);
  const ended = turn.events.findLast((e) => e.type === 'turn-ended');
  const over = ended !== undefined;
  const whole = new Set(turn.events.flatMap((e) => (e.type === 'message-completed' ? [e.message] : [])));
  /** The steps of each part that holds some, by its key, and by the call of each step. */
  const rows = new Map<string, Step[]>();
  const steps = new Map<string, Step[]>();
  const closed = new Map<string, ChatEventOf<'permission-resolved'> | ChatEventOf<'question-resolved'>>();
  for (const e of turn.events) if (e.type === 'permission-resolved' || e.type === 'question-resolved') closed.set(e.request, e);
  const count = new Map<string, number>();
  /** What the words of each message show. */
  const pictures = new Map<string, ReadonlyMap<string, ShownPicture>>();
  const voices = voicesIn(events);
  // What they do on the way is put where nobody looks.
  for (const call of voices.calls) inMate.set(call, []);
  /** What comes from a teammate goes inside its block. */
  const into = (by: string | null): Building[] => (by === null ? parts : (inMate.get(by) ?? parts));
  /** Told whole each time: it stays where it first came. */
  const change = (next: Building): void => {
    const at = parts.findIndex((part) => part.key === next.key);
    if (at < 0) parts.push(next);
    else parts[at] = next;
  };

  /** Null: the app gave the answer by itself, because the person has files in the project changed without asking, and it went as it should: nothing is said of it. */
  function ask(e: ChatEventOf<'permission'> | ChatEventOf<'question'>): AskState | null {
    const answer = turn.answers.find((one) => one.connection === e.connection && one.request === e.request);
    const end = closed.get(e.request);
    if (end !== undefined && end.end !== 'answered') return end.end;
    if (answer?.type === 'answer-permission' && answer.byItself === true) return null;
    if (end === undefined && answer === undefined) return over || has(turn, 'turn-stopping') ? 'cancelled' : 'waiting';
    if (e.type === 'question') return 'replied';
    const option = answer?.type === 'answer-permission' ? answer.option : end?.type === 'permission-resolved' ? end.option : null;
    const kind = e.options.find((one) => one.id === option)?.kind;
    return kind === 'allow-once' || kind === 'allow-always' ? 'allowed' : 'refused';
  }

  for (const e of events) {
    switch (e.type) {
      case 'text': {
        // What the person says in the middle of it stands after it: its words are not to be cut in two.
        const last = parts.findLast((part) => part.is !== 'word');
        if (last?.is === 'text' && last.key.startsWith(`${e.message}#`)) last.text += e.text;
        // Empty lines before the words come, or between two steps, are nothing to show.
        else if (e.text.trim() !== '') {
          const n = count.get(e.message) ?? 0;
          count.set(e.message, n + 1);
          parts.push({ is: 'text', key: `${e.message}#${n}`, text: e.text, whole: whole.has(e.message) });
        }
        break;
      }
      case 'tool': {
        const run = steps.get(e.call);
        const at = run?.findIndex((step) => step.call === e.call) ?? -1;
        const step: Step = { call: e.call, kind: e.kind, status: over && e.status === 'running' ? 'cancelled' : e.status, passed: e.passed, files: filesOf(e.subject).length > 0 ? filesOf(e.subject) : (run?.[at]?.files ?? []), command: e.subject.command ?? run?.[at]?.command ?? null };
        if (run !== undefined) {
          run[at] = step;
          break;
        }
        const target = into(e.by);
        const last = target.at(-1);
        const row = last?.is === 'steps' ? rows.get(last.key)! : [];
        if (last?.is !== 'steps') {
          target.push({ is: 'steps', key: `steps:${e.call}`, steps: row });
          rows.set(`steps:${e.call}`, row);
        }
        row.push(step);
        steps.set(e.call, row);
        break;
      }
      case 'permission':
      case 'question': {
        const state = ask(e);
        if (state !== null) into(e.by).push({ is: 'ask', key: `ask:${e.request}`, question: e.type === 'question', state, ...(e.type === 'permission' && onlyLooks(e) && { looks: true }) });
        break;
      }
      case 'discussion': {
        const { talk, meeting, topic, conclusion } = e;
        const state = over && (e.state === 'talking' || e.state === 'summing') ? 'stopped' : e.state;
        const each = e.voices.flatMap(({ ask: call, round }): Voice[] => {
          const voice = voices.told.get(call);
          return voice === undefined ? [] : [{ ...voice, round, state: over && (voice.state === 'waiting' || voice.state === 'working') ? 'stopped' : voice.state }];
        });
        const calledOff = state === 'stopped' && (ended?.reason === 'stopped' || has(turn, 'turn-stopping'));
        change({ is: 'talk', key: `talk:${talk}`, meeting, topic, state, voices: each, calledOff, mutual: e.mutual === true, puts: e.puts ?? [], conclusion });
        break;
      }
      case 'board-proposed':
        // One put right in the same turn takes the place of the one before.
        change({ is: 'board', key: 'board', proposal: e.proposal });
        break;
      case 'changes-proposed':
        change({ is: 'better', key: 'better', better: e.better, applied: turn.applied });
        break;
      case 'later-proposed':
        change({ is: 'later', key: 'later', laters: e.laters });
        break;
      case 'teammate': {
        if (voices.calls.has(e.ask)) break;
        const { ask: call, vendor, passedOver, task, answer } = e;
        const own = inMate.get(call) ?? [];
        inMate.set(call, own);
        const state = over && (e.state === 'waiting' || e.state === 'working') ? 'stopped' : e.state;
        change({ is: 'mate', key: `mate:${call}`, seatName: ours(e.seatName), vendor, state, passedOver, task, answer, parts: own });
        break;
      }
      case 'plan':
        if (e.steps.length > 0) change({ is: 'plan', key: 'plan', steps: e.steps });
        break;
      case 'pictures':
        if (e.message === null) change({ is: 'pictures', key: 'pictures', pictures: e.pictures, more: e.more });
        else pictures.set(e.message, new Map(e.pictures.map((one) => [one.written!, one])));
        break;
      case 'turn-files':
        change({ is: 'changed', key: 'changed', files: e.files, more: e.more, kept: e.kept });
        break;
      case 'files-changed':
        if (e.files.length > 0 && !has(turn, 'turn-files')) parts.push({ is: 'files', key: `files:${e.seq}`, files: e.files });
        break;
      case 'put-in': {
        const at = parts.findIndex((part) => part.key === `word:${e.word}`);
        if (at >= 0) parts.splice(at, 1);
        // It stands where it was heard, and until then below all else.
        if (e.state !== 'moved') parts.push({ is: 'word', key: `word:${e.word}`, word: e.word, text: e.text, state: e.state === 'heard' ? 'heard' : ended?.reason === 'stopped' || (!over && has(turn, 'turn-stopping')) ? 'stopped' : over ? 'missed' : 'waiting' });
        break;
      }
      case 'clash': {
        // One line for all that one other conversation did, where the first of it was heard.
        const before = parts.find((part) => part.is === 'clash' && part.other === e.other);
        const files = before?.is === 'clash' ? before.files : [];
        change({ is: 'clash', key: `clash:${e.other}`, other: e.other, files: [...files, ...e.files.filter((file) => !files.some((had) => had.path === file.path))] });
        break;
      }
    }
  }
  const isBelow = (part: Building): boolean => part.is === 'word' && part.state !== 'heard';
  parts.push(...parts.splice(0).sort((a, b) => Number(isBelow(a)) - Number(isBelow(b))));
  // It was made after all of the others.
  for (const { picture, file } of turn.onPage) parts.push({ is: 'page-picture', key: `page:${picture.id}`, picture, file });
  if ([...turn.events.filter((e) => e.type === 'pictures'), ...turn.onPage].some(({ works }) => works === true)) parts.push({ is: 'works', key: 'works' });
  // Words that others follow, and those of a turn that is over, are whole as they stand.
  const last = parts.findLast((part) => part.is !== 'word');
  const shown = together(
    parts.map((part): Part => {
      if (part.is !== 'text') return part;
      const shows = pictures.get(part.key.slice(0, part.key.lastIndexOf('#')));
      return { ...part, ...((over || part !== last) && { whole: true }), ...(shows !== undefined && { pictures: shows }) };
    }),
  );
  const running = turn.number !== null && !over;
  const looks = turn.events.at(-1);
  const busy = shown.some((part) => (part.is === 'text' && !part.whole) || (part.is === 'steps' && part.steps.some((step) => step.status === 'running')) || (part.is === 'mate' && (part.state === 'waiting' || part.state === 'working')) || (part.is === 'talk' && (part.state === 'talking' || part.state === 'summing')) || (part.is === 'ask' && part.state === 'waiting'));
  const calls = turn.prompt?.meeting === true || shown.some((part) => part.is === 'talk' && part.meeting);
  const said = turn.prompt === null ? null : ({ text: turn.prompt.text, attached: turn.prompt.attached ?? [], state: turn.number !== null ? 'taken' : (turn.lost?.how ?? 'sending'), why: turn.lost?.why ?? null, ...(calls && { meeting: true as const }) } as const);
  const isTidied = turn.prompt !== null && isCompact(turn.prompt.text) && shown.length === 0;
  const compact = !isTidied ? null : running ? 'doing' : ended?.type === 'turn-ended' && ended.reason === 'completed' ? 'done' : null;
  return { said, parts: shown, compact, thinking: running && !busy, remembering: running && looks?.type === 'remembering' && !looks.over, end: ended?.type === 'turn-ended' ? { reason: ended.reason, why: ended.trouble } : null };
}

/** What a turn's answer says, for copying it: the model's own words alone, and what a discussion came to. */
export const answerText = (parts: readonly Part[]): string => parts.flatMap((part) => (part.is === 'text' ? [part.text.trim()] : part.is === 'talk' && part.conclusion !== null ? [conclusionWords(part.conclusion)] : part.is === 'board' && part.proposal !== null ? [proposalWords(part.proposal)] : part.is === 'better' && part.better !== null ? [betterWords(part.better)] : part.is === 'later' ? [laterWords(part.laters)] : [])).join('\n\n');

/** Why the conversation came to a stand, when its last turn did: the turn failed, or its message was not taken. */
export function lastTrouble(log: ChatLog): Why | null {
  const turn = log.turns.at(-1);
  if (turn === undefined) return null;
  if (turn.number === null) return turn.lost?.why ?? null;
  const end = turn.events.findLast((e) => e.type === 'turn-ended');
  return end?.type === 'turn-ended' ? end.trouble : null;
}

// The words.

/** What a kind of step is: while it runs, once it is done, and as the name of what did not work. */
const STEP_WORDS: Readonly<Record<ToolKind, { doing: string; done: string; what: string }>> = {
  read: { doing: MOOD_SHOWS.read.text, done: tr`看了檔案`, what: tr`看檔案` },
  search: { doing: MOOD_SHOWS.find.text, done: tr`找了檔案`, what: tr`找檔案` },
  web: { doing: MOOD_SHOWS.search.text, done: tr`上網查了資料`, what: tr`上網查資料` },
  edit: { doing: MOOD_SHOWS.type.text, done: tr`改了檔案`, what: tr`改檔案` },
  shell: { doing: MOOD_SHOWS.run.text, done: tr`執行了指令`, what: tr`執行指令` },
  verify: { doing: MOOD_SHOWS.check.text, done: tr`檢查跑完了`, what: tr`檢查` },
  agent: { doing: tr`正在請幫手做事`, done: tr`請幫手做了事`, what: tr`請幫手做事` },
  ask: { doing: tr`正在準備問你`, done: tr`問了你問題`, what: tr`問你問題` },
  other: { doing: tr`正在做一個步驟`, done: tr`做了一個步驟`, what: tr`這個步驟` },
};
export function stepWords({ kind, status, passed }: Pick<Step, 'kind' | 'status' | 'passed'>): string {
  const { doing, done, what } = STEP_WORDS[kind];
  if (status === 'running') return doing;
  if (status === 'failed') return tr`${what}沒成功`;
  if (status === 'cancelled') return tr`${what}停下來了`;
  return passed ? tr`檢查通過` : done;
}

export const ASK_WORDS: Readonly<Record<AskState, string>> = {
  waiting: tr`在等你決定，看上面的待處理`,
  allowed: tr`你同意了`,
  refused: tr`你拒絕了`,
  replied: tr`你回答了`,
  cancelled: tr`已經取消`,
  expired: tr`連線中斷，這次沒有做`,
  unconfirmed: tr`結果不明，可能已經做了`,
};
/** The same for a question, where nothing was to be done. */
export const askWords = (state: AskState, question: boolean): string => (question && state === 'expired' ? tr`連線中斷，這個問題不用回答了` : question && state === 'unconfirmed' ? tr`連線中斷，它可能沒收到你的回答` : ASK_WORDS[state]);

/** What is said when something cannot go on, with what to do next, and the one button that helps: none for most. */
export type Help = { readonly words: string; readonly button: 'sign-in' | 'new' | 'place' | 'anew' | null };
export function troubleWords(why: Why, vendor: Vendor): Help {
  const name = NAMES[vendor];
  switch (why) {
    case 'not-installed':
      return { words: tr`這台電腦還沒安裝 ${name} 的程式。裝好、登入以後，再說一次就可以。`, button: null };
    case 'signed-out':
      return { words: tr`${name} 的登入已經失效，或還沒登入。登入以後，回來再說一次就好。`, button: 'sign-in' };
    case 'no-quota':
      return { words: tr`${name} 的額度用完了，等補滿後再說一次。`, button: null };
    case 'offline':
      return { words: tr`現在連不上網路。看看網路有沒有通，再說一次。`, button: null };
    case 'version':
      return { words: tr`${name} 的程式版本不合。到右上角 ☰ 的「串接 AI」看看它有沒有新版，更新以後再說一次。`, button: null };
    case 'no-model':
      return { words: tr`這個 ${name} 帳號不能用選的模型，可能要付費方案才有。在輸入框下面換一個模型，再說一次。`, button: null };
    case 'updating':
      return { words: tr`${name} 正在換成新版。等它更新好，再說一次就可以。`, button: null };
    case 'folder-missing':
      return { words: tr`找不到這個專案的資料夾，可能搬走或改名了。選它現在的位置，對話和房間都會跟過去。`, button: 'place' };
    case 'session-missing':
      return { words: tr`${name} 已經找不到這段對話的紀錄。再說一次，會把前面的對話交給它，從這裡接著做。`, button: null };
    case 'gone':
      return { words: tr`這段對話已經不在了。開一個新對話就能繼續。`, button: 'new' };
    case 'all-busy':
      return { words: tr`現在同時在做事的對話太多了。等其中一個做完，再說一次。`, button: null };
    case 'in-use':
      return { words: vendor === 'gpt' ? tr`這段對話也在別的 GPT 程式裡開著，像是 Codex，一次只有一邊能用。把那邊完全關掉，右下角的小圖示也要，再說一次就好。` : tr`這段對話正在別的地方使用。把那邊關掉，再說一次。`, button: 'anew' };
    case 'own-settings':
      return { words: tr`這個專案附了會自己執行的設定，${name} 沒辦法在關著它們的時候開工。看一下聊天最上面那一條，決定要不要打開，或到分工板換別人當主控。`, button: null };
    case 'crashed':
      return { words: tr`${name} 的程式突然停了。再說一次，它會重新開始。`, button: null };
    case 'busy':
      return { words: tr`${name} 還在做上一件事。等它做完，或先按停止。`, button: null };
    case 'no-lead':
      return { words: tr`現在沒有能當主控的 AI。到分工板看看誰可以接手。`, button: null };
    case 'unknown':
    case 'refused':
      return { words: tr`出了一點問題，沒有做成。等一下再試一次。`, button: null };
  }
}

/** Why the last thing asked for at the input was not done. */
type AtInput = 'at-work' | 'too-many' | 'too-many-now' | 'no-place' | 'said-late' | 'queue-full' | 'queue-past' | 'queue-not-kept' | 'queue-unkept' | 'no-room-back';
export type Note = Why | 'no-auto' | 'new-lead' | AtInput | keyof typeof MOVE_NOTES;
const NOTE_WORDS: Readonly<Record<Exclude<AtInput, 'at-work'>, string>> = {
  'too-many': tr`一次最多附 ${ATTACHED_MOST} 個。其他的下一句再附`,
  'too-many-now': tr`一次最多附 ${ATTACHED_MOST} 個。先拿掉幾個再送`,
  'no-place': tr`有東西沒附上：找不到它在這台電腦的哪裡。先把它存成檔案，再拖進來`,
  'said-late': tr`終端機裡剛才說的還沒能記進聊天，之後會自己再試`,
  'queue-full': tr`一個對話最多排 ${QUEUE_MOST} 句。等前面的送出去，再排新的`,
  'queue-past': tr`時間已經過了。跟他們說一個新的時間，再排一次。`,
  'queue-not-kept': tr`沒能存進這台電腦，先放回輸入框。看看硬碟是不是滿了，再排一次`,
  'queue-unkept': tr`沒能存進這台電腦，會一直再試。要是還沒存好就關掉 Chibi Swarm，重開後會變回原樣。看看硬碟是不是滿了`,
  'no-room-back': tr`一次最多附 ${ATTACHED_MOST} 個，放回來會太多。先把輸入框這句送出去，再放回來`,
};
const isOfMove = (note: Note): note is keyof typeof MOVE_NOTES => Object.hasOwn(MOVE_NOTES, note);
/** Where there is no button to choose the folder's place by. */
const FIND_IT = tr`找不到這個專案的資料夾，可能搬走或改名了。按上面專案分頁的小箭頭，用「選新位置…」告訴我它在哪裡`;
const isAtInput = (note: Note): note is keyof typeof NOTE_WORDS => Object.hasOwn(NOTE_WORDS, note);
export function noteWords(note: Note, vendor: Vendor): string {
  if (note === 'at-work') return tr`${NAMES[vendor]} 還在工作。等它做完，或先按停止，再換到終端機`;
  if (note === 'no-auto') return tr`這裡的 ${NAMES[vendor]} 現在不能用「自動」，先改回「每次先問」`;
  if (note === 'new-lead') return tr`主控換成 ${NAMES[vendor]} 了，權限先回到「每次先問」`;
  if (note === 'folder-missing') return FIND_IT;
  if (isOfMove(note)) return MOVE_NOTES[note];
  return isAtInput(note) ? NOTE_WORDS[note] : troubleWords(note, vendor).words;
}

/** Why no other conversation could be begun from a turn. */
export const branchTrouble = (why: Why): string => (why === 'folder-missing' ? FIND_IT : why === 'gone' ? tr`這段對話已經不在了，沒辦法從這裡另開。` : tr`現在沒辦法從這裡另開對話。專案正在搬位置的話，等它搬好再按一次。`);

/** What there is to know of a terminal beside the chat. `goesOn`: with what was said there; null while that is not known. `lacks`: it does not have all of that. */
export function terminalNote(goesOn: boolean | null, heard: boolean, lacks: boolean, vendor: Vendor): string {
  const own = tr`權限用它自己的設定`;
  if (goesOn === null) return own;
  if (!goesOn && lacks) return tr`聊天裡說過的這次沒能交給 ${NAMES[vendor]}，這是另開的對話，在這裡說的話不會出現在聊天裡。${own}`;
  if (goesOn) return heard ? tr`接著聊天裡的對話，在這裡說的話也會記進聊天。${own}` : tr`接著聊天裡的對話，在這裡說的話不會出現在聊天裡。${own}`;
  return heard ? tr`新的對話，在這裡說的話會記進聊天。${own}` : tr`新的對話，在這裡說的話不會出現在聊天裡。${own}`;
}
/** What is said at the input of a chat whose terminal is there still. */
export const besideTerminal = ({ taking, more }: { readonly taking: boolean; readonly more: boolean }): string =>
  taking ? tr`正在把終端機裡說的話記進來…` : more ? tr`終端機裡最後說的還沒有回答，有了會自己出現在這裡。在這裡送出會先把終端機關掉` : tr`終端機還開著這個對話，在這裡送出會先把它關掉`;

/** What is said over a terminal: nothing while its program goes on. `hands`: what was said in the chat goes to this one before it opens. */
export function terminalWords(stands: 'starting' | 'open' | 'over' | 'failed', why: Why | null, vendor: Vendor, hands: boolean = false): string | null {
  switch (stands) {
    case 'open':
      return null;
    case 'starting':
      return hands ? tr`正在把聊天裡說過的交給 ${NAMES[vendor]}，好了就打開…` : tr`正在打開…`;
    case 'over':
      return tr`終端機裡的程式結束了`;
    case 'failed':
      return why === 'all-busy' ? tr`開著的終端機太多了。先在別的終端機裡輸入 /exit 結束一個，再試一次` : why === null || why === 'refused' || why === 'unknown' ? tr`終端機沒有打開，再試一次看看` : why === 'folder-missing' ? FIND_IT : troubleWords(why, vendor).words;
  }
}

/** How a turn ended, for the ends that are more than being done. */
export function endWords(reason: TurnEnd, why: Why | null, vendor: Vendor): Help | null {
  const only = (words: string) => ({ words, button: null });
  switch (reason) {
    case 'completed':
      return null;
    case 'stopped':
      return only(tr`你按了停止`);
    case 'declined':
      return only(tr`你拒絕了，所以先停在這裡`);
    case 'refused':
      return only(tr`${NAMES[vendor]} 不想回答這個`);
    case 'max-tokens':
      return only(tr`說得太長，先停在這裡，可以請它繼續`);
    case 'interrupted':
      return only(tr`連線中斷，這一輪沒有做完`);
    case 'failed':
      return troubleWords(why ?? 'unknown', vendor);
  }
}

/** What becomes of a teammate's work, by the seat's name. */
export function mateWords({ vendor, seatName, state }: Pick<Mate, 'vendor' | 'seatName' | 'state'>): string {
  const [name, seat] = [NAMES[vendor], tr`「${seatName}」`];
  switch (state) {
    case 'waiting':
      return tr`請 ${name} 做${seat}，等空位中`;
    case 'working':
      return tr`請 ${name} 做${seat}中…`;
    case 'done':
      return tr`${name} 完成了${seat}`;
    case 'failed':
      return tr`${name} 沒有做完${seat}`;
    case 'stopped':
      return tr`${name} 的${seat}停下來了`;
  }
}

const PASSED: Readonly<Record<Mate['passedOver'][number]['why'], string>> = {
  'not-installed': tr`還沒安裝`,
  'signed-out': tr`還沒登入`,
  'no-quota': tr`額度用完了`,
  offline: tr`連不上網路`,
  version: tr`程式版本不合`,
  updating: tr`正在更新`,
  'no-model': tr`這個帳號沒有這個模型`,
  'folder-missing': tr`找不到資料夾`,
  'session-missing': tr`找不到之前的對話`,
  'all-busy': tr`現在太忙`,
  'in-use': tr`正在別的地方使用`,
  'own-settings': tr`避不開這個專案自己帶的設定`,
  crashed: tr`的程式突然停了`,
  unknown: tr`出了一點問題`,
  timeout: tr`做太久了`,
  failed: tr`沒有做完`,
};
/** For each one who was to do it and did not: why, and who came in its place. */
export function passedWords({ passedOver, vendor }: Pick<Mate, 'passedOver' | 'vendor'>): readonly string[] {
  return passedOver.map((one, at) => tr`${NAMES[one.vendor]} ${PASSED[one.why]}，換 ${NAMES[passedOver[at + 1]?.vendor ?? vendor]} 來`);
}

/** Why one who was to speak in a discussion is not there: each who was tried for its place, and why that one could not. */
export function absentWords({ passedOver }: Pick<Mate, 'passedOver'>): string {
  // Without a name before it, what is said of a program is not said as belonging to one.
  const [only] = passedOver;
  if (only === undefined) return PASSED.failed;
  return passedOver.length === 1 ? (only.why === 'crashed' ? tr`程式突然停了` : PASSED[only.why]) : passedOver.map((one) => tr`${NAMES[one.vendor]} ${PASSED[one.why]}‖怎麼了`).join(tr`，`);
}

/** When something was, as people say it. */
export function agoWords(at: string, now: number): string {
  const [then, today] = [new Date(at), new Date(now)];
  const minutes = Math.floor((now - then.getTime()) / 60_000);
  if (minutes < 1) return tr`剛剛`;
  if (minutes < 60) return tr`${minutes} 分鐘前`;
  if (then.toDateString() === today.toDateString()) return tr`${Math.floor(minutes / 60)} 小時前`;
  if (then.toDateString() === new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1).toDateString()) return tr`昨天`;
  const day = `${then.getMonth() + 1}/${then.getDate()}`;
  return then.getFullYear() === today.getFullYear() ? day : `${then.getFullYear()}/${day}`;
}

/** What the list says of a conversation beside its title. `waiting`: the conversations that wait for the person. */
export function rowMark(row: Pick<ChatRow, 'chat' | 'turns' | 'ended'>, waiting: readonly string[]): 'waits' | 'works' | null {
  if (waiting.includes(row.chat)) return 'waits';
  return row.turns > 0 && row.ended === null ? 'works' : null;
}

/** How many turns are drawn, and how many more each time the person asks for earlier ones. */
export const TURNS_DRAWN = 40;
/** The first turn drawn. At the end, the last ones only; looking further up, none is taken away over what is looked at. */
export const drawnFrom = (was: number, turns: number, atEnd: boolean): number => (atEnd ? Math.max(0, turns - TURNS_DRAWN) : Math.min(was, turns));
