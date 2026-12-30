import type { Vendor } from '../contracts/activity.ts';
import { NEVER_KEPT, plainLine, type ChatCommand, type ChatEvent, type ChatEventOf, type ChatRecord, type ChatSummary, type TurnEnd } from '../contracts/chat.ts';
import { tr } from '../words/tr.ts';

type FilePlace = { readonly path: string; readonly inProject: boolean };
/** A file outside the project goes by its bare name: where on the disk it is, is for the card on screen alone. */
export const bare = <F extends FilePlace>(file: F): F => (file.inProject ? file : { ...file, path: file.path.split(/[\\/]/).findLast((part) => part !== '' && !/^[A-Za-z]:$/.test(part)) ?? '…' });
function withBareFiles(e: ChatEvent): ChatEvent {
  switch (e.type) {
    case 'tool':
    case 'permission':
      return { ...e, subject: { ...e.subject, file: e.subject.file === null ? null : bare(e.subject.file), also: e.subject.also.map(bare) } };
    case 'files-changed':
      return { ...e, files: e.files.map(bare) };
    case 'clash':
      return { ...e, files: e.files.map(bare) };
    case 'message-completed':
      return { ...e, outputs: e.outputs.map(bare) };
    default:
      return e;
  }
}

/**
 * What of an event goes into a conversation's record, or null for what is not kept at all: what the vendor only sent
 * again, and what is for the screen of the moment (`NEVER_KEPT`). A command, an address or what a tool is given is for the card on screen,
 * what a helper is to do for the room; they are left out of the record, and so is the folder of a file outside the project. The record takes nothing that has not been through here (`KeptEvent`).
 */
export function kept(e: ChatEvent): ChatEvent | null {
  if (e.replay || NEVER_KEPT.has(e.type)) return null;
  const cut = withBareFiles(e);
  if (cut.type !== 'tool' && cut.type !== 'permission') return cut;
  const { uses: _, ...subject } = cut.subject;
  const bared = { ...subject, command: null, url: null };
  if (cut.type !== 'tool') return { ...cut, subject: bared };
  const { sends: __, ...tool } = cut;
  return { ...tool, subject: bared };
}

/** What of a conversation the page is given: neither where the project's folder is nor the vendor's own id of the conversation leave the main process. */
export const eventForPage = (e: ChatEvent): ChatEvent => (e.type === 'session' ? { ...e, vendorSession: null } : e.type === 'permission' ? e : withBareFiles(e));
export const recordForPage = (record: ChatRecord): ChatRecord => (record.type === 'created' ? { ...record, folder: '.' } : record.type === 'event' ? { ...record, event: withBareFiles(eventForPage(record.event)) } : record);

type Card = ChatEventOf<'permission'> | ChatEventOf<'question'>;

/**
 * Whether the person cannot be shown what they would allow, or not all of it: then it can only be refused. A command
 * has to be there to be seen; the folder it runs in does not say what it does.
 */
export const isUnseen = ({ kind, subject: { partly, command, url, uses, file, plan, begins } }: Pick<ChatEventOf<'permission'>, 'kind' | 'subject'>): boolean =>
  partly || (command === null && url === null && uses === undefined && plan === undefined && begins === undefined && (kind === 'shell' || file === null));

type AnswerCommand = Extract<ChatCommand, { type: 'answer-permission' | 'answer-question' }>;
type Answer = Extract<ChatRecord, { type: 'answer-permission' | 'answer-question' }>;
/** A card is its connection, its turn and its request together: a vendor's program numbers its requests afresh each time it starts. */
const cardKey = (of: { connection: string; turn: number | null; request: string }): string => JSON.stringify([of.connection, of.turn, of.request]);

/** What a record leaves open: cards nobody closed, answers nobody confirmed, teammates still at it, turns with no end, connections not closed, messages that started no turn. */
type Standing = {
  cards: Map<string, Card>;
  answers: Map<string, Answer>;
  /** The teammates called on that have not come to an end, by the call. */
  mates: Map<string, ChatEventOf<'teammate'>>;
  turns: Map<number, ChatEventOf<'turn-started'>>;
  /** The turns the person has stopped that have not ended yet. */
  stopping: Set<number>;
  /** Each connection's last word on itself, and the place of its last event. */
  connections: Map<string, { open: boolean; seq: number }>;
  prompts: Set<string>;
};

