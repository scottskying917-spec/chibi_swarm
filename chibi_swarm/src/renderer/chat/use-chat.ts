import { useEffect, useRef, useSyncExternalStore } from 'react';
import { openAsks, matesOf } from '../../domain/chat-view.ts';
import { askOf, cardKey, chatCards, type PendingCard } from '../../domain/pending.ts';
import { NOTHING_UNSENT, parseUnsent, printUnsent, type Unsent } from '../../domain/unsent.ts';
import { appLink, ask } from '../app-link.ts';
import { createChatRoom, type ChatRoom, type RoomState } from './chat-room.ts';

/** A window that is covered draws no pictures: what was heard is put in its place all the same, a little later. */
const WITHOUT_A_FRAME = 250;

/** Under this name what was written and not sent is kept in the window's own storage. */
const UNSENT_KEY = 'chibi.unsent';
/** Not at every letter: a little after the last one, and when the page goes. */
const KEPT_AFTER = 400;
const unsent = {
  left: ((): Unsent => {
    try {
      return parseUnsent(localStorage.getItem(UNSENT_KEY));
    } catch {
      return NOTHING_UNSENT;
    }
  })(),
  toKeep: null as Unsent | null,
  timer: undefined as ReturnType<typeof setTimeout> | undefined,
  put(): void {
    clearTimeout(unsent.timer);
    if (unsent.toKeep === null) return;
    try {
      localStorage.setItem(UNSENT_KEY, printUnsent(unsent.toKeep));
    } catch {
      // Not kept: the next start begins with nothing written.
    }
    unsent.toKeep = null;
  },
  keep(now: Unsent): void {
    clearTimeout(unsent.timer);
    unsent.toKeep = now;
    unsent.timer = setTimeout(unsent.put, KEPT_AFTER);
  },
};
globalThis.window?.addEventListener('pagehide', unsent.put);

/** The one hold on the conversations the page has. */
export const chatRoom: ChatRoom = createChatRoom({
  ask,
  hear: (told) => void appLink.hear(told),
  frame(work) {
    let done = false;
    const once = (): void => {
      if (done) return;
      done = true;
      work();
    };
    requestAnimationFrame(once);
    setTimeout(once, WITHOUT_A_FRAME);
  },
  later: (ms, work) => void setTimeout(work, ms),
  now: () => Date.now(),
  newId: () => crypto.randomUUID(),
  unsent,
});

/** How the conversations stand, with `open` as the one shown and followed. */
export function useChat(open: string | null, room: ChatRoom = chatRoom): RoomState {
  const state = useSyncExternalStore(room.watch, room.state, room.state);
  useEffect(() => room.open(open), [room, open]);
  return state;
}

const NONE: readonly PendingCard[] = [];
/** What the conversation shown waits for, as cards. */
export function cardsOf(state: RoomState, project: string): readonly PendingCard[] {
  const asked = openAsks(state.log).filter((one) => !state.answered.has(askOf(one)));
  return asked.length === 0 || state.log.vendor === null ? NONE : chatCards(asked, { vendor: state.log.vendor, room: project, mates: matesOf(state.log) });
}
/**
 * The same for whoever needs to know of them where the chat is not drawn: with the chat folded away, they still wait.
 * The same list until a card comes or goes, so that words coming in draw nothing anew there.
 */
export function useChatCards(open: string | null, project: string, room: ChatRoom = chatRoom): readonly PendingCard[] {
  const last = useRef({ project, cards: NONE });
  const cardsNow = (): readonly PendingCard[] => {
    const cards = cardsOf(room.state(), project);
    const were = last.current;
    if (were.project !== project || cards.map(cardKey).join() !== were.cards.map(cardKey).join()) last.current = { project, cards };
    return last.current.cards;
  };
  const cards = useSyncExternalStore(room.watch, cardsNow, cardsNow);
  useEffect(() => room.open(open), [room, open]);
  return cards;
}
