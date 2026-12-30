import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { chatIsLeft, startsOf, type Starts } from '../../domain/frame-layout.ts';

/**
 * The chat's card taken by the empty part of its head and carried to the other side of the window: it goes along with
 * the pointer, the room glides to the side it left as soon as it is carried far enough, and let go it settles in its
 * place. Escape, or the pointer taken away, puts it back where it was. Which side it is on is the caller's to remember.
 */

/** So far the pointer moves before the card is lifted: a press that only trembles moves nothing. */
const LIFTS_AFTER = 5;
export const GLIDE_MS = 340;
const GLIDE = 'cubic-bezier(0.3, 1.25, 0.5, 1)';

type Sides = { readonly room: number; readonly chat: number };
type Held = { readonly id: number; readonly from: number; readonly began: boolean; /** Where the card's left edge was as it was taken. */ readonly at: number };

/** How far off its own place an element is drawn just now, also in the middle of a glide. */
const offsetOf = (element: HTMLElement): number => new DOMMatrixReadOnly(getComputedStyle(element).transform).m41;

/** The card where the pointer has it: so far off its place. */
const hold = (card: HTMLElement, off: number): void => card.style.setProperty('--carried', `${off}px`);

/** From `off` its place, into it. */
function glide(element: HTMLElement, off: number, moves: boolean): void {
  for (const going of element.getAnimations()) if (going.id === 'side') going.cancel();
  if (moves && Math.abs(off) > 0.5) element.animate([{ transform: `translateX(${off}px)` }, { transform: 'none' }], { id: 'side', duration: GLIDE_MS, easing: GLIDE });
}

export function useChatMove({ left, sides, ready, moves, onLeft }: {
  /** The side it is kept on. */
  readonly left: boolean;
  /** Null while the width is not known. */
  readonly sides: Sides | null;
  /** The chat is unfolded and still: only then it can be taken. */
  readonly ready: boolean;
  /** Whether it is to be seen gliding. */
  readonly moves: boolean;
  onLeft(left: boolean): void;
}) {
  const room = useRef<HTMLElement>(null);
  const chat = useRef<HTMLElement>(null);
  const held = useRef<Held | null>(null);
  /** The side it would be on, let go now; null while nobody carries it. */
  const [carried, setCarried] = useState<boolean | null>(null);
  const isLeft = carried ?? left;
  const isCarried = carried !== null;

  /** Where the pointer has the card's left edge, from it being lifted until it is drawn in its place again. */
  const at = useRef<number | null>(null);
  const starts = sides === null ? null : startsOf(sides, isLeft);
  const was = useRef<(Starts & { readonly isLeft: boolean }) | null>(null);
  // In the same frame as the sides change their places: a frame between the two would show the card a window's half away.
  useLayoutEffect(() => {
    const before = was.current;
    was.current = starts === null ? null : { ...starts, isLeft };
    if (before === null || starts === null) return;
    const card = chat.current!;
    const changed = before.isLeft !== isLeft;
    if (changed) glide(room.current!, before.room + offsetOf(room.current!) - starts.room, moves);
    if (isCarried) return hold(card, at.current! - starts.chat);
    // Being lifted this moment, and drawn for another reason.
    if (held.current?.began) return;
    const from = at.current ?? (changed ? before.chat + offsetOf(card) : null);
    if (from === null) return;
    at.current = null;
    card.style.removeProperty('--carried');
    glide(card, from - starts.chat, moves);
  });

  const carry = (x: number): void => {
    at.current = held.current!.at + x - held.current!.from;
    const next = chatIsLeft(sides!, left, at.current);
    if (next !== isLeft) setCarried(next);
    else hold(chat.current!, at.current - startsOf(sides!, isLeft).chat);
  };
  const letGo = (keeps: boolean): void => {
    const own = held.current;
    held.current = null;
    if (!own?.began) return;
    // Lifted and let go before it was drawn once: nothing is to be put back into its place.
    if (!isCarried) {
      at.current = null;
      chat.current?.style.removeProperty('--carried');
    }
    setCarried(null);
    if (keeps && isLeft !== left) onLeft(isLeft);
  };

  const putBack = useEffectEvent(() => letGo(false));
  useEffect(() => {
    if (!isCarried) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      putBack();
    };
    // Another window is in front, or this one has another size: where it was let go nobody can tell.
    const gone = (): void => putBack();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', gone);
    window.addEventListener('resize', gone);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', gone);
      window.removeEventListener('resize', gone);
    };
  }, [isCarried]);
  // Folded away or covered by another page while it is carried: there is nothing to carry any more.
  useEffect(() => {
    if (!ready) putBack();
  }, [ready]);

  /** Another finger, or another button, lets nothing go. */
  const isIts = (event: React.PointerEvent): boolean => held.current?.id === event.pointerId;
  const pointer: React.HTMLAttributes<HTMLElement> = {
    onPointerDown: (event) => {
      const grip = gripOf(event.target);
      if (!ready || sides === null || event.button !== 0 || grip === null || held.current !== null) return;
      // At once, not only when it is lifted: at the edge of the card the first movement already leaves it.
      grip.setPointerCapture(event.pointerId);
      held.current = { id: event.pointerId, from: event.clientX, began: false, at: 0 };
    },
    onPointerMove: (event) => {
      const own = held.current;
      if (own === null || own.id !== event.pointerId || sides === null) return;
      if (event.buttons === 0) return letGo(true);
      if (!own.began) {
        if (Math.abs(event.clientX - own.from) < LIFTS_AFTER) return;
        held.current = { ...own, began: true, at: startsOf(sides, left).chat + offsetOf(chat.current!) };
        glide(chat.current!, 0, false);
        setCarried(left);
        at.current = held.current.at;
      }
      carry(event.clientX);
    },
    onPointerUp: (event) => isIts(event) && letGo(true),
    onPointerCancel: (event) => isIts(event) && letGo(false),
    onLostPointerCapture: (event) => isIts(event) && letGo(false),
  };
  return { room, chat, isLeft, isCarried, pointer };
}

/** The head of what is on the chat's side, but for what can be pressed or written in there. */
const gripOf = (target: EventTarget): Element | null =>
  target instanceof Element && target.closest('button, a, input, textarea, select, label, [contenteditable], [role="button"], [role="tab"], [role="menu"], [role="listbox"], [role="dialog"]') === null ? target.closest('[data-grip]') : null;
