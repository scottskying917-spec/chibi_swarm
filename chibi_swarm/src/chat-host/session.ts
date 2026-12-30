import { basename, dirname, join } from 'node:path';
import type { Vendor } from '../contracts/activity.ts';
import type { Applied } from '../contracts/better.ts';
import type { Board, Effort, Pick as Choice } from '../contracts/board.ts';
import { canBeNamed, ChatEvent, isFilm, PUT_MOST, SHOWN_MOST, type Attached, type CardEnd, type ChatCommand, type ChatEventOf, type ChatRecord, type ChatSummary, type MeetsAbout, type Mode, type Sent, type Trouble, type TurnEnd } from '../contracts/chat.ts';
import { askedFrom } from '../domain/asked-changes.ts';
import { askedFaultyWords, askedGuide, askedShownWords } from '../domain/asked-words.ts';
import { betterForm, betterFacts, betterFaultyWords, betterFirstWords, betterMeetingWords, betterShownWords } from '../domain/better-words.ts';
import { betterFrom, type Counted } from '../domain/better.ts';
import { leaveOf, losesCheck, modeAfter, stillLeft, type Grant } from '../domain/mode.ts';
import type { Begun, FromHost, HostAsk, HostFacts, HostRefusal } from '../contracts/host.ts';
import type { OwnLimits } from '../contracts/own-settings.ts';
import type { AllowanceWindow } from '../contracts/vendor-state.ts';
import { answerTo, bare, isUnseen, kept } from '../domain/chat-log.ts';
import { filesOf, follow, NO_LOG, wasInTerminal, type ChatLog } from '../domain/chat-view.ts';
import { beginTelling, chatGone, fromChat } from '../domain/from-chat.ts';
import { canBeChanged, changedFrom, FOR_TERMINAL, handedTo, picturesBefore, putKey, ranOutIn, saidBefore, turnsOfIts, wasHeard, wordsToldIn } from '../domain/handover.ts';
import { namesFilm, picturesOf, readMarkdown } from '../domain/markdown.ts';
import { latersFrom } from '../domain/asked-later.ts';
import { laterFaultyWords, laterGuide, laterShownWords } from '../domain/later-words.ts';
import { fieldsOf, listOf } from '../domain/model-form.ts';
import { cutShort, heardOn, moreOf, newIn, stillToTake, toldIn } from '../domain/said-there.ts';
import { leftMeeting, type LeftMeeting } from '../domain/left-meeting.ts';
import { meetingAloneWords, meetingGoesOnWords, meetingSeats, meetingWasOverWords, meetingWords, noMateAtMeetingWords, noTalkAtMeetingWords, shownAlreadyWords } from '../domain/talk-words.ts';
import { proposalFrom } from '../domain/proposal.ts';
import { boardForm, boardFacts, boardMeetingWords, faultyWords, proposedWords, proposeFirstWords, proposeGuide } from '../domain/propose-words.ts';
import { ASK_TOOL, BETTER_TOOL, CHANGE_TOOL, CONCLUDE_TOOL, LATER_TOOL, PROPOSE_TOOL, TALK_TOOL, TEAM_SERVER, WAIT_TOOL, type ToolWords } from '../domain/team-tools.ts';
import { aloneOf, teamOf } from '../domain/board.ts';
import { noTurnWords, OWN_SHUT, teamTools, toldLead } from '../domain/team-words.ts';
import { COMPACTS_BARE, commandIn, goesAs, isWithoutModel } from '../domain/commands.ts';
import { wordsPutIn, withWords } from '../domain/with-words.ts';
import { appendChat, keepPicture, pictureFile, readChat, readPicture, summarize } from '../storage/chat-store.ts';
import { FILES_LISTED, type ChangedBy, type Way } from '../contracts/undo.ts';
import { plainBlock, plainLine } from '../contracts/plain-text.ts';
import { noted } from '../domain/changed-files.ts';
import { keyOf } from '../storage/project-look.ts';
import { putPicture, undoPicture } from '../storage/project-picture.ts';
import { keepWork, worksFolder, type Work } from '../storage/works.ts';
import { isInside } from '../storage/real-place.ts';
import { inTurn, pathKey } from '../storage/safe-file.ts';
import { cameAt, namesPicture, pictureAt, picturesSince, pictureTypeOf, pictureWhere } from '../storage/shown-picture.ts';
import type { Before, UndoStore } from '../storage/undo-store.ts';
import { untilSettled, Unusable, type Adapter, type Picture, type Said, type StartAdapter } from './adapter.ts';
import { grokFolders } from './film.ts';
import { accessFor, handOver } from './hand-over.ts';
import { shutFor, type OwnGate } from './own.ts';
import type { Bridge, Later, OpenBridge, Served, Told } from './bridge.ts';
import { answerAlone, placeOf, type FilePlace } from './subject.ts';
import { createTable, type Table } from './talk.ts';
import { field, whyNone, type Asker, type CardSaid, type Job, type Lead, type Team, type ToolSaid } from './team.ts';
import { tr } from '../words/tr.ts';

/**
 * One conversation: its record, the vendor's program that leads it while one runs, its turns, and what waits for the
 * person. What the program says is given its place here (`connection`, `seq`, `turn`), written down, and told to the
 * page and to the room. What the person says and answers is on the disk before it goes out.
 */

/** Words that come in many small pieces are written down together, no later than this after the first of them. */
const TOGETHER_FOR = 250;
/** A command waits so long, in milliseconds, for the program to say what it can be told to do by name. After that there is none. */
const ABLE_WITHIN = 5_000;
/** The most one event's text can hold. */
const TEXT_MOST = 200_000;
/** An answer the program got and lived on with for this long was taken: not every vendor says so. */
const TAKEN_AFTER = 500;
/** How long the end of a turn waits for its pictures to be read, in ms. */
export const SHOWN_WITHIN = 10_000;
/** So long the pictures wait to say that they are in the person's documents as well: those can be on another computer, that does not answer. */
export const WORKS_WITHIN = 3000;
/** With nothing to do for this long, the program is closed until the next message. */
export const ASLEEP_AFTER = 20 * 60_000;

/** The person's words wait no longer than this for the app to have looked at the project's files; and it is said that they do when it takes this long. */
export const REMEMBER_WITHIN = 10_000;
const SAID_AFTER = 1000;
/** So many bytes of films are kept of one turn. One more that the words tell of is played from where it lies. */
export const FILMS_OF_TURN = 250_000_000;
/** The folders of a project that the pictures and the films go into which the models make (`MAKES` in `domain/team-words.ts`). */
const MADE_IN = ['pictures', 'films'];
/** Calls that can change files and do not say which. */
const MAY_CHANGE: ReadonlySet<string> = new Set(['shell', 'verify', 'agent', 'other']);

/** An event's own part, without what this file puts on. */
type Bare<E> = E extends ChatEvent ? Omit<E, 'v' | 'chat' | 'connection' | 'seq' | 'turn' | 'at' | 'replay'> : never;
/** What numbers events: one life of a program, or a word of the host's own in between. */
type Line = { readonly connection: string; seq: number };

/** One life of the vendor's program. */
type Life = Line & {
  adapter: Adapter | null;
  bridge: Bridge | null;
  /** What it was started with, to tell when that no longer holds. */
  readonly told: string;
  /** What of the project's own it was started without, but for these limits. */
  shut: OwnLimits | null;
  readonly model: string | null;
  readonly effort: Effort | null;
  /** The names of the tools it was given for its team: none, and there is no way to one. */
  tools: readonly string[];
  /** What it can be told to do by name; null: it has not said yet. */
  able: ReadonlySet<string> | null;
  /** To be told once it has: a command of the person's waits for that. */
  toldAble: (() => void) | null;
  /** The way to its team was cut, and cannot be opened again in this life. */
  cut: boolean;
  /** It ended before it was ready. */
  lost: Trouble | null;
  turns: number;
  /** Ends its start when nobody wants it any more. */
  readonly unwanted: AbortController;
  /** Resolves once its start is over, whether that worked or not. */
  readonly started: Promise<void>;
  readonly settled: () => void;
  /** Set once it is ending, for whatever reason: resolves when it is gone. */
  leaving: Promise<void> | null;
};

type Turn = {
  readonly number: number;
  /** The board it began with: what changes on the board holds from the next turn on. */
  readonly board: Board;
  /** The same as those who could be used then can do it (`teamOf`). */
  readonly team: Board;
  /** Which of the person's boards that is. */
  readonly used: string;
  /** Where the project's folder really was when it began; null when that could not be found out. */
  readonly root: Promise<string | null>;
  /** The person called these together to talk over what they wrote; null: they talk to the leading one. */
  readonly meeting: readonly Vendor[] | null;
  /** What the meeting is to come to besides what they think; null: nothing. */
  readonly about: MeetsAbout | null;
  /** Whether it has come to that yet, or the leading one was told once that it is missing. */
  proposes: 'wanted' | 'reminded' | 'done' | null;
  /** How often things happened, once that was looked up for it. */
  counted: Counted | null;
  /** Where questions are talked over in it. */
  readonly table: Table;
  /** The person's words went out to the program. */
  sent: boolean;
  /** What those say the person has done since: files put back or forth, and pictures. */
  tells: { readonly put: ReadonlyMap<string, Way>; readonly pictures: readonly (string | null)[]; readonly unheard: ReadonlyMap<string, string> } | null;
  stopping: boolean;
  /** Something of it could not be put on the record: it ends as failed. */
  broken: boolean;
  ending: boolean;
  readonly jobs: Job[];
  /** The project's files that calls of this turn were said to have changed. */
  readonly changed: Set<string>;
  /** The same, those outside the project left out and those among them that a call was at when it was cut off, by `keyOf`. */
  readonly theirs: Map<string, string>;
  /** Calls that were asked about and have not been let go on: nothing was done by them. */
  readonly unanswered: Set<string>;
  /** A command was run, or something else done that can change files and does not say which. */
  mayHave: boolean;
  /** How the project's files were right before the person's words went out; null: they have not. */
  before: Before | null;
  /** The pictures that came with the person's words, or with those a meeting that goes on was called with. */
  readonly pictures: readonly Picture[];
  readonly began: number;
  /** What was said of each message that is not over yet. */
  readonly words: Map<string, string>;
  /** Where the leading one's own tools have put a picture or a film. */
  readonly made: string[];
  /** Resolves when the pictures of all that was said so far are shown; and where those lie, by `pathKey`. */
  showing: Promise<void>;
  /** It is over: a picture that is read only now comes too late. */
  showsNoMore: boolean;
  readonly shown: Set<string>;
  /** How many bytes of films were kept with the conversation. */
  filmBytes: number;
  /** What the person may say after it, when that was guessed before its end was on the record. */
  next: Extract<Said, { type: 'next' }> | null;
  /** Resolves when the programs of the jobs that were stopped are gone. */
  jobsGone: Promise<void>;
  /** Resolves when the next turn can begin. */
  /** What the person has said since it began that the one who leads has not come to yet, by the id of each. */
  readonly putIns: Map<string, string>;
  /** Its words are on their way to the program. */
  readonly out: Promise<void>;
  readonly wentOut: () => void;
  readonly over: Promise<void>;
  readonly finish: () => void;
};

type Card = {
  readonly said: CardSaid;
  readonly asker: Asker;
  /** The request's id as the asker knows it. */
  readonly own: string;
  readonly on: Life;
  readonly turn: Turn;
  /** As it passed; null until it is told. */
  event: ChatEvent | null;
  /** On the disk, and before whoever is to answer it. */
  open: boolean;
  /** The app answers it for the person, by this; null: the person does. */
  readonly byItself: Grant | null;
  /** An answer to it is on its way. */
  answered: boolean;
  /** The option picked, once an answer is on its way to the asker. */
  option: string | null;
  sent: boolean;
  /** Calls off the wait for the answer to have been taken. */
  cancel: () => void;
};

type SendCommand = Extract<ChatCommand, { type: 'send' }>;
type AnswerCommand = Extract<ChatCommand, { type: 'answer-permission' | 'answer-question' }>;
type AnswerRecord = Extract<ChatRecord, { type: 'answer-permission' | 'answer-question' }>;

