import { useSyncExternalStore } from 'react';
import { DEFAULT_MINIS, parseMinis, type MiniPrefs } from '../domain/mini-looks.ts';

/** What the person has the subagents look like, and whether they are seen: kept on this computer, and told to whoever draws them. */
const KEY = 'chibi.minis';
let now: MiniPrefs | null = null;
const watchers = new Set<() => void>();

const read = (): MiniPrefs => {
  try {
    return parseMinis(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_MINIS;
  }
};
export const minis = {
  /** The same object until something is changed. */
  now: (): MiniPrefs => (now ??= read()),
  watch(told: () => void): () => void {
    watchers.add(told);
    return () => void watchers.delete(told);
  },
  set(to: MiniPrefs): void {
    if (to === minis.now()) return;
    now = to;
    try {
      localStorage.setItem(KEY, JSON.stringify(to));
    } catch {
      // It holds until the app is closed.
    }
    for (const told of watchers) told();
  },
};
/** For a page that is drawn from it. */
export const useMinis = (): MiniPrefs => useSyncExternalStore(minis.watch, minis.now, minis.now);
