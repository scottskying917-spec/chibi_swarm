import { useCallback, useState, useSyncExternalStore } from 'react';
import type { FIRST_SLOTS, LookSlot } from '../../contracts/looks.ts';
import type { Vendor } from '../../contracts/activity.ts';
import type { Dots } from '../../domain/cut-out.ts';
import type { MiniLook } from '../../domain/mini-looks.ts';
import type { Made } from '../../maker/wearing.ts';

/** How a new look comes to its picture: drawn anew by a model of the person's, or one they have. Or it has none, and is put together for them out of the wardrobe. */
export type Way = 'draw' | 'own' | 'ask';
/**
 * What is open in the place of the list of the looks: a new one, one that is put together (`draft`: what it is kept by, `look`: the one it
 * is of, `first`: how a new one begins), the one just made, what one has pictures of, all that one does, or one picture of
 * one (`checks`: it was come to from there); `who` wore it when it was opened. Or the subagents: all of them, or the one that is being changed.
 */
export type Open = { readonly is: 'new'; readonly way: Way | null } | { readonly is: 'studio'; readonly draft: string; readonly look: string | null; readonly first: Made | null; readonly who: Vendor } | { readonly is: 'poses'; readonly look: string; readonly who: Vendor } | { readonly is: 'made'; readonly look: string; readonly who: Vendor } | { readonly is: 'check'; readonly look: string; readonly who: Vendor; /** The pose that is looked at, where it was come back to from its own page. */ readonly at?: LookSlot } | { readonly is: 'slot'; readonly look: string; readonly slot: LookSlot; readonly who: Vendor; readonly checks?: true } | { readonly is: 'minis'; readonly change: MiniLook | null };
export type Point = readonly [number, number];

/**
 * What the person is in the middle of making. It is no part of the panel: that is taken down when the chat is folded
 * away or when one of the four has something to ask, and what was half made is there when it is opened again.
 */
export type HalfMade = {
  open: Open | null;
  /** The picture chosen, and where it was pressed to clear what was left behind it. */
  dots: Dots | null;
  points: readonly Point[];
  /** The drawing it is of, where it is of one that is kept. */
  drawing: string | null;
  /** Another picture is being chosen, in the place of the one that is there. */
  another: boolean;
  faces: (typeof FIRST_SLOTS)[number];
  /** Null: as it was offered. */
  name: string | null;
  /** The pictures the person has ticked as wrong, by the pose and the file: they stay so until another is in their place. */
  ticked: ReadonlySet<string>;
};
export const nothingHalf = (): HalfMade => ({ open: null, dots: null, points: [], drawing: null, another: false, faces: 'stand@dl', name: null, ticked: new Set() });

/**
 * Whether the person is still at the step they are at now, with the panel there or taken down: asked by what is begun
 * there and takes a while.
 */
export function stillAt(half: HalfMade): () => boolean {
  const { open, another } = half;
  return () => half.open === open && half.another === another;
}

/** Those who are drawn from something of it that somebody else on the page has in hand. */
const watchers = new WeakMap<HalfMade, Set<() => void>>();

/** One thing of it, which the page is drawn from and which stays when the page is gone. */
export function useHalf<K extends keyof HalfMade>(half: HalfMade, of: K): [HalfMade[K], (next: HalfMade[K]) => void] {
  const [value, setValue] = useState(half[of]);
  return [
    value,
    (next) => {
      half[of] = next;
      setValue(() => next);
      for (const told of watchers.get(half) ?? []) told();
    },
  ];
}
/** One thing of it that a page further in sees to, as it is now. */
export function useHalfNow<K extends keyof HalfMade>(half: HalfMade, of: K): HalfMade[K] {
  const watch = useCallback(
    (told: () => void) => {
      const all = watchers.get(half) ?? new Set();
      watchers.set(half, all.add(told));
      return () => void all.delete(told);
    },
    [half],
  );
  return useSyncExternalStore(watch, () => half[of]);
}
