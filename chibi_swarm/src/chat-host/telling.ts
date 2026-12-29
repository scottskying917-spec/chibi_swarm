import type { AdapterStart, Said, Trouble, TurnEnd } from './adapter.ts';
import type { ChatCommand, ChatEventOf } from '../contracts/chat.ts';
import { plainLine } from '../contracts/plain-text.ts';
import { isUnseen } from '../domain/chat-log.ts';
import { answerAlone } from './subject.ts';

type SaidOf<T extends Said['type']> = Extract<Said, { type: T }>;
/** A tool call as its vendor describes it, without how far it is. */
export type Call = Pick<SaidOf<'tool'>, 'call' | 'name' | 'kind' | 'subject' | 'sends'>;
type Option = ChatEventOf<'permission'>['options'][number];
type Answers = Extract<ChatCommand, { type: 'answer-question' }>['answers'];

/** A vendor's request to allow something, with what each answer sends back to it. */
export type Request = Pick<SaidOf<'permission'>, 'call' | 'kind' | 'subject'> & {
  /** The vendor's own number of the request, by which it may take it back. */
  readonly vendorId: string;
  readonly options: readonly (Option & { readonly send: () => void })[];
  /** Allows it this once, refuses it, and says nobody will answer. */
  readonly allow: () => void;
  readonly refuse: () => void;
  readonly cancel: () => void;
  /** It is about something whose doings cannot be told from its name, as another tool server's tool. */
  readonly untold: boolean;
  /** It is one of the vendor's own tools for changing files, known by the app: the only kind the app may allow for the person. */
  readonly edits: boolean;
  /** It is the vendor's own tool for making pictures, given no file from outside the folder. */
  readonly draws?: boolean;
};
export type Question = {
  readonly vendorId: string;
  readonly items: SaidOf<'question'>['items'];
  readonly send: (answers: Answers) => void;
  readonly cancel: () => void;
};

/** How long a vendor has to end a turn it was asked to stop. */
const STOP_MS = 2000;
/** The most a card can hold, of options and of things asked. */
const OPTIONS_MOST = 12;
const ITEMS_MOST = 8;
const TEXT_MOST = 200_000;
/** A guess at what the person says next that is longer than this is none. */
const NEXT_MOST = 200;

/** Whether each of these can be named, and no two alike. */
const toldApart = (ids: readonly string[]): boolean => ids.every((id) => id !== '') && new Set(ids).size === ids.length;

/** `text` in pieces an event can hold, none ending in half a character. */
function* pieces(text: string): Generator<string> {
  for (let from = 0; from < text.length; ) {
    let to = Math.min(from + TEXT_MOST, text.length);
    const last = text.charCodeAt(to - 1);
    if (to < text.length && last >= 0xd800 && last <= 0xdbff) to--;
    yield text.slice(from, to);
    from = to;
  }
}

type Turn = {
  /** What was said of each message so far. */
  readonly said: Map<string, string>;
  readonly completed: Set<string>;
  readonly running: Map<string, Call>;
  /** Every call said in this turn: one that ended does not start again. */
  readonly calls: Set<string>;
  /** Calls that were refused: they ended without having run. */
  readonly refused: Set<string>;
  readonly open: Map<string, Request | Question>;
  /** Whose no was the last thing that happened: the model has done nothing since. The person's counts before the app's own. */
  no: 'person' | 'app' | null;
  stopping: NodeJS.Timeout | null;
  thinking: boolean;
};

/**
 * What the four vendors' sides have in common in saying what happens: text said once, a call said when it starts and
 * when it ends, a request answered once, one end for each turn, and silence once the program is gone or was closed.
 * `end` ends the program with all it started.
 */
