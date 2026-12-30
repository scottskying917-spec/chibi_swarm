import { useSyncExternalStore } from 'react';
import type { AppAsk, AppReply } from '../../contracts/app-api.ts';
import type { NotTaken } from '../../domain/look-words.ts';
import { notOnPageWords } from '../../domain/page-words.ts';
import { tr } from '../../words/tr.ts';
import { isOfPage, NOT_WANTED_MOST, type CameDown, type FileThere, type NotOnPage, type PageDrawing, type Shape } from '../../contracts/drawing.ts';
import { inHand } from './take-in.ts';

/**
 * One picture made on Gemini's page on the web, from the words and the pictures that go along, two at the most, to the picture in the person's hands.
 * Either Claude presses there for them, in their browser, or they do. What comes down into their folder for downloads is
 * shown to them, and taken only once they have said that it is the one. Held by the page and not by a panel, for the
 * person looks at other things meanwhile; one at a time, as with all that is drawn.
 */
export const PRESSERS = ['claude', 'person'] as const;
export type Presser = (typeof PRESSERS)[number];
/** `not-there`: he says he did, and nothing came. `not-wanted`: what came is not what the person wants. `not-now`: he was at the one before this, and cannot go on just now. */
export type NotOnTrip = NotOnPage | 'not-there' | 'not-wanted' | 'not-now';
/** What it is made for: a look of the four's, a conversation, or the furniture of the rooms. */
export type Whose = 'looks' | 'chat' | 'rooms';
export type Trip = {
  readonly whose: Whose;
  readonly by: Presser;
  readonly since: number;
  /** What goes there, with addresses the pictures can be shown and copied by. */
  readonly words: string;
  readonly pictures: readonly string[];
  readonly shape: Shape;
  /** There are more to come after this one. */
  readonly more: boolean;
  /** What came down, for the person to say whether it is the one. */
  readonly found: (FileThere & { readonly src: string; readonly file: Blob }) | null;
  /** Why Claude did not get it, and the person says how it goes on. */
  readonly not: NotOnTrip | null;
};
export type TripState = { readonly trip: Trip | null; /** Who presses, as the person chose it. */ readonly presser: Presser };
/** `run`: which run of several one after the other it is of; null: it is one alone. `more`: it is not the last of them. */
export type Goes = PageDrawing & { readonly whose: Whose; readonly run: number | null; readonly more: boolean };
export type PageTrip = {
  state(): TripState;
  watch(told: () => void): () => void;
  choose(presser: Presser): void;
  /** By whoever the person has chosen for it. Null: they gave it up. */
  go(goes: Goes): Promise<Blob | null>;
  /** The page is opened, for the person to press there. */
  open(): void;
  /** Where Claude's extension for the browser is to be had. */
  extension(): void;
  /** It is the one that came down; `all`: and those that come after it in the same run are taken without a word, as long as they bear the page's name. */
  take(all?: boolean): void;
  /** It is another one: that is waited for. */
  another(): void;
  /** One that the person has from somewhere else. Null once it is taken; else why it was not. */
  give(file: Blob): Promise<NotTaken | null>;
  /** Claude did not get it: it tries once more, or the person does it. */
  again(by: Presser): void;
  /** Gives up the one that is for this: whoever has another one made there keeps it. Whether there was one to give up. */
  stop(whose: Whose): boolean;
};
export type PageTripParts = {
  ask<A extends AppAsk>(what: A): Promise<AppReply<A['type']>>;
  now(): number;
  later(run: () => void, ms: number): () => void;
  address(file: Blob): string;
  release(address: string): void;
  /** Whether Claude can do it just now: else the person does. */
  canPress(): boolean;
  readonly kept: { read(): string | null; write(text: string): void };
};

/** The folder is looked into this often. */
export const LOOK_EVERY = 1500;
/** Claude has pressed the download: so long it may take until the picture is there. And where it says that it did not get that far, only so long it is looked whether it did. */
export const COMES_WITHIN = 30_000;
export const COMES_AFTER_ALL = 4 * LOOK_EVERY;
/** The page of Claude's extension in Chrome's own store. */
const EXTENSION = 'https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn';

