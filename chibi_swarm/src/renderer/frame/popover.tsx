import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDismiss } from '../chat/dismiss.ts';

/**
 * A small card that opens at a button of the bar: over everything, so that nothing the button is in cuts it off. A
 * press outside it, which does nothing else, Escape, or the keyboard's focus going elsewhere closes it; closed by
 * either of the first two, the focus goes back to the button.
 */
/** A point of the window. */
export type Spot = { readonly x: number; readonly y: number };
export type PopoverProps = {
  /** The button it opens at. */
  at: React.RefObject<HTMLElement | null>;
  /** Where it opens instead: where the pointer was. */
  spot?: Spot | null;
  /** Which edge of the button it lines up with. */
  edge: 'left' | 'right';
  label: string;
  role?: 'menu' | 'dialog';
  className?: string;
  onClose(): void;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  /** What Escape is for before it closes the card; false: nothing. */
  onEscape?(): boolean;
  children: React.ReactNode;
};

export function Popover({ at, spot = null, edge, label, role = 'menu', className = '', onClose, onKeyDown, onEscape, children }: PopoverProps): React.JSX.Element {
  const card = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<React.CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    const put = () => {
      const button = spot === null ? at.current?.getBoundingClientRect() : { left: spot.x, right: spot.x, top: spot.y, bottom: spot.y };
      if (button === undefined) return;
      const [own, tall] = [card.current!.offsetWidth, card.current!.scrollHeight];
      const left = Math.max(8, Math.min(window.innerWidth - own - 8, edge === 'left' || spot !== null ? button.left : button.right - own));
      const apart = spot === null ? 6 : 2;
      const under = window.innerHeight - button.bottom - apart - 12;
      // Over it where there is too little room under it, and more there.
      setPlace(tall > under && button.top - apart - 12 > under ? { bottom: window.innerHeight - button.top + apart, left, maxHeight: button.top - apart - 12 } : { top: button.bottom + apart, left, maxHeight: under });
    };
    put();
    // The bar's own buttons move when the window changes size.
    window.addEventListener('resize', put);
    return () => window.removeEventListener('resize', put);
  }, [at, edge, spot]);
  // The first choice, or the one marked, takes the keyboard: once the card is in its place, as nothing unseen can.
  const placed = place.visibility === undefined;
  useEffect(() => {
    if (placed) (card.current!.querySelector<HTMLElement>('[data-first]') ?? card.current!.querySelector<HTMLElement>('button, input'))?.focus();
  }, [placed]);
  useDismiss(card, at, onClose, false, onEscape);
  return (
    <div
      ref={card}
      className={`popover ${className}`}
      role={role}
      aria-label={label}
      style={place}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        // Gone to nothing at all (the window was left): it stays. Gone to something else on the page: it does not stay open behind it.
        if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget) && at.current?.contains(event.relatedTarget) !== true) onClose();
      }}
    >
      {children}
    </div>
  );
}

/** The arrow keys go round the choices of a menu. */
export const menuKeys: React.KeyboardEventHandler<HTMLDivElement> = (event) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)')];
  if (items.length === 0) return;
  const at = items.indexOf(document.activeElement as HTMLElement);
  items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]!.focus();
};

/** Tab goes round the things that can be used in a card, and never out of it. */
export const tabRound: React.KeyboardEventHandler<HTMLElement> = (event) => {
  if (event.key !== 'Tab') return;
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]')];
  const at = items.findIndex((one) => one === event.target);
  items[event.shiftKey ? (at <= 0 ? items.length : at) - 1 : (at + 1) % items.length]?.focus();
};
