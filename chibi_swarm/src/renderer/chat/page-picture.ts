import { useSyncExternalStore } from 'react';
import type { AppAsk, AppReply } from '../../contracts/app-api.ts';
import { PAGE_PICTURES_MOST, type GivenPicture, type Shape } from '../../contracts/drawing.ts';
import type { PageOffer, PersonsPicture } from '../../domain/page-picture.ts';
import { tr } from '../../words/tr.ts';
import { tripWaits, type PageTrip, type TripState } from '../looks/page-trip.ts';

/**
 * A picture for a conversation made on Gemini's page on the web, from the offer under its turn to the picture in it.
 * Held here and not by the card, for the person looks at other conversations meanwhile. The way there itself is the one
 * 「換造型」 goes too (`page-trip.ts`): one at a time for the whole app.
 */

/** What the person has filled in under a turn. `goes`: the pictures of their message that go along. */
export type Draft = { readonly words: string; readonly shape: Shape; readonly goes: readonly PersonsPicture[] };
/** The one under way. `goes`: until the picture is in the person's hands. `saves`: it is being put into the conversation. `not-kept`: that came to nothing, and it is still here. */
export type Job = { readonly chat: string; readonly turn: number; readonly stands: 'goes' | 'saves' | 'not-kept' };
/** `picture-gone`: one that was to go along is not there any more. `taken`: somebody else was there first. */
export type NotBegun = 'picture-gone' | 'taken';
export type PagePicturesState = {
  /** By the turn it is for (`turnKey`): there, the form is open. */
  readonly drafts: ReadonlyMap<string, Draft>;
  readonly job: Job | null;
  /** The turns under which nothing is offered any more: put away, or done. */
  readonly away: readonly string[];
  readonly not: { readonly key: string; readonly why: NotBegun } | null;
};
export type PagePictures = {
  state(): PagePicturesState;
  watch(told: () => void): () => void;
  /** Opens the form, with what was to be made in it. */
  open(chat: string, offer: Pick<PageOffer, 'turn' | 'words' | 'pictures'>): void;
  fill(chat: string, turn: number, part: Partial<Draft>): void;
  putAway(chat: string, turn: number): void;
  /** Has it made, with what is filled in. Nothing goes anywhere before this. */
  begin(chat: string, turn: number): Promise<void>;
  /** Puts the picture that is here into the conversation once more. */
  again(): Promise<void>;
  /** Gives up the one under way, also where it is here and could not be put in. */
  stop(): void;
};
export type PagePicturesParts = {
  ask<A extends AppAsk>(what: A): Promise<AppReply<A['type']>>;
  /** What is in a picture of that conversation; null: it is not there any more. */
  read(chat: string, id: string): Promise<Uint8Array<ArrayBuffer> | null>;
  readonly trip: Pick<PageTrip, 'go' | 'stop'>;
  readonly kept: { read(): string | null; write(text: string): void };
};

export const turnKey = (chat: string, turn: number): string => `${chat}:${turn}`;
/** So many turns are remembered as put away: only a conversation's last one is ever offered anything. */
export const AWAY_MOST = 200;
export function awayIn(text: string | null): readonly string[] {
  try {
    const kept: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(kept) ? kept.filter((one) => typeof one === 'string').slice(-AWAY_MOST) : [];
  } catch {
    return [];
  }
}

export function createPagePictures({ ask, read, trip, kept }: PagePicturesParts): PagePictures {
  let state: PagePicturesState = { drafts: new Map(), job: null, away: awayIn(kept.read()), not: null };
  const watchers = new Set<() => void>();
  const set = (part: Partial<PagePicturesState>): void => {
    state = { ...state, ...part };
    for (const told of watchers) told();
  };
  /** The picture the person said yes to, until it is in the conversation. */
  let held: Blob | null = null;
  const withDraft = (key: string, draft: Draft | null): ReadonlyMap<string, Draft> => {
    const drafts = new Map(state.drafts);
    if (draft === null) drafts.delete(key);
    else drafts.set(key, draft);
    return drafts;
  };
  const over = (key: string): Pick<PagePicturesState, 'drafts' | 'away' | 'not'> => {
    const away = [...state.away.filter((one) => one !== key), key].slice(-AWAY_MOST);
    kept.write(JSON.stringify(away));
    return { drafts: withDraft(key, null), away, not: null };
  };
  /** Into the conversation and the project's folder: whoever keeps it says under which name. */
  async function keep({ chat, turn }: Job, file: Blob): Promise<void> {
    held = file;
    const mine: Job = { chat, turn, stands: 'saves' };
    set({ job: mine });
    const reply = await ask({ type: 'chat-page-picture', chat, turn, bytes: new Uint8Array(await file.arrayBuffer()) }).catch(() => null);
    if (state.job !== mine) return;
    if (reply?.ok !== true) return set({ job: { ...mine, stands: 'not-kept' } });
    held = null;
    // Put away as well: nothing is offered again in the moment before the conversation tells of the picture.
    set({ job: null, ...over(turnKey(chat, turn)) });
  }

  return {
    state: () => state,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    open: (chat, { turn, words, pictures }) => set({ drafts: withDraft(turnKey(chat, turn), { words, shape: '1:1', goes: pictures.slice(0, PAGE_PICTURES_MOST) }), not: null }),
    fill(chat, turn, part) {
      const key = turnKey(chat, turn);
      const was = state.drafts.get(key);
      if (was !== undefined) set({ drafts: withDraft(key, { ...was, ...part }), not: null });
    },
    putAway: (chat, turn) => set(over(turnKey(chat, turn))),
    async begin(chat, turn) {
      const key = turnKey(chat, turn);
      const draft = state.drafts.get(key);
      const words = draft?.words.trim() ?? '';
      if (draft === undefined || words === '' || state.job !== null) return;
      const mine: Job = { chat, turn, stands: 'goes' };
      set({ job: mine, not: null });
      const pictures: GivenPicture[] = [];
      for (const { id, type } of draft.goes) {
        const bytes = await read(chat, id).catch(() => null);
        if (state.job !== mine) return;
        if (bytes === null) return set({ job: null, not: { key, why: 'picture-gone' } });
        pictures.push({ type, bytes });
      }
      const file = await trip.go({ words, shape: draft.shape, pictures, whose: 'chat', run: null, more: false });
      if (state.job !== mine) return;
      // Given up by the person it is no job any more: this one never got there.
      if (file === null) return set({ job: null, not: { key, why: 'taken' } });
      return keep(mine, file);
    },
    async again() {
      if (state.job?.stands === 'not-kept' && held !== null) await keep(state.job, held);
    },
    stop() {
      if (state.job === null) return;
      held = null;
      set({ job: null });
      trip.stop('chat');
    },
  };
}
export const usePagePictures = (pictures: PagePictures): PagePicturesState => useSyncExternalStore(pictures.watch, pictures.state, pictures.state);

/** It waits for a word of the person's: what is told of it to one who looks at something else. */
export const pictureWaits = ({ job }: Pick<PagePicturesState, 'job'>, trip: TripState): ReturnType<typeof tripWaits> =>
  job === null ? null : job.stands === 'not-kept' ? { vendor: 'gemini', words: tr`網頁版畫的圖沒有放進對話。` } : trip.trip?.whose === 'chat' ? tripWaits(trip) : null;
