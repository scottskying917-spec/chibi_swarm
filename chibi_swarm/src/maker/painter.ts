import type { LookSlot, NewPicture } from '../contracts/looks.ts';
import type { Drawable, Options } from './shelf.ts';
import type { Made, Pose } from './wearing.ts';

/**
 * Pictures of a look, drawn by helpers (Web Workers), so that the page never stands still. What is waited for most is
 * drawn first, small pictures that were drawn are kept to be shown again at once, and nothing is left when the page is.
 */

export type View = 'dl' | 'dr' | 'ul' | 'ur';
/** How a figure is drawn. */
export type Drawing = Omit<Options, 'large'>;
/**
 * A small picture: a piece of the figure. `box` is in the figure's own points (0..317 by 0..403), a square without the
 * last; `px`: how many dots wide it is to be; `part`: which part of the figure it shows, for the rest is left out then.
 * `as`: standing with its arms down where nothing is said; `gesture: undefined`: whichever the look has for that pose.
 */
export type Piece = { readonly box: readonly [x: number, y: number, w: number, h?: number]; readonly px: number; readonly part?: 'head' | 'body' | 'legs'; readonly as?: Drawing };
/** A whole figure without the empty room around it. `x`, `y`: how far from the corner of its 440 by 482 points the picture begins, in dots. */
export type Whole = { readonly picture: ImageBitmap; readonly x: number; readonly y: number; readonly middle: number; readonly ground: number };
/**
 * A whole stride seen one way, in many small steps: `w` by `h` dots each, `across` of them side by side and as many rows
 * as it takes, on one picture. Where the figure is in each of them is written as for a picture of a look.
 */
export type WalkSheet = { readonly bytes: Uint8Array<ArrayBuffer>; readonly steps: number; readonly across: number; readonly w: number; readonly h: number; readonly middle: number; readonly top: number; readonly bottom: number };

/** In which order it is drawn. What is no later than `saving` has a helper that nothing else can keep busy. `draft`: small and quick, for something to move by at once. */
export const RANK = { now: 0, draft: 0.4, saving: 0.5, first: 0.9, small: 1, rail: 1.2, moving: 1.5, later: 4 } as const;
/** `rank`: the lowest first (`RANK`). `group`: what is dropped together. */
export type Asked = { readonly rank?: number; readonly group?: string };
/** `dropped`: nobody waits for it any more. `failed`: it could not be drawn, and a second time neither. */
export type NotDrawn = 'dropped' | 'failed';

export type Work =
  | { readonly what: 'figure'; readonly look: Made; readonly as: Drawing }
  | { readonly what: 'small'; readonly look: Drawable; readonly piece: Piece }
  | { readonly what: 'seen'; readonly look: Made; readonly others: readonly Made[]; readonly views: readonly View[] }
  | { readonly what: 'slots'; readonly look: Made; readonly slots: readonly LookSlot[]; /** While something else moves. */ readonly isQuiet: boolean }
  | { readonly what: 'walk'; readonly how: string; readonly view: View };
type Results = { figure: Whole; small: ImageBitmap; seen: readonly number[]; slots: readonly NewPicture[]; walk: WalkSheet };
/** What a helper says when it is done with one. */
export type Said = { readonly n: number; readonly result: unknown } | { readonly n: number; readonly failed: string };

export type Painter = {
  /** The whole figure, drawn `size` dots to a point. The picture belongs to whoever asked, who closes it. */
  figure(look: Made, as: Drawing, asked?: Asked): Promise<Whole | NotDrawn>;
  /** A small picture. It stays the painter's and may be gone later: whoever asked draws it at once, and does not close it. */
  small(look: Made, piece: Piece, asked?: Asked): Promise<ImageBitmap | NotDrawn>;
  /** The same where it was drawn before, so that nothing blinks. */
  ready(look: Made, piece: Piece): ImageBitmap | undefined;
  /** In how many dots each of the others differs from the look, seen in these ways. No more than 20: what differs is hidden. */
  seen(look: Made, others: readonly Made[], views: readonly View[], asked?: Asked): Promise<readonly number[] | NotDrawn>;
  /** Pictures as the app keeps them (`pictures.ts`). */
  slots(look: Made, slots: readonly LookSlot[], asked?: Asked & { readonly isQuiet?: boolean }): Promise<readonly NewPicture[] | NotDrawn>;
  /** A whole stride of a look, as it is kept in words (`MadeOf`): whoever asks need not know the wardrobe. */
  walk(how: string, view: View, asked?: Asked): Promise<WalkSheet | NotDrawn>;
  /** Nobody waits for this group any more. */
  drop(group: string): void;
  /** How much is waited for, and how many bytes the kept pictures take. */
  readonly waiting: number;
  readonly bytes: number;
  /** The page is left: the helpers stop, and everything is freed. */
  end(): void;
};

// ---------- the pictures that are kept ----------

