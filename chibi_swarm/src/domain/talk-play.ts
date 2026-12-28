import type { Vendor } from '../contracts/activity.ts';

/**
 * What those at a discussion are seen doing: they speak, listen and react to each other in turn. What the models really
 * do while each thinks for itself is not to be seen; this is a play, made up from the talk's own name. Where they
 * answer one another it is known whose turn it is (`speaks`), and that one speaks. It has no clock and no
 * chance of its own: the same talk with the same people at the same moment is the same picture. A turn is settled from
 * who is there as it begins, so one who comes later changes nothing that was already seen.
 */

/** The poses of the play: four of one who sits, two of one who stands. */
export type TalkPose = 'sofasay' | 'sofasay2' | 'sofahear' | 'sofareact' | 'talk' | 'stand';

/**
 * What the play is made from. `since`: the moment its turns are counted from, in milliseconds. `host`: the one who leads
 * the talk and opens it, null when that one is not coming. `there`: who is at a place at the talk, and since when.
 */
export type Play = { readonly talk: string; readonly since: number; readonly summing: boolean; readonly host: Vendor | null; readonly there: readonly { readonly vendor: Vendor; readonly at: number }[]; readonly speaks?: { readonly vendor: Vendor; readonly since: number } };

/** A pose, and the moment it was taken up. */
export type Acted = { readonly pose: TalkPose; readonly since: number };

/** How one of the four talks, in milliseconds. */
type Manner = {
  /** The silence before it speaks. */
  readonly pause: number;
  /** How long a turn is, from and to. */
  readonly turn: readonly [number, number];
  /** How many of its turns in a hundred are short ones. */
  readonly short: number;
  /** How long it reacts, from and to. */
  readonly react: readonly [number, number];
};
const MANNERS: Readonly<Record<Vendor, Manner>> = {
  claude: { pause: 900, turn: [5000, 6000], short: 0, react: [1500, 2200] },
  gpt: { pause: 300, turn: [4000, 5000], short: 40, react: [1500, 2200] },
  gemini: { pause: 300, turn: [4000, 5000], short: 45, react: [1500, 2200] },
  grok: { pause: 500, turn: [4500, 7000], short: 25, react: [2000, 2500] },
};
const SHORT_TURN = [3000, 3900] as const;
const HOST_TURN = 2500;
/** From the moment the last one needed has sat down until the first word. */
const OPENS_AFTER = 800;
/** Two do not change what they show within this of each other, but for one who ends a turn. */
const APART = 500;
/** The first part of a turn is at least this long, and the rest at least that. */
const FIRST_PART = 2700;
const LAST_PART = 1200;
/** When a listener reacts: so long into a turn, or so long before its end. */
const EARLY = [1800, 2200] as const;
const LATE = [200, 450] as const;
/** How long one does not react again. */
const QUIET = [4000, 6000] as const;
/** How many turns in a hundred somebody reacts to. */
const REACTS = 80;
/** While the host sums up somebody reacts now and then: the silence between, from and to. */
const NOW_AND_THEN = [2500, 6000] as const;

/** `name` worked into a number that goes on from `seed`. */
export function mixed(name: string, seed = 0x811c9dc5): number {
  let hash = seed;
  for (let i = 0; i < name.length; i++) hash = Math.imul(hash ^ name.charCodeAt(i), 0x01000193);
  return hash;
}
/** A number from 0 up to 1 that belongs to this name after that seed and to nothing else. */
export function shareOf(seed: number, name: string): number {
  let hash = mixed(name, seed);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}
const between = ([from, to]: readonly [number, number], share: number): number => Math.round(from + (to - from) * share);

/** One speaks from `from` to `to`; from `second` on in its second pose, in a short turn all along (null: the host, who has one pose). */
type Turn = { readonly who: Vendor; readonly from: number; readonly to: number; readonly second: number | null };
type Reaction = { readonly who: Vendor; readonly from: number; readonly to: number };
type Played = { readonly turns: readonly Turn[]; readonly reactions: readonly Reaction[] };

