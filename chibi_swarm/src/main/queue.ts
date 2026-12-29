import type { Vendor } from '../contracts/activity.ts';
import { PUT_IN_MOST, type TurnEnd } from '../contracts/chat.ts';
import { HOLDS_ALL, QUEUE_MOST, type GoesOn, type Held, type QueuedWith, type QueueFile, type QueueItem, type QueueList, type QueueNews, type QueueRow, type QueueWhen, type QueueWhy } from '../contracts/queue.ts';
import { LATER_WORDS_MOST, type Later } from '../contracts/later.ts';
import { commandIn } from '../domain/commands.ts';
import { block } from '../domain/model-form.ts';
import { firstTime, LATE_MOST, nextTime } from '../domain/queue-time.ts';
import { clock as clockIn } from '../domain/quota-words.ts';
import type { KeptFile, Whence } from '../storage/kept-file.ts';
import { tr } from '../words/tr.ts';

/**
 * What the person has said for later, for each conversation, and when it goes out. It is here and not with the page:
 * the page begins anew with another language, and knows no whole path. How much is left to the models is not kept with a
 * sentence: it goes out by what the conversation has then, which the person sees over the input.
 */

/** Whether something could go out in a conversation just now. `busy`: something is under way. `spent`: nobody who may lead has allowance left. `not-yet`: that is not known yet. */
export type Way = 'free' | 'busy' | 'spent' | 'not-yet' | 'terminal' | 'gone';
export type QueueDeps = {
  readonly file: Pick<KeptFile<QueueFile> & Whence<QueueFile>, 'look' | 'write'>;
  now(): number;
  later(run: () => void, ms: number): () => void;
  newId(): string;
  way(chat: string): Way;
  /** Says it in the conversation, by the ways the person's own words go. `busy`, `all-busy` and `terminal`: later, by itself. `unknown` and `crashed`: nobody can tell. Null: it is said. `begins` is asked at the last moment, once: false, it was called off meanwhile. */
  send(chat: string, text: string, those: readonly QueuedWith[], begins: () => boolean): Promise<string | null>;
  /** Whether somebody is at work there who can be told something without being stopped: not where several speak at a meeting. */
  takesIn(chat: string): boolean;
  /** Tells it to the one at work there, who has it with their next step. Null: they have it. `gone`: this turn takes nothing any more. */
  putIn(chat: string, text: string, begins: () => boolean): Promise<string | null>;
  /** Has the conversation go on where `from` stopped. */
  goOn(chat: string, from: Vendor, begins: () => boolean): Promise<string | null>;
  /** Stops what is under way there. */
  stop(chat: string): void;
  told(lists: Readonly<Record<string, QueueNews>>): void;
  /** It has been looked at what is due: as time goes by, that is so by itself. */
  looked(): void;
};

/** So long is waited after an answer before the next one goes out: the person can see it end, and stop it. */
export const BREATH = 1500;
/** So long what is said while somebody is at work is still in the person's hands, to be changed or thrown away, before it goes to them. */
export const IN_HAND = 5000;
/** So long after an allowance is full again it is waited: the vendor's clock and this one are not the same. */
export const SURE = 20_000;
/** It is looked at least this often while something has a time: the computer may have slept, or its clock been set. */
const LOOK_MS = 30_000;
/** So long one that has gone out may take to begin: that the one before it is done is no news meanwhile. */
export const BEGINS = 10_000;
/** So often in a row a conversation is taken up again after the allowance ran out: more, and something else is wrong. */
export const TRIES_MOST = 3;
/** So long after one was handed on its answer is waited for, a program that starts slowly included: then nobody can tell any more. */
export const ANSWER_MOST = 5 * 60_000;
/** One that waited longer than this for allowance is not gone on with by itself any more: the person may have forgotten. */
const LONG_AGO = 24 * 60 * 60_000;
/** Of a long one the page is told this much. */
const SHOWN = 400;

type Live = { held: Held | null; items: QueueItem[]; goesOn: GoesOn | null };
/** One on its way out. `id`: null, the conversation is gone on with. `isGone`: it has been handed on. `isOff`: it was called off before that. `isOver`: the turn it began has ended already, before the word came that it was taken. */
type Flight = { readonly id: string | null; /** It goes to those at work, and no further than the end of that. */ readonly isTold: boolean; isGone: boolean; isOff: boolean; isOver: boolean };
/** One that the person wants said in the place of what is under way. `ended`: how that ended; null: it has not yet. */
type InPlace = { readonly id: string; ended: TurnEnd | null };
/** Said also where nothing waits: that a conversation does not go on by itself any more. */
const HELD_ALONE: ReadonlySet<Held> = new Set(['spent', 'not-sent']);
const clockOf = (at: number): string => clockIn(new Date(at));

