/**
 * The pictures in memory: who shows which, which are still to be read, and when one can be let go.
 *
 * Whoever draws pictures (the room, each character) is an owner, and asks for the whole set it wants to show. The
 * rules, each measured or agreed on before this was written (plan section 12):
 * - A set is the owner's only once every picture of it is in memory. Until then the owner keeps what it shows, so a
 *   change of pose is never a blank or a half-made figure.
 * - The latest ask of an owner is the one that counts. What an earlier one was still waiting for is not begun, what was
 *   being read for it alone is stopped, and what arrives for nobody is closed at once.
 * - A picture is kept for as long as any owner shows it or waits for it, and let go only after a frame has been drawn
 *   without it (`afterFrame`).
 * - A few are read at a time, those wanted now before those wanted ahead of time.
 *
 * It knows nothing of what a picture is: `io` reads one and closes one.
 */
export type Asked = 'shown' | 'overtaken' | 'failed';

export type PictureStore<T> = {
  /**
   * `owner` wants to show exactly these in place of what it shows. `shown`: they are all in memory and are now what
   * it shows; it must draw nothing else of its own from the next frame on. `overtaken`: it asked again, or was dropped,
   * first. `failed`: one of them cannot be read; it keeps what it shows. `ahead` is for pictures wanted before they are
   * needed: they are read after everything wanted now. Asking again for the set still awaited is the same ask.
   */
  hold(owner: string, keys: readonly string[], ahead?: boolean): Promise<Asked>;
  /** The owner shows nothing any more. */
  drop(owner: string): void;
  /** One that could not be read may be there again: it is tried when it is asked for next. */
  again(key: string): void;
  /** What the owner shows now. */
  shown(owner: string): ReadonlySet<string>;
  /** A picture in memory, or undefined. An owner draws only what it shows. */
  get(key: string): T | undefined;
  /** To be called when a frame has been drawn: lets go of what nobody shows or waits for any more. */
  afterFrame(): void;
  /** For a test or a measurement. */
  counts(): { inMemory: number; reading: number; waiting: number };
};

type Wish = { keys: ReadonlySet<string>; ahead: boolean; done: Promise<Asked>; settle(result: Asked): void };
type Holder = { shown: ReadonlySet<string>; wish: Wish | null };

const NOTHING: ReadonlySet<string> = new Set();
const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => a.size === b.size && [...a].every((key) => b.has(key));

/** `atOnce` is how many are read at a time: each one read is a decoded picture in memory before anything shows it. */
export function createPictureStore<T>(io: { load(key: string, signal: AbortSignal): Promise<T>; close(picture: T): void }, atOnce: number = 3): PictureStore<T> {
  const holders = new Map<string, Holder>();
  const pictures = new Map<string, T>();
  /** Being read, each with the means to stop it. */
  const reading = new Map<string, AbortController>();
  /** Asked for and not begun, the earliest asked first. */
  let waiting: string[] = [];
  /** What could not be read. It is not tried again by itself: the app's own files, when one is not there, stay so (`again`: the person's own). */
  const unreadable = new Set<string>();

  const some = (held: (holder: Holder) => boolean): boolean => {
    for (const holder of holders.values()) if (held(holder)) return true;
    return false;
  };
  const needed = (key: string): boolean => some(({ shown, wish }) => shown.has(key) || wish?.keys.has(key) === true);
  const wantedNow = (key: string): boolean => some(({ wish }) => wish !== null && !wish.ahead && wish.keys.has(key));

  /** Nothing is begun for nobody, and what is being read for nobody is stopped. */
  function prune(): void {
    waiting = waiting.filter(needed);
    for (const [key, stop] of reading) if (!needed(key)) stop.abort();
  }

  /** Every owner whose awaited set is whole now shows it. */
  function land(): void {
    for (const holder of holders.values()) {
      const { wish } = holder;
      if (wish === null || ![...wish.keys].every((key) => pictures.has(key))) continue;
      holder.shown = wish.keys;
      holder.wish = null;
      wish.settle('shown');
    }
  }

  function pump(): void {
    while (reading.size < atOnce && waiting.length > 0) {
      const [key] = waiting.splice(Math.max(0, waiting.findIndex(wantedNow)), 1);
      void read(key!);
    }
  }

  async function read(key: string): Promise<void> {
    const stop = new AbortController();
    reading.set(key, stop);
    let picture: T | undefined;
    let failed = false;
    try {
      picture = await io.load(key, stop.signal);
    } catch {
      // Stopped because nobody wanted it is no failure of the picture's.
      failed = !stop.signal.aborted;
    }
    reading.delete(key);
    if (picture !== undefined) {
      if (needed(key)) {
        pictures.set(key, picture);
        land();
      } else io.close(picture);
    } else if (failed) {
      unreadable.add(key);
      for (const holder of holders.values()) {
        const { wish } = holder;
        if (wish === null || !wish.keys.has(key)) continue;
        holder.wish = null;
        wish.settle('failed');
      }
      prune();
    } else if (needed(key) && !waiting.includes(key)) {
      // Stopped, and wanted again before it had stopped: read again, before the rest.
      waiting.unshift(key);
    }
    pump();
  }

  return {
    hold(owner, keys, ahead = false) {
      const set: ReadonlySet<string> = new Set(keys);
      let holder = holders.get(owner);
      if (holder === undefined) holders.set(owner, (holder = { shown: NOTHING, wish: null }));
      const before = holder.wish;
      if (before !== null && sameSet(before.keys, set)) {
        // Wanted now by a second ask, it is no longer only wanted ahead.
        if (!ahead) before.ahead = false;
        pump();
        return before.done;
      }
      holder.wish = null;
      before?.settle('overtaken');
      let answer: Promise<Asked>;
      if ([...set].some((key) => unreadable.has(key))) answer = Promise.resolve('failed');
      else if ([...set].every((key) => pictures.has(key))) {
        holder.shown = set;
        answer = Promise.resolve('shown');
      } else {
        let settle!: (result: Asked) => void;
        answer = new Promise<Asked>((resolve) => (settle = resolve));
        holder.wish = { keys: set, ahead, done: answer, settle };
        for (const key of set) if (!pictures.has(key) && !reading.has(key) && !waiting.includes(key)) waiting.push(key);
      }
      prune();
      pump();
      return answer;
    },
    drop(owner) {
      const holder = holders.get(owner);
      if (holder === undefined) return;
      holders.delete(owner);
      holder.wish?.settle('overtaken');
      prune();
      pump();
    },
    again: (key) => void unreadable.delete(key),
    shown: (owner) => holders.get(owner)?.shown ?? NOTHING,
    get: (key) => pictures.get(key),
    afterFrame() {
      for (const [key, picture] of pictures) {
        if (needed(key)) continue;
        pictures.delete(key);
        io.close(picture);
      }
    },
    counts: () => ({ inMemory: pictures.size, reading: reading.size, waiting: waiting.length }),
  };
}