/** What is known of a conversation when its session is made. */
export type Known = {
  readonly chat: string;
  readonly vendor: Vendor;
  readonly project: { readonly key: string; readonly label: string } | null;
  readonly folder: string;
  readonly vendorSession: string | null;
  readonly model: string | null;
  readonly effort: Effort | null;
  readonly turns: number;
  /** A meeting over how the work could go better was held in it: other changes than those can still be asked for. */
  readonly betters: boolean;
  /** Files the person has put back or forth since the last message. */
  readonly put: ReadonlyMap<string, Way>;
  /** The pictures the person had made on Gemini's page on the web since then, by their place in the project; null for one that is not there. */
  readonly fromPage: readonly (string | null)[];
  /** What the person said during the last turn that the model never heard (`neverHeard`). */
  readonly unheard: ReadonlyMap<string, string>;
  /** How much was left to the models there when the app was last closed. */
  readonly mode: Mode;
};

export type SessionParts = {
  readonly root: string;
  readonly adapters: Readonly<Record<Vendor, StartAdapter>>;
  readonly openBridge: OpenBridge;
  readonly team: Team;
  /** How long one tool call waits before it gives a ticket, by whose program leads. */
  readonly slices: Readonly<Record<Vendor, number>>;
  facts(): HostFacts;
  /** So much is left to the models in a conversation from now on, while this one leads it: for the next start of the app too. Resolves once that is on the disk. */
  keepMode(chat: string, mode: Mode, by: Vendor): Promise<void>;
  say(message: FromHost): void;
  now(): number;
  readonly later: Later;
  /** How often things happened in all the conversations of the last days. */
  counted(): Promise<Counted>;
  newId(): string;
  /** The place of the next thing told to the room, over all conversations. */
  place(): number;
  /** Where a folder really is, whatever links lead to it. */
  realRoot(folder: string): Promise<string>;
  /** Where a file written from a folder really is, from that folder; null when it is not in it. */
  realPlace(folder: string, path: string): Promise<string | null>;
  /** This conversation has looked at a file of its project, or changed it. */
  touched(chat: string, folder: string, file: string, how: 'looked' | 'changed'): void;
  /** Whether another conversation has changed this file of the project since then. */
  byAnother(chat: string, folder: string, file: string, from: number): boolean;
  /** What was in the projects' files before a turn. */
  readonly undo: UndoStore;
  readonly ownSettings: OwnGate;
  /** Whether a card of this conversation waits for the person, each time that changes. */
  waits(chat: string, now: boolean): void;
  /** Something of the conversation could not be written down: its record may lack the end of what it has the beginning of. */
  unwritten(chat: string): void;
  /** A place among the programs that lead at once: false when all are busy. Given back with `release`. */
  hold(session: Session): Promise<boolean>;
  /** Whether there would be such a place just now. */
  hasRoom(session: Session): boolean;
  release(session: Session): void;
  /** Whether another conversation has this vendor's conversation open. */
  inUse(session: Session): boolean;
};

export type Session = {
  /** The folder of its project. */
  readonly folder: string;
  /** Whether a turn is under way, or what was said for one is being taken in: it is seen in the chat by then, and the program that was there before can take its time to go. */
  isWorking(): boolean;
  /** Who leads it now. */
  vendor(): Vendor;
  /** The vendor's own conversation it goes on with; null before the vendor has named one. */
  vendorSession(): string | null;
  /** Since when it has had nothing to do; null while it has. */
  idleSince(): number | null;
  /** Runs `work` once everything asked of this conversation before is over. */
  ask<T>(work: () => Promise<T>): Promise<T>;
  /** The command's `mode`: as `setMode`, from this message on; left out, it stays as it is. `lead`: who leads from this message on; what was said before it came goes to it with the message. `files`: where the files are that go with it, by their names in the command. The command's `instead`: refused unless that is the person's last message and can be changed. `isSaid`: whether the command's `mode` is still what the person says, asked as it is taken up. Null also when the turn it began has failed or was stopped: the turn says so itself. */
  send(command: SendCommand, lead?: Choice, files?: Readonly<Record<string, string>>, isSaid?: (mode: Mode) => boolean): Promise<HostRefusal | null>;
  stop(turn: number): void;
  /** The person waits no longer for those who still think in the discussion of this turn. */
  enough(turn: number): void;
  /** The person says something while this turn is under way: to those who talk it over in it, or else to the one who leads. Whether it will still be heard in it. */
  putIn(turn: number, to: 'talk' | 'lead', text: string): Promise<boolean>;
  answer(command: AnswerCommand): Promise<HostRefusal | null>;
  setModel(model: string): void;
  /** Has the record say which model it is with, before the vendor does. */
  sayModel(): void;
  /** `to`: who was to lead next where the person chose it, whoever has led so far. */
  setMode(mode: Mode, to?: Vendor): void;
  mode(): Mode;
  /** Gets it ready to be gone on with in a terminal, led by `lead` from here on. */
  forTerminal(lead: Choice): Promise<Begun | HostRefusal>;
  /** Puts what was said in a terminal on its record; null: that is done. */
  takeSaid(what: Omit<Extract<HostAsk, { type: 'terminal-said' }>, 'type' | 'chat'>): Promise<HostRefusal | number>;
  /** The conversation `other` has changed a file that is known here; `place`: from this one's folder. */
  outdated(other: string, place: FilePlace): void;
  /** The person has put these files back to how they were before a turn, or forth again. `here`: from this conversation, whose record says so. */
  put(files: readonly string[], way: Way, here: boolean): Promise<unknown>;
  /** The person had this picture made on Gemini's page on the web, where this turn could not make one: it is kept with the conversation and put into the project's folder, and the model is told with the next message. Null: that is done, also where the project's folder did not take it. */
  pagePicture(turn: number, bytes: Uint8Array, apart: boolean): Promise<HostRefusal | null>;
  /** The cards that wait for the person, whole. */
  openCards(): readonly ChatEvent[];
  rename(title: string): Promise<ChatSummary | null>;
  /** Writes down that the person has made changes to their board that it came to, or taken them back. */
  applied(what: Applied): Promise<boolean>;
  /** Makes the summary anew, tells it and gives it. */
  summary(): Promise<ChatSummary | null>;
  /** Ends the program, and the turn with it when there is one. */
  rest(state: 'asleep' | 'closed', turnEnds?: TurnEnd): Promise<void>;
  /** The conversation is being taken off this computer: nothing more is told of it but that it is gone. */
  forget(): void;
  /** Resolves when all that was to be written is. */
  written(): Promise<void>;
};

const WINDOWS = [
  { id: '5h', label: tr`5 小時` },
  { id: 'week', label: tr`每週` },
  { id: 'month', label: tr`每月` },
] as const;
/** What a vendor said of its allowance in passing, in the form the rest of the app has it. */
export function sayAllowance(parts: Pick<SessionParts, 'say'>, vendor: Vendor, said: Extract<Said, { type: 'quota' }>): void {
  if (said.windows.length === 0) return;
  const windows = said.windows.map(({ id, usedPct, resetsAt }): AllowanceWindow => {
    const known = WINDOWS.find((window) => window.id === id);
    return { id: known?.id ?? 'other', label: known?.label ?? id.slice(0, 40), left: 100 - usedPct, resetsAt };
  });
  parts.say({ type: 'allowance', allowance: { vendor, state: 'known', left: Math.min(...windows.map((window) => window.left)), windows, at: said.fetchedAt } });
}

/** The events an answer is held against (`answerTo`): only these of a program's life are remembered. */
const REMEMBERED: ReadonlySet<ChatEvent['type']> = new Set<ChatEvent['type']>(['connection', 'turn-started', 'turn-stopping', 'turn-ended', 'permission', 'permission-resolved', 'question', 'question-resolved']);
/** An event the record does not have, as it is told: nobody can look up later how a turn ended whose end is not there, so it did not end well. */
const unrecorded = (e: ChatEvent): ChatEvent => (e.type === 'turn-ended' ? { ...e, reason: 'failed', trouble: 'unknown' } : e);
/** So much of one thing said in a terminal is kept: more than anybody types, and as much as a record takes of an answer. */
const SAID_MOST = 200_000;
/** The records that change what the list shows. */
const inSummary = (record: ChatRecord): boolean => record.type === 'created' || record.type === 'renamed' || record.type === 'led' || record.type === 'prompt' || record.type === 'prompt-state' || (record.type === 'event' && (record.event.type === 'session' || record.event.type === 'turn-started' || record.event.type === 'turn-ended'));

/** Folders and files of a project that make programs run by themselves: git's hooks, and the settings of the AI tools and of editors. */
const RUNS_THINGS = /^(?:\.git|\.husky|\.claude|\.codex|\.gemini|[._]agents?|\.grok|\.cursor|\.vscode|\.idea|\.devcontainer|\.mcp\.json|\.envrc)$/i;
/** Whether a change of this file could make something run later without a word: it is asked about also where files may be changed freely. */
export const runsThings = (path: string): boolean => path.split(/[\\/]/).some((part) => RUNS_THINGS.test(part.replace(/:.*$/, '').replace(/[. ]+$/, '')));

