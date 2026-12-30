import type { Vendor } from '../../contracts/activity.ts';
import type { AppAsk, AppNews, AppReply } from '../../contracts/app-api.ts';
import { ATTACHED_MOST, plainBlock, plainLine, type Attached, type ChatCommand, type ChatEvent, type Command, type MeetsAbout, type Mode, type Sent } from '../../contracts/chat.ts';
import type { Search } from '../../contracts/host.ts';
import type { QueueAsk } from '../../contracts/queue.ts';
import { follow, NO_LOG, onItsWay, openAsks, refused, underWay, type ChatLog, type ChatNews, type Note, type TurnLog, type Why } from '../../domain/chat-view.ts';
import { canBeChanged, ranOutIn } from '../../domain/handover.ts';
import type { LeftUntil } from '../../domain/late-mode.ts';
import { meetingTitle, type Led } from '../../domain/meeting.ts';
import { losesCheck } from '../../domain/mode.ts';
import { askOf } from '../../domain/pending.ts';
import type { Unsent } from '../../domain/unsent.ts';
import type { Shown } from './pictures.ts';
import type { Filled } from './wants.tsx';

/**
 * The page's hold on the conversations: the one shown, followed from its record on; what the person has written and
 * not sent, for each of them; and what is asked of the app for them. It outlives what is drawn of it: the chat folded
 * away goes on being followed. Its clock, its frames and its way to the app are given to it.
 */

export type RoomParts = {
  ask<A extends AppAsk>(what: A): Promise<AppReply<A['type']>>;
  hear(told: (news: AppNews) => void): void;
  /** Runs `work` once, when the next picture is drawn. */
  frame(work: () => void): void;
  later(ms: number, work: () => void): void;
  now(): number;
  newId(): string;
  /** What was written and not sent when the app was closed, and where that is kept from now on. */
  readonly unsent?: { readonly left: Unsent; keep(now: Unsent): void };
};

/** What goes with the next message from somewhere: a picture, or a file or folder by the name it was handed over under. */
export type Attachment = Extract<Sent, { is: 'picture' }> | { readonly is: 'file'; readonly id: string; readonly name: string; readonly folder: boolean };
/** The same as it is sent, and as it is shown while it is on its way: where a file is, only the record will say. */
const asSent = (one: Attachment): Sent => (one.is === 'picture' ? one : { is: 'file', id: one.id });
const asShown = (one: Attachment): Attached => (one.is === 'picture' ? { is: 'picture', id: one.id, type: one.type, name: one.name } : { is: 'file', path: one.name, inProject: true });

/** Where something is written: a conversation by its id, or a project's new one, which has none yet. */
export type Place = { readonly chat: string | null; readonly project: string };
export const placeKey = ({ chat, project }: Place): string => chat ?? `new:${project}`;

/** So long after it was sent the person can have back what they said, also where an answer has begun; and for as long as none has. */
export const HAD_BACK = 30_000;
/** So many of what was said is held to be gone through again. */
const SPOKEN_MOST = 200;
/** What there is of an answer once one has begun. */
const ANSWERS: ReadonlySet<ChatEvent['type']> = new Set(['text', 'tool', 'permission', 'question', 'teammate', 'discussion', 'files-changed', 'plan']);
/** What the person said last, and where. `chat`: null until there is one for it. */
type LastSaid = { readonly from: string; chat: string | null; readonly typed: string; readonly went: readonly Attachment[]; readonly at: number } & (
  | { readonly is: 'message'; readonly message: string; /** It was written in the place of the one before, there. */ readonly inPlace: boolean }
  /** `put`: resolves once it waits there, or does not. */
  | { readonly is: 'row'; readonly id: string; put: Promise<unknown>; /** The last message there when it was said. */ readonly after: string | null }
);

/** One of the person's messages with other words in its place. */
export type Rewriting = { readonly message: string; readonly words: string };

export type RoomState = {
  readonly open: string | null;
  readonly log: ChatLog;
  readonly reading: boolean;
  /** Why the open one could not be read. */
  readonly unread: Why | null;
  /** The cards the person has answered (`askOf`): they wait for nothing more. */
  readonly answered: ReadonlySet<string>;
  // By `placeKey`:
  readonly drafts: ReadonlyMap<string, string>;
  /** What is to go with what is written there. */
  readonly attached: ReadonlyMap<string, readonly Attachment[]>;
  /** What is on its way from there: the message as it was when it was sent. */
  readonly sending: ReadonlyMap<string, { readonly message: string; readonly text: string; readonly attached: readonly Attached[]; /** It calls a meeting. */ readonly meeting?: boolean; /** The message it takes the place of. */ readonly instead?: string }>;
  /** How much is left to the models there, where it is not `ask`: as the app has it, or as the person has just said. */
  readonly modes: ReadonlyMap<string, Mode>;
  /** What the person may say next in a conversation, as the vendor's program guessed it after its last turn. */
  readonly nexts: ReadonlyMap<string, string>;
  /** What the one who leads a conversation can be told to do by name, as its program said last. */
  readonly able: ReadonlyMap<string, { readonly vendor: Vendor; readonly commands: readonly Command[] }>;
  /** Who would lead what is not begun there yet, and who would have when that much was left to them. */
  readonly leads: ReadonlyMap<string, Vendor>;
  readonly leftTo: ReadonlyMap<string, Vendor>;
  /** What was asked for there and not done. */
  readonly notes: ReadonlyMap<string, Note>;
  // By the conversation:
  /** The turn stop was pressed for. */
  readonly stopped: ReadonlyMap<string, number>;
  /** What was left to the models there before the person chose something else, the oldest first, and until when: one that is at work can have begun under it. */
  readonly under: ReadonlyMap<string, readonly LeftUntil[]>;
  /** The message the person is changing there, with what stands in its field. It is held until it is in the conversation: one that did not get there is still to be sent. */
  readonly rewriting: ReadonlyMap<string, Rewriting>;
  /** What was filled in there and not sent, by the card (`askOf`). */
  readonly filled: ReadonlyMap<string, ReadonlyMap<string, Filled>>;
};

