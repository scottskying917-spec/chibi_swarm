import { useSyncExternalStore } from 'react';
import { FIRST_SETTINGS, type AppAsk, type AppNews, type AppReply, type AppState, type ChibiBridge, type HandedFile, type RoomNews } from '../contracts/app-api.ts';
import { TO_BEGIN_WITH } from '../contracts/phrases.ts';
import { NO_UPDATE } from '../contracts/update.ts';
import { FIRST_SET } from '../domain/board-set.ts';
import { FIRST_BOARD, inOurs } from '../domain/board.ts';
import { ours } from '../words/tr.ts';
import { tellPieces } from './rooms/own-images.ts';

declare global {
  interface Window {
    /** Put there by the preload script. */
    chibi?: ChibiBridge;
  }
}

/**
 * The page's side of its way to the main process: the app's state as last told, whole at any moment, and what is asked
 * of the main process. Everything of the page that shows the state reads it here.
 */
let state: AppState | null = null;
const FIRST_STATE: AppState = { projects: [], rooms: {}, allowances: [], vendors: [], board: FIRST_BOARD, boards: FIRST_SET, atWork: {}, talks: {}, takenOver: {}, arranged: {}, templates: [], looks: [], worn: {}, drawings: [], pieces: [], settings: FIRST_SETTINGS, phrases: TO_BEGIN_WITH.phrases, chats: [], waiting: [], queues: {}, hooks: [], missed: false, setups: [], newModels: [], update: NO_UPDATE };
const watchers = new Set<() => void>();
const hearers = new Set<(news: AppNews) => void>();

const inOwn = (text: string | null): string | null => (text === null ? null : ours(text));
/** Each part of a record, put another way. */
const eachOf = <T>(record: Readonly<Record<string, T>>, change: (one: T) => T): Record<string, T> => Object.fromEntries(Object.entries(record).map(([key, one]) => [key, change(one)]));

/**
 * What the main process tells, in the language of now: that one outlives a page, and has what it heard before the
 * person took another language in the words of then. What a person or a model wrote is no sentence of the app's, and
 * stays as it is.
 */
export const inWordsOfNow = <T extends Partial<AppState>>(news: T): T => ({
  ...news,
  ...(news.rooms !== undefined && { rooms: eachOf(news.rooms, (room) => ({ ...room, desks: eachOf(room.desks, (desk) => ({ ...desk, shown: { ...desk.shown, text: inOwn(desk.shown.text), said: inOwn(desk.shown.said) } })) })) }),
  ...(news.allowances !== undefined && { allowances: news.allowances.map((one) => ({ ...one, windows: one.windows.map((window) => ({ ...window, label: ours(window.label) })) })) }),
  ...(news.board !== undefined && { board: inOurs(news.board) }),
  ...(news.boards !== undefined && { boards: { ...news.boards, boards: news.boards.boards.map((board) => inOurs({ ...board, name: ours(board.name) })) } }),
});

const take = (next: Partial<AppState>): void => {
  note(next.rooms);
  // Before anybody shows a room that has some of it.
  if (next.pieces !== undefined) tellPieces(next.pieces);
  // News that came before the first whole state is in that state already.
  if (state === null) return;
  state = { ...state, ...next };
  for (const told of watchers) told();
};

/** When each project's news came: what a mood has been on for is reckoned on from there. */
const cameAt = new WeakMap<RoomNews, number>();
const note = (rooms: AppState['rooms'] | undefined): void => {
  for (const news of Object.values(rooms ?? {})) if (!cameAt.has(news)) cameAt.set(news, Date.now());
};
export const toldAt = (news: RoomNews): number => cameAt.get(news) ?? Date.now();

let begun = false;
/** Asks for the state and listens from then on. Once for the page's whole life. */
function begin(): void {
  if (begun) return;
  begun = true;
  // No app around the page: it shows what there is without one.
  if (window.chibi === undefined) {
    state = FIRST_STATE;
    return;
  }
  window.chibi.listen((came) => {
    const news = came.type === 'state' ? { ...came, state: inWordsOfNow(came.state) } : came;
    if (news.type === 'state') take(news.state);
    for (const told of hearers) told(news);
  });
  void ask({ type: 'hello' }).then((reply) => {
    state = reply.ok ? inWordsOfNow(reply.value) : FIRST_STATE;
    note(state.rooms);
    tellPieces(state.pieces);
    for (const told of watchers) told();
  });
}

export const appLink = {
  /** Null until the main process has answered for the first time. The same object until something changed. */
  state: (): AppState | null => state,
  watch(told: () => void): () => void {
    begin();
    watchers.add(told);
    return () => void watchers.delete(told);
  },
  /** Told of all news, the state's own included. */
  hear(told: (news: AppNews) => void): () => void {
    begin();
    hearers.add(told);
    return () => void hearers.delete(told);
  },
};

/** Asks the main process for something. An ask that could not even be made is answered as refused: nobody has to catch anything. */
export function ask<A extends AppAsk>(what: A): Promise<AppReply<A['type']>> {
  const refused = { ok: false, why: 'refused' } as const;
  return window.chibi === undefined ? Promise.resolve(refused) : window.chibi.ask(what).catch(() => refused);
}

/** Hands over a file the person dropped or chose; null for one that is nowhere on this computer. */
export const hand = (file: File): Promise<HandedFile | null> => (window.chibi === undefined ? Promise.resolve(null) : window.chibi.hand(file).catch(() => null));

export const useApp = (): AppState | null => useSyncExternalStore(appLink.watch, appLink.state);