export function createSession(parts: SessionParts, known: Known): Session {
  const { chat, folder } = known;
  let { vendor, vendorSession, model, effort, turns } = known;
  /** The one who leads is known to have all that was said: while it is not, the record is looked into (`toBeTold`). */
  let hasAll = turns === 0;
  /** The vendor's own conversation was begun in a terminal or for one, and no turn of the app's was in it yet. */
  let untold = false;
  /** The vendor's own conversation, by its id, that no words have gone out in: the vendor has no record of one, so the next program cannot take it up. */
  let empty: string | null = null;
  let { betters } = known;
  let models: ChatEventOf<'session'>['models'] = [];
  /** How much is left to the models. `before`: what it was when the planning began. */
  let { mode } = known;
  /** What holds just now: at a meeting nothing is changed, however much is left to them once the person has decided. */
  const inForce = (): Mode => (turn !== null && turn.meeting !== null ? 'plan' : mode);
  let before: Mode = 'ask';
  let life: Life | null = null;
  let turn: Turn | null = null;
  let log: ChatRecord[] = [];
  let telling = beginTelling(known);
  let writing: Promise<unknown> = Promise.resolve();
  let forgotten = false;
  /** How much was asked of it and is not over. */
  let asked = 0;
  /** What the person said is being taken in, and no turn is under way yet. */
  let isComing = false;
  let idleFrom = parts.now();
  let cancelSleep = (): void => undefined;
  /** Text told and not written down yet. */
  let pending: { on: Life; turn: number; message: string; text: string; seq: number; at: string; cancel: () => void } | null = null;
  const cards = new Map<string, Card>();
  /** Whether it was last said that a card waits for the person. */
  let waited = false;
  const calls = new Map<string, ToolSaid>();
  /** What the person handed over in this life of the app, by whole paths: it may be looked at without asking. */
  const handed = new Set<string>();
  /** Files another conversation has changed since they were looked at here. */
  const outdated = new Set<string>();
  /** Files the person has put back or forth since the last message. */
  const put = new Map<string, Way>(known.put);
  /** The pictures the person had made on Gemini's page on the web since then. */
  let fromPage = known.fromPage;
  /** What they said while the last turn was under way that never came to the one who led it. */
  let unheard = new Map(known.unheard);

  const at = (): string => new Date(parts.now()).toISOString();
  const tell = (message: FromHost): void => {
    if (!forgotten) parts.say(message);
  };

  async function summary(): Promise<ChatSummary | null> {
    const made = await summarize(parts.root, chat).then(
      (read) => read.summary,
      () => null,
    );
    if (made !== null) tell({ type: 'summary', summary: made });
    return made;
  }

  /** Writes to the record, and tells of it once it is there; then `told` is called. False: it is not there. */
  function save(records: readonly ChatRecord[], durable: boolean, told: () => void = () => undefined): Promise<boolean> {
    const saved = appendChat(parts.root, chat, records, durable).then(
      (written) => {
        if (written) {
          for (const record of records) tell({ type: 'record', record });
          told();
        }
        return written;
      },
      () => false,
    );
    writing = Promise.all([writing, saved.then((written) => (written && records.some(inSummary) ? summary() : null))]);
    return saved;
  }

  async function keep(e: ChatEvent): Promise<boolean> {
    const record: ChatRecord = { v: 1, at: e.at, chat, type: 'event', event: e };
    if (REMEMBERED.has(e.type)) log.push(record);
    const written = await save([record], false);
    if (written) return true;
    tell({ type: 'passing', event: unrecorded(e) });
    // What the record lacks now can be the end of something: it is put right before anything more is begun in it.
    parts.unwritten(chat);
    if (turn !== null && turn.number === e.turn) fail(turn);
    return false;
  }

  /** An event as it would be now, at the next place of its line. */
  const drafted = (on: Line, of: number | null, bare: Bare<ChatEvent>): ChatEvent => ({ v: 1, chat, connection: on.connection, seq: on.seq, turn: of, at: at(), replay: false, ...bare }) as ChatEvent;
  /** The same, and the place is taken. */
  function placed(on: Line, of: number | null, bare: Bare<ChatEvent>): ChatEvent {
    const e = drafted(on, of, bare);
    on.seq += 1;
    return e;
  }

  function tellRoom(e: ChatEvent): void {
    const heard = fromChat(telling, e, parts.place());
    telling = heard.telling;
    for (const event of heard.events) tell({ type: 'activity', event });
  }

  /** Gives an event its place, and tells it to the room, the page and the record. */
  function emit(on: Line, of: number | null, bare: Bare<ChatEvent>): ChatEvent {
    const e = placed(on, of, bare);
    tellRoom(e);
    const stored = kept(e);
    const more = e.type === 'tool' && (e.subject.command !== null || e.subject.url !== null);
    if (stored === null || e.type === 'text' || more) tell({ type: 'passing', event: e });
    if (stored !== null && e.type !== 'text') void keep(stored);
    return e;
  }

  /** Writes down the text that has passed: before anything that comes after it. */
  function flush(): void {
    if (pending === null) return;
    const { on, turn: of, message, text, seq, at: when, cancel } = pending;
    pending = null;
    cancel();
    void keep({ v: 1, chat, connection: on.connection, seq, turn: of, at: when, replay: false, type: 'text', message, text });
  }

  function piece(on: Life, of: number, said: Extract<Said, { type: 'text' }>): void {
    if (pending !== null && (pending.message !== said.message || pending.text.length + said.text.length > TEXT_MOST)) flush();
    const e = emit(on, of, said);
    pending ??= { on, turn: of, message: said.message, text: '', seq: e.seq, at: e.at, cancel: parts.later(TOGETHER_FOR, flush) };
    pending.text += said.text;
    pending.seq = e.seq;
  }

  // What waits for the person.

  /** Says whether a card waits for the person, when that has changed. */
  function sayWaits(): void {
    const now = [...cards.values()].some((card) => card.open && card.byItself === null && !card.answered);
    if (now === waited) return;
    waited = now;
    parts.waits(chat, now);
  }

  function closeCard(card: Card, end: CardEnd): void {
    cards.delete(card.said.request);
    sayWaits();
    card.cancel();
    // One nobody was told of yet has nothing to be closed.
    if (card.event === null) return card.asker.closed();
    flush();
    const { request } = card.said;
    emit(card.on, card.turn.number, card.said.type === 'permission' ? { type: 'permission-resolved', request, end, option: end === 'answered' || end === 'unconfirmed' ? card.option : null } : { type: 'question-resolved', request, end });
    card.asker.closed();
  }

  /** Closes the cards of one asker, or of all. One whose answer went out was taken, unless the one it went to is gone (`expired`): then nobody can say. */
  function closeCards(end: 'cancelled' | 'expired', by?: string): void {
    for (const card of [...cards.values()]) {
      if (by !== undefined && card.asker.by !== by) continue;
      closeCard(card, card.sent ? (end === 'expired' ? 'unconfirmed' : 'answered') : end);
    }
  }

  /** The asker no longer asks this: there is nothing left to decide. */
  function takeBack(by: string | null, own: string): void {
    for (const card of [...cards.values()]) if (card.asker.by === by && card.own === own) closeCard(card, 'cancelled');
  }

  /** Takes up another mode, with the program and the teammates there are. */
  function turnTo(next: Mode): void {
    if (next === mode) return;
    if (next === 'plan') before = mode;
    mode = next;
    void parts.keepMode(chat, mode, vendor);
    life?.adapter?.setMode(inForce());
    for (const job of turn?.jobs ?? []) job.setMode?.(inForce());
  }

  /**
   * The option that allows this once, when the app may pick it for the person: any, where all is left to the one who
   * asks; else only when all it does is change files, each of them told, in the project, and none of those that make something run.
   */
  async function freely(said: CardSaid, asker: Asker): Promise<string | null> {
    const leave = leaveOf(inForce(), asker.vendor);
    // Whether a seat may begin is the person's to say, however much is left to the models: they had it so on the board.
    if (leave === null || said.type !== 'permission' || said.subject.begins !== undefined) return null;
    const once = said.options.find((option) => option.kind === 'allow-once');
    if (once !== undefined && leave === 'all') return once.id;
    if (!asker.edits || said.kind !== 'edit') return null;
    const { file, also, partly, command, url } = said.subject;
    if (once === undefined || file === null || partly || command !== null || url !== null) return null;
    // The folder may be a link, and lead somewhere else by now than when the person said what is to be done in it.
    const root = await turn?.root;
    if (root === null || root === undefined || (await parts.realRoot(folder).catch(() => null)) !== root) return null;
    for (const one of [file, ...also]) {
      if (!one.inProject || runsThings(one.path)) return null;
      const really = await parts.realPlace(root, one.path).catch(() => null);
      if (really === null || runsThings(really)) return null;
    }
    return once.id;
  }

  /** The option that allows this once, when all it does is look at something the person handed over in this conversation: that was given to be looked at. */
  async function handedOver(said: CardSaid): Promise<string | null> {
    if (said.type !== 'permission' || (said.kind !== 'read' && said.kind !== 'search')) return null;
    const { file, also, partly, command, url, uses } = said.subject;
    const once = said.options.find((option) => option.kind === 'allow-once');
    if (once === undefined || file === null || file.inProject || also.length > 0 || partly || command !== null || url !== null || uses !== undefined) return null;
    for (const place of handed) {
      const from = pathKey(place) === pathKey(file.path) ? dirname(place) : place;
      if ((await parts.realPlace(from, file.path).catch(() => null)) !== null) return once.id;
    }
    return null;
  }
  /** Whether what the app is to answer something by still holds. */
  const holds = (grant: Grant, by: Vendor): boolean => grant === 'handed' || stillLeft(leaveOf(inForce(), by), grant);

  /** Writes an answer down and hands it on. What it returns says why it did not go out. */
  async function give(card: Card, record: AnswerRecord): Promise<HostRefusal | null> {
    // Taken from here on: a second answer finds this one, written or not.
    log.push(record);
    card.answered = true;
    sayWaits();
    if (!(await save([record], true))) {
      fail(card.turn);
      return 'unknown';
    }
    // Closed while it was being written: it goes nowhere.
    if (cards.get(card.said.request) !== card) return 'gone';
    if (card.byItself !== null && !holds(card.byItself, card.asker.vendor)) {
      askAfterAll(card);
      return null;
    }
    const picked = record.type === 'answer-permission' && card.said.type === 'permission' ? card.said.options.find((option) => option.id === record.option) : undefined;
    const sent = record.type === 'answer-permission' ? picked !== undefined && card.asker.answer(card.own, picked.id, picked.kind) : card.asker.answerQuestion(card.own, record.answers);
    if (!sent) {
      closeCard(card, 'expired');
      return 'gone';
    }
    card.sent = true;
    if (record.type === 'answer-permission') {
      card.option = record.option;
      if (picked?.kind === 'allow-once') {
        card.asker.allowed();
        if (card.said.type === 'permission' && card.said.call !== null) card.turn.unanswered.delete(card.said.call);
      }
    }
    card.cancel = parts.later(TAKEN_AFTER, () => closeCard(card, 'answered'));
    return null;
  }

  /**
   * Puts a card on the record and then before the person: one that is not on the disk is never opened. The record comes
   * first, for it leaves out what only the card has; `byItself`: the room is not told, nobody is called for it.
   */
  async function show(card: Card): Promise<void> {
    flush();
    const e = placed(card.on, card.turn.number, card.said);
    card.event = e;
    const stored = kept(e)!;
    const record: ChatRecord = { v: 1, at: e.at, chat, type: 'event', event: stored };
    log.push(record);
    const written = await save([record], false, () => {
      if (cards.get(card.said.request) !== card) return;
      if (JSON.stringify(stored) !== JSON.stringify(e)) tell({ type: 'passing', event: e });
      card.open = true;
      if (card.byItself === null) tellRoom(e);
      sayWaits();
    });
    if (written) return;
    if (cards.delete(card.said.request)) card.asker.closed();
    card.asker.refuse(card.own);
    fail(card.turn);
  }

  /** The person has turned to being asked since the app was about to answer for them: the same request is put before them, as a card of its own. */
  function askAfterAll(card: Card): void {
    const { request } = card.said;
    cards.delete(request);
    flush();
    emit(card.on, card.turn.number, { type: 'permission-resolved', request, end: 'cancelled', option: null });
    const again: Card = { ...card, said: { ...card.said, request: parts.newId() }, event: null, open: false, byItself: null, answered: false };
    cards.set(again.said.request, again);
    void show(again);
  }

  async function openCard(said: CardSaid, asker: Asker, own: string): Promise<void> {
    const [on, of] = [life, turn];
    // What is not of the form cannot be shown as it is, nor answered for sure: two options of one id are not told apart.
    if (on === null || of === null || of.stopping || of.ending || !ChatEvent.safeParse(drafted(on, of.number, said)).success) return void asker.refuse(own);
    const card: Card = { said, asker, own, on, turn: of, event: null, open: false, byItself: null, answered: false, option: null, sent: false, cancel: () => undefined };
    cards.set(said.request, card);
    if (said.type === 'permission' && said.call !== null) of.unanswered.add(said.call);
    asker.opened();
    const leave = leaveOf(inForce(), asker.vendor);
    if (leave === null && handed.size === 0) return show(card);
    const left = await freely(said, asker);
    const once = left ?? (await handedOver(said));
    // Finding that out took a moment, in which the turn may have been stopped, the request taken back, or the person have turned to being asked.
    if (cards.get(said.request) !== card) return void asker.refuse(own);
    const grant: Grant | null = left === null ? 'handed' : leave;
    if (once === null || grant === null || !holds(grant, asker.vendor)) return show(card);
    const itself: Card = { ...card, byItself: grant };
    cards.set(said.request, itself);
    await show(itself);
    if (cards.get(said.request) === itself) await give(itself, { v: 1, at: at(), chat, type: 'answer-permission', connection: on.connection, turn: of.number, request: said.request, option: once, byItself: true });
  }

  // Tool calls.

  function tool(said: ToolSaid): void {
    if (life === null || turn === null) return;
    // The call going on is the word that the answer about it was taken.
    for (const card of [...cards.values()]) if (card.sent && card.said.type === 'permission' && card.said.call === said.call) closeCard(card, 'answered');
    if (said.status === 'running') calls.set(said.call, said);
    else calls.delete(said.call);
    flush();
    emit(life, turn.number, said);
    const files = filesOf(said.subject);
    // One cut off may have been half way: whatever is different of its files is of its doing.
    if (said.status === 'done' || (said.status === 'cancelled' && !turn.unanswered.has(said.call))) {
      if (MAY_CHANGE.has(said.kind)) turn.mayHave = true;
      if (said.kind === 'edit') claim(turn, files);
    }
    if (said.status !== 'done' || (said.kind !== 'read' && said.kind !== 'edit')) return;
    if (said.kind === 'edit') for (const { path } of files) turn.changed.add(path);
    touch(files, said.kind === 'read' ? 'looked' : 'changed');
  }

  /** These files are known here as they are now, and what others knew of the changed ones is not so any more. One that was changed without being looked at again first may have been written over: that is still to be told. */
  function touch(files: readonly { readonly path: string; readonly inProject: boolean }[], how: 'looked' | 'changed'): void {
    for (const { path, inProject } of files) {
      if (!inProject) continue;
      if (how === 'looked') outdated.delete(path);
      parts.touched(chat, folder, path, how);
    }
  }

  function claim(of: Turn, files: readonly { readonly path: string; readonly inProject: boolean }[]): void {
    for (const { path, inProject } of files) if (inProject) of.theirs.set(keyOf(path), path);
  }

  /** The calls under way, of one asker or of all, are over with what they were part of. */
  function closeCalls(by?: string): void {
    for (const said of [...calls.values()]) if (by === undefined || said.by === by) tool({ ...said, status: 'cancelled', passed: false });
  }

  const board = (): Board => turn?.board ?? parts.facts().board;
  /** The same as those who can be used can do it. */
  const team = (): Board => turn?.team ?? teamOf(parts.facts().board, parts.facts().vendors);

  const lead: Lead = {
    folder,
    board: team,
    mode: inForce,
    pictures: () => turn?.pictures ?? [],
    jobs: () => (turn === null || turn.stopping || turn.ending ? null : turn.jobs),
    tell: (news) => {
      if (life === null || turn === null) return;
      flush();
      emit(life, turn.number, news);
    },
    tool,
    card: (said, asker, own) => void openCard(said, asker, own),
    takeBack,
    drop: (by, end) => {
      closeCards(end === 'expired' ? 'expired' : 'cancelled', by);
      closeCalls(by);
    },
  };

  // Turns.

  /** Everything of the turn but the turn itself is over: what was said is written, cards, calls and jobs are closed. */
  function settle(of: Turn, cardsEnd: 'cancelled' | 'expired'): void {
    flush();
    closeCards(cardsEnd);
    closeCalls();
    of.jobsGone = Promise.all([of.jobsGone, parts.team.stop(of.jobs)]).then(() => undefined);
  }

  /**
   * Looks at the project's files before the person's words go out, so that what is done to them can be taken back. The
   * words wait for that, but not for long; and first for files that are being put back just now.
   */
  async function remember(on: Life, of: Turn): Promise<Before> {
    await parts.undo.still(folder);
    const looking = parts.undo.before(folder);
    const say = (over: boolean): boolean => turn === of && !of.stopping && !of.ending && emit(on, of.number, { type: 'remembering', over }) !== null;
    let isSaid = false;
    const unsaid = parts.later(SAID_AFTER, () => void (isSaid = say(false)));
    let inTime = (): void => undefined;
    const late = new Promise<Before>((resolve) => (inTime = parts.later(REMEMBER_WITHIN, () => resolve({ kept: 'late' }))));
    const before = await Promise.race([looking, late]);
    unsaid();
    inTime();
    if (isSaid) say(true);
    if (before.kept === 'late') void looking.then(parts.undo.drop);
    return before;
  }
  /** What is different in the project's files now that all of the turn is over; null: nothing, as far as is known. */
  async function changedIn({ before, number, theirs, mayHave }: Turn): Promise<Bare<ChatEventOf<'turn-files'>> | null> {
    if (before === null) return null;
    const by = (path: string, from: number): ChangedBy => (parts.byAnother(chat, folder, path, from) ? 'other' : theirs.has(keyOf(path)) ? 'they' : 'also');
    const came = before.kept === 'yes' ? await parts.undo.after(folder, before, { chat, turn: number }, (path) => by(path, before.from)) : before.kept;
    const all = typeof came === 'string' ? [...theirs.values()].map((path) => ({ path, change: null, by: 'they' as const })) : came;
    if (all.length === 0 && (typeof came !== 'string' || !mayHave)) return null;
    const files = all.filter(({ path }) => canBeNamed(path)).slice(0, FILES_LISTED);
    return { type: 'turn-files', files, more: all.length - files.length, kept: typeof came === 'string' ? came : 'yes' };
  }

  /** What a message was to say that came to nothing before the model did anything goes with the next one. As in the record (`sinceTold`). */
  async function tellAnew(number: number, { put: said, pictures, unheard: missed }: NonNullable<Turn['tells']>): Promise<void> {
    await writing;
    const its = (await onRecord())?.turns.find((one) => one.number === number);
    if (its === undefined || wasHeard(its)) return;
    const since = [...put];
    put.clear();
    for (const [file, way] of [...said, ...since]) noted(put, [file], way);
    fromPage = [...pictures, ...fromPage];
    unheard = new Map([...missed, ...unheard]);
  }

  async function endTurn(on: Life, of: Turn, reason: TurnEnd, trouble: Trouble | null, cardsEnd: 'cancelled' | 'expired'): Promise<void> {
    if (of.ending) return of.over;
    of.table.close(reason === 'completed' && !of.stopping);
    of.ending = true;
    if (reason === 'completed' && !of.stopping && (of.proposes === 'wanted' || of.proposes === 'reminded')) {
      flush();
      emit(on, of.number, of.about === 'better' ? { type: 'changes-proposed', better: null } : { type: 'board-proposed', proposal: null });
    }
    settle(of, cardsEnd);
    // A teammate's program that is still ending could still be changing something, and something said may still turn out not to be on the record.
    await of.jobsGone;
    // What was cut off in the middle of a message stands there as well.
    for (const message of of.words.keys()) showIn(on, of, message);
    await atMost(SHOWN_WITHIN, of.showing);
    const files = await changedIn(of);
    await atMost(SHOWN_WITHIN, showMade(on, of, files));
    of.showsNoMore = true;
    if (files !== null) {
      flush();
      emit(on, of.number, files);
    }
    // Before its end is told: with that the next message can come at once.
    if (of.tells !== null && reason !== 'completed') await tellAnew(of.number, of.tells);
    await writing;
    // However it ended after that: it was stopped, by the person or because its record could not be kept.
    const end = of.broken ? ({ reason: 'failed', trouble: 'unknown' } as const) : of.stopping ? ({ reason: 'stopped', trouble: null } as const) : { reason, trouble };
    if (end.reason !== 'stopped') unheard = new Map([...unheard, ...of.putIns]);
    const e = placed(on, of.number, { type: 'turn-ended', ...end });
    tellRoom((await keep(e)) ? e : unrecorded(e));
    turn = null;
    if (of.next !== null && end.reason === 'completed') emit(on, null, of.next);
    if (of.meeting !== null) on.adapter?.setMode(mode);
    // What never went out it does not know of: what was asked, and what was said at a meeting that came to no end.
    if (!of.sent) hasAll = false;
    else if (end.reason === 'completed') hasAll = true;
    if (end.trouble === 'session-missing') {
      // It begins anew with the next message, and is told what was said.
      vendorSession = null;
      hasAll = false;
    }
    idleFrom = parts.now();
    if (on.leaving === null) sleepLater();
    of.finish();
  }

  // The pictures of the models.

  /** Waits for this, but not for ever: a drive that does not answer must not keep a turn from ending. */
  const atMost = (ms: number, work: Promise<unknown>): Promise<void> =>
    new Promise((resolve) => {
      const cancel = parts.later(ms, resolve);
      const done = (): void => {
        cancel();
        resolve();
      };
      work.then(done, done);
    });

  type Shows = Pick<ChatEventOf<'pictures'>, 'pictures' | 'works'>;
  /** The documents did not answer in time last: what goes there goes on, and nothing waits for it. */
  let areLate = false;
  /** Puts it into the person's documents too, where what was made for them is found again. Whether it is there by now. */
  async function isWork(work: Work): Promise<boolean> {
    const { documents, language, ownSettings } = parts.facts();
    let isThere: boolean | null = null;
    const puts = async (): Promise<void> => {
      const its = await worksFolder([documents, ownSettings.home], language, folder);
      isThere = its !== null && (await keepWork(its, work, new Date(parts.now())));
      areLate = false;
    };
    const put = puts();
    if (areLate) return false;
    await atMost(WORKS_WITHIN, put);
    areLate = isThere === null;
    return isThere === true;
  }
  /**
   * Whether it was made in this turn: it came or was changed since, and lies in the project, or where the program that
   * leads puts what its own tools make. What lies elsewhere can be anything of the person's, and is only shown.
   */
  async function isMade(of: Turn, whole: string): Promise<boolean> {
    if ((await cameAt(whole)) < of.began) return false;
    const inThem = await Promise.all([folder, ...(await itsFolders())].map((one) => isInside(one, whole).catch(() => false)));
    if (inThem.includes(true)) return true;
    const by = await Promise.all(of.made.map((path) => pictureWhere(folder, path)));
    return by.some((one) => one !== null && pathKey(one) === pathKey(whole));
  }
  /** Keeps the pictures that lie at these places with the conversation; those that are none, or could not be kept, are left out. */
  async function keepShown(of: Turn, places: readonly { readonly whole: string; readonly written: string | null }[]): Promise<Shows> {
    const shows: Shows['pictures'] = [];
    let works = false;
    for (const { whole, written } of places) {
      const found = await pictureAt(whole);
      if (found === null) continue;
      if (isFilm(found.type)) {
        if (of.filmBytes + found.bytes.length > FILMS_OF_TURN) continue;
        of.filmBytes += found.bytes.length;
      }
      const one = { id: parts.newId(), type: found.type, name: found.name, written };
      const isKept = await keepPicture(parts.root, chat, one, found.bytes).then(
        () => true,
        () => false,
      );
      if (!isKept) continue;
      shows.push(one);
      of.shown.add(pathKey(whole));
      if ((await isMade(of, whole)) && (await isWork(found))) works = true;
    }
    return { pictures: shows, ...(works && { works }) };
  }
  /** The folders a place the leading one tells of may be meant from, besides the project's. */
  const itsFolders = async (): Promise<readonly string[]> => (vendor === 'grok' && vendorSession !== null ? grokFolders(parts.facts().env.grok, [vendorSession]) : []);
  /** Shows the pictures and films that a message has in its words, now that it is over. */
  function showIn(on: Life, of: Turn, message: string): void {
    const said = of.words.get(message) ?? '';
    of.words.delete(message);
    const all = said.includes('](') ? picturesOf(readMarkdown(said)) : [];
    if (all.length === 0) return;
    const show = async (): Promise<void> => {
      const places: { whole: string; written: string }[] = [];
      const besides = await itsFolders();
      for (const written of all.slice(0, SHOWN_MOST)) {
        // What cannot be told of whole cannot be found again in the words.
        const whole = written.length > 1000 || plainLine(written) !== written ? null : await pictureWhere(folder, written, besides);
        if (whole !== null) places.push({ whole, written });
      }
      const shows = await keepShown(of, places);
      if (shows.pictures.length === 0 || of.showsNoMore) return;
      flush();
      emit(on, of.number, { type: 'pictures', message, ...shows, more: Math.max(0, all.length - SHOWN_MOST) });
    };
    of.showing = of.showing.then(show).catch(() => undefined);
  }
  /**
   * The pictures and films the turn has made in the project and no words showed: the models forget to. Where it is not
   * known what is different in the project, those in the folders they go into (`toldTeammate`). What the leading one's own
   * tools have put elsewhere is shown where there is nothing else of its kind: it can be the same one, or a step on the way.
   */
  async function showMade(on: Life, of: Turn, files: Bare<ChatEventOf<'turn-files'>> | null): Promise<void> {
    const told = (files?.files ?? []).flatMap(({ path, change, by }) => (change !== 'deleted' && by !== 'other' && namesPicture(path) ? [path] : []));
    const isKnown = of.before === null || (of.before.kept === 'yes' && (files === null || files.kept === 'yes'));
    const there = isKnown ? [] : (await Promise.all(MADE_IN.map(async (one) => (await picturesSince(join(folder, one), of.began)).map((name) => `${one}/${name}`)))).flat();
    const places = new Map<string, { whole: string; written: null }>();
    const add = async (path: string): Promise<void> => {
      const whole = await pictureWhere(folder, path);
      if (whole !== null && !of.shown.has(pathKey(whole))) places.set(pathKey(whole), { whole, written: null });
    };
    for (const path of [...told, ...there]) await add(path);
    const has = [...of.shown, ...places.keys()].map(namesFilm);
    // The pictures made on the way to a film are not what was wanted.
    for (const path of of.made) if (!has.includes(namesFilm(path)) && (namesFilm(path) || !of.made.some(namesFilm))) await add(path);
    const shows = await keepShown(of, [...places.values()].slice(0, SHOWN_MOST));
    if (shows.pictures.length === 0 || of.showsNoMore) return;
    flush();
    emit(on, of.number, { type: 'pictures', message: null, ...shows, more: Math.max(0, places.size - SHOWN_MOST) });
  }

  /** Stops a turn: what still comes for it is dropped. */
  function halt(of: Turn): void {
    if (life === null || turn !== of || of.stopping || of.ending) return;
    flush();
    of.stopping = true;
    emit(life, of.number, { type: 'turn-stopping' });
    of.table.close(false);
    settle(of, 'cancelled');
    if (of.sent) life.adapter?.stop();
    // The words never went out: nothing has to stop for it to be over.
    else if (life.adapter === null) void rest('closed');
    else void endTurn(life, of, 'stopped', null, 'cancelled');
  }
  /** Something of a turn could not be put on the record: it goes no further, for nobody could say afterwards what was done. */
  function fail(of: Turn): void {
    of.broken = true;
    halt(of);
  }

  /** Settles by itself what is asked for at a meeting. */
  function look(on: Life, { request, call, kind, subject, options }: Extract<Said, { type: 'permission' }>): void {
    const once = options.find((option) => option.kind === 'allow-once');
    // What another tool server's tool does cannot be told from its name.
    if (once !== undefined && (subject.uses?.from ?? null) === null && answerAlone('read', kind, subject) === 'allow') return void on.adapter?.answer(request, once.id, once.kind);
    // It never ran: whatever is different of its file is not of its doing.
    if (call !== null) turn?.unanswered.add(call);
    on.adapter?.refuse(request);
  }

  function heard(on: Life, said: Said, edits: boolean): void {
    if (life !== on || on.leaving !== null) return;
    if (said.type === 'session') {
      if ((vendorSession === null || vendorSession === empty) && turn?.sent !== true) empty = said.vendorSession;
      vendorSession = said.vendorSession ?? vendorSession;
      if (said.models.length > 0) models = said.models;
      flush();
      return void emit(on, null, said);
    }
    if (said.type === 'mode') {
      // What it makes of the planning it is held to at a meeting is none of the person's choice.
      if (turn !== null && turn.meeting !== null) return;
      if (said.why === 'planning') before = mode;
      mode = modeAfter(said.mode, said.why, before);
      void parts.keepMode(chat, mode, vendor);
      if (said.why === 'refused') for (const job of turn?.jobs ?? []) job.setMode?.(mode);
      return void emit(on, null, { ...said, mode });
    }
    if (said.type === 'commands') {
      on.able = new Set(said.commands.map(({ name }) => name));
      on.toldAble?.();
      return void emit(on, null, said);
    }
    if (said.type === 'next') {
      if (turn === null) emit(on, null, said);
      // Guessed at while its end is still being put on the record: told after that.
      else if (turn.ending) turn.next = said;
      return;
    }
    if (said.type === 'quota') {
      emit(on, null, said);
      return sayAllowance(parts, vendor, said);
    }
    // What comes with no turn under way, or late for one, is of no turn.
    if (turn === null || turn.ending || !turn.sent) return;
    if (said.type === 'turn-ended') return void endTurn(on, turn, said.reason, said.reason === 'failed' ? said.trouble : null, 'cancelled');
    const asker = (request: string): Asker => ({ by: null, vendor, edits, answer: (_, option, kind) => on.adapter?.answer(request, option, kind) ?? false, refuse: () => on.adapter?.refuse(request) ?? false, answerQuestion: (_, answers) => on.adapter?.answerQuestion(request, answers) ?? false, opened: () => undefined, closed: () => undefined, allowed: () => undefined });
    switch (said.type) {
      case 'permission':
        // Nobody is asked at a meeting: what only looks is allowed, and all else has to wait until the person has decided.
        if (turn.meeting !== null) return void look(on, said);
        return void openCard(said, asker(said.request), said.request);
      case 'question':
        return void openCard(said, asker(said.request), said.request);
      case 'text':
        if (turn.stopping) return;
        turn.words.set(said.message, (turn.words.get(said.message) ?? '') + said.text);
        return piece(on, turn.number, said);
      case 'tool':
        return turn.stopping ? undefined : tool(said);
      default:
        if (turn.stopping) return;
        if (said.type !== 'thinking' && said.type !== 'usage') flush();
        emit(on, turn.number, said);
        if (said.type === 'message-completed') showIn(on, turn, said.message);
        // Told of when the turn is over, of all of it: what its calls said already was then, and another may have changed it since.
        if (said.type === 'files-changed') {
          const { changed } = turn;
          claim(turn, said.files);
          touch(said.files.filter(({ path }) => !changed.has(path)), 'changed');
        }
    }
  }

  // The program.

  /** Ends a life: `how` does what is to be done, and then it is said to be over and its place is given back. */
  function leave(on: Life, how: () => Promise<{ state: 'asleep' | 'closed' | 'unavailable'; trouble: Trouble | null }>): Promise<void> {
    cancelSleep();
    let gone!: () => void;
    on.leaving = new Promise((resolve) => (gone = resolve));
    const left = on.leaving;
    void how()
      .catch(() => ({ state: 'closed' as const, trouble: null }))
      .then((end) => {
        emit(on, null, { type: 'connection', ...end });
        // The next one may have taken its place already, and has what it held.
        if (life === on) {
          life = null;
          parts.release(session);
        }
        gone();
      });
    return left;
  }

  function goneAway(on: Life, why: Trouble): void {
    if (life !== on || on.leaving !== null) return;
    if (on.adapter === null) {
      // Its start is still to end, and says what became of it.
      on.lost = why;
      return;
    }
    on.adapter = null;
    void leave(on, async () => {
      const stopped = turn?.stopping === true;
      if (turn !== null) {
        // Nothing says how far a turn got whose program just went; any other trouble says itself why it failed.
        const lost = why === 'crashed' || why === 'unknown';
        await endTurn(on, turn, lost ? 'interrupted' : 'failed', lost ? null : why, 'expired');
      }
      await on.bridge?.close();
      return stopped || why === 'crashed' ? { state: 'closed', trouble: null } : { state: 'unavailable', trouble: why };
    });
  }

  function rest(state: 'asleep' | 'closed', turnEnds: TurnEnd = 'stopped'): Promise<void> {
    const on = life;
    if (on === null) return Promise.resolve();
    if (on.leaving !== null) return on.leaving;
    if (on.adapter === null) on.unwanted.abort();
    return leave(on, async () => {
      // One still starting closes itself as soon as it finds that nobody wants it any more.
      const closed = on.started.then(() => on.adapter?.close());
      // It may go on writing until it has ended: the files are looked at after that. One still starting has done nothing yet.
      if (turn !== null && on.adapter !== null) turn.jobsGone = Promise.all([turn.jobsGone, closed.catch(() => undefined)]).then(() => undefined);
      const ending = turn === null ? null : endTurn(on, turn, turnEnds, null, turnEnds === 'interrupted' ? 'expired' : 'cancelled');
      await on.started;
      await Promise.all([ending, closed, on.bridge?.close()]);
      return { state, trouble: null };
    });
  }

  function sleepLater(): void {
    cancelSleep();
    cancelSleep = parts.later(ASLEEP_AFTER, () => {
      if (session.idleSince() === null) return sleepLater();
      void session.ask(() => rest('asleep'));
    });
  }

  /** What the one that leads can call: more at a meeting, and from the first meeting over how the work could go better on, for the person can still ask for something else then. */
  const toolsOf = (on: Board, of: Turn | null): readonly ToolWords[] => teamTools(on, of !== null && of.meeting !== null, betters);
  /** The leading model shows the person another board, or asks first what one is made of. */
  function propose(on: Life, args: unknown): Told {
    const of = turn;
    if (of === null || of.stopping || of.ending) return { text: noTurnWords, failed: true };
    const around = { board: board(), vendors: parts.facts().vendors };
    if (typeof args !== 'object' || args === null || Object.keys(args).length === 0) return { text: proposeGuide(around), failed: false };
    const read = proposalFrom(args, around);
    if (!read.ok) return { text: faultyWords(read.faults), failed: true };
    flush();
    emit(on, of.number, { type: 'board-proposed', proposal: read.proposal });
    return { text: proposedWords(cameTo(of, 'board')), failed: false };
  }
  /** The meeting has come to what it was to come to, if it was that; whether it was. */
  function cameTo(of: Turn, about: MeetsAbout): boolean {
    const meets = of.about === about && (of.proposes === 'wanted' || of.proposes === 'reminded');
    if (meets) of.proposes = 'done';
    return meets;
  }
  /** The leading model shows the person a few changes to the board they have. */
  async function better(on: Life, args: unknown): Promise<Told> {
    const of = turn;
    const gone = (): boolean => of === null || turn !== of || of.stopping || of.ending;
    const none = { text: noTurnWords, failed: true };
    if (of === null || gone()) return none;
    const { tally } = (of.counted ??= await parts.counted());
    if (gone()) return none;
    const read = betterFrom(args, { board: board(), vendors: parts.facts().vendors }, tally);
    if (!read.ok) return { text: betterFaultyWords(read.faults), failed: true };
    flush();
    emit(on, of.number, { type: 'changes-proposed', better: read.better });
    return { text: betterShownWords(cameTo(of, 'better')), failed: false };
  }

  /** The leading model shows the person the changes to their board that they asked for, or asks first what is on it. */
  function change(on: Life, args: unknown): Told {
    const of = turn;
    if (of === null || of.stopping || of.ending) return { text: noTurnWords, failed: true };
    const around = { board: board(), vendors: parts.facts().vendors };
    if (listOf(fieldsOf(args)['changes']).length === 0) return { text: askedGuide(around), failed: false };
    const read = askedFrom(args, around, of.used);
    if (!read.ok) return { text: askedFaultyWords(read.faults), failed: true };
    flush();
    emit(on, of.number, { type: 'changes-proposed', better: read.better });
    return { text: askedShownWords, failed: false };
  }

  /** What the person wants done at another time, as they asked for it: nothing is arranged until they press the button. */
  function putLater(on: Life, args: unknown): Told {
    const of = turn;
    if (of === null || of.stopping || of.ending) return { text: noTurnWords, failed: true };
    const [now, waits] = [parts.now(), parts.facts().timed[chat] ?? []];
    const form = fieldsOf(args);
    if (listOf(form['arrange']).length + listOf(form['take_away']).length === 0) return { text: laterGuide(now, waits), failed: false };
    const read = latersFrom(args, { now, waits, newId: parts.newId });
    if (!read.ok) return { text: laterFaultyWords(now, read.faults), failed: true };
    flush();
    emit(on, of.number, { type: 'later-proposed', laters: read.laters });
    return { text: laterShownWords(read.laters), failed: false };
  }

  /** What the leading model's calls to its team come to, and what happens when their way is cut. */
  const served = (on: Life): Served => ({
    tools: () => toolsOf(team(), turn),
    call: (name, args, signal) => {
      const slice = parts.slices[vendor];
      const table = turn?.table;
      if (name === TALK_TOOL && turn !== null && turn.meeting !== null) return Promise.resolve({ text: noTalkAtMeetingWords, failed: true });
      if (name === ASK_TOOL && turn !== null && turn.meeting !== null) return Promise.resolve({ text: noMateAtMeetingWords, failed: true });
      if (name === TALK_TOOL && table !== undefined) return table.discuss(args, slice, signal);
      if (name === PROPOSE_TOOL) return Promise.resolve(propose(on, args));
      if (name === BETTER_TOOL) return better(on, args);
      if (name === CHANGE_TOOL) return Promise.resolve(change(on, args));
      if (name === LATER_TOOL) return Promise.resolve(putLater(on, args));
      if (name === CONCLUDE_TOOL && turn?.proposes === 'wanted') {
        turn.proposes = 'reminded';
        return Promise.resolve({ text: turn.about === 'better' ? betterFirstWords : proposeFirstWords, failed: true });
      }
      if (name === CONCLUDE_TOOL && table !== undefined) return table.conclude(args, slice, signal);
      const talked = name === WAIT_TOOL ? (table?.wait(field(args, 'ticket'), slice, signal) ?? null) : null;
      return talked ?? parts.team.call(lead, vendor, name, args, signal);
    },
    gone: () => {
      on.cut = true;
      // Those the person called together themselves speak all the same: nobody has to hear them yet.
      if (turn?.meeting != null && !turn.sent) return;
      // The next turn waits for the programs that are ended now, like those of a turn that is stopped.
      if (life === on && on.leaving === null && turn !== null) turn.jobsGone = Promise.all([turn.jobsGone, parts.team.stop(turn.jobs)]).then(() => undefined);
    },
  });

  /** Starts the program of a life, for the turn that has begun with it, once the one before is gone. A start that fails is the end of both. */
  async function start(on: Life, of: Turn, before: Promise<void>): Promise<void> {
    const facts = parts.facts();
    emit(on, null, { type: 'connection', state: 'starting', trouble: null });
    try {
      await before;
      if (on.leaving !== null) return;
      const program = facts.programs[vendor];
      if (program === null) throw new Unusable(whyNone(facts, vendor));
      // It can be another than a moment ago: what it is started with is what is remembered.
      on.shut = await shutFor(parts.ownSettings, vendor, folder);
      on.tools = toolsOf(of.team, of).map((tool) => tool.name);
      if (on.tools.length > 0) on.bridge = await parts.openBridge(served(on), parts.later);
      const { command, script, env } = facts.bridge;
      const tools = on.bridge === null ? null : { name: TEAM_SERVER, command, args: [script], env, secret: on.bridge.env, tools: on.tools };
      const began = inForce();
      const adapter = await parts.adapters[vendor]({
        program,
        folder,
        env: facts.env[vendor],
        vendorSession: vendorSession === empty ? null : vendorSession,
        once: false,
        model: on.model,
        effort: on.effort,
        access: 'write',
        mode: began,
        shut: on.shut,
        told: [on.told, ...(on.shut === null ? [] : [OWN_SHUT])].join('\n'),
        untold,
        tools,
        say: (said, edits = false) => heard(on, said, edits),
        withdrawn: (request) => takeBack(null, request),
        made: (path) => void turn?.made.push(path),
        gone: (why) => goneAway(on, why),
        signal: on.unwanted.signal,
      });
      if (on.leaving !== null) return await adapter.close();
      if (on.lost !== null) throw new Unusable(on.lost);
      on.adapter = adapter;
      untold = false;
      // The person may have thought otherwise while it was starting.
      if (inForce() !== began) adapter.setMode(inForce());
      emit(on, null, { type: 'connection', state: 'ready', trouble: null });
    } catch (error) {
      if (on.leaving !== null) return;
      const trouble = error instanceof Unusable ? error.trouble : 'unknown';
      await leave(on, async () => {
        await endTurn(on, of, 'failed', trouble, 'expired');
        await on.bridge?.close();
        return { state: 'unavailable', trouble };
      });
    } finally {
      on.settled();
    }
  }

  /**
   * The life the next turn is to be in: the one there is, or a new one, still to be started, when there is none or when
   * the board, the model or the way to the team has changed. `before` resolves when the one it takes the place of is gone.
   * `needs`: the tools without which the one that leads could not do what the turn is for, as put a meeting together.
   */
  async function ready(needs: readonly string[]): Promise<{ on: Life; before: () => Promise<void> } | HostRefusal> {
    if (life?.leaving) await life.leaving;
    const facts = parts.facts();
    // Looked at anew before each turn: the project can have got such settings since, from anyone who writes in it, or others.
    let shut: OwnLimits | null;
    try {
      shut = await shutFor(parts.ownSettings, vendor, folder);
    } catch {
      // One that is still there from before must not come upon them either.
      await rest('closed');
      return 'own-settings';
    }
    // It can have begun to end while that was looked at: a turn put on it now would never be over.
    while (life?.leaving) await life.leaving;
    const told = toldLead(teamOf(facts.board, facts.vendors), aloneOf(facts.vendors));
    const old = life;
    // With no word from the vendor of what to take up again, starting anew would lose what was said so far.
    const lacks = old !== null && needs.some((tool) => !old.tools.includes(tool));
    if (old !== null && ((!old.cut && !lacks && old.model === model && old.effort === effort && old.told === told && JSON.stringify(old.shut) === JSON.stringify(shut)) || (vendorSession === null && old.turns > 0))) return { on: old, before: () => Promise.resolve() };
    if (facts.programs[vendor] === null) return whyNone(facts, vendor);
    if (old === null) {
      if (!(await parts.hold(session))) return 'all-busy';
      if (parts.inUse(session)) {
        parts.release(session);
        return 'in-use';
      }
    }
    let settled!: () => void;
    const started = new Promise<void>((resolve) => (settled = resolve));
    const on: Life = { connection: parts.newId(), seq: 0, adapter: null, bridge: null, told, shut, model, effort, tools: [], able: null, toldAble: null, cut: false, lost: null, turns: 0, unwanted: new AbortController(), started, settled, leaving: null };
    const before = (): Promise<void> =>
      old === null
        ? Promise.resolve()
        : leave(old, async () => {
            await Promise.all([old.adapter?.close(), old.bridge?.close()]);
            return { state: 'closed', trouble: null };
          });
    return { on, before };
  }

  /**
   * Has this one lead from here on: another vendor, whose own program takes the place of the one there was and goes on
   * with its own conversation when it led before; or the same one with another model. False: that could not be written down.
   */
  async function ledBy(next: Choice): Promise<boolean> {
    if (next.vendor === vendor) {
      if (next.model === model && next.effort === effort) return true;
    } else {
      await rest('closed');
      // First of all: should the app end right after this one is on the record, what was left to a check is not left to one that has none.
      const loses = mode === 'auto' && losesCheck(vendor, next.vendor);
      if (loses) await parts.keepMode(chat, 'ask', vendor);
      if (!(await save([ledRecord(next.vendor)], true))) {
        if (loses) void parts.keepMode(chat, mode, vendor);
        return false;
      }
      const made = await summary();
      if (made === null) return false;
      tell({ type: 'activity', event: chatGone(telling, at(), parts.place()) });
      ({ vendor, vendorSession } = made);
      models = [];
      hasAll = false;
      telling = beginTelling({ ...known, vendor, vendorSession, model: next.model });
    }
    ({ model, effort } = next);
    if (model !== null) session.sayModel();
    return true;
  }

  /** What was left to the check of the one who led is not left to one that has none: the person is asked again, and told so. `isShown`: the page has it so, whatever it is here. */
  function keepChecked(ledSoFar: Vendor, isShown: boolean = false): void {
    if ((mode !== 'auto' && !isShown) || !losesCheck(ledSoFar, vendor)) return;
    turnTo('ask');
    // Also where it was so already here: on the disk it may wait for the one it was chosen for (`setMode`).
    void parts.keepMode(chat, mode, vendor);
    emit(life ?? { connection: parts.newId(), seq: 0 }, null, { type: 'mode', mode, why: 'new-lead' });
  }

  /** What is left to the models holds with another one who leads, and is that one's from now on. */
  function keepForLead(ledSoFar: Vendor): void {
    if (vendor !== ledSoFar && mode !== 'ask') void parts.keepMode(chat, mode, vendor);
  }

  /** The conversation as its record has it; null: that cannot be read. */
  async function onRecord(): Promise<ChatLog | null> {
    const read = await readChat(parts.root, chat).catch(() => null);
    return read === null ? null : follow(NO_LOG, read.records.map((record) => ({ type: 'record', record })));
  }
  type Kept = Extract<Attached, { is: 'picture' }>;
  /** Pictures of the conversation with what is in them; those that are gone are left out. */
  async function withBytes(pictures: readonly Kept[]): Promise<(Picture & { readonly name: string })[]> {
    const read = await Promise.all(
      pictures.map(async ({ id, type, name }) => {
        const bytes = await readPicture(parts.root, chat, id);
        return bytes === null ? [] : [{ path: pictureFile(parts.root, chat, { id, type }), type, name, bytes }];
      }),
    );
    return read.flat();
  }

  /**
   * What the one who leads is still to be told of what was said before the message on its way, and the pictures of that;
   * no `words`: nothing. `end`: what comes after it. `changed`: what the message said that this one takes the place of
   * (`changes`: there is such a one), where the one who leads has it. `heard`: the calls whose answers go to it another way. Null: the record cannot be read.
   */
  async function toBeTold(changes: boolean, end?: string, heard?: ReadonlySet<string>): Promise<{ words: string | null; /** The words put in that it tells of, by their ids. */ puts: ReadonlySet<string>; pictures: readonly (Picture & { readonly name: string })[]; changed: string | null } | null> {
    if (hasAll && !changes) return { words: null, puts: new Set(), pictures: [], changed: null };
    const log = await onRecord();
    if (log === null) return null;
    const goesOn = vendorSession !== null;
    const changed = changedFrom(log, vendor, goesOn, hasAll);
    if (hasAll) return { words: null, puts: new Set(), pictures: [], changed };
    // One in which every turn was stopped, or cut off with the app, before anything came of it may be empty too. All that was said in it is told again below either way.
    const its = turnsOfIts(log, vendor).filter((one) => one.vendor === vendor && one.number !== null);
    if (its.length > 0 && handedTo(log, vendor) === 0 && its.every((one) => !wasHeard(one) && !wasInTerminal(one) && one.events.some((e) => e.type === 'turn-ended' && (e.reason === 'stopped' || e.reason === 'interrupted')))) empty = vendorSession;
    untold = goesOn && !turnsOfIts(log, vendor).some((one) => one.vendor === vendor && wasHeard(one) && !wasInTerminal(one));
    const words = saidBefore(log, vendor, goesOn, end, heard);
    return { words, puts: words === null ? new Set() : wordsToldIn(words, log, vendor, goesOn), pictures: await withBytes(picturesBefore(log, vendor, goesOn)), changed };
  }

  /** The conversation of the vendor's own that a terminal goes on with: what the one who leads was not there for is handed over to it first. */
  async function forTerminal(next: Choice): Promise<Begun | HostRefusal> {
    if (turn !== null) return 'busy';
    await rest('closed');
    const ledSoFar = vendor;
    if (!(await ledBy(next))) return 'unknown';
    keepChecked(ledSoFar);
    keepForLead(ledSoFar);
    const facts = parts.facts();
    const program = facts.programs[vendor];
    if (program === null) return whyNone(facts, vendor);
    const before = await toBeTold(false, FOR_TERMINAL.asked);
    if (before === null) return 'unknown';
    const { words } = before;
    if (words === null && vendorSession !== null && turns > 0) return { session: vendorSession, fresh: false, goesOn: true };
    if (words === null && vendor === 'claude') return { session: parts.newId(), fresh: true, goesOn: false };
    let session: string;
    try {
      const shut = await shutFor(parts.ownSettings, vendor, folder);
      session = await handOver(
        { adapter: parts.adapters[vendor], later: parts.later, own: (own) => tell({ type: 'own-session', vendorSession: own }), quota: (said) => sayAllowance(parts, vendor, said) },
        { program, folder, env: facts.env[vendor], vendorSession: words === null ? null : vendorSession, model, effort, shut, access: accessFor(vendor) },
        words === null ? null : { asked: words, told: words.replace(FOR_TERMINAL.asked, () => FOR_TERMINAL.told) },
        before.pictures,
      );
    } catch (error) {
      const trouble = error instanceof Unusable ? error.trouble : 'unknown';
      if (trouble === 'session-missing' && vendorSession !== null) {
        // It begins anew, and is told all of it.
        vendorSession = null;
        hasAll = false;
        return forTerminal(next);
      }
      // It opens all the same, with nothing of what was said in the chat: there the person sees what is wrong with it, and can sign in.
      return null;
    }
    if (words === null) return { session, fresh: false, goesOn: false };
    const line = { connection: parts.newId(), seq: 0 };
    if (!(await save([...takenUp(line, session), { v: 1, at: at(), chat, type: 'handed', vendor }], true))) return 'unknown';
    untold ||= session !== vendorSession;
    vendorSession = session;
    hasAll = true;
    empty = null;
    return { session, fresh: false, goesOn: true };
  }
  /** Has the record say by which name the vendor has the conversation from now on; nothing where it does. */
  const takenUp = (line: Line, session: string): ChatRecord[] => (session === vendorSession ? [] : [asRecord(named(line, session, model))]);
  const named = (line: Line, session: string, by: string | null): ChatEvent => placed(line, null, { type: 'session', vendorSession: session, model: by, models: [], changedOutside: false });
  const ledRecord = (by: Vendor): ChatRecord => ({ v: 1, at: at(), chat, type: 'led', vendor: by });
  const asRecord = (e: ChatEvent): ChatRecord => ({ v: 1, at: e.at, chat, type: 'event', event: e });

  /** Puts what was said in a terminal on the record, as turns of the one it was said to: so many things the person said were not there yet. The room is not told: it is over by then. */
  async function takeSaid({ vendor: by, session, said: all, whole, since, more: added, heard }: Omit<Extract<HostAsk, { type: 'terminal-said' }>, 'type' | 'chat'>): Promise<HostRefusal | number> {
    if (turn !== null) return 'busy';
    const read = await readChat(parts.root, chat).catch(() => null);
    if (read === null) return 'unknown';
    const told = toldIn(read.records, by, session, since);
    // The app can have ended before anybody but the record itself knew that some of it is in there.
    const had = heard === undefined ? null : heardOn(read.records, heard.terminal);
    const on = had !== null && had.taken >= heard!.taken ? had : null;
    const { said, more } = on === null ? { said: all, more: added } : stillToTake(all, added, heard!, on);
    // Of a terminal opened since then the last turn is no more what this goes on from.
    const last = on === null || told.last?.turn === on.turn ? told.last : null;
    const grown = whole ? moreOf(said, told) : (more?.answer ?? null);
    const fresh = whole ? newIn(said, told) : said;
    // Something else stands after what it goes on from: it is a turn of its own.
    const those = [...(!whole && more !== null && last === null ? [more] : []), ...fresh];
    if (those.length === 0 && grown === null) return 0;
    // What goes on from an answer has the place of what that answers.
    const placeOfThat = (i: number): object => (heard === undefined ? {} : { heard: { terminal: heard.terminal, place: (on ?? heard).taken + i + (those.length > said.length ? 0 : 1) } });
    // A program of the chat's own that is still there does not know of it.
    await rest('closed');
    const line = { connection: parts.newId(), seq: 0 };
    const answered = (of: number, text: string): ChatRecord => asRecord(placed(line, of, { type: 'text', message: parts.newId(), text: text.slice(0, SAID_MOST) }));
    const leads = by === vendor;
    const own = leads ? vendorSession : told.own;
    // The chat went on meanwhile, with another conversation of that vendor's: it goes on with that one.
    const isApart = told.wentOn && own !== null && own !== session;
    const late = told.wentOn ? { late: isApart ? ('apart' as const) : ('known' as const) } : {};
    // It could not be brought in while that one led: it is still that one's, and the one who leads now goes on after it.
    const records: ChatRecord[] = leads ? [] : [ledRecord(by)];
    if (own !== session) records.push(asRecord(named(line, session, leads ? model : null)));
    if (grown !== null && last !== null) records.push(answered(last.turn, grown));
    let number = turns;
    for (const [i, { text, answer }] of those.entries()) {
      const words = text.slice(0, SAID_MOST);
      // The app can have ended between the two lines of it.
      const begun = i === 0 ? cutShort(read.records, words, since) : null;
      const message = begun ?? parts.newId();
      number += 1;
      if (begun === null) records.push({ v: 1, at: at(), chat, type: 'prompt', message, text: words });
      records.push(asRecord(placed(line, number, { type: 'turn-started', prompt: message, inTerminal: true, ...late, ...placeOfThat(i) })));
      if (answer.trim() !== '') records.push(answered(number, answer));
      records.push(asRecord(placed(line, number, { type: 'turn-ended', reason: answer.trim() === '' ? 'stopped' : 'completed', trouble: null })));
    }
    if (isApart) records.push(asRecord(named(line, own, leads ? model : null)));
    // With what it is called and the model it goes on with: the record alone tells the next life of the app.
    if (!leads) records.push(ledRecord(vendor), ...(vendorSession === null ? [] : [asRecord(named(line, vendorSession, model))]));
    if (!(await save(records, true))) return 'unknown';
    turns = number;
    if (session === empty) empty = null;
    if (!leads || isApart) {
      hasAll = false;
      return fresh.length;
    }
    untold ||= session !== vendorSession;
    vendorSession = session;
    return fresh.length;
  }

  /** What goes with a message: as the record has it, and as the model is given it. */
  type Came = { record: Attached[]; pictures: Picture[]; places: string[]; /** The whole paths of the files: handed over once the message is under way, and not before. */ files: string[] };
  /**
   * Takes in what came with a message: a picture is kept with the conversation, a file is only named (`places`). A
   * picture that is a file is named too, for what is asked for may be about that file; to look into it is not what it
   * was handed over for, for it can tell where it was taken. Null: a picture could not be kept.
   */
  async function takeIn(attached: readonly Sent[], files: Readonly<Record<string, string>>): Promise<Came | null> {
    const taken: Came = { record: [], pictures: [], places: [], files: [] };
    for (const one of attached) {
      if (one.is === 'picture') {
        const { bytes, file, ...known } = one;
        const isKept = await keepPicture(parts.root, chat, one, bytes).then(
          () => true,
          () => false,
        );
        if (!isKept) return null;
        taken.record.push(known);
        taken.pictures.push({ path: pictureFile(parts.root, chat, one), type: one.type, bytes });
        if (file === undefined) continue;
      }
      const whole = files[one.is === 'file' ? one.id : one.file!];
      // The project's own folder is no file in it, but can be meant.
      const place = whole === undefined ? null : pathKey(whole) === pathKey(folder) ? { path: '.', inProject: true } : placeOf(folder, whole);
      if (whole === undefined || place === null) continue;
      if (one.is === 'file') {
        taken.files.push(whole);
        taken.record.push({ is: 'file', ...bare(place) });
      }
      taken.places.push(place.path);
    }
    return taken;
  }

  /** Where the files are that came with the last message: the record has less of them, of a file outside the project no more than its name. */
  let cameLast: { readonly message: string; readonly places: readonly string[]; readonly files: readonly string[] } | null = null;
  /** What came with `message`, the last one, once more for the one that takes its place. Where the app was closed since, some places are not known any more. */
  async function stillWith(message: string, attached: readonly Attached[]): Promise<Came> {
    const pictures = await withBytes(attached.filter((one) => one.is === 'picture'));
    if (cameLast?.message === message) return { record: [...attached], pictures, places: [...cameLast.places], files: [...cameLast.files] };
    const outside = [...handed].flatMap((whole) => placeOf(folder, whole) ?? []);
    const places = attached.flatMap((one) => (one.is === 'picture' ? [] : one.inProject ? [one.path] : outside.flatMap((place) => (bare(place).path === one.path ? [place.path] : []))));
    return { record: [...attached], pictures, places: [...new Set(places)], files: [] };
  }

  /** Until its program has said what it can be told to do by name, or has had time enough for that. */
  async function toldAble(on: Life): Promise<void> {
    if (on.able !== null || on.adapter === null) return;
    await new Promise<void>((done) => {
      const late = parts.later(ABLE_WITHIN, done);
      on.toldAble = () => {
        late();
        done();
      };
    });
    on.able ??= new Set();
  }

  /** Begins a turn, on the record and for the page, before anything is started for it: it can be stopped from here on. */
  function beginTurn(on: Life, message: string, pictures: readonly Picture[], meeting: readonly Vendor[] | null, about: MeetsAbout | null): { of: Turn; written: Promise<boolean> } {
    turns += 1;
    on.turns += 1;
    let finish!: () => void;
    const over = new Promise<void>((resolve) => (finish = resolve));
    let wentOut!: () => void;
    const out = new Promise<void>((resolve) => (wentOut = resolve));
    const table = createTable({
      team: parts.team,
      lead,
      newId: parts.newId,
      later: parts.later,
      tell: (news) => {
        flush();
        emit(on, of.number, news);
      },
      leaving: (gone) => void (of.jobsGone = Promise.all([of.jobsGone, gone]).then(() => undefined)),
    });
    const of: Turn = { number: turns, board: parts.facts().board, team: teamOf(parts.facts().board, parts.facts().vendors), used: parts.facts().used, meeting, about, proposes: about === null ? null : 'wanted', counted: null, table, root: parts.realRoot(folder).catch(() => null), sent: false, tells: null, stopping: false, broken: false, ending: false, jobs: [], changed: new Set(), theirs: new Map(), unanswered: new Set(), mayHave: false, before: null, pictures, began: parts.now(), words: new Map(), made: [], showing: Promise.resolve(), shown: new Set(), filmBytes: 0, next: null, showsNoMore: false, jobsGone: Promise.resolve(), putIns: new Map(), out, wentOut, over, finish };
    turn = of;
    if (meeting !== null) on.adapter?.setMode(inForce());
    betters ||= about === 'better';
    const e = placed(on, of.number, { type: 'turn-started', prompt: message });
    tellRoom(e);
    const written = keep(e).then((kept) => {
      if (!kept) fail(of);
      return kept;
    });
    return { of, written };
  }

  /** Puts what the person says into the turn under way, without stopping it. */
  async function putIn(number: number, to: 'talk' | 'lead', text: string): Promise<boolean> {
    const [on, of] = [life, turn];
    const goesOn = (): boolean => turn === of && of !== null && !of.stopping && !of.ending;
    if (on === null || of === null || of.number !== number || !goesOn()) return false;
    if (to === 'talk') return text.length <= PUT_MOST && of.table.putIn(text);
    const words = plainBlock(text).trim();
    // Nobody has anything in hand yet while the others speak at a meeting.
    if ((of.meeting !== null && !of.sent) || words === '') return false;
    const word = parts.newId();
    const said = (state: ChatEventOf<'put-in'>['state']): Bare<ChatEventOf<'put-in'>> => ({ type: 'put-in', word, text: words, state });
    flush();
    // On the disk before it goes out, like all the person says.
    if (!(await keep(placed(on, of.number, said('waiting'))))) return false;
    of.putIns.set(word, words);
    const never = of.over.then(() => false);
    const heard = (): void => {
      // It can be known only as the turn is ending already.
      if (turn !== of || of.stopping) return;
      of.putIns.delete(word);
      unheard.delete(word);
      flush();
      emit(on, of.number, said('heard'));
    };
    const isOut = await Promise.race([of.out.then(() => true), never]);
    const isTaken = isOut && goesOn() && ((await Promise.race([on.adapter?.putIn?.(wordsPutIn(words), heard), never])) ?? false);
    // Whoever stopped the turn has stopped this with it: it does not go out some other way.
    if (isTaken || of.stopping) return true;
    of.putIns.delete(word);
    unheard.delete(word);
    flush();
    emit(on, of.number, said('moved'));
    return false;
  }

  /** What the person said goes on the record and out to the program: null once it is on its way there. */
  const take: Session['send'] = async ({ message, text, attached, mode: chosen, modeFor, meeting = [], mutual, about, instead, anew }, leads, files = {}, isSaid = () => true) => {
    let still: readonly Attached[] | null = null;
    let isTaken = false;
    if (instead !== undefined) {
      if (turn !== null) return 'busy';
      const last = (await onRecord())?.turns.at(-1);
      if (last?.prompt?.message !== instead || !canBeChanged(last)) return 'unknown';
      if (attached === undefined) still = last.prompt.attached ?? [];
      isTaken = last.vendor === anew && attached === undefined && text === last.prompt.text && last.events.some((e) => e.type === 'turn-ended' && e.trouble === 'in-use');
    }
    if (turn !== null) {
      if (!turn.stopping && !turn.ending) return 'busy';
      await turn.over;
    }
    // Before anything of it is on the record: it may be tried again and again.
    if (life === null && !parts.hasRoom(session)) return 'all-busy';
    cancelSleep();
    const ledSoFar = vendor;
    if (leads !== undefined && !(await ledBy(leads))) return 'unknown';
    const next = chosen !== undefined && isSaid(chosen) ? chosen : undefined;
    // Now, and not when the message has gone: who leads is on the record already, and what was left to the one before is not left to this one, whatever comes of the message.
    // Also where another one led only as far as the screen knew.
    const checked = next === 'auto' && modeFor !== undefined && losesCheck(modeFor, vendor) ? modeFor : ledSoFar;
    const isNotIts = next === 'auto' && modeFor !== vendor && losesCheck(checked, vendor);
    if (next !== 'auto' || isNotIts) keepChecked(checked, next === 'auto');
    if (next !== undefined && !isNotIts) turnTo(next);
    keepForLead(ledSoFar);
    // A meeting needs something to talk about. Whoever leads it speaks in it where the person called that one too, and may by now be the only one they called.
    const isCalled = text.trim() !== '' && meeting.length > 0;
    let called: Vendor[] = isCalled && meeting.some((one) => one !== vendor) ? [...meeting] : [];
    let matters = isCalled ? (about ?? null) : null;
    // One that takes over from another that ran out at a meeting goes on with the meeting, by the app's word or the person's press.
    let left: LeftMeeting | null = null;
    if (ranOutIn(text) !== null) {
      const held = await onRecord();
      if (held === null) return 'unknown';
      left = leftMeeting(held, text, vendor);
      if (left !== null) [called, matters] = [[...left.missing], left.about];
    }
    const meets = left !== null || isCalled;
    // Something else has its own conversation open. What the record says of that holds also where nothing comes of the new one.
    const begins = isTaken && anew === vendor;
    if (begins) await rest('closed');
    const came = still === null ? await takeIn(attached ?? [], files) : await stillWith(instead!, still);
    if (came === null || !(await save([{ v: 1, at: at(), chat, type: 'prompt', message, text, ...(came.record.length > 0 && { attached: came.record }), ...(instead !== undefined && { instead }), ...(meets && { meeting: true as const }), ...(called.length > 0 && { called }), ...(matters !== null && { about: matters }), ...(isCalled && mutual === true && { mutual }), ...(begins && { anew: vendor }) }], true))) return 'unknown';
    if (begins) {
      vendorSession = null;
      hasAll = false;
    }
    cameLast = { message, places: came.places, files: came.files };
    // Those of a meeting who are still to be heard see what came with the question; the one who leads has that with what was said before.
    const seen = left !== null && called.length > 0 ? await withBytes(left.attached.filter((one) => one.is === 'picture')) : came.pictures;
    const before = await toBeTold(instead !== undefined, undefined, new Set(left === null || left.concluded || left.spoke.length === 0 ? [] : [...left.spoke.map(({ ask }) => ask), ...left.puts.map(({ text }) => putKey(text))]));
    const place = before === null ? 'unknown' : await ready(!meets ? [] : matters === 'better' ? [CONCLUDE_TOOL, BETTER_TOOL] : [CONCLUDE_TOOL]);
    if (before === null || typeof place === 'string') {
      await save([{ v: 1, at: at(), chat, type: 'prompt-state', message, state: 'failed' }], false);
      // The program there was before, if it still is, goes to sleep as it would have.
      if (life !== null) sleepLater();
      return typeof place === 'string' ? place : 'unknown';
    }
    // Only what is under way may look at what the person handed over with it: one that was not taken goes back to them, and they may think otherwise.
    for (const whole of came.files) handed.add(whole);
    const { on, before: goes } = place;
    const starts = life !== on;
    const gone = goes();
    if (starts) {
      life = on;
      log = [];
    }
    const { of, written } = beginTurn(on, message, seen, meets ? called : null, matters);
    if (matters !== null && (left?.shown === true || left?.concluded === true)) of.proposes = 'done';
    const started = starts ? start(on, of, gone) : Promise.resolve();
    /** On the disk before it goes out, like all the person says and does; `said`: what the others said to it first. */
    const goOut = async (said: string | null): Promise<void> => {
      const remembered = remember(on, of);
      await started;
      const files = await remembered;
      const isWritten = await written;
      if (commandIn(text) !== null) await toldAble(on);
      // Nothing goes out to one that may still go by what was left to it before.
      await untilSettled(on.adapter);
      if (!isWritten || of.stopping || of.ending || on.adapter === null) return parts.undo.drop(files);
      of.before = files;
      of.sent = true;
      empty = null;
      const places = before.words === null ? [] : [...handed].map((whole) => placeOf(folder, whole));
      const filesBefore = places.flatMap((place) => (place === null || place.inProject || came.places.includes(place.path) ? [] : [place.path]));
      const these = (way: Way): string[] => [...put].flatMap(([file, went]) => (went === way ? [file] : []));
      const able = on.able ?? new Set<string>();
      const bare = vendor === COMPACTS_BARE;
      const isLone =
        said === null && isWithoutModel(text) && goesAs(text, { more: false, offered: able, bare }) === 'command' &&
        before.words === null && before.changed === null && before.pictures.length === 0 && came.places.length === 0 && came.pictures.length === 0;
      // Its program does it by itself: the model would hear nothing of what is to be told besides, so that waits for the next.
      if (isLone) {
        on.adapter.send(text.trimStart(), [], true);
        return of.wentOut();
      }
      const words = withWords({ text, able, bare, said, instead: before.changed, before: before.words, files: came.places, filesBefore, picturesBefore: before.pictures.map((one) => one.name), pictures: came.pictures.length, hasTeam: !meets && teamTools(of.board).some(({ name }) => name !== LATER_TOOL), outdated: [...outdated].filter((file) => !put.has(file)), putBack: these('back'), putForth: these('forth'), fromPage, unheard: [...unheard].flatMap(([word, one]) => (before.puts.has(word) ? [] : [one])) });
      outdated.clear();
      if (unheard.size > 0) of.tells = { put: new Map(), pictures: [], unheard };
      if (put.size > 0 || fromPage.length > 0) {
        of.tells = { put: new Map(put), pictures: fromPage, unheard };
        put.clear();
        fromPage = [];
        void save([{ v: 1, at: at(), chat, type: 'files-told' }], true);
      }
      unheard = new Map();
      on.adapter.send(words, [...before.pictures, ...came.pictures], commandIn(words) !== null);
      of.wentOut();
    };
    if (!meets) {
      await goOut(null);
      return null;
    }
    // The others think while the one who leads is being started; nothing else asked of the conversation waits for them.
    const meet = async (): Promise<void> => {
      if (!(await written) || of.stopping || of.ending) return;
      const around = { board: of.board, vendors: parts.facts().vendors };
      if (of.about === 'better') of.counted = await parts.counted();
      if (of.stopping || of.ending) return;
      const matter = of.counted !== null ? { background: betterFacts(around, of.counted), how: betterForm() } : of.about === 'board' ? { background: boardFacts(around), how: boardForm() } : undefined;
      const more = left?.shown === true ? shownAlreadyWords : of.counted !== null ? `${matter!.background}\n\n${betterMeetingWords()}` : of.about === 'board' ? boardMeetingWords(around) : '';
      if (left === null) {
        if (called.length === 0) return goOut(meetingAloneWords(more));
        const said = await of.table.meet(text, meetingSeats(of.board, called, around.vendors), { about: matter, mutual: mutual === true });
        if (said !== null) return goOut(meetingWords(said, called.includes(vendor), more));
      } else {
        const { from, topic, spoke, mutual: isMutual, over, puts, concluded } = left;
        if (concluded) return goOut(meetingWasOverWords(from, more === ''));
        const own = spoke.some(({ news }) => news.vendor === vendor);
        if (called.length === 0 && spoke.length === 0) return goOut(meetingGoesOnWords({ from, topic, opinions: null, own, more }));
        const opinions = await of.table.meet(topic, meetingSeats(of.board, called, around.vendors), { about: matter, left: { mutual: isMutual, over, puts, spoke: spoke.map((one) => ({ ...one, seat: meetingSeats(of.board, [one.news.vendor], around.vendors)[0]! })) } });
        // Where none of those who were still to be asked can speak either, it says itself what it thinks.
        if (opinions !== null || (spoke.length === 0 && !of.stopping && !of.ending)) return goOut(meetingGoesOnWords({ from, topic, opinions, own, more }));
      }
      await started;
      if (!of.stopping && !of.ending && turn === of) await endTurn(on, of, 'stopped', null, 'cancelled');
    };
    void meet().catch(() => fail(of));
    return null;
  };

  const session: Session = {
    folder,
    isWorking: () => isComing || turn !== null,
    vendor: () => vendor,
    vendorSession: () => vendorSession,
    idleSince: () => (turn === null && cards.size === 0 && asked === 0 ? idleFrom : null),
    ask: (work) => {
      asked += 1;
      return inTurn(`conversation:${chat}`, work).finally(() => {
        asked -= 1;
      });
    },
    send: async (...what) => {
      isComing = true;
      try {
        return await take(...what);
      } finally {
        isComing = false;
      }
    },
    stop: (number) => {
      if (turn?.number === number) halt(turn);
    },
    enough: (number) => {
      if (turn?.number === number && !turn.stopping && !turn.ending) turn.table.enough();
    },
    putIn,
    answer: async (command) => {
      const card = cards.get(command.request);
      if (card === undefined || !card.open || answerTo(log, command) !== 'ok') return 'gone';
      const { said } = card;
      // What the person could not be shown they have not allowed, whatever the page says.
      if (command.type === 'answer-permission' && said.type === 'permission' && isUnseen(said) && said.options.some(({ id, kind }) => id === command.option && kind === 'allow-once')) return 'gone';
      return give(card, { v: 1, at: at(), ...command });
    },
    setModel: (next) => {
      model = next;
      // How hard this model is asked to think is the board's to say, when the board has it lead.
      const controller = parts.facts().board.seats.find((seat) => seat.kind === 'controller');
      effort = controller?.picks.find((pick) => pick.vendor === vendor && pick.model === next)?.effort ?? null;
      session.sayModel();
    },
    sayModel: () => void emit(life ?? { connection: parts.newId(), seq: 0 }, null, { type: 'session', vendorSession, model, models, changedOutside: false }),
    setMode: (next, to = vendor) => {
      // Chosen for one with a check of its own, who leads from the next message on: that brings it along. This one, without any, is not left more meanwhile, nor after the next start of the app.
      const isNotIts = next === 'auto' && losesCheck(to, vendor);
      void parts.keepMode(chat, next, isNotIts ? to : vendor);
      if (!isNotIts) turnTo(next);
    },
    mode: () => mode,
    forTerminal,
    takeSaid,
    outdated: (other, place) => {
      outdated.add(place.path);
      flush();
      emit(life ?? { connection: parts.newId(), seq: 0 }, turns, { type: 'clash', other, files: [place] });
    },
    put: async (files, way, here) => {
      noted(put, files, way);
      const named = files.filter(canBeNamed);
      if (here && named.length > 0) await save([{ v: 1, at: at(), chat, type: 'files-put', way, files: named }], true);
    },
    pagePicture: async (number, bytes, apart) => {
      const type = pictureTypeOf(bytes);
      if (number > turns || type === null || isFilm(type)) return 'unknown';
      const id = parts.newId();
      const isKept = await keepPicture(parts.root, chat, { id, type }, bytes).then(
        () => true,
        () => false,
      );
      if (!isKept) return 'unknown';
      const there = apart ? null : await putPicture(folder, type, bytes, new Date(parts.now()));
      // A turn that is under way, here or in another conversation, has not made it: it is not shown as its work.
      if (there !== null) turn?.shown.add(pathKey(there.whole));
      const file = there?.file ?? null;
      const works = await isWork({ name: 'gemini-web', type, bytes });
      if (!(await save([{ v: 1, at: at(), chat, type: 'page-picture', turn: number, picture: { id, type, name: file === null ? 'gemini-web' : basename(file) }, file, ...(works && { works }) }], true))) {
        // Tried once more it would lie there twice.
        if (there !== null) await undoPicture(there.whole);
        return 'unknown';
      }
      if (file !== null) parts.touched(chat, folder, file, 'changed');
      fromPage = [...fromPage, file];
      return null;
    },
    openCards: () => [...cards.values()].flatMap((card) => (card.open && card.byItself === null && !card.answered && card.event !== null ? [card.event] : [])),
    applied: (what) => save([{ v: 1, at: at(), chat, type: 'changes-applied', applied: what }], true),
    rename: async (title) => ((await save([{ v: 1, at: at(), chat, type: 'renamed', title }], true)) ? summary() : null),
    summary,
    rest,
    forget: () => {
      tell({ type: 'activity', event: chatGone(telling, at(), parts.place()) });
      forgotten = true;
      cancelSleep();
    },
    written: async () => {
      await writing;
    },
  };
  return session;
}
