import { useEffect, useEffectEvent } from 'react';
import { layers, swallow } from '../frame/layers.ts';

/**
 * Closes something small that lies over the page: by Escape, which nothing behind it hears, or by a press outside it
 * and outside the button it came from, which does nothing but that. The focus goes back to the button. `waits`: both
 * are for something that lies over this one, and it stays. `first`: what Escape is for before that, if there is
 * something: then it says so.
 */
export function useDismiss(card: React.RefObject<HTMLElement | null>, from: React.RefObject<HTMLElement | null> | null, onClose: () => void, waits = false, first: () => boolean = () => false): void {
  const isOver = useEffectEvent(() => waits);
  const close = useEffectEvent(onClose);
  const isForFirst = useEffectEvent(first);
  useEffect(() => {
    /** A dialog lies over the whole page, and this is under it: what is pressed is for that one. */
    const isUnder = (): boolean => [...document.querySelectorAll('dialog:modal')].some((dialog) => !dialog.contains(card.current) && card.current?.contains(dialog) !== true);
    const press = (event: PointerEvent) => {
      if (isOver() || isUnder() || !(event.target instanceof Node) || card.current?.contains(event.target) === true || from?.current?.contains(event.target) === true) return;
      swallow(event);
      if (card.current?.contains(document.activeElement) === true) from?.current?.focus({ preventScroll: true });
      close();
    };
    const escape = (event: KeyboardEvent) => {
      // Escape while the input method is choosing a word is the input method's.
      if (event.key !== 'Escape' || event.isComposing || isOver() || isUnder()) return;
      event.stopPropagation();
      if (isForFirst()) return;
      close();
      from?.current?.focus();
    };
    const gone = layers.came();
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('keydown', escape, true);
      gone();
    };
  }, [card, from]);
}