export type ChatRoom = {
  state(): RoomState;
  watch(told: () => void): () => void;
  /** Shows a conversation: reads it, and follows it from then on. Null: a new one. */
  open(chat: string | null): void;
  /** Reads the open one again. */
  again(): void;
  write(place: Place, text: string): void;
  /** Puts these with what is written there, as many as may go with one message. */
  attach(place: Place, more: readonly Attachment[]): void;
  detach(place: Place, id: string): void;
  /** What is in a picture of a conversation; null when it is not there any more. */
  picture(chat: string, id: string): Promise<Uint8Array<ArrayBuffer> | null>;
  /** The same of a film its words tell of by this place, where nothing was kept of it. */
  film(chat: string, place: string): Promise<Shown | null>;
  /**
   * Sends what is written there, as it is at this moment, and with it how much is left to the models; what is written from
   * then on is the next message. A new conversation is made first, and `opened` is told which it is.
   */
  send(place: Place, opened: (chat: string) => void): Promise<void>;
  /**
   * Has `who` talk `question` over in a new conversation of the project, which is made for it and called after it. `about`:
   * what is to come of it besides what they think. `led`: who puts together what they say, where that is not to be whoever leads. `opened` is told which it is, as soon as it is there. Null: the meeting has begun; else why not, and the same tried again goes
   * on with the conversation that was made. While one is being begun there, asking again begins no other.
   */
  meet(project: string, question: string, who: readonly Vendor[], opened: (chat: string) => void, about?: MeetsAbout | null, mutual?: boolean, led?: Led): Promise<Why | null>;
  /** Says `text` in a conversation as the person's own words. What they have written there stays where it is. */
  choose(place: Place & { readonly chat: string }, text: string): Promise<void>;
  /** Has what is written there wait its turn, with what is to go with it: as `send` in all else. */
  putBy(place: Place, opened: (chat: string) => void): Promise<void>;
  /** Takes one of those that wait there back to where the person writes, with the `count` things that go with it. */
  takeBack(place: Place & { readonly chat: string }, id: string, count: number): Promise<unknown>;
  /** What the person has said there, the oldest first and each once, where it was said last; for a new conversation, what they have said in the project since the app was opened. */
  saidBefore(place: Place): readonly string[];
  /** Has what the person said there just now back where they wrote it, and stops what has begun on it; whether there was anything to have back. */
  unsay(place: Place): boolean;
  /** Whatever else is asked of those that wait there. */
  queue(what: Exclude<QueueAsk, { type: 'queue-add' | 'queue-take' }>): Promise<void>;
  /** Holds the words the person has for one of their messages there, for as long as they are not sent; null: they leave it as it was. */
  rewrite(chat: string, now: Rewriting | null): void;
  /** Says `text` in the place of `message`, the last the person said there; what went with that stays with it. */
  change(place: Place & { readonly chat: string }, message: string, text: string): Promise<void>;
  /** Says that message, the last one, once more as it is: to a new conversation of this vendor's own, for something else has the one there was open. */
  anew(place: Place & { readonly chat: string }, message: string, vendor: Vendor): Promise<void>;
  /** Those who still think in the discussion under way are waited for no longer; whether that was taken. */
  enough(): Promise<boolean>;
  /** Puts in a word while the others talk it over in the open conversation; whether anybody will still hear it. */
  putIn(text: string): Promise<boolean>;
  stop(): void;
  allow(ask: string, option: string): void;
  reply(ask: string, answers: Extract<ChatCommand, { type: 'answer-question' }>['answers']): void;
  /** Holds what is filled in on a card of the open conversation, for as long as it waits. */
  fill(ask: string, filled: Filled): void;
  setMode(place: Place, mode: Mode): void;
  /** Says who would lead a new conversation of this project. */
  leads(place: Place, vendor: Vendor): void;
  /** A conversation has begun in a terminal beside a new one: what was written there goes over to it. */
  begun(from: Place, chat: string): void;
  /** A project goes by another key from now on: what was written for a new conversation of it goes along. */
  moved(from: string, to: string): void;
  /** Says over the input there why something was not done; null: nothing any more. */
  note(place: Place, why: Note | null): void;
  /** Has `to` go on with a conversation from here: says `text` to it for the person. What they have written stays where it is. */
  handOn(place: Place & { readonly chat: string }, to: Vendor, text: string): Promise<void>;
  /** Null: done. */
  rename(chat: string, title: string): Promise<Why | null>;
  remove(chat: string): Promise<Why | null>;
  /** Where in the project's conversations, or with null in those of all projects, these words were said; null: that could not be looked for. `overtaken`: something else was looked for before that was over. */
  search(project: string | null, words: string): Promise<readonly Search[] | 'overtaken' | null>;
  /** Opens an address in the browser; whether it did. */
  link(url: string): Promise<boolean>;
};

/** How long a change the person has allowed beforehand is kept back, so that no card for it comes and goes in a blink: the app answers it by itself at once. */
export const KEPT_BACK = 300;
const LOOK_AGAIN = 40;

const plus = <T>(set: ReadonlySet<T>, one: T): ReadonlySet<T> => new Set(set).add(one);
const minus = <T>(set: ReadonlySet<T>, one: T): ReadonlySet<T> => new Set([...set].filter((other) => other !== one));
const without = <K, V>(map: ReadonlyMap<K, V>, key: K): ReadonlyMap<K, V> => new Map([...map].filter(([other]) => other !== key));

