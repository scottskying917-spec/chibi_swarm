import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Attached, ChatEventOf, MeetsAbout } from '../contracts/chat.ts';
import type { ChatLog, TurnLog } from './chat-view.ts';
import { ranOutIn } from './handover.ts';

/** What one of those who were called has said: `now` who that was, `ask` the call it was said in. */
export type Spoke = { readonly ask: string; readonly round: number; readonly news: ChatEventOf<'teammate'> };

/** A meeting whose one who led it ran out before it came to its conclusion, as the record has it. */
export type LeftMeeting = {
  /** Who ran out last. */
  readonly from: Vendor;
  /** The person's own words that called it, and what came with them. */
  readonly topic: string;
  readonly attached: readonly Attached[];
  readonly about: MeetsAbout | null;
  /** What was said in it by those who came, each once: what they said last. Where they answered one another, all of it in its order. */
  readonly spoke: readonly Spoke[];
  /** They are to answer one another; `puts`: what the person put in meanwhile, each after the call it came after. */
  readonly mutual: boolean;
  /** That is behind them: they had begun to, or were waited for no longer. */
  readonly over: boolean;
  readonly puts: NonNullable<ChatEventOf<'discussion'>['puts']>;
  /** Who was called and is still to be heard: nobody, where all had their say already. */
  readonly missing: readonly Vendor[];
  /** What it was to come to is before the person: the board or the changes it was about, and its conclusion. */
  readonly shown: boolean;
  readonly concluded: boolean;
};

const isOver = (turn: TurnLog): boolean => turn.events.some((e) => e.type === 'turn-ended' && e.reason === 'completed');

/**
 * The meeting `lead` goes on with, where `text` is what is said to one that takes over; null: it goes on with something
 * else, or that is a word of the person's. By the record alone, so it is the same after the app was started again, and
 * where the one who took over ran out as well.
 */
export function leftMeeting(log: ChatLog, text: string, lead: Vendor): LeftMeeting | null {
  const from = ranOutIn(text);
  if (from === null) return null;
  // Those that never began have changed nothing of it.
  const turns = log.turns.filter((turn) => turn.number !== null);
  const at = turns.findLastIndex((turn) => ranOutIn(turn.prompt?.text ?? '') === null);
  const [called, last] = [turns[at], turns.at(-1)];
  if (called === undefined || last === undefined || called.prompt === null || isOver(last)) return null;
  const events = turns.slice(at).flatMap((turn) => turn.events);
  const talks = events.flatMap((e) => (e.type === 'discussion' && e.meeting ? [e] : []));
  if (called.prompt.meeting !== true && talks.length === 0) return null;

  const mates = new Map(events.flatMap((e) => (e.type === 'teammate' ? [[e.ask, e] as const] : [])));
  const voices = new Map(talks.flatMap((talk) => talk.voices.map(({ ask, round }) => [ask, round] as const)));
  const mutual = called.prompt.mutual === true || talks.some((talk) => talk.mutual === true);
  const said = new Map<string, Spoke>();
  const came = new Set<Vendor>();
  for (const [ask, round] of voices) {
    const news = mates.get(ask);
    if (news === undefined) continue;
    came.add(news.vendor);
    if (news.state === 'done' && (mutual || (said.get(news.vendor)?.round ?? 0) <= round)) said.set(mutual ? ask : news.vendor, { ask, round, news });
  }
  /** The call a word came after, or where nothing came of that one, the last before it of which something did. */
  const heardAfter = (ask: string): string => {
    const asks = [...voices.keys()];
    return asks.slice(0, asks.indexOf(ask) + 1).findLast((one) => said.has(one)) ?? said.keys().next().value ?? ask;
  };
  // Once it was gone through what they said, those who said nothing had been waited for.
  const wereHeard = talks.some((talk) => talk.state === 'summing' || talk.conclusion !== null || talk.voices.some(({ round }) => round > 1));
  const wanted = called.prompt.called ?? VENDORS.filter((vendor) => came.has(vendor));
  return {
    from,
    topic: called.prompt.text,
    attached: called.prompt.attached ?? [],
    about: called.prompt.about ?? null,
    spoke: [...said.values()],
    mutual,
    over: [...said.values()].some(({ round }) => round > 1) || talks.some((talk) => talk.state === 'summing' || talk.conclusion !== null),
    puts: (talks.at(-1)?.puts ?? []).map(({ after, text }) => ({ after: heardAfter(after), text })),
    missing: wereHeard ? [] : wanted.filter((vendor) => vendor !== lead && ![...said.values()].some(({ news }) => news.vendor === vendor)),
    shown: events.some((e) => (e.type === 'board-proposed' && e.proposal !== null) || (e.type === 'changes-proposed' && e.better !== null)),
    concluded: talks.some((talk) => talk.conclusion !== null),
  };
}