/** Every change ever asked for has a number of its own, whoever made it: the names it holds under are nobody else's. */
let changes = 0;

/** Each owner with the set it is to show. No owner is named twice. */
export type Wants = readonly (readonly [owner: string, keys: readonly string[]])[];

/**
 * Several owners changing what they show at one stroke: a room and everyone in it are taken up in the same frame, or
 * not at all. The sets are first held under names of the change's own; once every picture of every set is in memory
 * the owners take them over in one turn, and what they showed before goes after the next frame. A later change
 * overtakes one still waited for: what was being read for the earlier one alone is stopped, what both need is read
 * on. If a picture cannot be read, nobody changes, and the change says so at once: what the other sets still wait
 * for is not waited for. Only the changes of one maker overtake each other. `whole` is asked once every picture is in
 * memory and before anybody takes any over: when it says no, the change has failed and nobody changes. `taken` is
 * called in the very turn the owners have taken their sets over, before anything else can happen: whoever draws them
 * follows there, so that no frame is drawn, by anybody, between the pictures changing hands and the drawing changing.
 */
export function createChanges<T>(store: PictureStore<T>): (wants: Wants, whole?: () => boolean, taken?: () => void) => Promise<Asked> {
  let latest = 0;
  let awaited: string[] = [];
  return async (wants, whole = () => true, taken = () => {}) => {
    const mine = (latest = ++changes);
    const before = awaited;
    const holders = (awaited = wants.map(([owner]) => `next#${mine}:${owner}`));
    let result: Asked = 'shown';
    const asks = wants.map(([, keys], at) =>
      store.hold(holders[at]!, keys).then((came) => {
        if (came === 'shown' || result !== 'shown') return;
        // The first set that does not come settles the change: the others are let go, so that none of them is waited for.
        result = came;
        for (const holder of holders) store.drop(holder);
      }),
    );
    // Only now is the change before let go: what this one needs too is then never without someone waiting for it.
    for (const holder of before) store.drop(holder);
    await Promise.all(asks);
    // Overtaken, it changes nobody even if every picture of it was there: its names were let go by the later one.
    if (mine !== latest) return 'overtaken';
    if (result === 'shown' && !whole()) result = 'failed';
    if (result === 'shown') {
      for (const [owner, keys] of wants) void store.hold(owner, keys);
      taken();
    }
    for (const holder of holders) store.drop(holder);
    return result;
  };
}