/** What became of something the person asked for. `gone`: it is not there any more. `unkept`: it is done here, but is not on the disk: with the app closed before it is, it would be as it was. */
export type Done = 'gone' | 'unkept' | null;

export type Queue = {
  load(): Promise<void>;
  news(): Readonly<Record<string, QueueNews>>;
  /** `id`: what it is to be called; where one waits there by that name already, it is not put there again. */
  add(chat: string, text: string, those: readonly QueuedWith[], when: QueueWhen, id?: string): Promise<QueueWhy | null>;
  /** Those of a card, all of it or nothing: these are put there for their times, those taken out. */
  arrange(chat: string, puts: readonly Later[], takes: readonly string[]): Promise<QueueWhy | null>;
  /** Takes one out: all of it. */
  take(chat: string, id: string): Promise<{ readonly text: string; readonly with: readonly QueuedWith[]; readonly isKept: boolean } | null>;
  remove(chat: string, id: string): Promise<Done>;
  move(chat: string, id: string, by: -1 | 1): Promise<boolean>;
  /** Says this one in the place of what is under way. */
  now(chat: string, id: string): Promise<boolean>;
  /** Has what follows go out by itself, or hold until the person says so. */
  go(chat: string, on: boolean): Promise<boolean>;
  /** The person says there that the conversation goes on by itself where `from` stopped; null: that it does not. */
  setGoesOn(chat: string, from: Vendor | null): Promise<Done>;
  /** The setting for that was switched off: only where the person said so in the conversation itself it still does. */
  goesOnNoMore(): Promise<void>;
  /** The person pressed stop: nothing follows by itself, also where the answer has just ended. */
  stopped(chat: string): void;
  /** A turn is over. `out`: for want of allowance, with nobody to take over from this one; `goes`: whether it is to go on by itself then. */
  ended(chat: string, reason: TurnEnd, out: { readonly from: Vendor; readonly goes: boolean } | null): void;
  /** The person has said something there themselves. */
  spoken(chat: string): void;
  /** Something changed that what waits may have waited for. */
  look(): void;
  /** Whether something goes out there by itself, without the person, once what is under way is done, or has only just gone out. */
  follows(chat: string): boolean;
  /** Those with a time of their own, by the conversation, as the models are told of them. */
  timed(): Readonly<Record<string, readonly Later[]>>;
  /** When the next one with a time of its own goes out, by the conversation. */
  times(): ReadonlyMap<string, number>;
  /** The conversations in which something goes out by itself as soon as it can. */
  waiting(): readonly string[];
  /** The conversations that are gone: what waited there goes with them. */
  forget(chats: readonly string[]): void;
  /** Those of a project that is taken away: nothing goes out there by itself any more, also when it comes back. What was written stays. */
  leave(chats: readonly string[]): Promise<void>;
  /** Resolves when all is written that was changed. */
  stop(): Promise<void>;
};

