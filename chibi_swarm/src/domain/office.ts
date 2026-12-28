import type { ActivityEvent, ToolKind, Vendor } from '../contracts/activity.ts';
import { advance, dueAt, hear, idle, viewOf, type Character, type CharacterView, type Heard, type Mood } from './character.ts';

/**
 * Who is doing what, in which project's room, worked out from the events of every source. A room has one character
 * per vendor, and that character can have several things to do at once: two conversations with one vendor in one
 * project, or its own conversation and something it runs for another vendor. Each is kept apart (a `Work`), so the end
 * of one never ends another and what one asks stays asked; the character acts out the one that matters most just now.
 */

/** One agent's work at a desk: a session's main agent, or a tool one vendor runs for another. */
export type Work = {
  actor: string;
  /** Who told of it first. */
  source: ActivityEvent['source'];
  /**
   * For work done for another vendor: who had it done (a session's main agent, or one of that agent's helpers), and the
   * background work it runs as, once known.
   */
  parent: string | null;
  job: string | null;
  character: Character;
  /** The model last seen doing it, and the last plain sentence said about it. */
  model: string | null;
  said: string | null;
  /** When it was last heard of. */
  heardAt: number;
  /** Which end of a turn its last one was: when that was, set a hair later when another work in the room has that very moment. Null before the first. */
  result: number | null;
  /**
   * For a source that numbers its turns: the turn under way, and the last few that are over. A turn is under way once,
   * from its start to its end, and news of any other turn, late or said again, changes nothing. (Turns are kept as
   * `turnOf` writes them.)
   */
  turn: string | null;
  past: readonly string[];
  /** For a source that counts its turns: the highest count heard of. News of a lower one is of a turn long over, however many turns ago that was. */
  highest: string | null;
  /**
   * The background work known to be running for it, each with since when: what its last turn's end listed, and what
   * its tools, or its helpers', have said they left running since. Only a turn's end that lists what runs takes
   * anything off it. (Work another vendor does for it is not on it: that is a work of its own, at that vendor's desk.)
   */
  listed: readonly { job: string; since: number }[];
};

/** A subagent at work beside its character, from when it came; `parent` is the work it helps, `does` what it is to do, where that was said. */
export type Helper = { actor: string; parent: string; model: string | null; does: string | null; since: number };

/** A helper that has not come yet: the model it will run and what it is to do, one of them at the least, and when that was last said. The call that starts one can say it before the helper says it is there. */
export type Foretold = { actor: string; parent: string; model: string | null; does: string | null; at: number };
export type Desk = { works: readonly Work[]; helpers: readonly Helper[]; foretold: readonly Foretold[] };
/**
 * `seats`: the desk each agent's own word has put it at, until its own word that it is over: a session's end, the
 * end of work done for another. It holds also while nothing of the agent is at any desk. (Before an agent has spoken,
 * what a helper tells of it is put where that helper's vendor sits, which need not be its own.) Of work for another
 * that was put away with the one it was done for, and never said it ended, the seat is forgotten with the oldest.
 */
export type Room = { key: string; label: string; desks: Readonly<Partial<Record<Vendor, Desk>>>; seats: readonly { actor: string; vendor: Vendor }[] };
export type Office = { rooms: Readonly<Record<string, Room>> };

/** The room of work that names no project. */
export const NO_PROJECT = '-';
/** How many things at once a desk keeps track of. Past that, the ones with nothing going on are let go, the longest unheard of first. */
export const WORKS_KEPT = 12;
/** How many of a work's past turns are remembered, and how many helpers still to come. */
export const TURNS_KEPT = 32;
export const FORETOLD_KEPT = 16;
/** How many agents a room remembers the desk of. Past that, the longest unheard of are forgotten. */
export const SEATS_KEPT = 64;
/** How much background work one work is kept track of: as many as a turn's end can list. */
const LISTED_KEPT = 200;
/**
 * Background work known for longer than this is standing work (a server, a watcher): it is not what a turn comes to,
 * and a turn's end does not wait on it. The same half hour as the old app's.
 */
