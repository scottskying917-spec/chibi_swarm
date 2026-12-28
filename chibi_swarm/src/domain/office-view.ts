import { VENDORS, type ActivityEvent, type Vendor } from '../contracts/activity.ts';
import { CREW_TOLD, type Attention, type DeskNews, type OutsideAt, type RoomNews } from '../contracts/app-api.ts';
import { markOf } from '../contracts/plain-text.ts';
import { deskView, frontOf, type Desk, type Office, type Room, type Work } from './office.ts';

/**
 * What the page is told of the office, project by project, and what in it calls the person: worked out from the office
 * alone. The words and the ids of the work itself stay behind; what goes out is what each of the four shows, and in a few words what its helpers are to do.
 */

const NO_DESK: Desk = { works: [], helpers: [], foretold: [] };
/** How many helpers beside one desk are told of. */
const HELPERS_TOLD = 200;
const roomIn = (office: Office, key: string): Room | null => (Object.hasOwn(office.rooms, key) ? office.rooms[key]! : null);

/** One project's room as the page draws it. `chatOf`: the conversation of the app's own that an agent works in, by the agent's key. `whereIs`: where one works that is in none. */
export function roomNews(office: Office, project: string, chatOf: (actor: string) => string | null, whereIs: (actor: string) => OutsideAt = () => 'window'): RoomNews {
  const room = roomIn(office, project);
  const desks = Object.fromEntries(
    VENDORS.map((vendor): [Vendor, DeskNews] => {
      const desk = room?.desks[vendor] ?? NO_DESK;
      const front = frontOf(desk);
      const crew = desk.helpers.slice(0, CREW_TOLD).map(({ actor, does }) => ({ id: markOf(actor), does }));
      return [vendor, { shown: deskView(desk), helpers: Math.min(HELPERS_TOLD, desk.helpers.length), ...(crew.length > 0 && { crew }), chat: front === null ? null : chatOf(front.actor), result: front !== null && overOnceSeen(front) ? front.result : null }];
    }),
  ) as Record<Vendor, DeskNews>;
  return { project, desks, attention: attentionOf(Object.values(desks)), outside: outsideOf(room, whereIs) };
}

/** Whether a work is under way: someone is at it, or it waits for the person's word. One whose allowance ran out is not. */
const isUnderWay = (work: Work): boolean => work.character.live !== null || (work.character.call === 'need' && !overOnceSeen(work));

/**
 * Who is at work in a room outside the app's own conversations, also one whose desk shows something else in front. What
 * is done for another is where that one is: whoever had it begun.
 */
function outsideOf(room: Room | null, whereIs: (actor: string) => OutsideAt): RoomNews['outside'] {
  const works = worksOf(room).filter(([, work]) => work.source === 'hook');
  const helpers = Object.values(room?.desks ?? {}).flatMap((desk) => [...desk.helpers, ...desk.foretold]);
  const askerOf = (actor: string): string | null => (helpers.find((one) => one.actor === actor) ?? works.find(([, work]) => work.actor === actor)?.[1])?.parent ?? null;
  const firstOf = (work: Work): string => {
    const passed = new Set<string>();
    let first = work.actor;
    for (let asker = work.parent; asker !== null && !passed.has(asker); asker = askerOf(asker)) passed.add((first = asker));
    return first;
  };
  return VENDORS.flatMap((vendor) => {
    const at = new Set(works.filter(([whose, work]) => whose === vendor && isUnderWay(work)).map(([, work]) => whereIs(firstOf(work))));
    return at.size === 0 ? [] : [{ vendor, at: at.size === 1 ? [...at][0]! : 'either' }];
  });
}

/** Whether what a work shows is over for the person having seen it: a result, or word that the allowance ran out. A request to allow something is not. */
const overOnceSeen = ({ character: { call, asks } }: Work): boolean => call === 'done' || (call === 'need' && asks.every((ask) => ask.kind === 'limit'));

/** What a project's tab says: what waits for the person comes before what is under way, and that before what is done to look at. What ended without being done is the person's to look into. */
export function attentionOf(desks: readonly Pick<DeskNews, 'shown'>[]): Attention | null {
  if (desks.some(({ shown }) => shown.call === 'need')) return 'need';
  if (desks.some(({ shown }) => shown.call === null && shown.mood !== null)) return 'work';
  if (desks.some(({ shown }) => shown.failed)) return 'need';
  return desks.some(({ shown }) => shown.call === 'done') ? 'done' : null;
}

/** How long everything in a project has to stay done before the person is called: one turn ending and the next beginning is no end. */
export const SETTLE_MS = 2500;

