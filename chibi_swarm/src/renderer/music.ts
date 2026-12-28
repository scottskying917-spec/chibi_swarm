import * as z from 'zod';
import { MUSIC, type MusicPiece, type Settings } from '../contracts/app-api.ts';

/**
 * The background music: soft pieces of the app's own that go on one after the other, or one of them over and over. It is
 * there to be forgotten: before the app calls the person it falls silent, and it comes back a few seconds after; while a
 * film in the chat is heard it waits as well. A piece is only read once it is wanted. For another language the page is
 * opened anew: the piece goes on from where it would be by then.
 */
const FILES: Readonly<Record<MusicPiece, string>> = {
  'little-steps': new URL('./music/little-steps.ogg', import.meta.url).href,
  'pocket-game': new URL('./music/pocket-game.ogg', import.meta.url).href,
  'cat-nap': new URL('./music/cat-nap.ogg', import.meta.url).href,
  'milk-tea': new URL('./music/milk-tea.ogg', import.meta.url).href,
  'after-class': new URL('./music/after-class.ogg', import.meta.url).href,
  'night-light': new URL('./music/night-light.ogg', import.meta.url).href,
};

/** So long after the app's own sound is over the music is back. */
export const BACK_AFTER_MS = 3000;
const DOWN_MS = 180;
const UP_MS = 1400;
/** What only went on is not to come up anew: just so slowly that it does not begin with a crack. */
const ON_MS = 120;
const STEP_MS = 30;

export type Wish = Pick<Settings, 'music' | 'musicPiece' | 'musicVolume'>;
/** What of a sound element the music needs. */
export type Player = Pick<HTMLAudioElement, 'src' | 'volume' | 'loop' | 'paused' | 'currentTime' | 'play' | 'pause' | 'onended'>;
/** A piece, and how far into it, in seconds. */
export type Place = { readonly piece: MusicPiece; readonly at: number };
/** Where it goes on after a page that was there before, and how long it still has to be silent for something that was heard there. */
export type GoesOn = Place & { readonly quiet: number };
export type MusicState = { readonly piece: MusicPiece | null; readonly heard: boolean; readonly volume: number };
export type Music = {
  want(wish: Wish): void;
  /** The app is about to be heard for so long: silence for it, and for a few seconds after. Answers how long to wait until it is quiet. */
  makeWay(ms: number): number;
  /** Something else that is heard, for as long as it lasts: a film. Answers what is to be called when it is over. */
  giveWay(): () => void;
  now(): MusicState;
  /** Where the music is, heard or not; null before there was any. */
  place(): Place | null;
  /** How long it is still silent for what is heard, or just was. */
  quiet(): number;
  /** On to the one after the one it is at; nothing before there was any. */
  next(): void;
  /** Is told whenever it comes to another piece. Answers what is to be called to be told no more. */
  watch(tell: () => void): () => void;
};