export const KEPT_MOST = 64 * 1024 * 1024;
type Kept = { get(key: string): ImageBitmap | undefined; put(key: string, picture: ImageBitmap): void; readonly bytes: number; end(): void };
/** The pictures that were drawn, the ones not asked for the longest going first when there are too many. */
export function keepPictures(most: number = KEPT_MOST): Kept {
  const pictures = new Map<string, ImageBitmap>();
  let bytes = 0;
  // Asked before a picture is closed: it has no size any more after that.
  const sizeOf = ({ width, height }: ImageBitmap): number => width * height * 4;
  const leave = (key: string, picture: ImageBitmap): void => {
    pictures.delete(key);
    bytes -= sizeOf(picture);
    picture.close();
  };
  return {
    get(key) {
      const picture = pictures.get(key);
      if (picture !== undefined) {
        pictures.delete(key);
        pictures.set(key, picture);
      }
      return picture;
    },
    put(key, picture) {
      const before = pictures.get(key);
      if (before !== undefined) leave(key, before);
      pictures.set(key, picture);
      bytes += sizeOf(picture);
      for (const [other, its] of pictures) {
        if (bytes <= most || other === key) break;
        leave(other, its);
      }
    },
    get bytes() {
      return bytes;
    },
    end() {
      for (const [key, picture] of pictures) leave(key, picture);
    },
  };
}

// ---------- the helpers ----------

/** A Web Worker, as far as it is used here. */
export type Helper = {
  postMessage(asked: { readonly n: number; readonly work: Work }): void;
  terminate(): void;
  onmessage: ((event: { readonly data: Said }) => void) | null;
  onerror: ((event: { preventDefault?(): void }) => void) | null;
};
const start = (): Helper => new Worker(new URL('./paint.worker.ts', import.meta.url), { type: 'module' }) as Helper;
/** Two at least, for one is kept free; five at the most. One processor is left to the page, and three of a computer that has many. */
export const howMany = (processors: number = navigator.hardwareConcurrency): number => Math.max(2, Math.min(3, processors - 1), Math.min(5, processors - 3));

type Waiter = { readonly rank: number; readonly group: string | undefined; tell(answer: unknown): void };
type Job = { readonly n: number; readonly work: Work; /** Of a picture that is kept. */ readonly key: string | null; waiters: readonly Waiter[]; hasFailed: boolean };
/** One helper after another can have the same seat: a broken one is replaced once. */
type Seat = { helper: Helper; job: Job | null; isSecond: boolean };

const rankOf = (job: Job): number => Math.min(...job.waiters.map(({ rank }) => rank));
/** A picture that nobody waits for any more has to be closed all the same. */
function letGo(result: unknown): void {
  const picture = result instanceof Object && 'picture' in result ? result.picture : result;
  if (picture instanceof Object && 'close' in picture) (picture as ImageBitmap).close();
}

/** What cannot be seen in a small picture of the head, of the legs, of what lies between. */
const UNSEEN = {
  head: ['bottom', 'socks', 'shoes', 'back', 'wrist'],
  legs: ['ears', 'head', 'face', 'neck', 'back', 'wrist'],
  body: ['ears', 'head', 'face', 'back'],
} as const satisfies Record<NonNullable<Piece['part']>, readonly (keyof Made)[]>;
/** Only what can be seen in it stays in the look: it is drawn sooner then, and a change elsewhere does not ask for it anew. */
function onlySeen(look: Made, part: Piece['part'], pose: Pose): Drawable {
  if (part === undefined) return { ...look, name: '', acts: { [pose]: look.acts[pose] } };
  const seen: Record<string, unknown> = { ...look, name: '', acts: {} };
  for (const kind of UNSEEN[part]) seen[kind] = null;
  if (part === 'legs') Object.assign(seen, { hair: { colour: '#888888' }, eyes: undefined, blush: undefined, brow: undefined });
  return seen;
}
/** What a helper is asked for a small picture, and the name that picture is kept under. */
function smallWork(look: Made, piece: Piece): { readonly work: Extract<Work, { what: 'small' }>; readonly key: string } {
  const as: Drawing = { pose: 'stand', view: 'dl', gesture: 2, ...piece.as };
  const work = { what: 'small', look: onlySeen(look, piece.part, as.pose as Pose), piece: { ...piece, as } } as const;
  return { work, key: JSON.stringify([work.look, work.piece]) };
}

