import type { ActivityEvent, Vendor } from './activity.ts';
import type { Board, Effort, Pick } from './board.ts';
import type { ChatCommand, ChatEvent, ChatRecord, ChatSummary, Mode, SHOWN_TYPES, Trouble } from './chat.ts';
import type { Drawn, OnPage, PageDrawing, ToDraw } from './drawing.ts';
import type { Dressed, ToDress } from './dressing.ts';
import type { Language } from './language.ts';
import type { Later } from './later.ts';
import type { OwnSay, OwnSettings } from './own-settings.ts';
import type { FileNow, Ticked, Way, Went } from './undo.ts';
import type { Allowance, VendorState } from './vendor-state.ts';

/**
 * What passes between the main process and the chat host, the process that runs the vendors' programs for the chat.
 * Both are the app's own, so these are types and not checked again on arrival; what comes from the page is checked by
 * the main process (`contracts/app-api.ts`) and what comes from a vendor by the adapters.
 */

/** Where each vendor's program is; null when it is not on this computer. */
export type Programs = Readonly<Record<Vendor, { readonly file: string; readonly before: readonly string[] } | null>>;

/** All the host is told, whole, once at the start and again whenever any of it changes. */
export type HostFacts = {
  /** The folder the conversations are kept in. */
  readonly chats: string;
  /** The folder in which it is kept what was in the projects' files before a turn. */
  readonly undo: string;
  /** The file in which it is kept what the person said of the settings a project brings along, and their own folder, in which the same kind of settings are theirs. */
  readonly ownSettings: { readonly file: string; readonly home: string };
  /** The person's documents: what the models draw and film is put there once more. */
  readonly documents: string;
  readonly programs: Programs;
  /** Those whose program is just making way for a newer one: there is none to start of theirs, though there will be. */
  readonly updating: readonly Vendor[];
  /** What the app speaks. */
  readonly language: Language;
  /** The environment each vendor's program is started with: none has another's keys in it. */
  readonly env: Readonly<Record<Vendor, Readonly<Record<string, string>>>>;
  readonly board: Board;
  /** Which of the person's boards that is. */
  readonly used: string;
  readonly vendors: readonly VendorState[];
  readonly allowances: readonly Allowance[];
  /** What goes out by itself at its time, by the conversation. */
  readonly timed: Readonly<Record<string, readonly Later[]>>;
  /** How the teammate tool's own little program is started: the app's own program run as Node, and the script. */
  readonly bridge: { readonly command: string; readonly script: string; readonly env: Readonly<Record<string, string>> };
};

/** The project a conversation is about, as the room knows it, with its folder. */
export type HostProject = { readonly key: string; readonly label: string; readonly folder: string };

/** One thing said in a vendor's own conversation, and all that was answered to it. `over`: nothing more comes for it; null: it stands at words of the model, and whether more is to come cannot be told from that. */
export type Exchange = { readonly text: string; readonly answer: string; readonly over: boolean | null };
/** How far something has what was heard in a terminal: so many of the things said there, and of the answer to the last of them so many letters. */
export type Heard = { readonly terminal: string; readonly taken: number; readonly answered: number };
/** The vendor's own conversation that a terminal is to be opened with. `fresh`: the program is to begin it by this name. `goesOn`: it holds what was said in the chat. Null: none is known, and what is said there cannot be found again. */
export type Begun = { readonly session: string; readonly fresh: boolean; readonly goesOn: boolean } | null;

