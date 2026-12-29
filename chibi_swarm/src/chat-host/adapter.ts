import type { Access, Effort } from '../contracts/board.ts';
import type { ChatCommand, ChatEvent, Mode, TurnEnd, Trouble } from '../contracts/chat.ts';
import type { OwnLimits } from '../contracts/own-settings.ts';
import type { Json } from './json.ts';

/**
 * What the conversation side of the chat host and the four vendors' sides agree on. An adapter runs one vendor's
 * program for one conversation and says what happens in the app's own words (`Said`); it knows nothing of records,
 * numbers of events, or other conversations. The session around it (`session.ts`) puts the envelope on, holds the
 * turns to their order and decides what is passed on.
 */

/** An event's own part, without the envelope every event carries. */
type Bare<E> = E extends ChatEvent ? Omit<E, 'v' | 'chat' | 'connection' | 'seq' | 'turn' | 'at' | 'replay'> : never;
/** What an adapter says while a turn runs, or about the conversation. How a turn ended is said as `turn-ended`, once for each `send`. */
export type Said = Bare<Exclude<ChatEvent, { type: 'connection' | 'turn-started' | 'turn-stopping' | 'permission-resolved' | 'question-resolved' | 'teammate' | 'discussion' | 'board-proposed' | 'changes-proposed' | 'later-proposed' }>>;

/** A vendor's program as it is started: the program file itself and the arguments that come before the adapter's own. Never a shell, never a `.cmd`. */
export type Program = { readonly file: string; readonly before: readonly string[] };

/** A tool server the vendor's program starts for itself, over standard input and output. `tools`: the names of its tools, which are used without asking the person. `secret`: the rest of its environment, which no other program may read: never on a command line. */
export type ToolServer = { readonly name: string; readonly command: string; readonly args: readonly string[]; readonly env: Readonly<Record<string, string>>; readonly secret: Readonly<Record<string, string>>; readonly tools: readonly string[] };

export type AdapterStart = {
  readonly program: Program;
  /** The whole path of the project's folder: known to be there. */
  readonly folder: string;
  /** The whole environment of the vendor's program. */
  readonly env: Readonly<Record<string, string>>;
  /** The vendor's own id of a conversation to take up again; null for a new one. */
  readonly vendorSession: string | null;
  /** The conversation is for one task and is never taken up again: the vendor is told to keep none of it, where it can be told that. */
  readonly once: boolean;
  readonly model: string | null;
  readonly effort: Effort | null;
  /**
   * What the program may do. `write`: change files and run commands, asking each time. `read`: look at the project:
   * the vendor's own guard against writing is on where it has one, and whatever it still asks to change or run is
   * refused without asking the person. `search`: look things up on the net; the project is not touched. `draw`: look at
   * its folder and use its own tool for making pictures (`made`), with no file from outside that folder; nobody is asked.
   * `page`: use the person's browser, as far as `steps` lets it, and no tool besides; nobody is asked. Of Claude alone.
   * `see`: see the pictures that go with the words, and answer, with none of the vendor's tools and nothing of the
   * person's own: no rules, hooks or tool servers of theirs. One that cannot be started like that is not; nobody is asked.
   */
  readonly access: Access | 'draw' | 'page' | 'see';
  /** With `page`: whether it may do this there, and as what; `sites`: those it is about, as far as that is told. */
  readonly steps?: (tool: string, input: Json, sites: readonly string[]) => { readonly goes: Json } | { readonly not: string };
  /** With `page`: files of its folder are to go to the page. */
  readonly gives?: boolean;
  /** How it begins, with `write`: `setMode`. What the app allows by itself is not the adapter's: it asks all the same. */
  readonly mode: Mode;
  /** Null: what the project brings along that acts by itself may be used. Else the program is started without it, and only these rules of it hold (`shutFor`): the vendors alone that would use it unasked have to mind it. */
  readonly shut: OwnLimits | null;
  /** What the model is told besides the person's words, or null. */
  readonly told: string | null;
  /** The conversation that is taken up again was begun without that, in a terminal: for the vendor whose program is told it once. */
  readonly untold?: boolean;
  readonly tools: ToolServer | null;
  /**
   * Called with each thing that happens, in order. Never called after `gone`. `edits`, with a `permission`: what
   * asks is known to be one of the vendor's own tools for changing files, and not one of a tool server or a plugin.
   */
  readonly say: (said: Said, edits?: boolean) => void;
  /** Its own tool for making pictures, or for making films, has put one there. */
  readonly made?: (path: string) => void;
  /** A `permission` or `question` it said is no longer asked: the vendor took it back, or settled it some other way, before it was answered. */
  readonly withdrawn: (request: string) => void;
  /** The program ended or could not be gone on with: called once at the most. After it the adapter is of no more use. Not called for an end that `close` brought about. */
  readonly gone: (why: Trouble) => void;
  /** Set off when nobody wants the program any more while it is only starting: it is ended at once, and the start fails. */
  readonly signal: AbortSignal;
};