function standingOf(records: readonly ChatRecord[]): Standing {
  const standing: Standing = { cards: new Map(), answers: new Map(), mates: new Map(), turns: new Map(), stopping: new Set(), connections: new Map(), prompts: new Set() };
  for (const record of records) {
    if (record.type === 'prompt') standing.prompts.add(record.message);
    else if (record.type === 'prompt-state') standing.prompts.delete(record.message);
    else if (record.type === 'answer-permission' || record.type === 'answer-question') standing.answers.set(cardKey(record), record);
    else if (record.type === 'event') {
      const e = record.event;
      const known = standing.connections.get(e.connection);
      const open = e.type === 'connection' ? e.state === 'starting' || e.state === 'ready' : (known?.open ?? false);
      standing.connections.set(e.connection, { open, seq: Math.max(known?.seq ?? 0, e.seq) });
      if (e.type === 'turn-started') {
        standing.turns.set(e.turn!, e);
        standing.prompts.delete(e.prompt);
      } else if (e.type === 'turn-stopping') standing.stopping.add(e.turn!);
      else if (e.type === 'turn-ended') {
        // Only its own turn: the end of an earlier one, arriving late, leaves the turn under way as it is.
        standing.turns.delete(e.turn!);
        standing.stopping.delete(e.turn!);
      } else if (e.type === 'permission' || e.type === 'question') standing.cards.set(cardKey(e), e);
      else if (e.type === 'permission-resolved' || e.type === 'question-resolved') {
        // Over, and so is whatever was answered to it: the same request number on a later connection is another card.
        standing.cards.delete(cardKey(e));
        standing.answers.delete(cardKey(e));
      } else if (e.type === 'teammate') {
        if (e.state === 'waiting' || e.state === 'working') standing.mates.set(e.ask, e);
        else standing.mates.delete(e.ask);
      }
    }
  }
  return standing;
}

/**
 * The cards of a record that an answer can still be sent to: nobody closed them, no answer to them has been written
 * down yet (a card is answered once, whether or not the vendor has said it took the answer), the connection they came
 * on is still there, and their turn is under way and has not been stopped. A card that is none of these any more and
 * was never closed is still in the record for `recover` to close.
 */
export function openCards(records: readonly ChatRecord[]): Card[] {
  const { cards, answers, turns, stopping, connections } = standingOf(records);
  return [...cards.values()].filter((card) => !answers.has(cardKey(card)) && connections.get(card.connection)?.open === true && turns.get(card.turn!)?.connection === card.connection && !stopping.has(card.turn!));
}

/**
 * Whether the app may send this answer, given the conversation's record as it stands. `not-open`: no card it could be
 * for can take an answer (it names another connection, turn or request; or the card was answered already, was
 * closed, or its turn or connection is over). `no-such-option`: the card never offered what the answer picks, or the
 * answer picks more than was asked for.
 * `unknown-option`: the vendor offered something the app does not understand, and the app does not agree to what it
 * does not understand. `not-once`: the option is for more than this one request, which this version does not send.
 */
export function answerTo(records: readonly ChatRecord[], answer: AnswerCommand): 'ok' | 'not-open' | 'no-such-option' | 'unknown-option' | 'not-once' {
  const card = openCards(records).find((open) => open.chat === answer.chat && cardKey(open) === cardKey(answer));
  if (card === undefined || (card.type === 'permission') !== (answer.type === 'answer-permission')) return 'not-open';
  if (card.type === 'question' && answer.type === 'answer-question') {
    const offered = (item: string, picked: readonly string[]): boolean => {
      const asked = card.items.find((one) => one.id === item);
      return asked !== undefined && (asked.many || picked.length <= 1) && picked.every((id) => asked.options.some((option) => option.id === id));
    };
    // Each thing asked is answered once: answered twice, one that takes a single pick would have two.
    const once = new Set(answer.answers.map((given) => given.item)).size === answer.answers.length;
    return once && answer.answers.every((given) => offered(given.item, given.picked)) ? 'ok' : 'no-such-option';
  }
  const option = card.type === 'permission' && answer.type === 'answer-permission' ? card.options.find((offered) => offered.id === answer.option) : undefined;
  if (option === undefined) return 'no-such-option';
  if (option.kind === 'other') return 'unknown-option';
  return option.kind === 'allow-once' || option.kind === 'reject-once' ? 'ok' : 'not-once';
}

/**
 * What to add to a record read back from disk so that nothing in it is left hanging: the app was closed, or went
 * down, while this was open, and the vendor's program went with it. Nothing is assumed to have worked:
 * a card nobody answered was never answered (`expired`); one whose answer was written down but never confirmed may or
 * may not have been taken (`unconfirmed`); a teammate still waiting or at work was `stopped`; a turn with no end was `interrupted`; a message that started no turn may or
 * may not have gone out (`unsure`). Each is closed on the connection it was open on. Adding these to the record and
 * asking again gives nothing more.
 */