/** What the main process asks of the host; each is answered once, by its number. */
export type HostAsk =
  /** Begins a conversation about a project, led by this vendor. Its program is started only with the first message. */
  | { readonly type: 'create'; readonly chat: string; readonly project: HostProject; readonly vendor: Vendor; readonly model: string | null; readonly effort: Effort | null }
  /** `lead`: who leads from the message on that is sent, when the main process has someone to; that is its to say, so what the page wished for is not in the command any more. */
  | { readonly type: 'command'; readonly command: Exclude<ChatCommand, { type: 'open' }>; readonly lead?: Pick; /** With a message that has files with it: where each of them is, by the name it goes by in the command. */ readonly files?: Readonly<Record<string, string>> }
  | { readonly type: 'list' }
  | { readonly type: 'read'; readonly chat: string }
  /** Has a conversation of its own, `to`, begin with all that was said in this one up to the end of this turn. */
  | { readonly type: 'branch'; readonly chat: string; readonly turn: number; readonly to: string }
  /** What is in a picture that went with a message. */
  | { readonly type: 'picture'; readonly chat: string; readonly id: string }
  /** What is in a film the words of a conversation tell of by this place, where nothing was kept of it when it was told of. */
  | { readonly type: 'film'; readonly chat: string; readonly place: string }
  /** Whether a conversation tells of a file by this place, as it is written there. */
  | { readonly type: 'tells-of-file'; readonly chat: string; readonly place: string }
  /** Where these words were said, in these conversations, looked through in this order; with `most`, until they were found in so many of them. */
  | { readonly type: 'search'; readonly chats: readonly string[]; readonly words: string; readonly most?: number }
  /** How much there is on record of the last days for a meeting over how the work could go better. */
  | { readonly type: 'tally' }
  /** How the files a turn changed are now; and to put these of them back, or forth again. */
  | { readonly type: 'files'; readonly chat: string; readonly turn: number }
  | { readonly type: 'files-go'; readonly chat: string; readonly turn: number; readonly way: Way; readonly files: readonly Ticked[] }
  /** Keeps a picture the person had made on Gemini's page on the web, where this turn could not make one: with the conversation, and in the project's folder. `apart`: with the conversation alone, for that folder is not where it was. */
  | { readonly type: 'page-picture'; readonly chat: string; readonly turn: number; readonly bytes: Uint8Array; readonly apart: boolean }
  /** The person has taken this project out of the app: nothing of what was in its files stays, nor what they said of its settings. */
  | { readonly type: 'files-forget'; readonly folder: string }
  /** What the project in this folder brings along that acts by itself; and what the person says of that, by the mark of what they were shown. */
  | { readonly type: 'own-settings'; readonly folder: string }
  | { readonly type: 'own-settings-say'; readonly folder: string; readonly say: OwnSay; readonly mark: string | null }
  /** Has a picture made of one the person gave, in the four's own way of drawing; and gives that up. */
  | { readonly type: 'draw'; readonly what: ToDraw }
  /** The same on Gemini's page on the web, which Claude uses in the person's browser. */
  | { readonly type: 'draw-on-page'; readonly what: PageDrawing }
  /** Has a character put together out of the wardrobe, in words. One of the three at a time, and `draw-stop` gives up whichever it is. */
  | { readonly type: 'dress'; readonly what: ToDress }
  | { readonly type: 'draw-stop' }
  /** Has nothing run any more of this vendor's program, which is to make way for a newer one: those at rest go to sleep. Refused while one is at work. */
  | { readonly type: 'vendor-rest'; readonly vendor: Vendor }
  /** Has a conversation of a vendor's own begun, for a terminal in which nothing was said before. */
  | { readonly type: 'terminal-begin'; readonly vendor: Vendor; readonly folder: string; readonly model: string | null; readonly effort: Effort | null }
  /** Gets a conversation ready to be gone on with in a terminal by `lead`, who leads it from here on: what that one was not there for is handed over first. */
  | { readonly type: 'terminal-ready'; readonly chat: string; readonly lead: Pick }
  /** All that was said in a conversation of a vendor's own, as its program tells it. Claude's tells nobody: what is said there is heard by the hook. */
  | { readonly type: 'terminal-read'; readonly vendor: Exclude<Vendor, 'claude'>; readonly folder: string; readonly session: string }
  /** Puts what was said there on the conversation's record. `whole`: it is all of that conversation, with what is on the record already. `since`: when that terminal was opened. `more`: what the model has said since to the last thing that was put there; only for what is not whole. `heard`: after what it goes on, there: some of it can be on the record already, where the app ended before anybody else knew of that. */
  | { readonly type: 'terminal-said'; readonly chat: string; readonly vendor: Vendor; readonly session: string; readonly said: readonly Exchange[]; readonly whole: boolean; readonly since: number; readonly more: Exchange | null; readonly heard?: Heard }
  | { readonly type: 'rename'; readonly chat: string; readonly title: string }
  /** What was in the folder `from` is another project's now: these conversations about it are of that one from here on, and begin there with the next message, and what their turns changed can be taken back there. */
  | { readonly type: 'chats-move'; readonly from: string; readonly chats: readonly string[]; readonly project: HostProject }
  | { readonly type: 'remove'; readonly chat: string };

/**
 * A conversation read back. `cards`: what waits for the person's answer this moment, whole, as it passed: the record
 * leaves a command or an address out. `mode`: how much is left to the models just now.
 */
