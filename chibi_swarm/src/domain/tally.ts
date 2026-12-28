import type { Board, Seat } from '../contracts/board.ts';
import type { ChatEventOf, ChatRecord, Trouble } from '../contracts/chat.ts';
import { isBlock } from './board.ts';
import { ours } from '../words/tr.ts';

/**
 * How often things happened in the conversations of this computer: how often a seat of the board was called on, had to
 * be taken over, was asked for first and was allowed. It is what the four are shown when they are to say how the work
 * could go better (「怎麼讓大家更有效率」). Counts and nothing else: no words, no names of files or projects, and not how
 * long a thing took, for the hard work always takes longer. Nor is what else the person was asked to allow counted: it
 * is not the models' to say how much of that there should be.
 */

type Why = ChatEventOf<'teammate'>['passedOver'][number]['why'];
/** One thing that happened, and when. Those of one conversation are read off its record by `happened`. */
export type Happened = { readonly at: number; readonly chat: string } & (
  | { readonly is: 'called'; readonly seat: string; readonly name: string; readonly end: 'done' | 'failed' | 'stopped'; /** Why each who was to do it before the last one did not. */ readonly over: readonly Why[]; /** The last one was passed over as well: there was nobody else. */ readonly nobody: boolean }
  | { readonly is: 'asked-first'; readonly seat: string; readonly name: string; readonly agreed: boolean }
  | { readonly is: 'talked'; readonly meeting: boolean }
  | { readonly is: 'turn'; readonly trouble: Trouble | null }
);

const BEGINS = '.begins';

/**
 * What of it happened in one conversation. A card counts once the person has answered it: one that was withdrawn, or
 * that the app answered by itself, says nothing of what they want. Those who spoke in a discussion were not called on
 * for their seat: the discussion is counted, once.
 */
export function happened(records: readonly ChatRecord[]): Happened[] {
  type Card = ChatEventOf<'permission'>;
  const cardOf = (one: { readonly connection: string; readonly turn: number | null; readonly request: string }): string => `${one.connection} ${one.turn} ${one.request}`;
  const cards = new Map<string, Card>();
  const byItself = new Set<string>();
  const mates = new Map<string, ChatEventOf<'teammate'>>();
  const talks = new Map<string, ChatEventOf<'discussion'>>();
  const found: Happened[] = [];
  const answered: { readonly at: number; readonly chat: string; readonly card: Card; readonly agreed: boolean }[] = [];
  for (const record of records) {
    if (record.type === 'answer-permission' && record.byItself === true) byItself.add(cardOf(record));
    if (record.type !== 'event' || record.event.replay) continue;
    const e = record.event;
    if (e.type === 'teammate') mates.set(e.ask, e);
    else if (e.type === 'discussion') talks.set(e.talk, e);
    else if (e.type === 'permission') cards.set(cardOf(e), e);
    else if (e.type === 'turn-ended') found.push({ at: Date.parse(e.at), chat: e.chat, is: 'turn', trouble: e.trouble });
    else if (e.type === 'permission-resolved' && e.end === 'answered') {
      const card = cards.get(cardOf(e));
      const kind = card?.options.find((option) => option.id === e.option)?.kind;
      if (card?.subject.begins === undefined || kind === undefined || kind === 'other' || byItself.has(cardOf(e))) continue;
      answered.push({ at: Date.parse(e.at), chat: e.chat, card, agreed: kind === 'allow-once' || kind === 'allow-always' });
    }
  }
  for (const { at, chat, card, agreed } of answered) {
    const mate = mates.get(card.request.slice(0, -BEGINS.length));
    if (mate !== undefined) found.push({ at, chat, is: 'asked-first', seat: mate.seat, name: mate.seatName, agreed });
  }
  const spoke = new Set([...talks.values()].flatMap(({ voices }) => voices.map(({ ask }) => ask)));
  for (const talk of talks.values()) if (talk.state === 'done') found.push({ at: Date.parse(talk.at), chat: talk.chat, is: 'talked', meeting: talk.meeting });
  for (const mate of mates.values()) {
    if (spoke.has(mate.ask) || mate.state === 'waiting' || mate.state === 'working') continue;
    found.push({ at: Date.parse(mate.at), chat: mate.chat, is: 'called', seat: mate.seat, name: mate.seatName, end: mate.state, over: mate.passedOver.map(({ why }) => why), nobody: mate.passedOver.some(({ vendor, model }) => vendor === mate.vendor && model === mate.model) });
  }
  return found;
}