export const STANDING_AFTER = 30 * 60_000;
const NO_DESK: Desk = { works: [], helpers: [], foretold: [] };

const MOOD_OF: Readonly<Record<ToolKind, Exclude<Mood, 'focus' | 'uneasy' | 'dazed'>>> = { read: 'read', search: 'find', web: 'search', edit: 'type', shell: 'run', verify: 'check', agent: 'think', ask: 'think', other: 'think' };

/**
 * What an event is, to the one whose own work it is. Null: nothing for it to act on. A turn's end is taken at its
 * word here; `applyEvent` also holds it against the background work the office knows to be running.
 */
export function heardOf(e: ActivityEvent): Heard | null {
  const step = { call: e.tool?.call ?? null, tool: e.tool?.name ?? null };
  const by = e.role === 'subagent' ? e.actor : null;
  switch (e.kind) {
    case 'turn.start':
      return { is: 'prompt' };
    case 'turn.end':
      // Out of allowance is no result to come and see: what to do next is the person's to say.
      if (e.outcome === 'rate-limited') return { is: 'limit' };
      if (e.outcome === 'interrupted' || e.outcome === 'cancelled') return { is: 'done', failed: false, quiet: true };
      // A turn that failed has its result, whatever still runs.
      if (e.outcome === 'failed') return { is: 'done', failed: true, quiet: false };
      // The turn is over and its result is not in yet: background work it waits on is still running.
      if (e.pending !== null && e.pending.length > 0) return { is: 'waiting' };
      // Nobody knows how it went: that is no good result.
      return { is: 'done', failed: e.outcome === 'unknown', quiet: false };
    case 'tool.start':
      return { is: 'step', mood: MOOD_OF[e.tool!.kind], ...step, starts: true };
    case 'tool.update':
      return { is: 'step', mood: MOOD_OF[e.tool!.kind], ...step, starts: false };
    case 'tool.end':
      // Ended is not passed: without the source's own word for it, a check that ended is only "sorting out the result".
      return { is: 'step', mood: e.outcome === 'failed' ? 'oops' : e.passed ? 'yay' : 'sum', ...step, starts: false };
    case 'ask.open':
      return { is: 'ask', ask: { id: e.ask!.id, kind: e.ask!.kind, call: e.ask!.call, tool: e.ask!.tool, notice: e.ask!.notice, by } };
    case 'ask.close':
      // A bare notice that what waited is over, from the agent itself: the person has seen to it, whatever it was.
      return e.ask!.notice && by === null ? { is: 'seen' } : { is: 'answer', id: e.ask!.id, by };
    case 'agent.start':
      return { is: 'step', mood: 'think', call: null, tool: null, starts: true };
    case 'agent.end':
      return { is: 'step', mood: 'sum', call: null, tool: null, starts: false };
    case 'session.end':
      return { is: 'gone' };
    case 'alive':
      return { is: 'alive', helper: null };
    case 'session.start':
    case 'unknown':
      return null;
  }
}

/**
 * The same, by whose work it is. A subagent's own steps are its own: the one it helps only knows it is still at it,
 * and that a tool of the subagent's going a step on answers what the subagent had asked to be allowed. What a subagent
 * asks the person, its character asks; when the subagent goes, what it asked goes with it. A subagent's coming is no
 * new step of its character's: the call that started it was. Work one vendor does for another ends without waving at
 * the person: it reports to who asked for it.
 */
function heardBy(e: ActivityEvent): Heard | null {
  if (e.role === 'subagent') {
    if (e.kind === 'ask.open' || e.kind === 'ask.close') return heardOf(e);
    if (e.kind === 'agent.end') return { is: 'left', by: e.actor };
    return { is: 'alive', helper: e.tool === null ? null : { by: e.actor, call: e.tool.call, tool: e.tool.name } };
  }
  if (e.role === 'delegate') {
    if (e.kind === 'agent.start') return { is: 'prompt' };
    if (e.kind === 'agent.end' || e.kind === 'turn.end') return { is: 'done', failed: false, quiet: true };
  }
  return heardOf(e);
}