export function createQueue(deps: QueueDeps): Queue {
  const lists = new Map<string, Live>();
  /** What goes with them, by their ids: only as long as the app is open. */
  const things = new Map<string, readonly QueuedWith[]>();
  /** Until when nothing goes out there, for the person to see the answer end. */
  const breath = new Map<string, number>();
  /** What is on its way out just now, by the conversation. */
  const flights = new Map<string, Flight>();
  /** When one last went out there and was taken, until that one is over. */
  const wentOut = new Map<string, number>();
  const works = new Set<Promise<void>>();
  const fly = (work: Promise<void>): void => {
    works.add(work);
    void work.finally(() => works.delete(work));
  };
  /** Those that the person wants said in the place of what is being stopped. */
  const inPlace = new Map<string, InPlace>();
  /** Those whose own time has come: what the others are held for is nothing to them. */
  const due = new Map<string, Set<string>>();
  /** Those that waited for allowance, and since when there is some again: null, there is none yet. */
  const spent = new Map<string, number | null>();
  /** Those that found every place taken when they last tried. */
  const crowded = new Set<string>();
  /** Those said while somebody is at work, until that is over, and since when each is to go to them without waiting for its end; null: it waits for that. */
  const saidIn = new Map<string, number | null>();
  /** How often it was gone on with there in a row. */
  const tries = new Map<string, number>();
  let cancel: (() => void) | null = null;
  let isStopped = false;
  let writing: Promise<boolean> = Promise.resolve(true);
  /** What the disk has is not what is here: it could not be written, and is tried again. */
  let isBehind = false;

  const listOf = (chat: string): Live => {
    const there = lists.get(chat);
    if (there !== undefined) return there;
    const anew: Live = { held: null, items: [], goesOn: null };
    lists.set(chat, anew);
    return anew;
  };
  /** Nothing is said of a conversation in which nothing waits. */
  const tidy = (chat: string, { items, goesOn, held }: Live): void => {
    if (items.length === 0 && goesOn === null && held === null) lists.delete(chat);
  };
  const isNext = ({ when }: QueueItem): boolean => when.is === 'next';
  const isLost = (item: QueueItem): boolean => item.had > 0 && !things.has(item.id);
  const isFlying = (chat: string, item: QueueItem): boolean => flights.get(chat)?.id === item.id;
  const rowOf = (chat: string, item: QueueItem, soon: boolean): QueueRow => ({ id: item.id, text: item.text.length > SHOWN ? `${item.text.slice(0, SHOWN)}…` : item.text, with: (things.get(item.id) ?? []).map(({ name }) => name), lost: isLost(item), unsure: item.out && !isFlying(chat, item), soon, when: item.when, missed: item.missed });
  const news = (): Readonly<Record<string, QueueNews>> =>
    // One that has been handed on is in the conversation in a moment: it does not stand in both.
    Object.fromEntries(
      [...lists].map(([chat, list]) => {
        const { those: told, isShut } = allToTell(chat, list);
        return [chat, { held: list.held, goesOn: list.goesOn, ...(isShut && { behind: true }), items: list.items.filter((item) => !(isFlying(chat, item) && flights.get(chat)!.isGone)).map((item) => rowOf(chat, item, told.includes(item))) }];
      }),
    );

  /** Tells the page and writes it down, one after the other. Resolves with whether it is on the disk; what is not is still here, and is written with the next look. */
  const changed = (): Promise<boolean> => {
    for (const [chat, list] of lists) {
      // Only what follows an answer is ever held; that a conversation does not go on by itself any more is to be seen all the same.
      if (list.held !== null && !HELD_ALONE.has(list.held) && !list.items.some(isNext)) list.held = null;
      if (list.items.length === 0 && list.goesOn === null && list.held === null) lists.delete(chat);
    }
    deps.told(news());
    setTimer();
    const value: QueueFile = { v: 1, lists: [...lists].map(([chat, { held, items, goesOn }]): QueueList => ({ chat, held, items: [...items], goesOn })) };
    return (writing = writing
      .then(() => deps.file.write(value))
      .then(
        () => !(isBehind = false),
        () => !(isBehind = true),
      )
      .finally(() => {
        // Also where nothing waits any more: that is what the disk does not know.
        if (isBehind) setTimer();
      }));
  };

  const timeOf = ({ when }: QueueItem): number => (when.is === 'at' ? Date.parse(when.at) : Infinity);
  const times = (): ReadonlyMap<string, number> => new Map([...lists].map(([chat, { items }]): [string, number] => [chat, Math.min(...items.map(timeOf))]).filter(([, at]) => at !== Infinity));
  const timed = (): Readonly<Record<string, readonly Later[]>> =>
    Object.fromEntries(
      [...lists].flatMap(([chat, { items }]) => {
        const those = items.flatMap(({ id, text, when }): Later[] => (when.is === 'at' ? [{ id, text: block(text, LATER_WORDS_MOST) || '…', at: when.at, every: when.every }] : []));
        return those.length === 0 ? [] : [[chat, those]];
      }),
    );
  function setTimer(): void {
    cancel?.();
    cancel = null;
    if (isStopped) return;
    const at = deps.now();
    const waits = [...[...breath.values()].filter((until) => until > at), ...[...spent.values()].flatMap((since) => (since === null ? [] : [since + SURE])).filter((until) => until > at)].map((until) => Math.min(LOOK_MS, until - at));
    for (const [chat, list] of lists) {
      // While it takes a breath there, that is waited for already.
      const one = (breath.get(chat) ?? 0) > at ? null : toTell(chat, list);
      if (one !== null) waits.push(Math.min(IN_HAND, Math.max(0, inHandUntil(one) - at)));
    }
    const next = Math.min(...times().values());
    if (next !== Infinity) waits.push(Math.min(LOOK_MS, Math.max(0, next - at)));
    else if (isBehind || [...lists.values()].some(({ held, items, goesOn }) => goesOn !== null || (held === null && items.length > 0))) waits.push(LOOK_MS);
    if (waits.length > 0) cancel = deps.later(look, Math.min(...waits));
  }

  /** Those whose time has come go before the others; of one that comes again and again its next time stays in the list. */
  function bringDue(chat: string, list: Live): boolean {
    const at = deps.now();
    const those = list.items.filter((item) => timeOf(item) <= at);
    if (those.length === 0) return false;
    const goes: QueueItem[] = [];
    for (const item of those) {
      const { when } = item;
      if (when.is !== 'at') continue;
      const was = Date.parse(when.at);
      const late = at - was > LATE_MOST;
      const next = nextTime(was, when.every, at, item.clock);
      if (next === null) {
        list.items.splice(list.items.indexOf(item), 1);
        goes.push({ ...item, when: { is: 'next' }, missed: late ? when.at : null });
        if (late) list.held ??= 'missed';
        continue;
      }
      list.items[list.items.indexOf(item)] = { ...item, when: { ...when, at: new Date(next).toISOString() }, missed: late ? when.at : null };
      // Where the one before it still waits, the same words are not said twice in a row.
      if (late || list.items.some(({ of }) => of === item.id)) continue;
      const id = deps.newId();
      const with_ = things.get(item.id);
      if (with_ !== undefined) things.set(id, with_);
      goes.push({ ...item, id, when: { is: 'next' }, missed: null, clock: null, of: item.id });
    }
    list.items.unshift(...goes);
    const own = goes.filter(({ missed }) => missed === null).map(({ id }) => id);
    if (own.length > 0) due.set(chat, new Set([...(due.get(chat) ?? []), ...own]));
    return true;
  }

  /** The one that is to go in the place of what is being stopped, if it is still there. */
  const wanted = (chat: string, list: Live | undefined): QueueItem | null => list?.items.find(({ id }) => id === inPlace.get(chat)?.id) ?? null;
  /** The one that goes out next there, if one does. */
  function ready(chat: string, list: Live): QueueItem | null {
    const asked = wanted(chat, list);
    if (asked !== null || list.goesOn !== null) return asked;
    const own = list.items.find(({ id }) => due.get(chat)?.has(id) === true);
    if (own !== undefined || list.held !== null) return own ?? null;
    return list.items.find(isNext) ?? null;
  }
  /** Those that go to the ones at work there, one after the other: none past one before it that waits for the end of that (`isShut`: there is one). */
  function allToTell(chat: string, list: Live): { readonly those: readonly QueueItem[]; readonly isShut: boolean } {
    if (list.goesOn !== null || inPlace.has(chat) || !deps.takesIn(chat) || (list.held !== null && HOLDS_ALL.has(list.held))) return { those: [], isShut: false };
    // What is held is from before this turn: what was said since goes past it.
    const those = list.items.filter((item) => isNext(item) && due.get(chat)?.has(item.id) !== true && (list.held === null || saidIn.has(item.id)));
    const end = those.findIndex(({ id }) => saidIn.get(id) == null);
    return { those: end < 0 ? those : those.slice(0, end), isShut: end >= 0 };
  }
  const toTell = (chat: string, list: Live): QueueItem | null => (flights.has(chat) ? null : (allToTell(chat, list).those[0] ?? null));
  const inHandUntil = ({ id }: QueueItem): number => (saidIn.get(id) ?? 0) + IN_HAND;
  /** It has no way of its own any more past what the others wait for. */
  const letGo = (chat: string, id: string): void => {
    if (inPlace.get(chat)?.id === id) inPlace.delete(chat);
    due.get(chat)?.delete(id);
  };

  /** Until it is handed on, whatever is on its way out can be called off. */
  const callOff = (chat: string): void => {
    const flight = flights.get(chat);
    if (flight !== undefined && !flight.isGone) flight.isOff = true;
  };
  /** Asked at the last moment: whether it is still to go. From then on it is out of these hands. */
  const begins = (flight: Flight) => (): boolean => {
    if (flight.isOff || isStopped) return false;
    flight.isGone = true;
    deps.told(news());
    return true;
  };
  /** Hands it on, and has the word of what became of it: where none comes, that nobody can tell. What is not handed on by then never is. */
  const answered = (flight: Flight, hand: () => Promise<string | null>): Promise<string | null> =>
    new Promise((resolve) => {
      const enough = deps.later(() => {
        flight.isOff ||= !flight.isGone;
        resolve('unknown');
      }, ANSWER_MOST);
      void hand()
        .catch(() => 'unknown')
        .then((why) => {
          enough();
          resolve(why);
        });
    });
  /** Whether nobody can tell if it got there: it was handed on, and no word of it came, or the one it was handed to went down. */
  const isUnsure = (flight: Flight, why: string | null): boolean => flight.isGone && (why === 'unknown' || why === 'crashed');
  /** Changes the one with this id where it stands, if it still does. */
  const put = (list: Live | undefined, id: string, part: Partial<QueueItem>): QueueItem | null => {
    const at = list?.items.findIndex((one) => one.id === id) ?? -1;
    return list === undefined || at < 0 ? null : (list.items[at] = { ...list.items[at]!, ...part });
  };

  async function sendOne(chat: string, item: QueueItem): Promise<void> {
    if (isLost(item)) {
      listOf(chat).held = 'files';
      letGo(chat, item.id);
      return void changed();
    }
    const flight: Flight = { id: item.id, isTold: false, isGone: false, isOff: false, isOver: false };
    flights.set(chat, flight);
    crowded.delete(chat);
    // Written down first: with the app gone in the middle of it, the person is asked rather than something said twice, or lost.
    put(lists.get(chat), item.id, { out: true });
    const isKept = await changed();
    const why = !isKept ? 'not-kept' : await answered(flight, () => deps.send(chat, item.text, things.get(item.id) ?? [], begins(flight)));
    flights.delete(chat);
    const list = lists.get(chat);
    if (why === null) {
      if (!flight.isOver) wentOut.set(chat, deps.now());
      letGo(chat, item.id);
      things.delete(item.id);
      if (list !== undefined) list.items = list.items.filter(({ id }) => id !== item.id);
      return void (await changed());
    }
    // Whether it got there only the conversation tells then.
    const still = put(list, item.id, { out: isUnsure(flight, why) });
    if (list === undefined || still === null) return setTimer();
    if (why === 'busy' || why === 'all-busy' || why === 'terminal') {
      if (why === 'all-busy') crowded.add(chat);
      breath.set(chat, deps.now() + (why === 'all-busy' ? LOOK_MS : BREATH));
    } else if (!flight.isOff && !isStopped) {
      letGo(chat, item.id);
      list.held ??= 'not-sent';
    }
    await changed();
  }

  /** Tells it to those at work there. What they do not take any more goes out after that, like what has something attached. */
  async function tellOne(chat: string, item: QueueItem): Promise<void> {
    const flight: Flight = { id: item.id, isTold: true, isGone: false, isOff: false, isOver: false };
    flights.set(chat, flight);
    // Written down first, as for one that is sent.
    put(lists.get(chat), item.id, { out: true });
    const isKept = await changed();
    // It is taken when they come to it, or else when that is over: however long that is.
    const why = !isKept ? 'not-kept' : flight.isOff ? 'called-off' : await deps.putIn(chat, item.text, begins(flight)).catch(() => 'unknown');
    flights.delete(chat);
    const list = lists.get(chat);
    // They take it no more: it waits for the end of that, unless that is over already.
    if (why === null) saidIn.delete(item.id);
    else if (why !== 'called-off' && saidIn.has(item.id)) saidIn.set(item.id, null);
    if (why === null) {
      letGo(chat, item.id);
      if (list !== undefined) list.items = list.items.filter(({ id }) => id !== item.id);
    } else if (put(list, item.id, { out: isUnsure(flight, why) }) !== null && isUnsure(flight, why) && !isStopped) list!.held ??= 'not-sent';
    await changed();
    lookSoon();
  }

  async function goOnAgain(chat: string, list: Live): Promise<void> {
    const { goesOn } = list;
    if (goesOn === null) return;
    const flight: Flight = { id: null, isTold: false, isGone: false, isOff: false, isOver: false };
    flights.set(chat, flight);
    crowded.delete(chat);
    tries.set(chat, goesOn.tries + 1);
    const mine: GoesOn = { ...goesOn, out: true };
    list.goesOn = mine;
    const isKept = await changed();
    const why = !isKept ? 'not-kept' : await answered(flight, () => deps.goOn(chat, goesOn.from, begins(flight)));
    flights.delete(chat);
    if (why === null && !flight.isOver) wentOut.set(chat, deps.now());
    const now = lists.get(chat);
    // Called off meanwhile, or the conversation is gone; or the allowance ran out again already, and it goes on once more after that.
    if (now === undefined || now.goesOn !== mine) return setTimer();
    // A terminal was opened there just then: what is said in it decides. Not handed on in time, or before the app was closed: nothing of it is lost.
    const isLater = why === 'all-busy' || why === 'terminal' || (why !== null && !flight.isGone && (flight.isOff || isStopped));
    // Where something else is under way there by now, what that comes to decides.
    now.goesOn = isLater ? goesOn : null;
    if (isLater) {
      if (why === 'all-busy') crowded.add(chat);
      breath.set(chat, deps.now() + LOOK_MS);
    } else if (why !== null && why !== 'busy') now.held = 'not-sent';
    await changed();
  }

  function look(): void {
    if (isStopped) return;
    const at = deps.now();
    let isNew = isBehind;
    for (const [chat, list] of lists) {
      isNew = bringDue(chat, list) || isNew;
      const until = breath.get(chat) ?? 0;
      // No breath is longer than this: the clock was set back.
      if (flights.has(chat) || (until > at && until - at <= LOOK_MS)) continue;
      breath.delete(chat);
      const way = deps.way(chat);
      const told = way === 'busy' ? toTell(chat, list) : null;
      // No longer than that in any case: the clock was set back.
      if (told !== null && (inHandUntil(told) <= at || inHandUntil(told) - at > IN_HAND)) {
        fly(tellOne(chat, told));
        continue;
      }
      const item = ready(chat, list);
      if (item === null && list.goesOn === null) continue;
      if (way !== 'free') {
        if (way === 'spent') spent.set(chat, null);
        if (way === 'terminal' && item !== null) {
          letGo(chat, item.id);
          [list.held, isNew] = ['terminal', true];
        }
        continue;
      }
      if (spent.has(chat) || list.goesOn !== null) {
        const since = Math.min(spent.get(chat) ?? at, at);
        spent.set(chat, since);
        if (at - since < SURE) continue;
        spent.delete(chat);
      }
      fly(item !== null ? sendOne(chat, item) : goOnAgain(chat, list));
    }
    if (isNew) void changed();
    else setTimer();
    deps.looked();
  }

  /** Until the next look, which is at once when nothing has to be waited for. */
  const lookSoon = (): void => void Promise.resolve().then(look);

  /** Nothing of it goes out by itself any more, by its time or otherwise: what was written stays, for the person to say. */
  const disarmed = (items: readonly QueueItem[]): QueueItem[] => items.map((item) => ({ ...item, when: { is: 'next' }, missed: null, clock: null, of: null }));

  return {
    async load() {
      const { value, isSpare } = await deps.file.look();
      for (const { chat, held, items, goesOn } of value.lists) {
        // The spare copy does not know what was sent or taken back last: nothing goes out by it.
        const those = isSpare ? disarmed(items) : [...items];
        // Whatever was to follow an answer waits for the person: the app was closed in between, and nobody knows how that ended.
        const waits = those.some(isNext);
        // One that was to go on by itself long ago is left alone: by now the person may have thought of something else. Nor is it done again where it may have been.
        const stillGoes = goesOn !== null && !isSpare && !goesOn.out && deps.now() - Date.parse(goesOn.since) <= LONG_AGO ? goesOn : null;
        lists.set(chat, { held: waits ? (held ?? 'restart') : held !== null && HELD_ALONE.has(held) ? held : null, items: those, goesOn: stillGoes });
      }
      deps.told(news());
      setTimer();
    },
    news,
    async add(chat, text, those, when, id = deps.newId()) {
      if (deps.way(chat) === 'gone') return 'gone';
      const list = listOf(chat);
      if (list.items.some((one) => one.id === id)) return null;
      const refuse = (why: QueueWhy): QueueWhy => (tidy(chat, list), why);
      if (list.items.filter(({ of }) => of === null).length >= QUEUE_MOST) return refuse('full');
      if (text.trim() === '' && those.length === 0) return refuse('refused');
      const item = itemOf(id, text, those.length, when);
      if (item === null) return refuse('past');
      if (those.length > 0) things.set(item.id, those);
      // That it did not go on by itself was before this: it is nothing for this one to wait for.
      if (when.is === 'next' && list.held !== null && HELD_ALONE.has(list.held) && !list.items.some(isNext)) list.held = null;
      list.items.push(item);
      if (when.is === 'next' && deps.way(chat) === 'busy') saidIn.set(item.id, those.length === 0 && commandIn(item.text) === null && item.text.length <= PUT_IN_MOST && deps.takesIn(chat) ? deps.now() : null);
      const isKept = await changed();
      const there = lists.get(chat);
      if (!isKept && there?.items.some(({ id }) => id === item.id) === true && !isFlying(chat, item)) {
        // It would be lost with the app closed: rather it stays with the person.
        there.items = there.items.filter(({ id }) => id !== item.id);
        things.delete(item.id);
        letGo(chat, item.id);
        void changed();
        return 'not-kept';
      }
      lookSoon();
      return null;
    },
    async arrange(chat, puts, takes) {
      if (deps.way(chat) === 'gone') return 'gone';
      const list = listOf(chat);
      const goes = puts.filter(({ id }) => !list.items.some((one) => one.id === id)).map(({ id, text, at, every }) => itemOf(id, inWords(text), 0, { is: 'at', at, every }));
      const all = goes.filter((item) => item !== null);
      const left = list.items.filter(({ id, of }) => of === null && !takes.includes(id)).length + all.length;
      const why = all.length < goes.length ? 'past' : left > QUEUE_MOST ? 'full' : null;
      if (why !== null) {
        tidy(chat, list);
        return why;
      }
      const was = takes.flatMap((id) => list.items.filter((one) => one.id === id).map((item) => ({ item, those: things.get(id) }))).filter(({ item }) => drop(chat, item.id));
      list.items.push(...all);
      if (await changed()) {
        lookSoon();
        return null;
      }
      if (deps.way(chat) === 'gone') return 'gone';
      // What the disk did not take is not so here either: it is all as it was, but for one that is on its way out by now.
      const there = listOf(chat);
      there.items = [...was.map(({ item }) => item), ...there.items.filter((one) => isFlying(chat, one) || !all.some(({ id }) => id === one.id))];
      for (const { item, those } of was) if (those !== undefined) things.set(item.id, those);
      void changed();
      return 'not-kept';
    },
    async take(chat, id) {
      const [item, those] = [lists.get(chat)?.items.find((one) => one.id === id), things.get(id) ?? []];
      if (item === undefined) return null;
      const done = await gone(chat, id);
      return done === 'gone' ? null : { text: item.text, with: those, isKept: done === null };
    },
    remove: gone,
    async move(chat, id, by) {
      const list = lists.get(chat);
      const at = list?.items.findIndex((one) => one.id === id) ?? -1;
      if (list === undefined || at < 0) return false;
      // Among those that follow one another: one for a time has no place among them.
      const others = list.items.flatMap((one, index) => (isNext(one) ? [index] : []));
      const to = others[others.indexOf(at) + by];
      if (!isNext(list.items[at]!) || to === undefined) return false;
      [list.items[at], list.items[to]] = [list.items[to]!, list.items[at]!];
      await changed();
      return true;
    },
    async now(chat, id) {
      // One for a time has its time.
      if (lists.get(chat)?.items.some((one) => one.id === id && isNext(one)) !== true) return false;
      putInPlace(chat, id);
      return true;
    },
    async go(chat, on) {
      const list = lists.get(chat);
      if (list === undefined) return false;
      if (!on) {
        // That it goes on once there is allowance has its own button.
        if (flights.get(chat)?.id !== null) callOff(chat);
        list.held = 'paused';
        inPlace.delete(chat);
        due.delete(chat);
        await changed();
        return true;
      }
      list.held = null;
      list.items = list.items.map((item) => (isNext(item) && !isFlying(chat, item) ? { ...item, missed: null, out: false } : item));
      breath.delete(chat);
      await changed();
      look();
      return true;
    },
    async setGoesOn(chat, from) {
      if (deps.way(chat) === 'gone') return 'gone';
      const list = listOf(chat);
      if (flights.get(chat)?.id === null) callOff(chat);
      list.goesOn = from !== null ? { from, since: new Date(deps.now()).toISOString(), tries: 0, asked: true, out: false } : null;
      if (from !== null && list.held !== null && HELD_ALONE.has(list.held)) list.held = null;
      tries.delete(chat);
      spent.delete(chat);
      const isKept = await changed();
      if (from !== null) lookSoon();
      return isKept ? null : 'unkept';
    },
    async goesOnNoMore() {
      const those = [...lists].filter(([, { goesOn }]) => goesOn !== null && !goesOn.asked);
      for (const [chat, list] of those) {
        if (flights.get(chat)?.id === null) callOff(chat);
        list.goesOn = null;
      }
      if (those.length > 0) await changed();
    },
    stopped(chat) {
      callOff(chat);
      inPlace.delete(chat);
      due.delete(chat);
      const list = lists.get(chat);
      if (list === undefined) return;
      list.goesOn = null;
      // They go to nobody at work any more.
      for (const { id } of list.items) saidIn.delete(id);
      if (list.items.some(isNext)) list.held = 'stopped';
      void changed();
    },
    ended(chat, reason, out) {
      if (isStopped) return;
      wentOut.delete(chat);
      const [list, flight] = [lists.get(chat), flights.get(chat)];
      // From here on each goes out by itself, and has an answer of its own.
      const wasSaid = (list?.items ?? []).filter(({ id }) => saidIn.delete(id)).length > 0;
      if (flight?.isTold === true) callOff(chat);
      if (flight?.isGone === true) flight.isOver = true;
      if (reason === 'completed') tries.delete(chat);
      const asked = wanted(chat, list);
      if (asked === null) inPlace.delete(chat);
      else if (!isFlying(chat, asked)) {
        // They want something else done now, whatever became of this.
        inPlace.get(chat)!.ended = reason;
        return lookSoon();
      }
      if (out !== null) {
        const often = tries.get(chat) ?? 0;
        const there = listOf(chat);
        if (often >= TRIES_MOST) there.held = 'spent';
        else if (out.goes) there.goesOn = { from: out.from, since: new Date(deps.now()).toISOString(), tries: often, asked: false, out: false };
        else if (there.items.some(isNext)) there.held ??= 'failed';
        return void changed();
      }
      if (list === undefined) return;
      // Something else was said there since the allowance ran out, and is over now: that was gone on with.
      const wentOn = list.goesOn !== null;
      list.goesOn = null;
      if (reason === 'completed') breath.set(chat, deps.now() + BREATH);
      else due.delete(chat);
      const holds = reason !== 'completed' && list.items.some(isNext);
      if (holds) list.held = reason;
      if (wentOn || holds) return void changed();
      if (wasSaid) deps.told(news());
      setTimer();
    },
    spoken(chat) {
      tries.delete(chat);
      spent.delete(chat);
      const list = lists.get(chat);
      if (list === undefined) return;
      // They have gone on there themselves: nothing is left to be gone on with.
      if (flights.get(chat)?.id === null) callOff(chat);
      const isOver = list.held !== null && HELD_ALONE.has(list.held) && !list.items.some(isNext);
      if (list.goesOn === null && !isOver) return;
      list.goesOn = null;
      if (isOver) list.held = null;
      void changed();
    },
    look: lookSoon,
    follows(chat) {
      const list = lists.get(chat);
      const since = deps.now() - (wentOut.get(chat) ?? -Infinity);
      return flights.has(chat) || (since >= 0 && since <= BEGINS) || (list !== undefined && ready(chat, list) !== null);
    },
    timed,
    times,
    waiting: () => [...lists].flatMap(([chat, list]) => (!crowded.has(chat) && (flights.has(chat) || list.goesOn !== null || ready(chat, list) !== null) ? [chat] : [])),
    forget(chats) {
      let had = false;
      for (const chat of chats) {
        callOff(chat);
        for (const { id } of lists.get(chat)?.items ?? []) things.delete(id);
        had = lists.delete(chat) || had;
        unknow(chat);
      }
      if (had) void changed();
    },
    async leave(chats) {
      const those = chats.flatMap((chat) => lists.get(chat) ?? []);
      for (const chat of chats) {
        callOff(chat);
        unknow(chat);
      }
      for (const list of those) Object.assign(list, { items: disarmed(list.items), goesOn: null, held: 'paused' } satisfies Live);
      if (those.length > 0) await changed();
    },
    async stop() {
      isStopped = true;
      cancel?.();
      cancel = null;
      // One that is on its way out and is not taken any more is put back first.
      await Promise.allSettled([...works]);
      await writing;
      // Once more, for what the disk did not take: the next start goes by it.
      if (isBehind) await changed();
    },
  };

  /** One as it waits there; null: its time is over. */
  /** What a model wrote down for later is said in words when its time comes: only what the person writes themselves is a command. */
  function inWords(text: string): string {
    return commandIn(text) === null ? text : tr`請做這件事：${text.trim()}`;
  }
  function itemOf(id: string, text: string, had: number, when: QueueWhen): QueueItem | null {
    const item = { id, text: text.trim(), had, missed: null, of: null, out: false };
    if (when.is === 'next') return { ...item, when, clock: null };
    const at = firstTime(Date.parse(when.at), when.every);
    if (at <= deps.now() && when.every === 'once') return null;
    const clock = when.every === 'once' ? null : clockOf(at);
    return { ...item, when: { ...when, at: new Date(at <= deps.now() ? nextTime(at, when.every, deps.now(), clock)! : at).toISOString() }, clock };
  }
  async function gone(chat: string, id: string): Promise<Done> {
    return !drop(chat, id) ? 'gone' : (await changed()) ? null : 'unkept';
  }
  /** Takes one out of the list, unless it is out already. */
  function drop(chat: string, id: string): boolean {
    const [list, flight, asked] = [lists.get(chat), flights.get(chat), inPlace.get(chat)];
    if (list === undefined || !list.items.some((one) => one.id === id) || (flight?.id === id && flight.isGone)) return false;
    if (flight?.id === id) callOff(chat);
    // One whose time has come stays when the one that comes again and again is taken away, and is one like any other from then on.
    list.items = list.items.flatMap((one) => (one.id === id ? [] : [one.of === id ? { ...one, of: null } : one]));
    // What was under way was stopped for this one alone: the others are held, as after any stop.
    if (asked?.id === id && asked.ended !== null && asked.ended !== 'completed' && list.items.some(isNext)) list.held ??= asked.ended;
    // With the last of them gone, nothing is left that could not be sent.
    if (list.held === 'not-sent' && !list.items.some(isNext)) list.held = null;
    things.delete(id);
    letGo(chat, id);
    return true;
  }
  function unknow(chat: string): void {
    for (const map of [breath, inPlace, due, spent, tries, wentOut]) map.delete(chat);
    crowded.delete(chat);
  }
  function putInPlace(chat: string, id: string): void {
    // One that is on its way out is not stopped for itself.
    if (!isNextThere(chat, id) || flights.get(chat)?.id === id) return;
    if (inPlace.get(chat)?.id !== id) inPlace.set(chat, { id, ended: null });
    breath.delete(chat);
    // Those who are stopped are told nothing more.
    if (flights.get(chat)?.isTold === true) callOff(chat);
    if (deps.way(chat) === 'busy') deps.stop(chat);
    else lookSoon();
  }
  function isNextThere(chat: string, id: string): boolean {
    return lists.get(chat)?.items.some((one) => one.id === id && isNext(one)) === true;
  }
}
