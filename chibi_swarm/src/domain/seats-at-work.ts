import type { Vendor } from '../contracts/activity.ts';
import { SEAT_DOINGS, type SeatDoing, type SeatsAtWork } from '../contracts/app-api.ts';
import type { Board } from '../contracts/board.ts';
import type { ChatEvent, ChatEventOf } from '../contracts/chat.ts';
import { leadOf } from './board.ts';

/** Which seats of the board are at work just now, by what the app's own conversations say. */

/** The two parts the leading one does itself where the board names nobody for them. */
type Own = 'build' | 'test';
type Turn = {
  /** The teammates called on in it, by the call. */
  readonly mates: ReadonlyMap<string, Pick<ChatEventOf<'teammate'>, 'seat' | 'vendor' | 'state'>>;
  /** What waits for the person's answer, by the request: which teammate's it is, null for the leading one's own. */
  readonly cards: ReadonlyMap<string, string | null>;
  /** What the leading one was at last with its own hands, and what it has got done so. */
  readonly own: Own | null;
  readonly did: ReadonlySet<Own>;
};
/** The turns under way, by the conversation. */
export type Turns = ReadonlyMap<string, Turn>;

const FRESH: Turn = { mates: new Map(), cards: new Map(), own: null, did: new Set() };
const CHECKS = /(^|[\s;&|(/\\"'])(vitest|jest|pytest|playwright|mocha|tsc|eslint|ruff|mypy|phpunit|rspec|ctest)\b|\b(npm|pnpm|yarn|bun|npx|cargo|go|dotnet|mvn|gradle|gradlew|make|deno|node|flutter|swift|python)\b[^\n;&|]{0,200}?\b(tests?|check|lint|build|typecheck|verify|unittest)\b/i;
/** Whether a command tests, builds or checks something. */
export const isCheck = (command: string): boolean => CHECKS.test(command.slice(0, 2000));

const withOne = <T,>(map: ReadonlyMap<string, T>, key: string, value: T): Map<string, T> => new Map(map).set(key, value);
const without = <T,>(map: ReadonlyMap<string, T>, key: string): ReadonlyMap<string, T> => (map.has(key) ? new Map([...map].filter(([one]) => one !== key)) : map);

/** The turns after this event: the very same where it changes nothing of who is at what. */
export function turnsAfter(turns: Turns, event: ChatEvent): Turns {
  if (event.replay) return turns;
  const { chat } = event;
  // Over long ago, in a terminal, and only written down now: nobody is at work for it.
  if (event.type === 'turn-started') return event.inTerminal === true ? turns : withOne(turns, chat, FRESH);
  if (event.type === 'turn-ended' || (event.type === 'connection' && event.state !== 'starting' && event.state !== 'ready')) return without(turns, chat);
  const turn = turns.get(chat);
  if (turn === undefined) return turns;
  const change = (part: Partial<Turn>): Turns => withOne(turns, chat, { ...turn, ...part });
  switch (event.type) {
    case 'teammate': {
      const { ask, seat, vendor, state } = event;
      // Its hands are off its own work once it calls on someone new. That one is done is written down first, and heard after what the leading one does next.
      return change({ mates: withOne(turn.mates, ask, { seat, vendor, state }), own: turn.mates.has(ask) ? turn.own : null });
    }
    case 'tool': {
      if (event.by !== null || (event.status !== 'running' && event.status !== 'done')) return turns;
      const { kind, subject } = event;
      const own: Own | null = kind === 'edit' ? 'build' : kind === 'verify' || (kind === 'shell' && subject.command !== null && isCheck(subject.command)) ? 'test' : null;
      // It looks at something on the way: it is still at what it was at.
      if (own === null) return turns;
      if (event.status === 'done') return turn.did.has(own) ? turns : change({ did: new Set([...turn.did, own]) });
      return own === turn.own ? turns : change({ own });
    }
    case 'permission':
    case 'question':
      return change({ cards: withOne(turn.cards, event.request, event.by) });
    case 'permission-resolved':
    case 'question-resolved':
      return turn.cards.has(event.request) ? change({ cards: without(turn.cards, event.request) }) : turns;
    default:
      return turns;
  }
}

/** What each seat is at in these turns, all of one project, each with who leads it. Where several turns have the same seat, what matters most to the person counts. */
export function seatsAtWork(turns: readonly { readonly lead: Vendor; readonly turn: Turn }[], board: Board): SeatsAtWork {
  const all: Record<string, SeatsAtWork[string]> = {};
  const say = (seat: string, doing: SeatDoing, by: Vendor): void => {
    const known = all[seat];
    if (known === undefined || SEAT_DOINGS.indexOf(doing) < SEAT_DOINGS.indexOf(known.doing)) all[seat] = { doing, by };
  };
  const top = leadOf(board).id;
  /** The seat of a part the leading one does itself. */
  const seatOf = (part: Own) => board.seats.find((seat) => seat.kind === part && seat.on && seat.picks.length === 0);
  for (const { lead, turn } of turns) {
    const { mates, cards, own, did } = turn;
    const asked = new Set(cards.values());
    for (const [ask, { seat, vendor, state }] of mates) {
      if (state === 'stopped') continue;
      say(seat, asked.has(ask) && state === 'working' ? 'asking' : state, vendor);
    }
    const busy = [...mates.values()].some(({ state }) => state === 'working' || state === 'waiting');
    const itself = busy || own === null ? undefined : seatOf(own);
    for (const part of did) if (seatOf(part) !== undefined) say(seatOf(part)!.id, 'done', lead);
    if (itself !== undefined) say(itself.id, asked.has(null) ? 'asking' : 'working', lead);
    say(top, asked.has(null) ? 'asking' : busy || itself !== undefined ? 'leading' : 'working', lead);
  }
  return all;
}