const timeOf = (e: ActivityEvent): number => Date.parse(e.at);

/**
 * The model a helper runs, given what was known of it and what is said now. Nothing said leaves what is known. So does
 * a shorter name for the same model: the call that starts a helper names its model in full (`claude-haiku-5-5`), and
 * the helper's own word for it can be a nickname (`haiku`). Any other name is the later word, and stands.
 */
export const modelSaid = (known: string | null, said: string | null): string | null => (said === null || (known !== null && known.includes(said)) ? known : said);

/**
 * A subagent is beside its character from its start to its end. What is learned of it in between is the model it runs and
 * what it is to do; what is said of it before it comes is kept until it does.
 */
function helpersAfter(desk: Desk, e: ActivityEvent, at: number): Pick<Desk, 'helpers' | 'foretold'> {
  const { helpers, foretold } = desk;
  if (e.role !== 'subagent') return { helpers, foretold };
  const others = <T extends { actor: string }>(list: readonly T[]): T[] => list.filter((other) => other.actor !== e.actor);
  if (e.kind === 'agent.end') return { helpers: others(helpers), foretold: others(foretold) };
  const here = helpers.find((helper) => helper.actor === e.actor);
  const told = foretold.find((other) => other.actor === e.actor);
  const does = e.does ?? here?.does ?? told?.does ?? null;
  if (e.kind === 'agent.start') {
    // Said to have come a second time, it is the same helper, running what it was known to run.
    return { helpers: [...others(helpers), { actor: e.actor, parent: e.parent!, model: modelSaid(here?.model ?? told?.model ?? null, e.model), does, since: at }], foretold: others(foretold) };
  }
  if (here !== undefined) {
    const model = modelSaid(here.model, e.model);
    return { helpers: model === here.model && does === here.does ? helpers : helpers.map((helper) => (helper === here ? { ...here, model, does } : helper)), foretold };
  }
  const model = modelSaid(told?.model ?? null, e.model);
  return model === null && does === null ? { helpers, foretold } : { helpers, foretold: [...others(foretold), { actor: e.actor, parent: e.parent!, model, does, at }].slice(-FORETOLD_KEPT) };
}

/**
 * The background work a tool says it left running, or null. A command that runs another vendor's tool leaves none of
 * its own: what that vendor does is a work at that vendor's desk.
 */
const leftRunning = (e: ActivityEvent): string | null => (e.tool !== null && e.tool.kind !== 'agent' ? e.tool.background : null);

/**
 * Whether an event begins work that was not heard of before. Word that it is still there does not: there is nothing
 * to show for work that was never seen. A subagent brings the work it helps into the room only by coming, by asking
 * the person something, or by leaving something running that the work it helps will have to wait for.
 */
function begins(e: ActivityEvent): boolean {
  if (e.kind === 'alive' || e.kind === 'unknown') return false;
  return e.role !== 'subagent' || e.kind === 'agent.start' || e.kind === 'ask.open' || leftRunning(e) !== null;
}

const atRest = (work: Work): boolean => work.character.live === null && work.character.call === null;
/** Whether something known since `since` is, at `at`, still what a turn waits for, and not standing work. */
const fresh = (since: number, at: number): boolean => at - since <= STANDING_AFTER;

/**
 * The works a desk keeps at `at`: all with something going on, and of the rest the ones heard of latest, up to
 * `WORKS_KEPT` in all. Background work a turn's end will wait for is something going on, though nothing shows it.
 */
function keptWorks(works: readonly Work[], at: number): readonly Work[] {
  if (works.length <= WORKS_KEPT) return works;
  const spare = works.filter((work) => atRest(work) && !work.listed.some((one) => fresh(one.since, at))).sort((a, b) => a.heardAt - b.heardAt);
  const gone = new Set(spare.slice(0, works.length - WORKS_KEPT));
  return works.filter((work) => !gone.has(work));
}

