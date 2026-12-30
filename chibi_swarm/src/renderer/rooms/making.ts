import { useSyncExternalStore } from 'react';
import type { AppAsk, AppReply } from '../../contracts/app-api.ts';
import { HANDS, painterIn, type GivenPicture, type Hand, type NoneDrawn, type PageDrawing, type Painter } from '../../contracts/drawing.ts';
import type { NewPiece } from '../../contracts/own-pieces.ts';
import type { NoPiece } from '../../domain/piece-cut.ts';
import { notDrawnWords } from '../../domain/draw-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { noPieceWords, PIECE_WISH_MOST, pieceName, pieceWords, type PieceSize } from '../../domain/piece-words.ts';
import { tr } from '../../words/tr.ts';

/**
 * Furniture being drawn for the person, one piece after the other. It is held by the page and not by the panel, which
 * goes and comes. What was drawn is in their furniture at once, for it cost them allowance: they look at it there, put
 * it into a room, have it drawn anew, or delete it.
 */
export type Wanted = {
  /** What the person says of it. */
  readonly wish: string;
  readonly size: PieceSize;
  /** The style of the room it is drawn like. */
  readonly style: string;
};
type Unfit = NoPiece | 'not-kept' | 'full';
export type MakingState = {
  /** Null: the first who can. */
  readonly vendor: Hand | null;
  /** Those that are drawn next, the first one first. */
  readonly next: readonly Wanted[];
  readonly doing: (Wanted & { readonly vendor: Painter; readonly since: number; readonly onPage: boolean }) | null;
  /** Those that came and that the person has said nothing to yet, by what each is kept as; the newest first. */
  readonly came: readonly (Wanted & { readonly id: string; readonly vendor: Painter })[];
  /** Why the last one came to nothing: it is the first of `next` again, unless the person gave it up. */
  readonly not: ({ readonly of: Wanted; readonly vendor: Painter } & ({ readonly none: NoneDrawn } | { readonly unfit: Unfit })) | null;
};
export type Making = {
  state(): MakingState;
  watch(told: () => void): () => void;
  choose(vendor: Hand): void;
  /** These are wanted too. One that is wanted already is not wanted twice. False: there was no room for all of them. */
  want(some: readonly Wanted[]): boolean;
  /** That one is not wanted any more. */
  leave(at: number): void;
  /** Has all that are wanted drawn, one after the other, until there are none or one comes to nothing. */
  begin(hand: Hand): void;
  /** Gives up the one that is being drawn, and goes on with none; the others stay wanted. */
  stop(): void;
  /** The person has seen this one: it is only in the list from now on. */
  seen(id: string): void;
};

export type MakingParts = {
  ask<A extends AppAsk>(what: A): Promise<AppReply<A['type']>>;
  now(): number;
  /** As many are kept as can be: another would be drawn for nothing. */
  isFull(): boolean;
  took(vendor: Painter, ms: number): void;
  /** The two pictures that go along. */
  tiles(size: PieceSize): Promise<GivenPicture | null>;
  room(style: string): Promise<GivenPicture | null>;
  /** The piece in the picture that came. */
  cut(file: Blob, size: PieceSize): Promise<Omit<NewPiece, 'name' | 'vendor'> | NoPiece>;
  readonly page: { go(goes: Pick<PageDrawing, 'words' | 'pictures'>): Promise<Blob | null>; stop(): void; isTaken(): boolean };
  readonly kept: { read(): string | null; write(text: string): void };
};
const isSame = (one: Wanted, other: Wanted): boolean => one.wish === other.wish && one.style === other.style;
/** So many can be wanted at a time. */
export const WANTED_MOST = 8;