export function createPageTrip({ ask, now, later, address, release, canPress, kept }: PageTripParts): PageTrip {
  const chosen = kept.read();
  let state: TripState = { trip: null, presser: PRESSERS.find((one) => one === chosen) ?? 'claude' };
  const watchers = new Set<() => void>();
  const set = (part: Partial<TripState>): void => {
    state = { ...state, ...part };
    for (const told of watchers) told();
  };
  /** The one under way: what goes, what the person did not want, and how it ends. */
  let its: { readonly goes: PageDrawing; readonly run: number | null; readonly not: FileThere[]; end(file: Blob | null): void } | null = null;
  /** Each time somebody begins anew at it, what was under way before finds that it is no more. */
  let turn = 0;
  let wait: () => void = () => undefined;
  /** The run whose pictures are taken without a word; and which run the last one was of, and who was at it. No run bears the name of another. */
  let freely: number | null = null;
  let last: { readonly run: number; readonly by: Presser } | null = null;
  const change = (part: Partial<Trip>): void => {
    if (state.trip === null) return;
    if (part.found !== undefined && state.trip.found !== null) release(state.trip.found.src);
    set({ trip: { ...state.trip, ...part } });
  };
  const pause = (ms: number): Promise<void> => new Promise((go) => (wait = later(go, ms)));

  /** Looks for it until it is there, or until so long has gone by; null: for as long as it takes. */
  async function look(mine: number, most: number | null, or: Trip['not']): Promise<void> {
    const since = now();
    while (turn === mine && its !== null) {
      const reply = await ask({ type: 'page-came', not: its.not.slice(-NOT_WANTED_MOST) }).catch(() => null);
      if (turn !== mine || its === null) return;
      if (reply?.ok === true && reply.value !== null) {
        const { name, at, bytes }: CameDown = reply.value;
        const file = new Blob([bytes]);
        if (its.run !== null && its.run === freely && isOfPage(name)) return its.end(file);
        return change({ found: { name, at, src: address(file), file }, not: null });
      }
      if (most !== null && now() - since >= most) return change({ not: or });
      await pause(LOOK_EVERY);
    }
  }
  async function begin(by: Presser): Promise<void> {
    if (its === null) return;
    const mine = ++turn;
    wait();
    change({ by, since: now(), found: null, not: null });
    if (by === 'person') return look(mine, null, null);
    const { goes } = its;
    const reply = await ask({ type: 'page-draw', ...goes }).catch(() => null);
    if (turn !== mine) return;
    const why = reply === null ? 'unknown' : !reply.ok ? reply.why : 'why' in reply.value ? reply.value.why : null;
    // Also where it says that it did not get it: it may have pressed the button and then lost its way.
    await look(mine, why === null ? COMES_WITHIN : COMES_AFTER_ALL, why ?? 'not-there');
  }
  const take = (file: Blob): void => its?.end(file);
  const choose = (presser: Presser): void => {
    set({ presser });
    kept.write(presser);
  };

  return {
    state: () => state,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    choose,
    async go({ whose, run, more, ...goes }) {
      if (its !== null) return null;
      // A run goes on with whoever was at it. Where that was the person, he does not take it up by himself once he can: they were not asked.
      const before = run !== null && last?.run === run ? last.by : null;
      const by = before !== 'person' && canPress() ? state.presser : 'person';
      // Where it was him, the person may be somewhere else, and does not know that it is theirs to do now.
      const lost = before === 'claude' && by !== state.presser;
      const pictures = goes.pictures.map(({ type, bytes }) => address(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: `image/${type}` })));
      const came = new Promise<Blob | null>((settle) => {
        its = {
          goes,
          run,
          not: [],
          end(file) {
            turn++;
            wait();
            its = null;
            const { trip } = state;
            last = run === null || trip === null ? null : { run, by: trip.by };
            if (trip?.found != null) release(trip.found.src);
            pictures.forEach(release);
            set({ trip: null });
            settle(file);
          },
        };
      });
      const own = its;
      set({ trip: { whose, by: lost ? 'claude' : by, since: now(), words: goes.words, pictures, shape: goes.shape, more, found: null, not: lost ? 'not-now' : null } });
      await ask({ type: 'page-begin' }).catch(() => null);
      // Given up meanwhile, and the next one begun: that sees to itself.
      if (its === own && !lost) void begin(by);
      const file = await came;
      if (its === null) await ask({ type: 'page-end' }).catch(() => null);
      return file;
    },
    open: () => void ask({ type: 'page-open' }).catch(() => null),
    extension: () => void ask({ type: 'link-open', url: EXTENSION }).catch(() => null),
    take(every = false) {
      const file = state.trip?.found?.file;
      if (file === undefined) return;
      if (every) freely = its?.run ?? null;
      take(file);
    },
    another() {
      const { trip } = state;
      if (its === null || trip === null || trip.found === null) return;
      its.not.push({ name: trip.found.name, at: trip.found.at });
      const mine = ++turn;
      const isHis = trip.by === 'claude';
      // He has done what he could: the person says at once how it goes on, unless there is another one.
      change({ found: null, not: isHis ? 'not-wanted' : null });
      void look(mine, isHis ? COMES_AFTER_ALL : null, isHis ? 'not-wanted' : null);
    },
    async give(file) {
      const mine = its;
      const here = await inHand(file);
      if (typeof here === 'string') return here;
      // Given up while it was read, it is none for the one that came after.
      if (mine !== null && its === mine) mine.end(here);
      return null;
    },
    again(by) {
      // Whoever goes on at it does so with the next ones as well.
      if (by !== state.presser) choose(by);
      void begin(by);
    },
    stop(whose) {
      if (state.trip?.whose !== whose) return false;
      its?.end(null);
      return true;
    },
  };
}
export const usePageTrip = (trip: PageTrip): TripState => useSyncExternalStore(trip.watch, trip.state, trip.state);
/** Nobody but the person is to do something about it. */
export const isTheirs = ({ trip }: TripState): boolean => trip !== null && (trip.by === 'person' || trip.found !== null || trip.not !== null);
/** It waits for a word of the person's: whose news that is, and what it says to one who is somewhere else. */
export const tripWaits = ({ trip }: TripState): { readonly vendor: 'claude' | 'gemini'; readonly words: string } | null =>
  trip === null ? null : trip.found !== null ? { vendor: 'gemini', words: tr`Gemini 網頁版的圖下載好了，是不是你要的？` } : trip.not !== null ? { vendor: 'claude', words: notOnPageWords(trip.not) } : null;