export function createMusic(parts: { readonly player: () => Player; readonly load: (piece: MusicPiece) => Promise<string>; readonly drop: (address: string) => void; readonly chance: () => number; /** Where it goes on, after a page that was there before this one. Asked for as it begins, and that once. */ readonly goesOn?: () => GoesOn | null }): Music {
  let wish: Wish = { music: false, musicPiece: 'all', musicVolume: 0 };
  let player: Player | null = null;
  let piece: MusicPiece | null = null;
  /** The piece that is in the player, by its address there. */
  let laid: { readonly piece: MusicPiece; readonly address: string } | null = null;
  let quietUntil = 0;
  let others = 0;
  let begun = false;
  const watchers = new Set<() => void>();
  let waits: ReturnType<typeof setTimeout> | undefined;
  /** The change of loudness that goes on: a new one takes its place. */
  let fading: { readonly beat: ReturnType<typeof setInterval>; over(whole: boolean): void } | null = null;

  // The ear takes loudness by proportion: half way along the slider is to sound half as loud.
  const loud = (): number => wish.musicVolume ** 2;
  const may = (): boolean => wish.music && wish.musicVolume > 0 && others === 0 && performance.now() >= quietUntil;

  /** Answers whether it got there: false once something else is wanted meanwhile. */
  const fade = (to: number, ms: number): Promise<boolean> =>
    new Promise((resolve) => {
      fading?.over(false);
      const on = player!;
      const [from, began] = [on.volume, performance.now()];
      const over = (whole: boolean): void => {
        clearInterval(beat);
        fading = null;
        resolve(whole);
      };
      const beat = setInterval(() => {
        const part = Math.min(1, (performance.now() - began) / ms);
        on.volume = from + (to - from) * part;
        if (part === 1) over(true);
      }, STEP_MS);
      fading = { beat, over };
    });

  async function lay(next: MusicPiece): Promise<boolean> {
    if (piece !== next) {
      piece = next;
      for (const tell of watchers) tell();
    }
    if (laid?.piece === next) return true;
    const address = await parts.load(next).catch(() => null);
    // Another one was chosen while this one was read, or it cannot be read: then there is no music.
    if (address === null) return false;
    if (piece !== next) {
      parts.drop(address);
      return false;
    }
    if (!player!.paused) await fade(0, DOWN_MS);
    if (piece !== next) {
      parts.drop(address);
      return false;
    }
    const before = laid;
    laid = { piece: next, address };
    player!.src = address;
    if (before !== null) parts.drop(before.address);
    return true;
  }

  async function sound(): Promise<void> {
    if (!begun) {
      begun = true;
      const from = parts.goesOn?.() ?? null;
      if (from !== null) {
        quietUntil = Math.max(quietUntil, performance.now() + from.quiet);
        if (!may()) settle();
        if (wish.musicPiece === 'all' || wish.musicPiece === from.piece) return start(from);
      }
    }
    await start(null);
  }

  function after(): void {
    void go(MUSIC[(MUSIC.indexOf(piece!) + 1) % MUSIC.length]!);
  }

  async function start(from: Place | null): Promise<void> {
    if (player === null) {
      player = parts.player();
      player.onended = after;
    }
    // One after the other they begin anywhere: not every day with the same one.
    await go(from?.piece ?? (wish.musicPiece === 'all' ? (piece ?? MUSIC[Math.floor(parts.chance() * MUSIC.length)]!) : wish.musicPiece), from);
  }

  async function go(next: MusicPiece, from: Place | null = null): Promise<void> {
    const other = laid?.piece !== next;
    if (!(await lay(next))) return;
    const on = player!;
    on.loop = wish.musicPiece !== 'all';
    if (from !== null) on.currentTime = from.at;
    if (!may()) return;
    if (other || on.paused) {
      on.volume = 0;
      if (!(await on.play().then(() => true, () => false))) return;
      if (!may()) return void on.pause();
    }
    void fade(loud(), from === null ? UP_MS : ON_MS);
  }

  /** As things are now: heard, or silent at once and stopped as soon as it has gone out. */
  function settle(): void {
    clearTimeout(waits);
    if (may()) return void sound();
    if (player !== null && !player.paused) {
      const on = player;
      void fade(0, DOWN_MS).then((silent) => silent && on.pause());
    }
    const left = quietUntil - performance.now();
    if (wish.music && others === 0 && left > 0) waits = setTimeout(settle, left);
  }

  return {
    want(next) {
      const was = wish;
      wish = next;
      const same = was.music === next.music && was.musicPiece === next.musicPiece;
      // Only the slider was moved: it is to be heard as it moves.
      if (same && may() && player !== null && !player.paused) return void fade(loud(), DOWN_MS);
      if (same && was.musicVolume === next.musicVolume) return;
      settle();
    },
    makeWay(ms) {
      const heard = player !== null && !player.paused;
      quietUntil = Math.max(quietUntil, performance.now() + (heard ? DOWN_MS : 0) + ms + BACK_AFTER_MS);
      settle();
      return heard ? DOWN_MS : 0;
    },
    giveWay() {
      others += 1;
      settle();
      let over = false;
      return () => {
        if (over) return;
        over = true;
        others -= 1;
        settle();
      };
    },
    now: () => ({ piece, heard: player !== null && !player.paused, volume: player?.volume ?? 0 }),
    place: () => (laid === null ? null : { piece: laid.piece, at: player!.currentTime }),
    quiet: () => Math.max(0, quietUntil - performance.now()),
    next: () => void (player !== null && piece !== null && after()),
    watch(tell) {
      watchers.add(tell);
      return () => void watchers.delete(tell);
    },
  };
}