/** One for the page, which ends it when it is left. What it can be given is for the tests. */
export function openPainter({ newHelper = start, count = howMany(), most = KEPT_MOST }: { readonly newHelper?: () => Helper; readonly count?: number; readonly most?: number } = {}): Painter {
  const kept = keepPictures(most);
  const seats: Seat[] = [];
  let waiting: Job[] = [];
  let asked = 0;
  let hasEnded = false;

  const tell = (job: Job, answer: unknown): void => {
    for (const waiter of job.waiters) waiter.tell(answer);
    job.waiters = [];
  };
  /** It is tried once more, and then told as failed. */
  const again = (job: Job): void => {
    if (job.waiters.length === 0) return;
    if (job.hasFailed) return tell(job, 'failed' satisfies NotDrawn);
    job.hasFailed = true;
    waiting.push(job);
  };

  const sit = (seat: Seat): void => {
    const { helper } = seat;
    helper.onmessage = ({ data }) => {
      const { job } = seat;
      if (job === null || job.n !== data.n) return;
      seat.job = null;
      if ('failed' in data) {
        console.error(`A picture was not drawn: ${data.failed}`);
        again(job);
      } else {
        if (job.key !== null) kept.put(job.key, data.result as ImageBitmap);
        else if (job.waiters.length === 0) letGo(data.result);
        tell(job, data.result);
      }
      next();
    };
    helper.onerror = (event) => {
      event.preventDefault?.();
      helper.terminate();
      const { job } = seat;
      seat.job = null;
      if (!seat.isSecond && seatWith(seat)) seat.isSecond = true;
      else seats.splice(seats.indexOf(seat), 1);
      if (job !== null) again(job);
      next();
    };
  };
  /** Another helper in that seat, or one in a new seat. False: there is none to be had. */
  const seatWith = (seat?: Seat): boolean => {
    try {
      const one = newHelper();
      const its = seat ?? { helper: one, job: null, isSecond: false };
      its.helper = one;
      if (seat === undefined) seats.push(its);
      sit(its);
      return true;
    } catch {
      return false;
    }
  };

  /** The one that is waited for most, of those this helper may take: the first one is kept free for what cannot wait. */
  const takeFor = (seat: Seat): Job | undefined => {
    const latest = seat === seats[0] && seats.length > 1 ? RANK.saving : Infinity;
    let best: Job | undefined;
    for (const job of waiting) {
      const rank = rankOf(job);
      if (rank <= latest && (best === undefined || rank < rankOf(best) || (rank === rankOf(best) && job.n < best.n))) best = job;
    }
    if (best !== undefined) waiting = waiting.filter((job) => job !== best);
    return best;
  };
  function next(): void {
    if (seats.length === 0) {
      const left = waiting;
      waiting = [];
      for (const job of left) tell(job, 'failed' satisfies NotDrawn);
      return;
    }
    // The first helper last: what one of the others can take leaves it free.
    for (const seat of seats.toReversed()) {
      if (seat.job !== null) continue;
      const job = takeFor(seat);
      if (job === undefined) continue;
      seat.job = job;
      seat.helper.postMessage({ n: job.n, work: job.work });
    }
  }

  const ask = <What extends Work['what']>(work: Extract<Work, { what: What }>, { rank = RANK.moving, group }: Asked = {}, key: string | null = null): Promise<Results[What] | NotDrawn> => {
    if (hasEnded) return Promise.resolve('dropped');
    return new Promise((resolve) => {
      const waiter: Waiter = { rank, group, tell: resolve as (answer: unknown) => void };
      // Whoever asks for a picture that is on its way already waits for that one.
      const same = key === null ? undefined : [...waiting, ...seats.flatMap(({ job }) => job ?? [])].find((job) => job.key === key);
      if (same !== undefined) same.waiters = [...same.waiters, waiter];
      else waiting.push({ n: ++asked, work, key, waiters: [waiter], hasFailed: false });
      next();
    });
  };

  for (let i = 0; i < count; i++) seatWith();

  return {
    figure: (look, as, how) => ask<'figure'>({ what: 'figure', look, as }, how),
    small(look, piece, how) {
      const { work, key } = smallWork(look, piece);
      const there = kept.get(key);
      return there === undefined ? ask<'small'>(work, { rank: RANK.small, ...how }, key) : Promise.resolve(there);
    },
    ready: (look, piece) => kept.get(smallWork(look, piece).key),
    seen: (look, others, views, how) => ask<'seen'>({ what: 'seen', look, others, views }, how),
    slots: (look, slots, { isQuiet = false, ...how } = {}) => ask<'slots'>({ what: 'slots', look, slots, isQuiet }, { rank: RANK.saving, ...how }),
    walk: (how, view, asked) => ask<'walk'>({ what: 'walk', how, view }, asked),
    drop(group) {
      for (const job of [...waiting, ...seats.flatMap(({ job }) => job ?? [])]) {
        const gone = job.waiters.filter((waiter) => waiter.group === group);
        job.waiters = job.waiters.filter((waiter) => waiter.group !== group);
        for (const waiter of gone) waiter.tell('dropped' satisfies NotDrawn);
      }
      waiting = waiting.filter((job) => job.waiters.length > 0);
    },
    get waiting() {
      return waiting.length + seats.filter(({ job }) => job !== null).length;
    },
    get bytes() {
      return kept.bytes;
    },
    end() {
      hasEnded = true;
      const left = [...waiting, ...seats.flatMap(({ job }) => job ?? [])];
      waiting = [];
      for (const { helper } of seats.splice(0)) {
        helper.onmessage = helper.onerror = null;
        helper.terminate();
      }
      for (const job of left) tell(job, 'dropped' satisfies NotDrawn);
      kept.end();
    },
  };
}
