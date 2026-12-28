/**
 * What takes room while it is open: opened when it is first asked for, there from then on for as long as it is used, and
 * closed when nobody has asked for it for a while.
 */
export type Closable = { close(): void };
export type KeptOpen<T extends Closable> = {
  /** The one of this name if it is open. If it is not, it is being opened from now on. */
  of(name: string, now: number, open: () => Promise<T>): T | null;
  /** It is not to be had any more, open or on its way. */
  drop(name: string): void;
  /** Closes what nobody has asked for since `OPEN_MS`. */
  rest(now: number): void;
};
/** One that has not been used for so long is not kept open: what it is made from stays, written small. */
export const OPEN_MS = 20_000;

export function keepOpen<T extends Closable>(): KeptOpen<T> {
  type Kept = { it: T | null; isOpening: boolean; isDropped: boolean; used: number };
  const all = new Map<string, Kept>();
  const opens = async (kept: Kept, open: () => Promise<T>): Promise<void> => {
    kept.isOpening = true;
    try {
      const it = await open();
      if (kept.isDropped) it.close();
      else kept.it = it;
      kept.isOpening = false;
    } catch {
      // It cannot be read, and would not be the next time: it stays as if it were on its way.
    }
  };
  const shut = (kept: Kept): void => {
    kept.it?.close();
    kept.it = null;
  };
  return {
    of(name, now, open) {
      let kept = all.get(name);
      if (kept === undefined) all.set(name, (kept = { it: null, isOpening: false, isDropped: false, used: now }));
      kept.used = now;
      if (kept.it === null && !kept.isOpening) void opens(kept, open);
      return kept.it;
    },
    drop(name) {
      const kept = all.get(name);
      if (kept === undefined) return;
      kept.isDropped = true;
      shut(kept);
      all.delete(name);
    },
    rest(now) {
      for (const kept of all.values()) if (now - kept.used > OPEN_MS) shut(kept);
    },
  };
}