type Turns = Pick<Work, 'turn' | 'past' | 'highest'>;

/** Whether a turn's id is a count: its source counts its turns and writes the count in digits and nothing else. */
const isCount = (turn: string): boolean => /^\d+$/.test(turn);
/** A turn's id as the office keeps it: a count without the zeros before it, so that `007` and `7` are one turn. */
export const turnOf = (turn: string): string => (isCount(turn) ? turn.replace(/^0+(?=\d)/, '') : turn);
/** Whether count `a` is lower than count `b`, both as the office keeps them. Fewer digits is lower, and as many compare as written: however long the count, nothing of it is lost. */
const lower = (a: string, b: string): boolean => a.length < b.length || (a.length === b.length && a < b);

/**
 * A work's turns after news of turn `turn`, or null when the news is to be dropped. A turn starts once: its start said
 * again, or the start of a turn already over, is dropped. Anything else must be of the turn under way; a work that has
 * no turn under way takes news of a turn it never heard of only when it has heard of none at all (the app came in the
 * middle of it), since otherwise it is of a turn long over. `closes`: this news is the end of the turn.
 *
 * Only the last few turns that ended are remembered by name. Turns that are counted need no remembering: one lower than
 * the highest heard of is over, whenever it was. (The chat counts its turns. Ids that are no count are told apart for
 * as long as they are remembered, and no longer.)
 *
 * This is for the agent's own news that names a turn. Two things are taken whatever turn they name: that the session
 * is over, and a helper's news (a helper can outlive the turn it came in).
 */
function turnsAfter(work: Turns, turn: string, starts: boolean, closes: boolean): Turns | null {
  if (work.past.includes(turn)) return null;
  const counted = isCount(turn);
  if (counted && work.highest !== null && lower(turn, work.highest)) return null;
  const highest = counted ? turn : work.highest;
  const over = (ended: string | null): readonly string[] => (ended === null ? work.past : [...work.past, ended].slice(-TURNS_KEPT));
  if (starts) return turn === work.turn ? null : { turn, past: over(work.turn), highest };
  if (work.turn === null ? work.past.length > 0 : turn !== work.turn) return null;
  return closes ? { turn: null, past: over(turn), highest } : { turn, past: work.past, highest };
}

/**
 * Every helper these desks hold, come or still to come, with whom it helps. Whose helper one is, is asked here and
 * nowhere else: what is waited for, what goes with a session and what is taken off a list all go by it.
 */
const helpersAt = (desks: readonly Desk[]): readonly { actor: string; parent: string }[] => desks.flatMap((desk) => [...desk.helpers, ...desk.foretold]);

/**
 * Where in the room what belongs to `owner` is: the desk its own word has put it at; before it has spoken, the desk
 * its work is at, or else its helpers, come or still to come. Everything of one agent is at one desk.
 */
function homeOf(room: Room, owner: string): Vendor | undefined {
  const vendors = Object.keys(room.desks) as Vendor[];
  return (
    room.seats.find((seat) => seat.actor === owner)?.vendor ??
    vendors.find((vendor) => room.desks[vendor]!.works.some((work) => work.actor === owner)) ??
    vendors.find((vendor) => helpersAt([room.desks[vendor]!]).some((helper) => helper.parent === owner))
  );
}

/**
 * The room once `actor` has spoken for itself. It sits at the desk its first word put it at, its vendor's, and the
 * room remembers that. What a helper told of first (the work it helps, and the helpers themselves) was put at the desk
 * of that helper's vendor, which need not be the vendor of the one it helps: it comes over. A desk left with nothing
 * is no desk.
 */