const chatOf = (news: ChatNews): string => (news.type === 'record' ? news.record.chat : news.event.chat);
const eventOf = (news: ChatNews): ChatEvent | null => (news.type === 'passing' ? news.event : news.record.type === 'event' ? news.record.event : null);

/**
 * How much is left to the models there, by the one who leads from the next message on. `auto` is not taken over by one
 * whose steps nobody checks from one that is checked: the person has not chosen it for that one. In the open
 * conversation it was left to the one who has led it so far, unless they chose it since.
 */
export function modeIn({ modes, leads, leftTo, open, log }: Pick<RoomState, 'modes' | 'leads' | 'leftTo' | 'open' | 'log'>, key: string): Mode {
  const mode = modes.get(key) ?? 'ask';
  const [was, now] = [leftTo.get(key) ?? (key === open ? (log.vendor ?? undefined) : undefined), leads.get(key)];
  return mode === 'auto' && was !== undefined && now !== undefined && losesCheck(was, now) ? 'ask' : mode;
}

export function createChatRoom(parts: RoomParts): ChatRoom {
  let state: RoomState = { open: null, log: NO_LOG, reading: false, unread: null, answered: new Set(), drafts: new Map(), attached: new Map(), sending: new Map(), modes: new Map(), nexts: new Map(), able: new Map(), notes: new Map(), stopped: new Map(), under: new Map(), rewriting: new Map(), filled: new Map(), leads: new Map(), leftTo: new Map(), ...parts.unsent?.left };
  const watchers = new Set<() => void>();
  let begun = false;
  let queue: { readonly news: AppNews; readonly at: number }[] = [];
  let due = false;
  /** What is told of the open conversation while it is being read: it goes after what is read. */
  let early: ChatNews[] | null = null;
  let reads = 0;
  /** The messages on their way, and whether the record has them. */
  const sent = new Map<string, { recorded: boolean }>();
  /** How often it was said for each conversation how much is left to the models: what is read back from before that is out of date. */
  const said = new Map<string, number>();
  /** The messages that call a meeting; a conversation read anew knows of them too. */
  const called = new Set<string>();
  const blank: ChatLog = { ...NO_LOG, called };
  /** The conversations made for a meeting that has not begun, in which nothing was said, and the meetings that are being begun, by the project. */
  const made = new Map<string, string>();
  const beginning = new Map<string, Promise<Why | null>>();
  let lastSaid: LastSaid | null = null;
  /** What was said from the input since the app was opened, the last of it. */
  let spoken: { readonly project: string; readonly of: { readonly chat: string | null }; readonly text: string }[] = [];
  const speaks = (project: string, of: LastSaid): void => {
    if (of.typed.trim() !== '') spoken = [...spoken, { project, of, text: of.typed.trim() }].slice(-SPOKEN_MOST);
  };
  /** The messages the person has had back before they had begun: what begins on them is stopped. */
  const unsaid = new Set<string>();
  /** By the conversation, the message whose words are back at the input: what is sent from there next takes its place. `keeps`: what went with it is not at the input, and goes with that too. */
  const hadBack = new Map<string, { readonly message: string; readonly keeps: boolean }>();
  const saying = (chat: string): void => void said.set(chat, (said.get(chat) ?? 0) + 1);
  /** What was said there of how much is left to the models is taken up by now, or never will be: whoever begins from here on goes by what is so now. `one`: only this change. */
  const takenUp = (chat: string, one?: LeftUntil): Pick<RoomState, 'under'> => ({
    under: new Map([...state.under].map(([key, all]) => [key, key !== chat ? all : all.map((was) => (was.until === null && (one === undefined || was === one) ? { ...was, until: parts.now() } : was))])),
  });

  const modeOf = (key: string): Mode => modeIn(state, key);
  /** Whom `auto` is chosen for there: the app knows only who has led so far. */
  const forWhom = (key: string, mode: Mode): { readonly for?: Vendor } => {
    const lead = state.leftTo.get(key) ?? state.leads.get(key);
    return mode !== 'auto' || lead === undefined ? {} : { for: lead };
  };
  const withMode = (key: string, mode: Mode): ReadonlyMap<string, Mode> => (mode === 'ask' ? without(state.modes, key) : new Map(state.modes).set(key, mode));

  const set = (part: Partial<RoomState>): void => {
    state = { ...state, ...part };
    if (part.drafts !== undefined || part.modes !== undefined) parts.unsent?.keep({ drafts: state.drafts, modes: state.modes, leftTo: state.leftTo });
    for (const told of watchers) told();
  };
  // The one written in last is the last: of too many, those before it are let go of.
  const setDraft = (key: string, text: string): void => set({ drafts: text === '' ? without(state.drafts, key) : new Map(without(state.drafts, key)).set(key, text) });

  const setAttached = (key: string, all: readonly Attachment[]): void => set({ attached: all.length === 0 ? without(state.attached, key) : new Map(state.attached).set(key, all) });

  /** What did not get away goes back into the input, before what was written there and put to it meanwhile: all of it, also where that is more than can go with one. */
  function putBack(key: string, typed: string, went: readonly Attachment[]): void {
    const now = state.drafts.get(key) ?? '';
    setDraft(key, now.trim() === '' ? typed : typed.trim() === '' ? now : `${typed.trimEnd()}\n${now}`);
    if (went.length > 0) setAttached(key, [...went, ...(state.attached.get(key) ?? [])]);
  }
  /** Whether more stands at the input than can go with one message: the person says which of them. */
  function isTooMuch(key: string, went: readonly Attachment[]): boolean {
    if (went.length <= ATTACHED_MOST) return false;
    note(key, 'too-many-now');
    return true;
  }

  /** Whether the app may be about to allow by itself what was just asked for: a change in the project where the mode leaves that to the models, or a look at a file outside, which the person may have handed over. */
  function keptBack(): boolean {
    const mode = state.open === null ? 'ask' : modeOf(state.open);
    const isLeft = mode === 'edits' || mode === 'auto';
    const heard = queue.flatMap(({ news, at }) => (news.type === 'record' || news.type === 'passing' ? [{ news, at }] : [])).filter(({ news }) => chatOf(news) === state.open);
    const over = new Set(heard.flatMap(({ news }) => (news.type === 'record' && news.record.type === 'answer-permission' ? [news.record.request] : eventOf(news)?.type === 'permission-resolved' ? [(eventOf(news) as Extract<ChatEvent, { type: 'permission-resolved' }>).request] : [])));
    return heard.some(({ news, at }) => {
      const e = eventOf(news);
      if (e?.type !== 'permission' || over.has(e.request) || parts.now() - at >= KEPT_BACK) return false;
      return e.subject.file?.inProject === true ? isLeft && e.kind === 'edit' : e.subject.file?.inProject === false && (e.kind === 'read' || e.kind === 'search');
    });
  }

  /** What was filled in on a card that waits no more goes with it. */
  function dropFilled(): void {
    const filled = state.filled.get(state.open ?? '');
    if (filled === undefined) return;
    const open = new Set(openAsks(state.log).map(askOf));
    const left = new Map([...filled].filter(([ask]) => open.has(ask)));
    if (left.size < filled.size) set({ filled: left.size === 0 ? without(state.filled, state.open!) : new Map(state.filled).set(state.open!, left) });
  }

  /** Everything heard since the last time, at once. */
  function settle(): void {
    due = false;
    if (queue.length === 0) return;
    const heard = queue;
    queue = [];
    const mine: ChatNews[] = [];
    for (const { news } of heard) {
      if (news.type !== 'record' && news.type !== 'passing') continue;
      if (news.type === 'passing' && news.event.type === 'mode') {
        const { chat, mode, why } = news.event;
        saying(chat);
        set({ modes: withMode(chat, mode) });
        if (why === 'refused') note(chat, 'no-auto');
        // The next one took over by itself, and has no check of its own: from here on the person is asked again, and is told why.
        if (why === 'new-lead') note(chat, 'new-lead');
        continue;
      }
      if (news.type === 'passing' && news.event.type === 'next') {
        set({ nexts: new Map(state.nexts).set(news.event.chat, news.event.text) });
        continue;
      }
      if (news.type === 'passing' && news.event.type === 'commands') {
        const { chat, vendor, commands } = news.event;
        set({ able: new Map(state.able).set(chat, { vendor, commands }) });
        continue;
      }
      if (chatOf(news) === state.open) (early ?? mine).push(news);
      const begun = eventOf(news);
      if (begun?.type === 'turn-started' && state.nexts.has(begun.chat)) set({ nexts: without(state.nexts, begun.chat) });
      if (begun?.type === 'turn-started' && !begun.replay && unsaid.delete(begun.prompt)) halt(begun.chat, begun.turn!);
      const going = news.type === 'record' && news.record.type === 'prompt' ? sent.get(news.record.message) : undefined;
      if (going !== undefined) going.recorded = true;
    }
    if (mine.length > 0 && state.unread === null) {
      set({ log: follow(state.log, mine) });
      dropFilled();
    }
    // The list says the turn is over and nothing here did: what ran it went down, and its end was written afterwards.
    const turn = underWay(state.log);
    if (turn === null || early !== null) return;
    const ended = heard.some(({ news }) => news.type === 'state' && news.state.chats?.some((row) => row.chat === state.open && row.turns >= turn.number && row.ended !== null) === true);
    if (ended) void read(state.open!, true);
  }
  function onFrame(): void {
    if (keptBack()) parts.later(LOOK_AGAIN, onFrame);
    else settle();
  }

  function begin(): void {
    if (begun) return;
    begun = true;
    parts.hear((news) => {
      if (news.type === 'terminal-taken' && news.chat !== null && news.failed !== (state.notes.get(news.chat) === 'said-late')) note(news.chat, news.failed ? 'said-late' : null);
      if (news.type !== 'record' && news.type !== 'passing' && !(news.type === 'state' && news.state.chats !== undefined)) return;
      queue.push({ news, at: parts.now() });
      if (due) return;
      due = true;
      parts.frame(onFrame);
    });
  }

  /** `quiet`: what is shown stays until the new reading is there. */
  async function read(chat: string, quiet: boolean): Promise<void> {
    const mine = ++reads;
    const saidBefore = said.get(chat);
    early = [];
    if (!quiet) set({ open: chat, log: blank, reading: true, unread: null });
    const reply = await parts.ask({ type: 'chat-read', chat });
    if (mine !== reads) return;
    settle();
    const heard = early;
    early = null;
    if (!reply.ok) return quiet ? undefined : set({ reading: false, unread: reply.why });
    const { records, cards, mode } = reply.value;
    // What waits is told whole beside the record, which leaves commands and addresses out.
    const news = [...records.map((record): ChatNews => ({ type: 'record', record })), ...cards.map((event): ChatNews => ({ type: 'passing', event })), ...heard];
    // A message on its way takes along how much is left to the models: what is read before it is there does not know of that yet.
    const isKnown = said.get(chat) === saidBefore && !state.sending.has(chat);
    set({ reading: false, log: follow({ ...blank, refusals: state.log.refusals }, news), ...(isKnown && { modes: withMode(chat, mode) }) });
    // It began while this was read, and was had back before it was there to be stopped.
    const [turn, prompt] = [underWay(state.log), state.log.turns.at(-1)?.prompt];
    if (turn !== null && prompt != null && unsaid.delete(prompt.message)) halt(chat, turn.number);
    dropFilled();
  }

  const command = (what: Exclude<ChatCommand, { type: 'open' }>) => parts.ask({ type: 'chat-command', command: what });
  const note = (key: string, why: Note | null): void => set({ notes: why === null ? without(state.notes, key) : new Map(state.notes).set(key, why) });

  /** Sends an answer once. One that did not get there can be given again. */
  async function respond(ask: string, made: (card: ReturnType<typeof openAsks>[number]) => Parameters<typeof command>[0] | null): Promise<void> {
    const card = openAsks(state.log).find((one) => askOf(one) === ask);
    const what = card === undefined || state.answered.has(ask) ? null : made(card);
    if (what === null) return;
    set({ answered: plus(state.answered, ask) });
    const reply = await command(what);
    if (reply.ok) return;
    set({ answered: minus(state.answered, ask) });
    // One that was closed meanwhile says so itself.
    if (reply.why !== 'gone') note(what.chat, reply.why);
  }

  const rewrite = (chat: string, now: Rewriting | null): void => set({ rewriting: now === null ? without(state.rewriting, chat) : new Map(state.rewriting).set(chat, now) });

  type Send = Extract<ChatCommand, { type: 'send' }>;
  /** Sends a message that is on its way in `sending`, and says on it, or over the input, why it was not taken. Null: it was. */
  async function deliver(chat: string, going: Pick<Send, 'message' | 'text'>, more: Partial<Send>): Promise<Why | null> {
    const one = { recorded: false };
    sent.set(going.message, one);
    saying(chat);
    // It has with it what is so now, whether the app has heard of that already or not.
    set(takenUp(chat));
    const lead = state.leads.get(chat);
    const reply = await command({ type: 'send', chat, ...going, ...(lead !== undefined && { modeFor: lead }), ...more });
    settle();
    sent.delete(going.message);
    // In the conversation, taken or not, it holds its words itself.
    if (more.instead !== undefined && (reply.ok || one.recorded) && state.rewriting.get(chat)?.message === more.instead) rewrite(chat, null);
    // Whoever has it leads the conversation from here on: what was left to them was left to that one.
    set({ sending: without(state.sending, chat), ...(reply.ok && { leftTo: without(state.leftTo, chat) }) });
    if (reply.ok) return null;
    // On the message itself, when it is there to be seen; else over the input.
    if (state.open === chat) set({ log: refused(state.log, going.message, reply.why) });
    if (!one.recorded || state.open !== chat) note(chat, reply.why);
    return reply.why;
  }

  /** What was written there since, and how much is left to them, for the conversation there is now. */
  function goingOver(from: string, chat: string): Pick<RoomState, 'attached' | 'drafts' | 'modes'> {
    const [next, more] = [state.drafts.get(from), state.attached.get(from)];
    return {
      attached: more === undefined ? state.attached : new Map(without(state.attached, from)).set(chat, more),
      drafts: next === undefined ? state.drafts : new Map(without(state.drafts, from)).set(chat, next),
      modes: new Map([...without(state.modes, from), ...(modeOf(from) === 'ask' ? [] : [[chat, modeOf(from)] as const])]),
    };
  }

  /** Whether it was still there. */
  async function takeBack(place: Place & { readonly chat: string }, id: string, count: number): Promise<boolean> {
    queueNoted(place.chat);
    if (count > 0 && (state.attached.get(place.chat)?.length ?? 0) + count > ATTACHED_MOST) {
      note(place.chat, 'no-room-back');
      return true;
    }
    const reply = await parts.ask({ type: 'queue-take', chat: place.chat, id });
    // One that has just gone out is in the conversation by now.
    if (reply.ok) {
      putBack(place.chat, reply.value.text, reply.value.with);
      if (!reply.value.isKept) note(place.chat, 'queue-unkept');
    } else if (reply.why !== 'gone') note(place.chat, reply.why);
    return reply.ok || reply.why !== 'gone';
  }

  /** Stops this turn, as the person sees at once. */
  function halt(chat: string, turn: number): void {
    if (state.stopped.get(chat) === turn) return;
    set({ stopped: new Map(state.stopped).set(chat, turn) });
    void command({ type: 'stop', chat, turn }).then((reply) => {
      if (reply.ok) return;
      set({ stopped: without(state.stopped, chat) });
      note(chat, reply.why);
    });
  }

  /** Sends `typed` from there. `apart`: it is not what is written there, so that nothing of it goes back into the input; `lead`: to this one; `instead`: in the place of this one; `keeps`: with what went with that, unless something else does; `anew`: to a new conversation of this one's own. */
  async function say(place: Place, typed: string, opened: (chat: string) => void, { apart = false, lead, instead, keeps = apart, anew }: { readonly apart?: boolean; readonly lead?: Vendor; readonly instead?: NonNullable<TurnLog['prompt']> | undefined; readonly keeps?: boolean; readonly anew?: Vendor } = {}): Promise<void> {
    const from = placeKey(place);
    const left = state.modes.get(from);
    const went = apart ? [] : (state.attached.get(from) ?? []);
    if ((typed.trim() === '' && went.length === 0 && anew === undefined) || state.sending.has(from) || isTooMuch(from, went)) return;
    if (place.chat !== null && place.chat === state.open && (state.reading || underWay(state.log) !== null || onItsWay(state.log))) return;
    const going = { message: parts.newId(), text: typed.trim() };
    // One that was made for a meeting which did not begin is a conversation like any other from here on.
    for (const [project, chat] of made) if (chat === place.chat) made.delete(project);
    const said: LastSaid | null = apart && instead === undefined ? null : { is: 'message', from, chat: place.chat, message: going.message, typed, went, at: parts.now(), inPlace: apart };
    lastSaid = said;
    if (said !== null) speaks(place.project, said);
    const shown = { ...going, attached: went.length === 0 && keeps ? (instead?.attached ?? []) : went.map(asShown), ...(instead !== undefined && { instead: instead.message }) };
    set({ sending: new Map(state.sending).set(from, shown), ...(!apart && { drafts: without(state.drafts, from), attached: without(state.attached, from) }) });
    note(from, null);
    let { chat } = place;
    if (chat === null) {
      const reply = await parts.ask({ type: 'chat-create', project: place.project, vendor: null });
      if (!reply.ok) {
        set({ sending: without(state.sending, from) });
        if (!unsaid.delete(going.message)) putBack(from, typed, went);
        return note(from, reply.why);
      }
      chat = reply.value.chat;
      if (said !== null) said.chat = chat;
      if (unsaid.delete(going.message)) {
        // Had back before there was a conversation for it: nobody hears of it.
        set({ sending: without(state.sending, from) });
        const over = goesTo(from, chat);
        opened(chat);
        return over;
      }
      set({ sending: new Map(without(state.sending, from)).set(chat, shown), ...goingOver(from, chat) });
      saying(chat);
      opened(chat);
    }
    // As the input shows it now: the conversation took a moment to make, and the person can have said otherwise meanwhile.
    const mode = modeOf(chat);
    const why = await deliver(chat, going, { mode, ...((went.length > 0 || (!keeps && instead !== undefined)) && { attached: went.map(asSent) }), ...(lead !== undefined && { lead }), ...(instead !== undefined && { instead: instead.message }), ...(anew !== undefined && { anew }) });
    // Unless they have had this very one back meanwhile.
    if (why === null && hadBack.get(chat)?.message !== going.message) hadBack.delete(chat);
    if (why !== null) {
      if (!unsaid.delete(going.message) && !apart) putBack(chat, typed, went);
    } else if (place.chat !== null) {
      // It went by what the input said, which holds from here on, unless something else was said of it since.
      if (state.modes.get(chat) === left) set({ modes: withMode(chat, mode) });
    }
  }

  /** A conversation is there now for what was written for a new one. How much was left to the models there is so in it as well, once this has ended. */
  async function goesTo(key: string, chat: string): Promise<void> {
    const mode = modeOf(key);
    // Whoever it was chosen for there: of the conversation that begins with it nobody has said yet who leads next.
    const whom = forWhom(key, mode);
    const to = state.leftTo.get(key);
    set({ ...goingOver(key, chat), leftTo: to === undefined ? state.leftTo : new Map(without(state.leftTo, key)).set(chat, to) });
    if (mode === 'ask') return;
    saying(chat);
    const reply = await command({ type: 'set-mode', chat, mode, ...whom });
    if (reply.ok) return;
    set({ modes: withMode(chat, 'ask') });
    note(chat, reply.why);
  }

  /** What was said there of those that wait is over with the next that is asked of them. */
  const queueNoted = (key: string): void => {
    const said = state.notes.get(key);
    if (said?.startsWith('queue-') === true || said === 'no-room-back') note(key, null);
  };

  async function putBy(place: Place, opened: (chat: string) => void): Promise<void> {
    const from = placeKey(place);
    const [typed, went] = [state.drafts.get(from) ?? '', state.attached.get(from) ?? []];
    if ((typed.trim() === '' && went.length === 0) || isTooMuch(from, went)) return;
    // Out of the input at once: what is written from here on is the next one.
    set({ drafts: without(state.drafts, from), attached: without(state.attached, from) });
    note(from, null);
    let isPut!: () => void;
    const row = { is: 'row', id: parts.newId(), from, chat: place.chat, typed, went, at: parts.now(), put: new Promise<void>((done) => (isPut = done)), after: state.open === place.chat ? (state.log.turns.at(-1)?.prompt?.message ?? null) : null } satisfies LastSaid as LastSaid & { is: 'row' };
    lastSaid = row;
    speaks(place.project, row);
    try {
      await putRow(place, row, opened);
    } finally {
      isPut();
    }
  }
  async function putRow(place: Place, row: LastSaid & { readonly is: 'row' }, opened: (chat: string) => void): Promise<void> {
    const { from, typed, went } = row;
    let { chat } = place;
    if (chat === null) {
      const reply = await parts.ask({ type: 'chat-create', project: place.project, vendor: null });
      if (!reply.ok) {
        putBack(from, typed, went);
        return note(from, reply.why);
      }
      row.chat = chat = reply.value.chat;
      const left = goesTo(from, chat);
      opened(chat);
      // It goes out by itself: how much is left to them there comes first.
      await left;
    }
    const reply = await parts.ask({ type: 'queue-add', chat, id: row.id, text: typed.trim(), with: [...went], when: { is: 'next' } });
    const why: Note | null = !reply.ok ? reply.why : reply.value === null ? null : `queue-${reply.value}`;
    if (why === null) return;
    putBack(chat, typed, went);
    note(chat, why);
  }

  const rename = async (chat: string, title: string): Promise<Why | null> => {
    const line = [...plainLine(title).trim()].slice(0, 60).join('');
    if (line === '') return null;
    const reply = await parts.ask({ type: 'chat-rename', chat, title: line });
    return reply.ok ? null : reply.why;
  };

  function leads(place: Place, vendor: Vendor): void {
    const key = placeKey(place);
    if (state.leads.get(key) !== vendor) set({ leads: new Map(state.leads).set(key, vendor) });
  }

  async function beginMeeting(project: string, question: string, who: readonly Vendor[], opened: (chat: string) => void, about: MeetsAbout | null, mutual: boolean, led: Led | undefined): Promise<Why | null> {
    const going = { message: parts.newId(), text: question.trim() };
    // Where it is called: the person may be somewhere else by the time there is a conversation for it.
    const { open: here, log } = state;
    let leader = led?.lead;
    let chat = made.get(project);
    if (chat === undefined) {
      const reply = await parts.ask({ type: 'chat-create', project, vendor: led?.host ?? null });
      if (!reply.ok) return reply.why;
      chat = reply.value.chat;
      made.set(project, chat);
      leader ??= reply.value.vendor;
    }
    // A meeting is begun from anywhere: who leads it is known only now, and may be another one where it is tried again.
    if (leader !== undefined) for (const one of [null, here, chat]) leads({ chat: one, project }, leader);
    const unnamed = await rename(chat, meetingTitle(about === null ? question : question.split('\n')[0]!));
    if (unnamed !== null) {
      // The one that was made is gone: the next try makes another.
      if (unnamed === 'gone') made.delete(project);
      return unnamed;
    }
    // How much is left to them where it was begun, in the open conversation or a new one, is so in the meeting's as well. Tried again, it is as it was left there.
    const from = placeKey({ chat: null, project });
    const left = here !== null ? modeIn({ ...state, open: here, log }, here) : modeOf(state.modes.has(from) ? from : chat);
    // Not read yet, who has led it so far is not known: somebody with a check, for all one can tell.
    const lead = state.leads.get(from);
    const mode = left === 'auto' && here !== null && log.vendor === null && lead !== undefined && losesCheck('claude', lead) ? 'ask' : left;
    called.add(going.message);
    set({ sending: new Map(state.sending).set(chat, { ...going, attached: [], meeting: true }), modes: here !== null ? withMode(chat, mode) : without(withMode(chat, mode), from), ...(leader !== undefined && { leftTo: new Map(state.leftTo).set(chat, leader) }) });
    note(chat, null);
    opened(chat);
    const why = await deliver(chat, going, { mode, ...(led !== undefined && { modeFor: led.lead, lead: led.host }), meeting: [...who], ...(mutual && { mutual: true as const }), ...(about !== null && { about }) });
    if (why === null || why === 'gone') made.delete(project);
    return why;
  }

  return {
    state: () => state,
    watch(told) {
      begin();
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    open(chat) {
      begin();
      if (chat === state.open) return;
      settle();
      if (chat !== null) return void read(chat, false);
      reads += 1;
      early = null;
      set({ open: null, log: NO_LOG, reading: false, unread: null });
    },
    again() {
      if (state.open !== null) void read(state.open, false);
    },
    write(place, text) {
      // With all of it gone, what they write next is not what they had back with other words.
      if (text.trim() === '' && place.chat !== null) hadBack.delete(place.chat);
      setDraft(placeKey(place), text);
    },
    attach(place, more) {
      const key = placeKey(place);
      const all = [...(state.attached.get(key) ?? []), ...more];
      // What is there already stays, also where that is too much by itself.
      setAttached(key, all.slice(0, Math.max(ATTACHED_MOST, all.length - more.length)));
      if (all.length > ATTACHED_MOST) note(key, 'too-many');
    },
    detach(place, id) {
      const key = placeKey(place);
      setAttached(key, (state.attached.get(key) ?? []).filter((one) => one.id !== id));
      if (state.notes.get(key)?.startsWith('too-many') === true) note(key, null);
    },
    async picture(chat, id) {
      const reply = await parts.ask({ type: 'chat-picture', chat, id });
      return reply.ok ? reply.value : null;
    },
    async film(chat, place) {
      const reply = await parts.ask({ type: 'chat-film', chat, place });
      return reply.ok ? reply.value : null;
    },

    send(place, opened) {
      const last = state.open === null || state.open !== place.chat ? undefined : state.log.turns.at(-1);
      const back = place.chat === null ? undefined : hadBack.get(place.chat);
      const isBack = back !== undefined && last?.prompt?.message === back.message && canBeChanged(last);
      return say(place, state.drafts.get(placeKey(place)) ?? '', opened, isBack ? { instead: last.prompt!, keeps: back.keeps } : {});
    },
    handOn: (place, to, text) => say(place, text, () => undefined, { apart: true, lead: to }),
    choose: (place, text) => say(place, text, () => undefined, { apart: true }),
    putBy,
    saidBefore(place) {
      const here = state.open === null || state.open !== place.chat ? [] : state.log.turns.flatMap(({ prompt, events }) => [...(prompt === null || ranOutIn(prompt.text) !== null ? [] : [prompt.text]), ...events.flatMap((e) => (e.type === 'put-in' && e.state === 'waiting' ? [e.text] : []))]);
      const known = new Set(here.map((text) => text.trim()));
      // What is not in the conversation yet, or waits to go out.
      const since = spoken.filter((one) => (place.chat === null ? one.project === place.project : one.of.chat === place.chat && !known.has(one.text)));
      const all = [...here, ...since.map(({ text }) => text)].map((text) => text.trim()).filter((text) => text !== '');
      return all.filter((text, at) => all.lastIndexOf(text) === at).slice(-SPOKEN_MOST);
    },
    unsay(place) {
      settle();
      const it = lastSaid;
      if (it === null || (it.chat === null ? it.from !== placeKey(place) : it.chat !== place.chat)) return false;
      const isFresh = parts.now() - it.at <= HAD_BACK;
      if (it.is === 'row') {
        if (!isFresh) return false;
        lastSaid = null;
        void it.put.then(async () => {
          const { chat } = it;
          if (chat === null || (await takeBack({ chat, project: place.project }, it.id, it.went.length))) return;
          // Its turn came just then: it is a message like any other by now.
          settle();
          const [turn, prompt] = [underWay(state.log), state.log.turns.at(-1)?.prompt];
          if (state.open !== chat || prompt == null || prompt.message === it.after || prompt.text !== it.typed.trim() || (turn === null ? !onItsWay(state.log) : turn.stopping)) return;
          putBack(chat, it.typed, it.went);
          hadBack.set(chat, { message: prompt.message, keeps: false });
          if (turn === null) unsaid.add(prompt.message);
          else halt(chat, turn.number);
        });
        return true;
      }
      const key = it.chat ?? it.from;
      const [turn, last] = [underWay(state.log), state.log.turns.at(-1)];
      const isLast = last?.prompt?.message === it.message;
      const isOn = isLast && turn !== null;
      // It is over, or was not taken.
      const isOnItsWay = state.sending.get(key)?.message === it.message || (isLast && onItsWay(state.log));
      if (!isOn && !isOnItsWay) return false;
      if (isOn && !isFresh && (last.pieces.length > 0 || last.events.some(({ type }) => ANSWERS.has(type)))) return false;
      lastSaid = null;
      putBack(key, it.typed, it.went);
      if (it.chat !== null) hadBack.set(it.chat, { message: it.message, keeps: it.inPlace });
      if (!isOn) unsaid.add(it.message);
      else if (!turn.stopping) halt(it.chat!, turn.number);
      return true;
    },
    takeBack,
    async queue(what) {
      queueNoted(what.chat);
      const reply = await parts.ask(what);
      if (reply.ok && reply.value === 'unkept') note(what.chat, 'queue-unkept');
      if (!reply.ok && reply.why !== 'gone') note(what.chat, reply.why);
    },
    rewrite,
    async change(place, message, text) {
      const instead = state.log.turns.at(-1)?.prompt;
      if (state.open === place.chat && instead?.message === message) await say(place, text, () => undefined, { apart: true, instead });
    },
    async anew(place, message, vendor) {
      const last = state.log.turns.at(-1);
      if (state.open === place.chat && last?.prompt?.message === message && canBeChanged(last)) await say(place, last.prompt.text, () => undefined, { apart: true, instead: last.prompt, anew: vendor });
    },
    meet(project, question, who, opened, about = null, mutual = false, led) {
      const now = beginning.get(project) ?? beginMeeting(project, question, who, opened, about, mutual, led).finally(() => beginning.delete(project));
      beginning.set(project, now);
      return now;
    },
    async enough() {
      const [chat, turn] = [state.open, underWay(state.log)];
      if (chat === null || turn === null || turn.stopping) return false;
      const reply = await command({ type: 'enough', chat, turn: turn.number });
      if (!reply.ok) note(chat, reply.why);
      return reply.ok;
    },
    // Where it came too late the talk is over, as is to be seen: the words stay with the person.
    async putIn(text) {
      const [chat, turn] = [state.open, underWay(state.log)];
      if (chat === null || turn === null || turn.stopping) return false;
      return (await command({ type: 'put-in', chat, turn: turn.number, to: 'talk', text: plainBlock(text).trim() })).ok;
    },

    stop() {
      const [chat, turn] = [state.open, underWay(state.log)];
      if (chat !== null && turn !== null && !turn.stopping) halt(chat, turn.number);
    },

    allow: (ask, option) => void respond(ask, (card) => (card.type === 'permission' ? { type: 'answer-permission', chat: card.chat, connection: card.connection, turn: card.turn!, request: card.request, option } : null)),
    reply: (ask, answers) => void respond(ask, (card) => (card.type === 'question' ? { type: 'answer-question', chat: card.chat, connection: card.connection, turn: card.turn!, request: card.request, answers } : null)),
    fill(ask, filled) {
      const { open } = state;
      if (open !== null) set({ filled: new Map(state.filled).set(open, new Map(state.filled.get(open)).set(ask, filled)) });
    },

    setMode(place, mode) {
      const key = placeKey(place);
      const was = state.modes.get(key) ?? 'ask';
      const lead = state.leads.get(key);
      const leftBefore = state.leftTo;
      const leftTo = lead === undefined ? without(leftBefore, key) : new Map(leftBefore).set(key, lead);
      if (place.chat === null) return set({ leftTo, modes: withMode(key, mode) });
      // It is so already, only not chosen for the one who leads next: that goes with the next message.
      if (was === mode) return set({ leftTo });
      const before: LeftUntil = { mode: was, until: null };
      set({ leftTo, modes: withMode(key, mode), under: new Map(state.under).set(key, [...(state.under.get(key) ?? []), before]), ...((state.notes.get(key) === 'no-auto' || state.notes.get(key) === 'new-lead') && { notes: without(state.notes, key) }) });
      saying(place.chat);
      void command({ type: 'set-mode', chat: place.chat, mode, ...forWhom(key, mode) }).then((reply) => {
        set({ ...takenUp(key, before), ...(!reply.ok && { modes: withMode(key, was), leftTo: leftBefore }) });
        if (!reply.ok) note(key, reply.why);
      });
    },

    leads,

    moved(from, to) {
      const [was, now] = [placeKey({ chat: null, project: from }), placeKey({ chat: null, project: to })];
      const lead = state.leads.get(was);
      set({
        ...goingOver(was, now),
        leads: lead === undefined ? state.leads : new Map(without(state.leads, was)).set(now, lead),
        // What was left to the models was left to them in the folder there was: in this one the person is asked first.
        modes: without(without(state.modes, was), now),
        leftTo: without(without(state.leftTo, was), now),
      });
    },

    begun: (from, chat) => void goesTo(placeKey(from), chat),

    rename,
    async remove(chat) {
      const reply = await parts.ask({ type: 'chat-remove', chat });
      if (!reply.ok) return reply.why;
      // What was begun there goes with it.
      set({ drafts: without(state.drafts, chat), attached: without(state.attached, chat), modes: without(state.modes, chat), rewriting: without(state.rewriting, chat), filled: without(state.filled, chat), under: without(state.under, chat) });
      return null;
    },

    async search(project, words) {
      const reply = await parts.ask({ type: 'chat-search', project, words });
      return reply.ok ? (reply.value ?? 'overtaken') : null;
    },

    note: (place, why) => note(placeKey(place), why),
    link: async (url) => (await parts.ask({ type: 'link-open', url })).ok,
  };
}
