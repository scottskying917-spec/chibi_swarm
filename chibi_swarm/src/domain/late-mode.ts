import { accessOf, type Board } from '../contracts/board.ts';
import type { ChatEventOf, Mode } from '../contracts/chat.ts';
import { underWay, type ChatLog } from './chat-view.ts';

/**
 * Codex takes up how much is left to it as a turn begins, and keeps to that until the turn is over. Less left to it
 * meanwhile holds only from the next message on, and the person has to know that.
 *
 * What a GPT began under is told by when it began: that something has begun is heard of only a moment later, and the
 * person can have said otherwise in between. The events and the page go by the same clock, the computer's.
 */

/** So much was left to the models in a conversation, and until when: that is when the app had taken up what the person said then. Null: it has not yet, for all that is known. */
export type LeftUntil = { readonly mode: Mode; readonly until: number | null };

/** Each GPT at work in the turn under way, by the seat it is in, null where it leads; and since when. */
function atWork(log: ChatLog): readonly { readonly seat: string | null; readonly since: number }[] {
  const last = log.turns.at(-1);
  // At a meeting nothing is changed whatever the mode is.
  if (underWay(log) === null || last === undefined || last.prompt?.meeting === true) return [];
  const mates = new Map<string, ChatEventOf<'teammate'>>();
  for (const e of last.events) {
    if (e.type !== 'teammate') continue;
    if (e.state !== 'working') mates.delete(e.ask);
    // Told of again, it began when it did; one that took over from another begins anew.
    else if (mates.get(e.ask)?.passedOver.length !== e.passedOver.length) mates.set(e.ask, e);
  }
  const began = last.events.find((e) => e.type === 'turn-started');
  return [...(last.vendor === 'gpt' ? [{ seat: null, since: began === undefined ? 0 : Date.parse(began.at) }] : []), ...[...mates.values()].flatMap(({ vendor, seat, at }) => (vendor === 'gpt' ? [{ seat, since: Date.parse(at) }] : []))];
}

/** So much is left to Codex: files changed freely are the app's own answer, which is another at once. */
const LEFT: Readonly<Record<Mode, number>> = { plan: 0, ask: 1, edits: 1, auto: 2 };
/** Whether one of them still goes by more than is left to it now. Those that only read are held to that in every mode. `before`: what was left to them before that, the oldest first. */
export function goesByMore(log: ChatLog, board: Board, before: readonly LeftUntil[] | undefined, mode: Mode): boolean {
  if (before === undefined) return false;
  return atWork(log).some(({ seat: id, since }) => {
    const under = before.find(({ until }) => until === null || since <= until)?.mode ?? mode;
    const seat = board.seats.find((each) => each.id === id);
    return LEFT[under] > LEFT[mode] && (seat === undefined || accessOf(seat.kind) === 'write');
  });
}