function seated(room: Room, actor: string, vendor: Vendor): Room {
  const to = room.seats.find((seat) => seat.actor === actor)?.vendor ?? vendor;
  const seats = [...room.seats.filter((seat) => seat.actor !== actor), { actor, vendor: to }].slice(-SEATS_KEPT);
  const goes = (work: Work): boolean => work.actor === actor;
  const its = (one: { parent: string }): boolean => one.parent === actor;
  const from = (Object.keys(room.desks) as Vendor[]).find((other) => other !== to && (room.desks[other]!.works.some(goes) || helpersAt([room.desks[other]!]).some(its)));
  if (from === undefined) return { ...room, seats };
  const [there, here] = [room.desks[from]!, room.desks[to] ?? NO_DESK];
  const left: Desk = { works: there.works.filter((work) => !goes(work)), helpers: there.helpers.filter((one) => !its(one)), foretold: there.foretold.filter((one) => !its(one)) };
  // Of the helpers still to come, a desk keeps the ones told of last, also when two desks' worth come together.
  const foretold = [...here.foretold, ...there.foretold.filter(its)].sort((a, b) => a.at - b.at).slice(-FORETOLD_KEPT);
  const now: Desk = { works: [...here.works, ...there.works.filter(goes)], helpers: [...here.helpers, ...there.helpers.filter(its)], foretold };
  const { [from]: _, ...others } = room.desks;
  const empty = left.works.length + left.helpers.length + left.foretold.length === 0;
  return { ...room, seats, desks: { ...others, ...(empty ? {} : { [from]: left }), [to]: now } };
}

/** Whether another vendor is doing background work for `actor`, or for a helper of its, come or still to come: standing work counts for nothing. */
function doneFor(desks: readonly Desk[], actor: string, at: number): boolean {
  const mine = new Set([actor, ...helpersAt(desks).filter((helper) => helper.parent === actor).map((helper) => helper.actor)]);
  return desks.some((desk) => desk.works.some((work) => work.parent !== null && mine.has(work.parent) && work.job !== null && fresh(work.heardAt, at)));
}

/** What a turn's end at `at` is known by: no other work in the room has the same. */
function resultAt(desks: readonly Desk[], actor: string, at: number): number {
  const taken = new Set(desks.flatMap((desk) => desk.works.flatMap((work) => (work.actor === actor ? [] : [work.result]))));
  let result = at;
  // The least step a number of this size takes without being rounded away is half of this.
  while (taken.has(result)) result += 1 / 1024;
  return result;
}