/** A picture that goes with a message: a file of the app's own, and what is in it. */
export type Picture = { readonly path: string; readonly type: 'png' | 'jpeg'; readonly bytes: Uint8Array };
/** What is in a picture, written as text. */
export const asText = ({ bytes }: Picture): string => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');

type OptionKind = Extract<Said, { type: 'permission' }>['options'][number]['kind'];

/** Waits until this adapter can be given something to do: it goes by all that was taken back from it, or it is gone. */
export async function untilSettled(adapter: Pick<Adapter, 'settled'> | null): Promise<void> {
  for (let yet = adapter?.settled?.() ?? null; yet !== null; yet = adapter?.settled?.() ?? null) await yet;
}

export type Adapter = {
  /**
   * Hands the person's words over as the next turn, with the pictures that go with them. One turn at a time: not called
   * again before `turn-ended` was said. `isCommand`: they begin with one the person wrote, to be done by the program.
   * Else nothing in them is, whatever they begin with.
   */
  send(text: string, pictures?: readonly Picture[], isCommand?: boolean): void;
  /**
   * Gives the model what the person says while it is at work, without stopping it: it takes it up once the step it is at
   * is over, and that is when `heard` is called. False: this turn takes nothing any more, or the program has no way for
   * it, and nothing became of the words. Those not heard when `turn-ended` is said never are.
   */
  putIn?(text: string, heard: () => void): Promise<boolean>;
  /** Asks the vendor to stop the turn under way. The adapter then says `turn-ended` with `stopped`. */
  stop(): void;
  /** The person's answer to a `permission` it said, by that event's `request` and the id and kind of one of its options. True once it is on its way to the vendor; false when there is no such request open, or no option that is both. */
  answer(request: string, option: string, kind: OptionKind): boolean;
  /** The person's answer to a `question` it said. */
  answerQuestion(request: string, answers: Extract<ChatCommand, { type: 'answer-question' }>['answers']): boolean;
  /**
   * How much is left to the model, from now on or, where the vendor takes that only with a message, from the next one:
   * its own planning, or its own check in the person's place, where it has them. Where it has no planning of its own, all
   * that is not looking is refused here. When the vendor's program does not do it, or changes it itself, it says `mode`.
   */
  setMode(mode: Mode): void;
  /**
   * What `send` has to wait for: less was left to the model, and its program has not said yet that it goes by that. Null:
   * nothing. Once it is over it is to be asked again, for another mode can have been wanted meanwhile. A program that does not take it up is `gone`.
   */
  settled?(): Promise<void> | null;
  /** The app's own no to a `permission` or a `question` it said. */
  refuse(request: string): boolean;
  /**
   * Puts this into the conversation without a turn, where the vendor has a way for that, and makes sure that the
   * conversation can be taken up again although nothing was said in it. Null: there is nothing to tell. False: it does not know that way.
   */
  takeIn?(told: string | null, pictures: readonly Picture[]): Promise<boolean>;
  /**
   * Ends the program, the gentle way first: resolves when it has ended. One that does not end by itself in time is ended
   * by force, with everything it started; what one that does leaves running goes on.
   */
  close(): Promise<void>;
};

/**
 * Starts a vendor's program and resolves when a turn can be sent. When it cannot be used the promise rejects with an
 * `Unusable`, and nothing it started is left running.
 */
export type StartAdapter = (start: AdapterStart) => Promise<Adapter>;

export class Unusable extends Error {
  readonly trouble: Trouble;
  constructor(trouble: Trouble, message: string = trouble) {
    super(message);
    this.trouble = trouble;
  }
}

export type { TurnEnd, Trouble };