export function recover(records: readonly ChatRecord[], at: string): ChatRecord[] {
  const { cards, answers, mates, turns, connections, prompts } = standingOf(records);
  const added: ChatRecord[] = [];
  // Every line of a record names the one conversation it is of.
  const chat = records[0]?.chat;
  if (chat === undefined) return added;
  const closing = (connection: string, event: object): void => {
    const on = connections.get(connection)!;
    on.seq += 1;
    added.push({ v: 1, at, chat, type: 'event', event: { v: 1, chat, connection, seq: on.seq, at, replay: false, ...event } as ChatEvent });
  };
  for (const card of cards.values()) {
    const answer = answers.get(cardKey(card));
    const end = answer === undefined ? 'expired' : 'unconfirmed';
    if (card.type === 'permission') closing(card.connection, { type: 'permission-resolved', turn: card.turn, request: card.request, end, option: answer?.type === 'answer-permission' ? answer.option : null });
    else closing(card.connection, { type: 'question-resolved', turn: card.turn, request: card.request, end });
  }
  for (const { connection, turn, type, ask, seat, seatName, vendor, model, effort, passedOver, task, answer } of mates.values()) {
    closing(connection, { type, turn, ask, seat, seatName, vendor, model, effort, state: 'stopped', passedOver, task, answer });
  }
  for (const turn of turns.values()) closing(turn.connection, { type: 'turn-ended', turn: turn.turn, reason: 'interrupted', trouble: null });
  for (const [connection, { open }] of connections) if (open) closing(connection, { type: 'connection', turn: null, state: 'closed', trouble: null });
  for (const message of prompts) added.push({ v: 1, at, chat, type: 'prompt-state', message, state: 'unsure' });
  return added;
}

/** A message of the person's: which one it takes the place of, if any, and whether it started no turn. */
type Changing = { readonly message: string; readonly instead?: string | undefined; readonly lost: boolean };
/**
 * The messages that others took the place of. One that started no turn has taken no place: what it was to take the place
 * of still stands, until that one is changed in its turn and goes out.
 */
export function changedIn(messages: readonly Changing[]): ReadonlySet<string> {
  const before = new Map(messages.map(({ message, instead }) => [message, instead]));
  const changed = new Set<string>();
  for (const { instead, lost } of messages) {
    if (lost) continue;
    for (let one = instead; one !== undefined && !changed.has(one); one = before.get(one)) changed.add(one);
  }
  return changed;
}
/** The same of a conversation's record. */
export function changedOnRecord(records: readonly ChatRecord[]): ReadonlySet<string> {
  const lost = new Set(records.flatMap((record) => (record.type === 'prompt-state' ? [record.message] : [])));
  return changedIn(records.flatMap((record) => (record.type === 'prompt' ? [{ message: record.message, instead: record.instead, lost: lost.has(record.message) }] : [])));
}

const TITLE_LENGTH = 40;

/** The name a conversation gets from the person's first message: the start of its first line, or, with no words, of what went with it. */
function titleFrom({ text, attached }: Pick<Extract<ChatRecord, { type: 'prompt' }>, 'text' | 'attached'>): string | null {
  const [first] = attached ?? [];
  const words = text.trim() || (first === undefined ? '' : first.is === 'picture' ? tr`圖片` : first.path === '.' ? tr`整個專案` : first.path.split(/[\\/]/).at(-1)!);
  const line = plainLine(words.split('\n')[0]!).trim();
  // By whole characters: a cut through the middle of one would leave half a character at the end.
  return [...line].slice(0, TITLE_LENGTH).join('').trim() || null;
}

/**
 * What the list shows of the conversation these records are of, or null when they do not start with its creation.
 * `bytes` is how long the record they were read from is.
 */
export function summaryOf(records: readonly ChatRecord[], bytes: number): ChatSummary | null {
  const [first] = records;
  if (first?.type !== 'created') return null;
  let { vendor } = first;
  /** What each of those who led it calls it: one who leads again goes on with its own. */
  const own = new Map<Vendor, string>();
  let named: string | null = null;
  let begun: string | null = null;
  let vendorSession: string | null = null;
  let model: string | null = null;
  let turns = 0;
  let ended: TurnEnd | null = null;
  const changed = changedOnRecord(records);
  for (const record of records) {
    if (record.type === 'renamed') named = record.title;
    else if (record.type === 'prompt') {
      begun ??= changed.has(record.message) ? null : titleFrom(record);
      if (record.anew !== undefined) {
        own.delete(record.anew);
        if (record.anew === vendor) vendorSession = null;
      }
    }
    else if (record.type === 'led') {
      vendor = record.vendor;
      vendorSession = own.get(vendor) ?? null;
      model = null;
    } else if (record.type !== 'event') continue;
    else if (record.event.type === 'session') {
      vendorSession = record.event.vendorSession ?? vendorSession;
      if (vendorSession !== null) own.set(vendor, vendorSession);
      model = record.event.model ?? model;
    } else if (record.event.type === 'turn-started' && record.event.turn! > turns) {
      turns = record.event.turn!;
      ended = null;
    } else if (record.event.type === 'turn-ended' && record.event.turn === turns) {
      ended = record.event.reason;
      // What is no longer there is not to be taken up again.
      if (record.event.trouble === 'session-missing') {
        vendorSession = null;
        own.delete(vendor);
      }
    }
  }
  const { chat, project, folder, at: createdAt } = first;
  return { v: 1, chat, vendor, project, folder, title: named ?? begun, createdAt, lastAt: records.at(-1)!.at, vendorSession, model, turns, ended, records: records.length, bytes };
}
