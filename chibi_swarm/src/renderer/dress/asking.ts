import { useSyncExternalStore } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { AppAsk, AppReply } from '../../contracts/app-api.ts';
import type { GivenPicture } from '../../contracts/drawing.ts';
import type { DressKind, NoneDressed } from '../../contracts/dressing.ts';

/**
 * One of the person's own puts something together for them out of what the app has: a character out of the wardrobe
 * (「AI 幫我搭」), or a room out of the furniture (「AI 幫我排」, `rooms/the-room-asking.ts`). It goes on wherever in the app
 * the person is meanwhile, and what came of it is kept: a character among what is not finished, a room among those that
 * can be used.
 */

/** Whatever comes has a name to tell the person of it by. */
type Named = { readonly name: string };
/** The character that came: where it is kept, what it is called, and what was said of it. */
export type Came = Named & { readonly of: string; readonly says: string; readonly missing: readonly string[] };
export type AskingState<Its extends Named = Came> = {
  /** The one the person chose; null: whoever can. */
  readonly vendor: Vendor | null;
  readonly wish: string;
  readonly picture: { readonly given: GivenPicture; readonly src: string } | null;
  readonly doing: { readonly vendor: Vendor; readonly since: number } | null;
  readonly came: (Its & { readonly vendor: Vendor }) | null;
  readonly not: (NoneDressed & { readonly vendor: Vendor }) | null;
};
export type Asking<Its extends Named = Came> = {
  state(): AskingState<Its>;
  watch(told: () => void): () => void;
  choose(vendor: Vendor): void;
  wish(words: string): void;
  /** Null: the one that is there goes. */
  take(picture: GivenPicture | null): void;
  begin(vendor: Vendor): Promise<void>;
  stop(): void;
  /** What came was seen. */
  read(): void;
};
/** What makes the words and reads the answer: it knows all there is to choose from, and is only loaded where it is needed. */
export type Maker<Its extends Named = Came> = {
  words(wish: string, hasPicture: boolean): string;
  /** Keeps what is in an answer; null: there is nothing in it. */
  keep(answer: string, vendor: Vendor, wish: string): Its | null;
};
export type AskingParts<Its extends Named = Came> = {
  readonly kind: DressKind;
  /** How long it took them, when something came of it. */
  took?(vendor: Vendor, ms: number): void;
  ask<T extends AppAsk>(what: T): Promise<AppReply<T['type']>>;
  now(): number;
  address(file: Blob): string;
  release(address: string): void;
  maker(): Promise<Maker<Its>>;
};

export function createAsking<Its extends Named = Came>({ kind, took, ask, now, address, release, maker }: AskingParts<Its>): Asking<Its> {
  let state: AskingState<Its> = { vendor: null, wish: '', picture: null, doing: null, came: null, not: null };
  const watchers = new Set<() => void>();
  const set = (part: Partial<AskingState<Its>>): void => {
    state = { ...state, ...part };
    for (const told of watchers) told();
  };
  return {
    state: () => state,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    choose: (vendor) => set({ vendor }),
    wish: (wish) => set({ wish }),
    take(given) {
      if (state.picture !== null) release(state.picture.src);
      set({ not: null, picture: given === null ? null : { given, src: address(new Blob([new Uint8Array(given.bytes)], { type: `image/${given.type}` })) } });
    },
    async begin(vendor) {
      if (state.doing !== null) return;
      const since = now();
      const mine = { vendor, since };
      set({ doing: mine, came: null, not: null });
      const ends = (part: Partial<AskingState<Its>>): void => {
        if (state.doing === mine) set({ doing: null, ...part });
      };
      try {
        const its = await maker();
        if (state.doing !== mine) return;
        const picture = state.picture?.given ?? null;
        const { wish } = state;
        const reply = await ask({ type: 'look-dress', kind, vendor, words: its.words(wish, picture !== null), picture });
        // Given up meanwhile: what came all the same is nobody's.
        if (state.doing !== mine) return;
        const got = reply.ok ? reply.value : { why: reply.why };
        if ('why' in got) return ends({ not: { why: got.why, vendor } });
        const came = its.keep(got.text, vendor, wish);
        if (came === null) return ends({ not: { why: 'no-answer', vendor } });
        took?.(vendor, now() - since);
        if (state.picture !== null) release(state.picture.src);
        ends({ came: { ...came, vendor }, wish: '', picture: null });
      } catch {
        ends({ not: { why: 'unknown', vendor } });
      }
    },
    stop() {
      if (state.doing === null) return;
      set({ doing: null });
      void ask({ type: 'look-draw-stop' }).catch(() => undefined);
    },
    read: () => set({ came: null, not: null }),
  };
}
export const useAsking = <Its extends Named>(asking: Asking<Its>): AskingState<Its> => useSyncExternalStore(asking.watch, asking.state, asking.state);