/** What a project's calls were reckoned from the last time: the requests already called for, the results already called for, and since when all of it has been done. */
export type Watch = { readonly asks: ReadonlySet<string>; readonly told: ReadonlySet<string>; readonly doneSince: number | null };
/** `failed`: nothing is asked; everything is over, and this one ended without what was asked having been done. */
export type Ring = { readonly ring: 'need' | 'done'; readonly failed: boolean; readonly vendor: Vendor; /** The agent whose work it is. */ readonly actor: string; /** All that is new is that its allowance ran out. */ readonly spent?: true };

const worksOf = (room: Room | null): [Vendor, Work][] => (room === null ? [] : VENDORS.flatMap((vendor) => (room.desks[vendor]?.works ?? []).map((work): [Vendor, Work] => [vendor, work])));

/** A project's watch as it begins, with nothing to call for: what waited or was done before the app was opened is on the screen and calls nobody. */
export function beginWatch(office: Office, project: string): Watch {
  const works = worksOf(roomIn(office, project));
  return { asks: new Set(works.flatMap(([, work]) => askKeys(work))), told: new Set(works.flatMap(([, work]) => (hasEnded(work) ? [resultKey(work)] : []))), doneSince: null };
}
const askKey = (work: Work, ask: Work['character']['asks'][number]): string => `${work.actor} ${ask.by ?? ''} ${ask.id}`;
const askKeys = (work: Work): string[] => work.character.asks.map((ask) => askKey(work, ask));
const resultKey = (work: Work): string => `${work.actor} ${work.result}`;
const isDone = (work: Work): boolean => work.character.call === 'done';
/** Whether a work's turn is over, also when that does not show yet: a failure is acted out first, and the last word given its time. */
const hasEnded = ({ character }: Work): boolean => character.call === 'done' || character.live?.ending === true || (character.waits !== null && character.waits.until !== null);

/**
 * What the person is to be called for in a project at `now`. There are two kinds and no more: something new waits for
 * the person (once for each request, one ring for each work that asks), and everything in the project is done: nobody at
 * work, no helper out, nothing waiting, for `SETTLE_MS`, with a result not called for yet. When one of those results is
 * that it was not done after all, that is what the person is called for. `due`: when to look again if nothing is heard till then.
 */
export function attend(watch: Watch, office: Office, project: string, now: number): { watch: Watch; rings: Ring[]; due: number | null } {
  const room = roomIn(office, project);
  const works = worksOf(room);
  const asks = new Set(works.flatMap(([, work]) => askKeys(work)));
  const rings = works.flatMap(([vendor, work]): Ring[] => {
    const fresh = work.character.asks.filter((ask) => !watch.asks.has(askKey(work, ask)));
    return fresh.length === 0 ? [] : [{ ring: 'need', failed: false, vendor, actor: work.actor, ...(fresh.every(({ kind }) => kind === 'limit') && { spent: true }) }];
  });

  // One whose allowance ran out holds nobody up: the person was called for it, and what the others did is done all the same.
  const busy = works.some(([, work]) => isUnderWay(work)) || (room !== null && Object.values(room.desks).some((desk) => desk.helpers.length > 0));
  const done = works.filter(([, work]) => isDone(work) && !watch.told.has(resultKey(work)));
  if (busy || done.length === 0) return { watch: { asks, told: watch.told, doneSince: null }, rings, due: null };
  const doneSince = watch.doneSince ?? now;
  if (now < doneSince + SETTLE_MS) return { watch: { asks, told: watch.told, doneSince }, rings, due: doneSince + SETTLE_MS };
  const failed = done.findLast(([, work]) => work.character.failed);
  const [vendor, { actor }] = failed ?? done.at(-1)!;
  rings.push({ ring: failed === undefined ? 'done' : 'need', failed: failed !== undefined, vendor, actor });
  return { watch: { asks, told: new Set(works.flatMap(([, work]) => (isDone(work) ? [resultKey(work)] : []))), doneSince: null }, rings, due: null };
}

/** How long an agent may say nothing before it is taken to be gone: at work, and waiting for the person's answer. */
export const SILENT_MS = 30 * 60_000;
export const SILENT_WAITING_MS = 12 * 60 * 60_000;

/**
 * The events that put away the agents not heard of for too long: a program that was closed says nothing. They end
 * without a result, so nobody is called for them. So do the helpers of one that is done already: their leaving can go
 * unheard. (While the one they help is at work they go when it does.) Only work outside the app is put away so: of its
 * own conversations the chat host says when they end, however long one thing in them takes. `due`: when the next one will
 * have been silent too long.
 */
export function silenced(office: Office, now: number): { events: ActivityEvent[]; due: number | null } {
  const events: ActivityEvent[] = [];
  let due: number | null = null;
  for (const room of Object.values(office.rooms)) {
    for (const [vendor, work] of worksOf(room)) {
      if (work.source === 'chat') continue;
      const atRest = work.character.live === null && work.character.call !== 'need';
      const left = atRest ? helpersOf(room, work.actor) : [];
      if (atRest && left.length === 0) continue;
      const until = work.heardAt + (work.character.call === 'need' ? SILENT_WAITING_MS : SILENT_MS);
      if (until > now) due = Math.min(due ?? until, until);
      else events.push(...(atRest ? left.map((helper) => gone(room, helper, now)) : [over(room, vendor, work, now)]));
    }
  }
  return { events, due };
}