export type ReadBack = { readonly records: readonly ChatRecord[]; readonly cards: readonly ChatEvent[]; readonly mode: Mode };

/** One place where words that were looked for were said: in which turn, by whom, and what stands around them. */
export type SearchHit = { readonly turn: number; readonly by: 'person' | 'model'; readonly before: string; readonly found: string; readonly after: string };
/** The places in one conversation, the latest first: `count` is all of them, `hits` the ones that are shown. */
export type Search = { readonly chat: string; readonly count: number; readonly hits: readonly SearchHit[] };

/** In how many conversations of the last days how often a seat was called on. `few`: too little to say much. */
export type HowMuch = { readonly chats: number; readonly calls: number; readonly few: boolean };

/** A film or a picture as it is now, and what it is. */
export type ShownNow = { readonly type: (typeof SHOWN_TYPES)[number]; readonly bytes: Uint8Array };
/** The answers: `create` and `rename` the conversation's summary, `branch` that of the new one, `list` all of them, `chats-move` those of the ones that were moved, `search` the conversations with those words in them (null: something else was looked for before that was over), `terminal-said` how many things the person said there it did not have, the rest nothing. `not-kept`: it holds, but what is on the disk still leaves more to the models: after the next start they would go by that. */
export type HostAnswers = {
  create: ChatSummary;
  branch: ChatSummary;
  command: 'not-kept' | null;
  list: readonly ChatSummary[];
  'chats-move': readonly ChatSummary[];
  read: ReadBack;
  picture: Uint8Array;
  film: ShownNow;
  'tells-of-file': boolean;
  search: readonly Search[] | null;
  tally: HowMuch;
  files: readonly FileNow[];
  'files-go': Went;
  'page-picture': null;
  'files-forget': null;
  'own-settings': OwnSettings;
  'own-settings-say': OwnSettings;
  draw: Drawn;
  'draw-on-page': OnPage;
  dress: Dressed;
  'draw-stop': null;
  'vendor-rest': null;
  'terminal-begin': Begun;
  'terminal-ready': Begun;
  'terminal-read': readonly Exchange[];
  'terminal-said': number;
  rename: ChatSummary;
  remove: null;
};

/** `gone`: there is no such conversation, or nothing is kept of what is asked for. `busy`: it, or for the files another one about the project, has a turn under way. The rest are the vendor's troubles. */
export type HostRefusal = Trouble | 'gone' | 'busy' | 'no-lead';

export type ToHost = { readonly type: 'facts'; readonly facts: HostFacts } | { readonly type: 'ask'; readonly id: number; readonly ask: HostAsk } | { readonly type: 'close' };

export type FromHost =
  | { readonly type: 'answer'; readonly id: number; readonly ok: true; readonly value: HostAnswers[keyof HostAnswers] }
  | { readonly type: 'answer'; readonly id: number; readonly ok: false; readonly why: HostRefusal }
  /**
   * What went into a conversation's record just now, and what passes: the page follows a conversation by these two.
   * Some events are told both ways, first as `passing` and a moment later as `record`, and a page goes by their
   * `connection` and `seq`:
   * - `text`: each piece passes at once. The record holds the pieces put together, and has the `seq` of the last piece
   *   in it: with it, forget the passing pieces of that message on that connection up to and with that `seq`, and add the
   *   record's text to the message.
   * - `tool` and `permission` with a command or an address: the whole event passes, and the record, which leaves those
   *   two out, has the same `connection` and `seq`. It is the same event: go on showing the one that passed.
   * Everything else that passes is told in no other way: a thought, a figure, or an event the disk did not take, which
   * is shown like any other.
   */
  | { readonly type: 'record'; readonly record: ChatRecord }
  | { readonly type: 'passing'; readonly event: ChatEvent }
  /** A conversation's line in the list, whenever it changed. */
  | { readonly type: 'summary'; readonly summary: ChatSummary }
  /** The conversations with something that waits for the person's answer: all of them, whenever that changed. */
  | { readonly type: 'waiting'; readonly chats: readonly string[] }
  /** What the room is to show of it. */
  | { readonly type: 'activity'; readonly event: ActivityEvent }
  /** A vendor's own name for a conversation of a teammate's: what the vendor's tools write of it elsewhere is work the room has already. */
  | { readonly type: 'own-session'; readonly vendorSession: string }
  /** What a vendor said of its allowance in passing. */
  | { readonly type: 'allowance'; readonly allowance: Allowance }
  /** Everything it started has ended, after `close`. */
  | { readonly type: 'closed' };