/** The talk from its beginning to `now`: every turn begun by then, and the reactions to them. */
function talked({ talk, since, host, there }: Play, now: number): Played {
  const turns: Turn[] = [];
  const reactions: Reaction[] = [];
  const at = there.map((one) => one.at).sort((a, b) => a - b);
  const hostAt = host === null ? since : there.find(({ vendor }) => vendor === host)?.at;
  // The host opens it, with somebody there to speak to.
  if (at.length < 2 || hostAt === undefined) return { turns, reactions };
  let from = Math.max(since, at[1]!, hostAt) + OPENS_AFTER;

  const seed = mixed(`${talk} ${since}`);
  const chance = (what: string): number => shareOf(seed, `${turns.length} ${what}`);
  const pick = <T>(of: readonly T[], what: string): T => of[Math.floor(chance(what) * of.length)]!;
  /** When each last spoke, and when it may react again. */
  const spoke = new Map<Vendor, number>();
  const quiet = new Map<Vendor, number>();
  /** How many turns the others have had since the host's, and how many they have before it speaks again. */
  let [had, owed] = [0, 3];
  /** Who speaks after `who`, of those who are there: another one, the host after every third or fourth turn of the others. */
  const after = (who: Vendor | null, voices: readonly Vendor[]): Vendor => {
    if (host !== null && who !== host && (who === null || voices.length === 1 || had >= owed)) return host;
    const last = turns.findLast((turn) => turn.who !== host)?.who ?? null;
    const others = voices.length > 1 ? voices.filter((voice) => voice !== (who === host ? last : who)) : voices;
    const longest = [...others].sort((a, b) => (spoke.get(a) ?? 0) - (spoke.get(b) ?? 0))[0]!;
    return chance('next') < 0.6 ? longest : pick(others, 'other');
  };

  /**
   * Who of the listeners reacts to this turn and when: in its midst or at its very end, whichever leaves everybody's
   * changes apart; null when neither does. `next` speaks after it, from `begins` on.
   */
  const reactionTo = (turn: Turn, voices: readonly Vendor[], next: Vendor, begins: number): Reaction | null => {
    const earliest = (reactions.at(-1)?.to ?? -Infinity) + APART;
    const ableAt = (moment: number): Vendor[] => (moment < earliest ? [] : voices.filter((voice) => voice !== turn.who && (quiet.get(voice) ?? 0) <= moment));
    /** It reacts for as long as it likes to, over within `ends` and `latest`; null when that cannot be. */
    const lasting = (one: Vendor, starts: number, ends: number, latest: number): Reaction | null => {
      const [least, most] = MANNERS[one].react;
      const [first, last] = [Math.max(starts + least, ends), Math.min(starts + most, latest)];
      return first > last ? null : { who: one, from: starts, to: between([first, last], chance('length')) };
    };
    const midst = (): Reaction | null => {
      const starts = turn.from + between(EARLY, chance('early'));
      const able = ableAt(starts);
      const parted = turn.second !== null && turn.second > turn.from;
      return able.length === 0 ? null : lasting(pick(able, 'who'), starts, parted ? turn.second! + APART : starts, turn.to - APART);
    };
    const end = (): Reaction | null => {
      const starts = turn.to - between(LATE, chance('late'));
      const able = ableAt(starts);
      if (able.length === 0) return null;
      const one = able.includes(next) && chance('own') < 0.5 ? next : pick(able, 'who');
      // It wanted to say something, and does.
      return one === next ? { who: one, from: starts, to: begins } : lasting(one, starts, begins + APART, begins + FIRST_PART - APART);
    };
    return chance('when') < 0.6 ? (midst() ?? end()) : (end() ?? midst());
  };

  const voicesAt = (moment: number): Vendor[] => there.filter(({ vendor, at }) => vendor !== host && at <= moment).map(({ vendor }) => vendor);
  let who = after(null, voicesAt(from));
  while (from <= now) {
    const voices = voicesAt(from);
    const manner = MANNERS[who];
    const short = chance('short') * 100 < manner.short;
    const to = from + (who === host ? HOST_TURN : between(short ? SHORT_TURN : manner.turn, chance('long')));
    const second = who === host ? null : short ? from : between([from + FIRST_PART, to - LAST_PART], chance('second'));
    if (who === host) [had, owed] = [0, chance('owed') < 0.5 ? 3 : 4];
    else had += 1;
    spoke.set(who, to);
    const next = after(who, voices);
    const begins = to + MANNERS[next].pause;
    const turn: Turn = { who, from, to, second };
    const reaction = chance('reacts') * 100 < REACTS ? reactionTo(turn, voices, next, begins) : null;
    turns.push(turn);
    if (reaction !== null) {
      reactions.push(reaction);
      quiet.set(reaction.who, reaction.to + between(QUIET, chance('quiet')));
    }
    [who, from] = [next, begins];
  }
  return { turns, reactions };
}