const LEFT = 'chibi-music';
/** `when`: it was heard until then; null for one that was silent. `until`: so long it was to be silent. */
const Left = z.object({ piece: z.enum(MUSIC), at: z.number().nonnegative(), when: z.number().nullable(), until: z.number() });
/** Written down as the page goes; it lasts as long as the window does. */
export function leaveMusic(store: Pick<Storage, 'setItem'>, music: Pick<Music, 'now' | 'place' | 'quiet'>, now: number): void {
  const place = music.place();
  if (place !== null) store.setItem(LEFT, JSON.stringify({ ...place, when: music.now().heard ? now : null, until: now + music.quiet() }));
}
/** Where the piece would be by now, had the page not been opened anew. */
export function goesOnFrom(store: Pick<Storage, 'getItem' | 'removeItem'>, now: number): GoesOn | null {
  try {
    const { piece, at, when, until } = Left.parse(JSON.parse(store.getItem(LEFT) ?? ''));
    store.removeItem(LEFT);
    return { piece, at: when === null ? at : at + Math.max(0, now - when) / 1000, quiet: Math.max(0, until - now) };
  } catch {
    return null;
  }
}

const isolated = new URLSearchParams(location.search).has('isolated');
export const music: Music = createMusic({
  player: () => {
    const on = new Audio();
    // An isolated run goes through all of it, and nobody hears it.
    on.muted = isolated;
    return on;
  },
  // As a whole in the memory of the page, 1 MB: only so can it go back to its beginning.
  load: async (piece) => URL.createObjectURL(await (await fetch(FILES[piece])).blob()),
  drop: (address) => URL.revokeObjectURL(address),
  chance: Math.random,
  goesOn: () => goesOnFrom(sessionStorage, Date.now()),
});
/** For the page that comes after this one. */
export const leaveMusicBehind = (page: Window): (() => void) => {
  const goes = (): void => leaveMusic(sessionStorage, music, Date.now());
  page.addEventListener('pagehide', goes);
  return () => page.removeEventListener('pagehide', goes);
};

/** Every film on the page that is heard has the music wait until it stops or is over. */
export function hearFilms(page: Document): () => void {
  const playing = new Map<HTMLMediaElement, () => void>();
  const began = ({ target }: Event): void => {
    if (!(target instanceof HTMLVideoElement) || target.muted || playing.has(target)) return;
    playing.set(target, music.giveWay());
    // Asked of the film itself: one that is taken off the page stops as well, and the page does not hear of it.
    const over = (): void => {
      for (const what of ['pause', 'ended', 'emptied']) target.removeEventListener(what, over);
      playing.get(target)?.();
      playing.delete(target);
    };
    for (const what of ['pause', 'ended', 'emptied']) target.addEventListener(what, over);
  };
  page.addEventListener('playing', began, true);
  return () => page.removeEventListener('playing', began, true);
}

declare global {
  interface Window {
    __chibiMusic?: () => MusicState & { readonly at: number };
  }
}
if (isolated) window.__chibiMusic = () => ({ ...music.now(), at: music.place()?.at ?? 0 });
