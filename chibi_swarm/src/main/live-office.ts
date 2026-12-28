import type { ActivityEvent, Vendor } from '../contracts/activity.ts';
import { RoomNews, type OutsideAt } from '../contracts/app-api.ts';
import { addEvent, emptyTimeline, nextDue, officeAt, type Timeline } from '../domain/office.ts';
import { attend, beginWatch, cutOff, roomNews, seenEvents, silenced, type Ring, type Watch } from '../domain/office-view.ts';

/**
 * The office as it is this moment, kept in the main process from everything the tools say: the hook's lines and the
 * app's own chat. It tells the page what each project's room shows, at most ten times a second and only when it
 * changed, and says when the person is to be called.
 */
export type LiveOffice = {
  /** Takes up what was heard. `replay`: read from what was written before the app was opened: it is shown, and calls nobody. */
  hear(events: readonly ActivityEvent[], replay?: boolean): void;
  /** The projects whose rooms are told. */
  watch(projects: readonly string[]): void;
  /** The person has seen the result that `result` names (`DeskNews`). */
  seen(project: string, vendor: Vendor, result: number): void;
  /** The chat host went away by itself: what the app's own conversations were at is over, nobody knows how. */
  cutOff(): void;
  rooms(): Readonly<Record<string, RoomNews>>;
  stop(): void;
};

/** The least time between two tellings. */
const TELL_MS = 100;
/** A wait longer than a timer can hold is looked at again before then. */
const WAIT_MOST = 60_000;
const ACTORS_KEPT = 2000;

/** One call to the person: the project it is for, the conversation of the app's own it is from (null: work outside the app), and what it is. */
export type Call = { readonly project: string; readonly chat: string | null; readonly ring: Ring };

export function createLiveOffice(to: {
  now(): number;
  later(run: () => void, ms: number): () => void;
  told(rooms: Readonly<Record<string, RoomNews>>): void;
  /** Where one works that is in none of the app's own conversations. */
  whereIs(actor: string): OutsideAt;
  /** All that the person is to be called for at one moment. */
  rang(calls: readonly Call[]): void;
}): LiveOffice {
  let timeline: Timeline = emptyTimeline();
  let projects: readonly string[] = [];
  const watches = new Map<string, Watch>();
  /** The app's own conversation each agent works in. */
  const chats = new Map<string, string>();
  let last: Readonly<Record<string, RoomNews>> = {};
  let said = '';
  let cancel: (() => void) | null = null;
  let toldAt = -Infinity;

  const look = (): void => {
    cancel?.();
    cancel = null;
    const now = to.now();
    const quiet = silenced(timeline.office, now);
    for (const event of quiet.events) timeline = addEvent(timeline, event);
    const office = officeAt(timeline.office, now);
    const dues = [quiet.due, nextDue(office)];
    const calls: Call[] = [];
    for (const project of projects) {
      const { watch, rings, due } = attend(watches.get(project) ?? beginWatch(office, project), office, project, now);
      watches.set(project, watch);
      dues.push(due);
      calls.push(...rings.map((ring) => ({ project, chat: chats.get(ring.actor) ?? null, ring })));
    }
    if (calls.length > 0) to.rang(calls);
    // What leaves here has been through the form it must have: no path, no id and no raw word can ride along. A room
    // that is not of the form is not told this time, and keeps none of the others back.
    const rooms = Object.fromEntries(
      projects.flatMap((project) => {
        const news = RoomNews.safeParse(roomNews(office, project, (actor) => chats.get(actor) ?? null, to.whereIs));
        return news.success ? [[project, news.data] as const] : [];
      }),
    );
    // How long a mood has been on changes all the time and is no news by itself.
    const saying = JSON.stringify(rooms, (key, value: unknown) => (key === 'moodFor' ? undefined : value));
    last = rooms;
    if (saying !== said) {
      said = saying;
      toldAt = now;
      to.told(rooms);
    }
    const next = Math.min(...dues.filter((due) => due !== null));
    if (Number.isFinite(next)) cancel = to.later(look, Math.min(WAIT_MOST, Math.max(1, next - now)));
  };
  const soon = (): void => {
    const wait = toldAt + TELL_MS - to.now();
    if (wait <= 0) return look();
    cancel?.();
    cancel = to.later(look, wait);
  };
  const takeAtOnce = (events: readonly ActivityEvent[]): void => {
    for (const event of events) timeline = addEvent(timeline, event);
    look();
  };

  return {
    hear(events, replay = false) {
      if (events.length === 0) return;
      for (const event of events) {
        if (event.source === 'chat' && event.appSession !== null) chats.set(event.actor, event.appSession);
        timeline = addEvent(timeline, event);
      }
      while (chats.size > ACTORS_KEPT) chats.delete(chats.keys().next().value!);
      // Begun again after it: nothing of what was read back is new to the person.
      if (replay) {
        const office = officeAt(timeline.office, to.now());
        for (const project of projects) watches.set(project, beginWatch(office, project));
      }
      soon();
    },
    watch(keys) {
      for (const gone of projects.filter((project) => !keys.includes(project))) watches.delete(gone);
      projects = [...keys];
      look();
    },
    seen(project, vendor, result) {
      const now = to.now();
      takeAtOnce(seenEvents(officeAt(timeline.office, now), project, vendor, result, now));
    },
    cutOff() {
      const now = to.now();
      takeAtOnce(cutOff(officeAt(timeline.office, now), now));
    },
    rooms: () => last,
    stop() {
      cancel?.();
      cancel = null;
    },
  };
}