/** The host sums up, or it is `speaker`'s turn: of those who listen one reacts now and then. */
function summed({ talk, since, host, there }: Play, now: number, speaker: Vendor | null = null): Played {
  const reactions: Reaction[] = [];
  const quiet = new Map<Vendor, number>();
  const seed = mixed(`${talk} ${since} sum`);
  const chance = (what: string): number => shareOf(seed, `${reactions.length} ${what}`);
  const voices = there.filter(({ vendor }) => vendor !== host && vendor !== speaker);
  let from = since + between(NOW_AND_THEN, chance('first'));
  while (voices.length > 0 && from <= now) {
    const able = voices.filter(({ vendor, at }) => at <= from && (quiet.get(vendor) ?? 0) <= from);
    if (able.length === 0) {
      from += APART;
      continue;
    }
    const who = able[Math.floor(chance('who') * able.length)]!.vendor;
    const to = from + between(MANNERS[who].react, chance('length'));
    quiet.set(who, to + between(QUIET, chance('quiet')));
    reactions.push({ who, from, to });
    from = to + between(NOW_AND_THEN, chance('next'));
  }
  return { turns: [], reactions };
}

/** It is the turn of `speaks`, who goes on speaking until it is over, now in the one pose and now in the other. */
function given(play: Play, { vendor: who, since }: NonNullable<Play['speaks']>, now: number): Played {
  const { reactions } = summed({ ...play, since }, now, who);
  const { pause, turn } = MANNERS[who];
  const came = play.there.find(({ vendor }) => vendor === who)?.at;
  const from = Math.max(since, came ?? since) + pause;
  if (came === undefined || now < from) return { turns: [], reactions };
  // The host stands while it speaks, and has one pose for it.
  if (who === play.host) return { turns: [{ who, from, to: Infinity, second: null }], reactions };
  const long = turn[1];
  const begun = from + Math.floor((now - from) / long) * long;
  return { turns: [{ who, from: begun, to: begun + long, second: begun + FIRST_PART }], reactions };
}

/** What `vendor`, who is at its place at the talk, shows at `now`, and since when. */
export function playAt(play: Play, vendor: Vendor, now: number): Acted {
  const { turns, reactions } = play.summing ? summed(play, now) : play.speaks === undefined ? talked(play, now) : given(play, play.speaks, now);
  const turn = turns.findLast(({ who }) => who === vendor);
  const reaction = reactions.findLast(({ who, from }) => who === vendor && from <= now);
  const isHost = vendor === play.host;
  if (turn !== undefined && now < turn.to) {
    if (turn.second === null) return { pose: 'talk', since: turn.from };
    return now < turn.second ? { pose: 'sofasay', since: turn.from } : { pose: 'sofasay2', since: turn.second };
  }
  if (reaction !== undefined && now < reaction.to) return { pose: 'sofareact', since: reaction.from };
  const came = play.there.find((one) => one.vendor === vendor)?.at ?? play.since;
  return { pose: isHost ? 'stand' : 'sofahear', since: Math.max(came, turn?.to ?? 0, reaction?.to ?? 0) };
}