export type SeatTally = {
  readonly seat: string;
  readonly name: string;
  readonly on: boolean;
  readonly called: number;
  /** In how many conversations it was. */
  readonly chats: number;
  readonly done: number;
  readonly failed: number;
  /** Of the calls: how often another than the first had to do it, and why the ones before did not, by the reason. */
  readonly takenOver: number;
  readonly why: Readonly<Partial<Record<Why, number>>>;
  /** Of the failed: how often nobody was left because the allowance was used up. */
  readonly stuck: number;
  /** How often the person was asked before it began, in how many conversations, and how often they agreed. */
  readonly asked: number;
  readonly askedIn: number;
  readonly agreed: number;
  /** How often one with this id was called on by another name: it was renamed, or it is another seat, of another of their boards. */
  readonly otherwise: number;
};
export type Tally = {
  /** How many conversations there were, and turns in them. */
  readonly chats: number;
  readonly turns: number;
  /** By the reason: how often the one who leads could not go on. */
  readonly troubles: Readonly<Partial<Record<Trouble, number>>>;
  readonly talks: number;
  readonly meetings: number;
  /** All the calls, also on what is not among `seats`: helpers, and seats that are on another board or on none any more. */
  readonly calls: number;
  /**
   * The seats of the board there is now that are called on, in its order. Of the others no name is given: they are the
   * person's own words, and the models are shown nothing of a board that is not in use.
   */
  readonly seats: readonly SeatTally[];
};

/** So few conversations or calls say little: whoever reads the counts is told so. */
export const FEW_CHATS = 5;
export const FEW_CALLS = 20;
export const isFew = ({ chats, calls }: Tally): boolean => chats < FEW_CHATS || calls < FEW_CALLS;

const counted = <K extends string>(all: readonly K[]): Partial<Record<K, number>> => {
  const by: Partial<Record<K, number>> = {};
  for (const one of all) by[one] = (by[one] ?? 0) + 1;
  return by;
};
/** Whether how often it was called on can be known: what the one who leads does itself, nobody is called on for. */
export const isCounted = (seat: Seat): boolean => seat.kind !== 'controller' && seat.kind !== 'voice' && seat.kind !== 'helper' && !isBlock(seat) && seat.picks.length > 0;

/**
 * The counts of all that happened since then, beside the board there is now. A seat is known by its id and its name
 * together: on two boards of the person's the same id can stand for quite different work.
 */
export function tallyOf(all: readonly Happened[], { seats }: Pick<Board, 'seats'>, since: number): Tally {
  const recent = all.filter(({ at }) => at >= since).toSorted((a, b) => a.at - b.at);
  const of = <I extends Happened['is']>(is: I): Extract<Happened, { is: I }>[] => recent.filter((one): one is Extract<Happened, { is: I }> => one.is === is);
  const [called, asked] = [of('called'), of('asked-first')];
  const chatsOf = (some: readonly Happened[]): number => new Set(some.map(({ chat }) => chat)).size;
  return {
    chats: chatsOf(recent),
    turns: of('turn').length,
    troubles: counted(of('turn').flatMap(({ trouble }) => trouble ?? [])),
    talks: of('talked').filter(({ meeting }) => !meeting).length,
    meetings: of('talked').filter(({ meeting }) => meeting).length,
    calls: called.length,
    seats: seats.filter(isCounted).map(({ id, name, on }) => {
      // What was put down has the app's own names in the language of then.
      const isNamed = (one: { readonly name: string }): boolean => ours(one.name) === ours(name);
      const isIt = (one: { readonly seat: string; readonly name: string }): boolean => one.seat === id && isNamed(one);
      const [mine, cardsOf] = [called.filter(isIt), asked.filter(isIt)];
      return {
        seat: id,
        name,
        on,
        called: mine.length,
        chats: chatsOf(mine),
        done: mine.filter(({ end }) => end === 'done').length,
        failed: mine.filter(({ end }) => end === 'failed').length,
        takenOver: mine.filter(({ end, over }) => end === 'done' && over.length > 0).length,
        why: counted(mine.flatMap(({ over }) => over)),
        stuck: mine.filter(({ end, over, nobody }) => end === 'failed' && nobody && over.includes('no-quota')).length,
        asked: cardsOf.length,
        askedIn: chatsOf(cardsOf),
        agreed: cardsOf.filter(({ agreed }) => agreed).length,
        otherwise: called.filter((one) => one.seat === id && !isNamed(one)).length,
      };
    }),
  };
}