export function createMaking({ ask, now, isFull, took, tiles, room, cut, page, kept }: MakingParts): Making {
  let state: MakingState = { vendor: HANDS.find((one) => one === kept.read()) ?? null, next: [], doing: null, came: [], not: null };
  const watchers = new Set<() => void>();
  /** What was drawn is being kept: that is not given up any more, only what would come after it. */
  let [keeping, halts] = [false, false];
  const set = (part: Partial<MakingState>): void => {
    state = { ...state, ...part };
    for (const told of watchers) told();
  };

  /** The picture of one, or why there is none. */
  async function drawn(one: Wanted, hand: Hand, isStill: () => boolean): Promise<Blob | NoneDrawn> {
    const [floor, others] = await Promise.all([tiles(one.size), room(one.style)]).catch(() => [null, null]);
    if (!isStill()) return { why: 'stopped' };
    if (floor === null || others === null) return { why: 'unknown' };
    const words = pieceWords(one.wish);
    if (hand === 'gemini-web') return page.isTaken() ? { why: 'busy' } : ((await page.go({ words, pictures: [floor, others] })) ?? { why: 'stopped' });
    const reply = await ask({ type: 'piece-draw', vendor: painterIn(hand), words, tiles: floor, room: others }).catch(() => null);
    if (reply === null) return { why: 'unknown' };
    if (!reply.ok) return { why: reply.why };
    return 'why' in reply.value ? reply.value : new Blob([reply.value.bytes]);
  }
  async function go(hand: Hand): Promise<void> {
    for (;;) {
      const [one, ...others] = state.next;
      if (one === undefined || state.doing !== null) return;
      const vendor = painterIn(hand);
      if (isFull()) return set({ not: { of: one, vendor, unfit: 'full' } });
      const mine = { ...one, vendor, since: now(), onPage: hand === 'gemini-web' };
      const isStill = (): boolean => state.doing === mine;
      set({ doing: mine, next: others, not: null });
      const file = await drawn(one, hand, isStill).catch((): NoneDrawn => ({ why: 'unknown' }));
      if (!isStill()) return;
      const failed = (why: { readonly none: NoneDrawn } | { readonly unfit: Unfit }): void => set({ doing: null, next: [one, ...state.next], not: { of: one, vendor, ...why } });
      if (!(file instanceof Blob)) return failed({ none: file });
      if (!mine.onPage) took(vendor, now() - mine.since);
      const piece = await cut(file, one.size).catch((): NoPiece => 'empty');
      if (!isStill()) return;
      if (typeof piece === 'string') return failed({ unfit: piece });
      [keeping, halts] = [true, false];
      const reply = await ask({ type: 'piece-keep', name: pieceName(one.wish), vendor, ...piece }).catch(() => null);
      keeping = false;
      const id = reply?.ok === true ? reply.value : null;
      if (id === null) return failed({ unfit: 'not-kept' });
      set({ doing: null, came: [{ ...one, id, vendor }, ...state.came] });
      if (halts) return;
    }
  }
  return {
    state: () => state,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    choose(vendor) {
      kept.write(vendor);
      set({ vendor });
    },
    want(some) {
      const wanted = [...state.next];
      let all = true;
      for (const { wish, ...one } of some) {
        const its = { ...one, wish: wish.trim().slice(0, PIECE_WISH_MOST) };
        if (its.wish === '' || wanted.some((other) => isSame(other, its)) || (state.doing !== null && isSame(state.doing, its))) continue;
        if (wanted.length < WANTED_MOST) wanted.push(its);
        else all = false;
      }
      set({ next: wanted });
      return all;
    },
    leave(at) {
      set({ next: state.next.filter((_, i) => i !== at), ...(at === 0 && { not: null }) });
    },
    begin: (hand) => void go(hand),
    stop() {
      if (state.doing === null) return;
      if (keeping) return void (halts = true);
      const { vendor, onPage, since: _, ...one } = state.doing;
      set({ doing: null, next: [one, ...state.next], not: { of: one, vendor, none: { why: 'stopped' } } });
      if (onPage) page.stop();
      else void ask({ type: 'look-draw-stop' });
    },
    seen: (id) => set({ came: state.came.filter((one) => one.id !== id) }),
  };
}
export const useMaking = (making: Making): MakingState => useSyncExternalStore(making.watch, making.state, making.state);

export const isStopped = (not: MakingState['not']): boolean => not !== null && 'none' in not && not.none.why === 'stopped';
/** What is said of it where the person is somewhere else. */
export function madeWords({ not, came }: MakingState): string {
  if (not !== null) return 'none' in not ? notDrawnWords(not.none, not.vendor) : noPieceWords(not.unfit, not.vendor);
  const [last] = came;
  return last === undefined ? '' : came.length > 1 ? tr`${came.length} 件家具畫好了！去佈置看看。` : tr`${NAMES[last.vendor]} 畫好「${pieceName(last.wish)}」了！去佈置看看。`;
}