export function telling(start: Pick<AdapterStart, 'say' | 'withdrawn' | 'gone' | 'access'> & { /** Whether it is only to look just now, and nobody is asked for more. */ readonly looks?: () => boolean }, end: () => Promise<void>) {
  let over = false;
  let closed = false;
  let turn: Turn | null = null;
  let requests = 0;
  /** What was last said of the conversation itself: the same is not said twice. */
  let identity = '';
  let known = '';

  /** Whether `item` is a request to allow something, and not a question. */
  const isRequest = (item: Request | Question): item is Request => 'options' in item;

  const active = (now: Turn): void => {
    now.no = null;
    now.thinking = false;
  };

  function completeMessage(message: string): void {
    if (turn === null || !turn.said.has(message) || turn.completed.has(message)) return;
    turn.completed.add(message);
    start.say({ type: 'message-completed', message, outputs: [] });
  }

  function text(message: string, more: string): void {
    if (turn === null || more === '' || turn.completed.has(message)) return;
    active(turn);
    const before = turn.said.get(message);
    if (before === undefined) start.say({ type: 'message-started', message });
    for (const piece of pieces(more)) start.say({ type: 'text', message, text: piece });
    turn.said.set(message, (before ?? '') + more);
  }

  /** The calls still under way do not go on. */
  function dropCalls(now: Turn): void {
    for (const call of now.running.values()) start.say({ type: 'tool', ...call, status: 'cancelled', passed: false, by: null });
    now.running.clear();
  }

  /** A turn is over: its timer is stopped and nothing more is taken for it. */
  function leaveTurn(): void {
    if (turn?.stopping) clearTimeout(turn.stopping);
    turn = null;
  }

  /** The app's own no to a request, which is none of the person's. */
  function bar(now: Turn, item: Request): void {
    now.no ??= 'app';
    if (item.call !== null) now.refused.add(item.call);
    item.refuse();
  }

  /** Nothing asked in the turn waits for an answer any more, and no call of it is under way. */
  function letGo(now: Turn): void {
    now.no = null;
    const asked = [...now.open];
    now.open.clear();
    for (const [id, item] of asked) {
      item.cancel();
      start.withdrawn(id);
    }
    dropCalls(now);
  }

  function open(item: Request | Question): string {
    const id = `r${++requests}`;
    turn?.open.set(id, item);
    return id;
  }

  /** The program cannot be gone on with. Said once, and nothing after it. */
  function gone(why: Trouble): void {
    if (over) return;
    over = true;
    leaveTurn();
    start.gone(why);
  }

  return {
    /** Which conversation it is and with which model, whenever any of it is new. */
    session(vendorSession: string, model: string | null, models: SaidOf<'session'>['models']): void {
      const said = { type: 'session', vendorSession, model, models, changedOutside: false } as const;
      const now = JSON.stringify(said);
      if (over || now === identity) return;
      identity = now;
      start.say(said);
    },
    quota(windows: SaidOf<'quota'>['windows']): void {
      if (!over && windows.length > 0) start.say({ type: 'quota', windows, fetchedAt: new Date().toISOString() });
    },
    /** What the person may say next. One that comes when they have said something is of no use any more. */
    next(text: string): void {
      const line = plainLine(text).trim();
      if (!over && turn === null && line !== '' && line.length <= NEXT_MOST) start.say({ type: 'next', text: line });
    },
    /** What its program can be told to do by name, whenever any of that is new. */
    commands(vendor: SaidOf<'commands'>['vendor'], commands: SaidOf<'commands'>['commands']): void {
      const now = JSON.stringify(commands);
      if (over || now === known) return;
      known = now;
      start.say({ type: 'commands', vendor, commands });
    },
    /** Something of the turn that needs no keeping. */
    passing(said: SaidOf<'usage' | 'plan' | 'files-changed'>): void {
      if (turn !== null) start.say(said);
    },
    /** Begins the turn a `send` asks for; false when there is no program to do it. */
    begin(): boolean {
      if (over || turn !== null) return false;
      turn = { said: new Map(), completed: new Set(), running: new Map(), calls: new Set(), refused: new Set(), open: new Map(), no: null, stopping: null, thinking: false };
      return true;
    },
    inTurn: (): boolean => turn !== null,
    thinking(): void {
      if (turn === null || turn.thinking) return;
      turn.thinking = true;
      start.say({ type: 'thinking' });
    },
    /** The next piece of a message. */
    text,
    /** A message as the vendor gives it whole at its end: only what the pieces did not hold is said. */
    whole(message: string, all: string): void {
      const said = turn?.said.get(message) ?? '';
      if (all.startsWith(said)) text(message, all.slice(said.length));
      completeMessage(message);
    },
    completeMessage,
    /** `after`: it shows that the model went on after a no. Where one no ends all, it is only another of the same moment. */
    callStarted(call: Call, after: boolean = true): void {
      if (turn === null || turn.calls.has(call.call)) return;
      if (after) active(turn);
      turn.thinking = false;
      turn.calls.add(call.call);
      turn.running.set(call.call, call);
      start.say({ type: 'tool', ...call, status: 'running', passed: false, by: null });
    },
    /** A call that was said ended. `call`: what is known of it by now, when that is more than at its start. */
    callEnded(id: string, status: 'done' | 'failed', call?: Call): void {
      const running = turn?.running.get(id);
      if (turn === null || running === undefined) return;
      turn.running.delete(id);
      start.say({ type: 'tool', ...(call ?? running), status: turn.refused.has(id) ? 'cancelled' : status, passed: false, by: null });
    },
    /** The vendor asks to be allowed something: the person is asked, or it is settled here when nobody is there to ask. */
    request(item: Request): void {
      if (turn === null || turn.stopping !== null) return item.cancel();
      // An answer names what it picks: where that could be two things, no answer is sure to be the one that was meant.
      const sound = item.options.length > 0 && item.options.length <= OPTIONS_MOST && toldApart(item.options.map((option) => option.id));
      // With no answer the person could give, the card would only keep everybody waiting.
      const answers = item.options.some((option) => option.kind === 'reject-once' || (option.kind === 'allow-once' && !isUnseen(item)));
      const access = start.access === 'write' && start.looks?.() === true ? 'read' : start.access;
      const alone = !sound || !answers || (item.untold && access !== 'write') ? 'refuse' : answerAlone(access, item.kind, item.subject);
      if (alone === 'allow' || (access === 'draw' && sound && item.draws === true)) return item.allow();
      if (alone === 'refuse') return bar(turn, item);
      const { call, kind, subject } = item;
      const options = item.options.map(({ id, kind: what, label }) => ({ id, kind: what, label }));
      start.say({ type: 'permission', request: open(item), call, kind, subject, options, by: null }, item.edits);
    },
    question(item: Question): void {
      const { items } = item;
      const sound = items.length > 0 && items.length <= ITEMS_MOST && toldApart(items.map((one) => one.id)) && items.every((one) => one.text !== '' && one.options.length <= OPTIONS_MOST);
      if (turn === null || turn.stopping !== null || start.access !== 'write' || !sound) return item.cancel();
      start.say({ type: 'question', request: open(item), items, by: null });
    },
    /** The vendor took a request back, or settled it some other way. */
    withdrawn(vendorId: string): void {
      for (const [id, item] of turn?.open ?? []) {
        if (item.vendorId !== vendorId) continue;
        turn?.open.delete(id);
        start.withdrawn(id);
      }
    },
    answer(request: string, option: string, kind: Option['kind']): boolean {
      const item = turn?.open.get(request);
      if (turn === null || item === undefined || !isRequest(item)) return false;
      const chosen = item.options.find((one) => one.id === option && one.kind === kind);
      if (chosen === undefined) return false;
      turn.open.delete(request);
      if (chosen.kind === 'reject-once' || chosen.kind === 'reject-always') {
        turn.no = 'person';
        if (item.call !== null) turn.refused.add(item.call);
      }
      chosen.send();
      return true;
    },
    answerQuestion(request: string, answers: Answers): boolean {
      const item = turn?.open.get(request);
      if (turn === null || item === undefined || isRequest(item)) return false;
      turn.open.delete(request);
      item.send(answers);
      return true;
    },
    /** The app's own no, which is none of the person's. */
    refuse(request: string): boolean {
      const item = turn?.open.get(request);
      if (turn === null || item === undefined) return false;
      turn.open.delete(request);
      if (isRequest(item)) bar(turn, item);
      else item.cancel();
      return true;
    },
    /** Whether the person's refusal is the last thing that happened: a vendor that ends its turn now ends it for that. */
    declined: (): boolean => turn?.no === 'person',
    /** Whether the app's own no is: the person knows nothing of it, and the model may be told to go on. Asked once for each such stop: what was still under way then is over. */
    barred(): boolean {
      if (turn?.no !== 'app' || turn.stopping !== null) return false;
      letGo(turn);
      return true;
    },
    /** Whether the turn goes on and is not being stopped: only then is anything that is put in heard. */
    goesOn: (): boolean => turn !== null && turn.stopping === null,
    /** Whether something waits for the person's answer, or a no was the last that happened: what is put in now could be lost with what ends of that. */
    asks: (): boolean => turn !== null && (turn.open.size > 0 || turn.no !== null),
    /** Whether a no was the last that happened, and nothing waits for an answer any more. */
    isRefused: (): boolean => turn !== null && turn.no !== null && turn.open.size === 0,
    /** What was under way in the turn is over, whatever it ended of, and the turn goes on with something else. */
    goOn(): void {
      if (turn !== null) letGo(turn);
    },
    /** The turn's one end. Whatever the vendor calls it, after `stop` it is `stopped`. */
    endTurn(reason: TurnEnd, trouble: Trouble | null = null): void {
      if (turn === null) return;
      for (const message of turn.said.keys()) completeMessage(message);
      dropCalls(turn);
      const stopped = turn.stopping !== null;
      leaveTurn();
      start.say({ type: 'turn-ended', reason: stopped ? 'stopped' : reason, trouble: stopped ? null : trouble });
    },
    /** Asks the vendor to stop by `interrupt`; one that does not end its turn in time has its program ended. */
    stop(interrupt: () => void): void {
      if (turn === null || turn.stopping !== null) return;
      const { open: asked } = turn;
      turn.stopping = setTimeout(() => {
        over = true;
        leaveTurn();
        void end().then(() => {
          if (!closed) start.gone('crashed');
        });
      }, STOP_MS);
      interrupt();
      for (const item of asked.values()) item.cancel();
      asked.clear();
    },
    gone,
    /** Nothing is said from here on: the app itself closes the program. */
    silence(): void {
      closed = true;
      over = true;
      leaveTurn();
    },
  };
}
export type Telling = ReturnType<typeof telling>;