/** Everyone who helps `actor`, with the desk each is at. */
const helpersOf = (room: Room, actor: string) => VENDORS.flatMap((vendor) => (room.desks[vendor]?.helpers ?? []).filter((helper) => helper.parent === actor).map((helper) => ({ vendor, actor: helper.actor, parent: actor })));

const NOTHING = { account: null, owner: null, model: null, appSession: null, vendorSession: null, seat: null, turn: null, tool: null, ask: null, outcome: null, passed: false, pending: null, job: null, summary: null } as const;
const from = (room: Room, vendor: Vendor, work: Pick<Work, 'actor'>, now: number) => {
  const at = new Date(now).toISOString();
  return { v: 3, source: 'hook', origin: 'external', at, receivedAt: at, seq: 0, project: { key: room.key, label: room.label }, vendor, actor: work.actor, ...NOTHING } as const;
};
const over = (room: Room, vendor: Vendor, work: Work, now: number): ActivityEvent =>
  work.parent === null
    ? { ...from(room, vendor, work, now), id: `silent:${work.heardAt}:${work.actor}`.slice(0, 300), parent: null, role: 'controller', kind: 'session.end' }
    : { ...from(room, vendor, work, now), id: `silent:${work.heardAt}:${work.actor}`.slice(0, 300), parent: work.parent, role: 'delegate', kind: 'agent.end', outcome: 'unknown' };
const gone = (room: Room, helper: { vendor: Vendor; actor: string; parent: string }, now: number): ActivityEvent => ({ ...from(room, helper.vendor, helper, now), id: `silent:${helper.actor}`.slice(0, 300), parent: helper.parent, role: 'subagent', kind: 'agent.end', outcome: 'unknown' });

/**
 * The events that end what the app's own conversations were at when the chat host itself went away: nobody knows how
 * far any of it got. The teammates and helpers first, for with one of them out a turn is not over.
 */
export function cutOff(office: Office, now: number): ActivityEvent[] {
  return Object.values(office.rooms).flatMap((room) => {
    const works = worksOf(room).filter(([, work]) => work.source === 'chat');
    const underWay = works.filter(([, { character }]) => (character.live !== null && !character.live.ending) || character.asks.some((ask) => ask.kind !== 'limit'));
    const actors = new Set(works.map(([, work]) => work.actor));
    const ended = { id: '', outcome: 'unknown' } as const;
    const events = [
      ...underWay.flatMap(([vendor, work]): ActivityEvent[] => (work.parent === null ? [] : [{ ...from(room, vendor, work, now), ...ended, parent: work.parent, role: 'delegate', kind: 'agent.end' }])),
      ...VENDORS.flatMap((vendor) => (room.desks[vendor]?.helpers ?? []).filter((helper) => actors.has(helper.parent)).map((helper): ActivityEvent => ({ ...from(room, vendor, helper, now), ...ended, parent: helper.parent, role: 'subagent', kind: 'agent.end' }))),
      ...underWay.flatMap(([vendor, work]): ActivityEvent[] => (work.parent === null ? [{ ...from(room, vendor, work, now), ...ended, parent: null, role: 'controller', kind: 'turn.end', turn: work.turn, pending: [] }] : [])),
    ];
    return events.map((event, seq) => ({ ...event, seq, id: `cut:${now}:${event.actor}`.slice(0, 300) }));
  });
}

/**
 * The events that say the person has seen the one result of `vendor`'s in a project that `result` names: with a result
 * its agent goes back to its place, with its allowance run out it goes to sleep. What other agents there have to show
 * stays, and so does a request to allow something, which is not over for having been seen.
 */
export function seenEvents(office: Office, project: string, vendor: Vendor, result: number, now: number): ActivityEvent[] {
  const room = roomIn(office, project);
  if (room === null) return [];
  return (room.desks[vendor]?.works ?? []).flatMap((work): ActivityEvent[] => {
    if (work.result !== result || !overOnceSeen(work)) return [];
    const base = { ...from(room, vendor, work, now), id: `seen:${now}:${work.actor}`.slice(0, 300), parent: work.parent, role: work.parent === null ? 'controller' : 'delegate' } as const;
    if (isDone(work)) return [{ ...base, kind: 'turn.end', outcome: 'interrupted' }];
    return [{ ...base, kind: 'ask.close', ask: { id: 'seen', kind: 'question', call: null, tool: null, closed: 'answered', notice: true } }];
  });
}