/** The office after one more event. Events are taken in the order given: `Timeline` is what puts them in order. */
export function applyEvent(office: Office, e: ActivityEvent): Office {
  const at = timeOf(e);
  const key = e.project?.key ?? NO_PROJECT;
  // A key can be any word, also one that every object answers to: only a room the office itself holds is one.
  const found: Room = Object.hasOwn(office.rooms, key) ? office.rooms[key]! : { key, label: e.project?.label ?? '', desks: {}, seats: [] };
  const own = e.role !== 'subagent';
  const room = own ? seated(found, e.actor, e.vendor) : found;
  // Whose work it is: a subagent's news is news for the work it helps, wherever in the room that work is.
  const owner = own ? e.actor : e.parent!;
  const seat = homeOf(room, owner) ?? e.vendor;
  const desk = room.desks[seat] ?? NO_DESK;
  const known = desk.works.find((work) => work.actor === owner);

  // What is being done for this agent: what it had done itself, and what its helpers, come or still to come, had done.
  const held = Object.values(room.desks);
  const mine = new Set([e.actor, ...helpersAt(held).filter((helper) => helper.parent === e.actor).map((helper) => helper.actor)]);
  const turnEnds = e.role === 'controller' && e.kind === 'turn.end';
  // The background work known to be running for it. A turn's end that lists what runs is the whole of it. A tool, its
  // own or a helper's, that says it went on in the background is one more (a command that runs another vendor's tool is
  // that vendor's work, kept at its desk).
  const before = known?.listed ?? [];
  const left = leftRunning(e);
  const listed =
    turnEnds && e.pending !== null
      ? e.pending.map((job) => ({ job, since: before.find((work) => work.job === job)?.since ?? at }))
      : left !== null && !before.some((work) => work.job === left)
        ? [...before, { job: left, since: at }].slice(-LISTED_KEPT)
        : before;
  // What a turn's end leaves running: what is listed, and, when its source lists nothing, also what the office knows
  // another vendor to be doing for it (no list is no word that the work is over). Work known for too long is standing work.
  const awaited =
    listed.some((work) => fresh(work.since, at)) || (e.pending === null && doneFor(held, e.actor, at));
  // Only a turn that ended in the ordinary way has a result still to come: one that failed or was stopped is over.
  const settles = turnEnds && (e.outcome === 'ok' || e.outcome === 'unknown');
  const running = settles && awaited;

  // A turn with background work still running is not over yet: what that work comes to is still of this turn.
  // (A helper can outlive the turn it came in, so its news is taken whatever its turn.)
  let turns: Turns = { turn: known?.turn ?? null, past: known?.past ?? [], highest: known?.highest ?? null };
  if (own && e.turn !== null && e.kind !== 'session.end') {
    const after = turnsAfter(turns, turnOf(e.turn), e.kind === 'turn.start', e.kind === 'turn.end' && !running);
    if (after === null) return office;
    turns = after;
  }

  // Whether the turn's result is still to come is the office's to say: it knows what runs, and for how long it has.
  const heard: Heard | null = settles ? (running ? { is: 'waiting' } : { is: 'done', failed: e.outcome === 'unknown', quiet: false }) : heardBy(e);
  // A session that is over is no longer at the desk; nor is work done for another vendor once it is done.
  const over = heard?.is === 'gone' || (e.role === 'delegate' && heard?.is === 'done');

  let works = desk.works;
  /** Work done for another vendor that this event ends. */
  let ended: Work | null = null;
  const work = known ?? (begins(e) ? { actor: owner, source: e.source, parent: null, job: null, character: idle(at), model: null, said: null, heardAt: at, result: null, turn: null, past: [], highest: null, listed: [] } : null);
  if (work !== null) {
    const next: Work = {
      ...work,
      character: heard === null ? work.character : hear(work.character, heard, at),
      heardAt: at,
      result: own && e.kind === 'turn.end' ? resultAt(held, owner, at) : work.result,
      // Whose it is, is said once: work handed on to the one its caller helped stays there, whatever later news of it names.
      parent: work.parent ?? (own && e.role === 'delegate' ? e.parent : null),
      job: own ? (e.job ?? work.job) : work.job,
      model: own ? (e.model ?? work.model) : work.model,
      said: own ? (e.summary ?? work.said) : work.said,
      ...(own ? turns : {}),
      listed,
    };
    if (over && e.role === 'delegate') ended = next;
    works = over ? works.filter((other) => other.actor !== owner) : known === undefined ? [...works, next] : works.map((other) => (other.actor === owner ? next : other));
  }
  let desks: Room['desks'] = { ...room.desks, [seat]: { works: keptWorks(works, at), ...helpersAfter(desk, e, at) } };

  // What was being done for one that ends. A session takes its helpers along, and everything done for it and for them.
  // A turn's end lists the background work still running for its agent: its other background work is done. A helper
  // that goes leaves the background work it started, as far as that still runs, to the one it helped.
  const each = (change: (other: Desk) => Desk): Room['desks'] => Object.fromEntries(Object.entries(desks).map(([vendor, other]) => [vendor, change(other)])) as Room['desks'];
  // Work another vendor did that is over is no longer running: the one it was done for no longer waits for it, also
  // when a turn's end had listed it. With the last of what a turn waited for over, so is the turn, unless its agent
  // goes on.
  const unlisted = (forWhom: string, jobs: readonly (string | null)[], failed: boolean): Room['desks'] =>
    each((other) => ({
      ...other,
      works: other.works.map((w) => {
        if (w.actor !== forWhom || jobs.every((job) => job === null)) return w;
        const listed = w.listed.filter((one) => !jobs.includes(one.job));
        if (w.character.waits === null) return { ...w, listed };
        const last = !listed.some((one) => fresh(one.since, at)) && !doneFor(Object.values(desks), forWhom, at);
        // What it said last was that it waits.
        return { ...w, listed, heardAt: at, said: last ? null : w.said, character: hear(w.character, { is: 'came', failed, last }, at) };
      }),
    }));
  if (e.role === 'controller' && e.kind === 'session.end') {
    // What was done for it at other desks had helpers of its own.
    const going = new Set([...mine, ...held.flatMap((other) => other.works).flatMap((w) => (w.parent !== null && mine.has(w.parent) ? [w.actor] : []))]);
    const stays = (helper: { readonly parent: string }): boolean => !going.has(helper.parent);
    desks = each((other) => ({ works: other.works.filter((w) => w.parent === null || !mine.has(w.parent)), helpers: other.helpers.filter(stays), foretold: other.foretold.filter(stays) }));
  } else if (turnEnds && e.pending !== null) {
    desks = each((other) => ({ ...other, works: other.works.filter((w) => w.parent !== e.actor || w.job === null || e.pending!.includes(w.job)) }));
  } else if (e.role === 'subagent' && e.kind === 'agent.end') {
    const goesOn = (w: Work): boolean => w.job !== null && (e.pending === null || e.pending.includes(w.job));
    const over = held.flatMap((other) => other.works).filter((w) => w.parent === e.actor && !goesOn(w));
    desks = each((other) => ({ ...other, works: other.works.flatMap((w) => (w.parent !== e.actor ? [w] : goesOn(w) ? [{ ...w, parent: e.parent }] : [])) }));
    desks = unlisted(e.parent!, over.map((w) => w.job), false);
  } else if (ended !== null && ended.parent !== null) {
    // Done for a helper, it was the wait of the one that helper helps: a helper that has come, or one only told of so far.
    const asker = ended.parent;
    const helps = helpersAt(held).find((helper) => helper.actor === asker)?.parent;
    desks = unlisted(helps ?? asker, [ended.job], e.outcome !== 'ok');
  }
  // Work done for another vendor takes its helpers along, whether or not it was known: no word of theirs is to come.
  if (over && e.role === 'delegate') desks = Object.fromEntries(Object.entries(desks).map(([vendor, other]) => [vendor, { ...other, helpers: other.helpers.filter((helper) => helper.parent !== e.actor), foretold: other.foretold.filter((helper) => helper.parent !== e.actor) }])) as Room['desks'];
  // What is over has no desk to be remembered at.
  const seats = over ? room.seats.filter((one) => one.actor !== e.actor) : room.seats;
  return { rooms: { ...office.rooms, [key]: { ...room, label: e.project?.label ?? room.label, desks, seats } } };
}

