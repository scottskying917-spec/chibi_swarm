import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { AtTalk, RoomTalk } from '../contracts/app-api.ts';
import type { ChatEvent, ChatEventOf } from '../contracts/chat.ts';

/** The discussions under way, as the room shows them: who is at which, and how far each of them is. */

type Voice = Pick<ChatEventOf<'teammate'>, 'vendor' | 'state'>;
/** Whose turn it is while they answer one another, and since when. */
type Turn = { readonly ask: string; readonly since: number };
type Talk = {
  readonly talk: string;
  readonly meeting: boolean;
  readonly began: number;
  readonly state: RoomTalk['state'];
  readonly ended?: number;
  readonly round: number;
  /** The calls of those who are at it: of the round under way, or of all where they answer one another. */
  readonly asks: readonly string[];
  readonly answers: boolean;
  readonly turn: Turn | null;
  readonly voices: ReadonlyMap<string, Voice>;
  /** Who had other work in hand when it began. */
  readonly busy: readonly Vendor[];
};
/** By the conversation: there is one at a time in each. */
export type Talks = ReadonlyMap<string, Talk>;

const without = (talks: Talks, chat: string): Talks => (talks.has(chat) ? new Map([...talks].filter(([one]) => one !== chat)) : talks);

/** The discussions after this event: the very same where it changes nothing of them. `isBusy`: whether one of the four is at work on something else than this conversation just now. */
export function talksAfter(talks: Talks, event: ChatEvent, isBusy: (vendor: Vendor) => boolean): Talks {
  if (event.replay) return talks;
  const { chat } = event;
  const known = talks.get(chat);
  switch (event.type) {
    case 'discussion': {
      const { talk, meeting, state, voices, mutual, conclusion } = event;
      // They stay on with what a meeting came to.
      if (state === 'done' && meeting && conclusion !== null && known?.talk === talk) return new Map(talks).set(chat, { ...known, state, ended: Date.parse(event.at) });
      if (state !== 'talking' && state !== 'summing') return without(talks, chat);
      const round = Math.max(1, ...voices.map((voice) => voice.round));
      const answers = mutual === true && round > 1;
      const asks = voices.filter((voice) => answers || voice.round === round).map(({ ask }) => ask);
      const same = known?.talk === talk ? known : null;
      const last = voices.at(-1)?.ask ?? '';
      const turn = !answers || state !== 'talking' ? null : same?.turn?.ask === last ? same.turn : { ask: last, since: Date.parse(event.at) };
      return new Map(talks).set(chat, { talk, meeting, state, round, asks, answers, turn, began: same?.began ?? Date.parse(event.at), voices: same?.voices ?? new Map(), busy: same?.busy ?? VENDORS.filter(isBusy) });
    }
    case 'teammate':
      return known === undefined || !known.asks.includes(event.ask) ? talks : new Map(talks).set(chat, { ...known, voices: new Map(known.voices).set(event.ask, { vendor: event.vendor, state: event.state }) });
    case 'turn-started':
      return without(talks, chat);
    case 'turn-ended':
      return known?.state === 'done' ? talks : without(talks, chat);
    case 'connection':
      return event.state === 'starting' || event.state === 'ready' ? talks : without(talks, chat);
    default:
      return talks;
  }
}

/** Who is at it: `host`, who leads the conversation, and each of the others once. One that could not say anything did not come, and one that is waited for no longer has left. */
function atIt({ asks, voices, busy, answers, turn }: Talk, host: Vendor): AtTalk[] {
  const all = asks.flatMap((ask) => voices.get(ask) ?? []).filter(({ vendor }) => vendor !== host);
  // Where they answer one another, one is there by how its last turn went.
  const spoke = (!answers ? all : VENDORS.flatMap((vendor) => all.findLast((voice) => voice.vendor === vendor) ?? [])).filter(({ state }) => state !== 'failed' && state !== 'stopped');
  const others = VENDORS.filter((vendor) => spoke.some((voice) => voice.vendor === vendor));
  const speaks = turn === null ? null : (voices.get(turn.ask)?.vendor ?? null);
  const isReady = (vendor: Vendor): boolean => spoke.every((voice) => voice.vendor !== vendor || voice.state === 'done');
  // Whoever leads it can be one of those who speak in it.
  return [{ vendor: host, part: 'host', ready: false, stays: busy.includes(host), ...(speaks === host && { now: 'speaks' as const }) }, ...others.map((vendor): AtTalk => ({ vendor, part: 'voice', ready: isReady(vendor), stays: busy.includes(vendor), ...(turn !== null && { now: vendor === speaks ? ('speaks' as const) : ('hears' as const) }) }))];
}

/** What each project's room is to show. `of`: the project a conversation is in, and who leads it; null for one of no project. */
export function roomTalks(talks: Talks, of: (chat: string) => { readonly project: string; readonly host: Vendor } | null): Readonly<Record<string, RoomTalk>> {
  const all: Record<string, RoomTalk> = {};
  // One under way comes before one that is done, then the one that began last.
  const later = (one: Pick<RoomTalk, 'state' | 'began'>, other: RoomTalk): boolean => ((one.state === 'done') === (other.state === 'done') ? one.began >= other.began : other.state === 'done');
  for (const [chat, one] of talks) {
    const where = of(chat);
    if (where === null || (all[where.project] !== undefined && !later(one, all[where.project]!))) continue;
    const { talk, meeting, began, state, ended, turn, voices } = one;
    const speaker = turn === null ? undefined : voices.get(turn.ask)?.vendor;
    all[where.project] = { chat, talk, meeting, began, state, ...(ended !== undefined && { ended }), ...(speaker !== undefined && { speaks: { vendor: speaker, since: turn!.since } }), who: atIt(one, where.host) };
  }
  return all;
}