/** How much a work matters just now: something waits for the person; it is at work; it has something to show, one that went wrong before one that did not; it sleeps for want of allowance (which hides nothing still to be shown); nothing. */
const weight = (character: Character): number => (character.call === 'need' ? 3 : character.live !== null ? 2 : character.call === 'done' ? (character.failed ? 1.5 : 1) : character.sleeps ? 0.5 : 0);

/** The work the character at a desk acts out: the one that matters most, and of two that matter alike the one heard of last. Null at a desk with no work. */
export function frontOf(desk: Desk): Work | null {
  let front: Work | null = null;
  for (const work of desk.works) {
    const [mine, theirs] = [weight(work.character), front === null ? -1 : weight(front.character)];
    if (mine > theirs || (mine === theirs && work.heardAt > front!.heardAt)) front = work;
  }
  return front;
}

export type DeskView = CharacterView & { model: string | null; said: string | null };

/** What the character at a desk shows and says: its work in front, with everything that waits for the person at this desk counted. */
export function deskView(desk: Desk): DeskView {
  const front = frontOf(desk);
  const view = viewOf(front?.character ?? idle());
  return { ...view, waiting: desk.works.reduce((sum, work) => sum + work.character.asks.length, 0), model: front?.model ?? null, said: front?.said ?? null };
}

/** Every character as it is at `now`, given that nothing more was heard. */
export function officeAt(office: Office, now: number): Office {
  const rooms = Object.entries(office.rooms).map(([key, room]) => {
    const desks = Object.entries(room.desks).map(([vendor, desk]) => [vendor, { ...desk, works: desk.works.map((work) => ({ ...work, character: advance(work.character, now) })) }] as const);
    return [key, { ...room, desks: Object.fromEntries(desks) as Room['desks'] }] as const;
  });
  return { rooms: Object.fromEntries(rooms) };
}

/**
 * The next moment anything in the office changes with nothing more heard, or null when nothing will. Only the
 * characters change by time alone: how long background work has been known (`STANDING_AFTER`) counts only when an
 * event comes, so until then nothing shows it.
 */
export function nextDue(office: Office): number | null {
  const times = Object.values(office.rooms).flatMap((room) => Object.values(room.desks).flatMap((desk) => desk.works.flatMap((work) => dueAt(work.character) ?? [])));
  return times.length === 0 ? null : Math.min(...times);
}

/**
 * The events in the order they happened, however they arrived. Two sources report on their own time (a hook's line
 * can be read after the chat already said what came next), and a source can say the same thing twice: an event already
 * held is dropped by its id, and one that belongs before the newest is put in its place and the office worked out again
 * from there. Only the newest events are held, `KEPT` to twice that; one older than all of them, with a past already
 * let go, comes too late and is dropped.
 */
export type Timeline = {
  /** The office as of the events no longer held, and whether any have been let go yet. */
  base: Office;
  letGo: boolean;
  events: readonly ActivityEvent[];
  office: Office;
  /** How many events came too late to be placed. */
  late: number;
};

export const KEPT = 400;
export const emptyTimeline = (): Timeline => ({ base: { rooms: {} }, letGo: false, events: [], office: { rooms: {} }, late: 0 });

/** Before or after, by when it happened; within one source at the same instant, by its place in that source's stream. */
function before(a: ActivityEvent, b: ActivityEvent): boolean {
  const [ta, tb] = [timeOf(a), timeOf(b)];
  if (ta !== tb) return ta < tb;
  if (a.source !== b.source) return a.source < b.source;
  return a.seq !== b.seq ? a.seq < b.seq : a.id < b.id;
}

/** Lets the oldest events go once too many are held, however they came to be held: the office as of them becomes the new starting point. */
function trimmed(timeline: Timeline): Timeline {
  if (timeline.events.length <= KEPT * 2) return timeline;
  const gone = timeline.events.slice(0, timeline.events.length - KEPT);
  return { ...timeline, base: gone.reduce(applyEvent, timeline.base), letGo: true, events: timeline.events.slice(gone.length) };
}

export function addEvent(timeline: Timeline, e: ActivityEvent): Timeline {
  const { events } = timeline;
  if (events.some((held) => held.id === e.id)) return timeline;
  const newest = events.at(-1);
  if (newest === undefined || before(newest, e)) return trimmed({ ...timeline, events: [...events, e], office: applyEvent(timeline.office, e) });
  const oldest = events[0]!;
  // Older than everything held, with a past already let go: there is no telling where it would have gone.
  if (timeline.letGo && before(e, oldest)) return { ...timeline, late: timeline.late + 1 };
  const place = events.findIndex((held) => before(e, held));
  const sorted = [...events.slice(0, place), e, ...events.slice(place)];
  return trimmed({ ...timeline, events: sorted, office: sorted.reduce(applyEvent, timeline.base) });
}

/** The office that these events, in any order and with any repeats, come to. */
export const replay = (events: readonly ActivityEvent[]): Office => events.reduce(addEvent, emptyTimeline()).office;
