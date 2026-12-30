import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { RoomTemplate } from '../../contracts/office-data.ts';
import { PICK_UP_AFTER } from '../../domain/held.ts';
import { Popover } from '../frame/popover.tsx';
import { Sure } from '../frame/sure.tsx';
import { roomArrange } from './room-arrange.ts';
import { tr } from '../../words/tr.ts';

/** The small pictures drawn so far: a piece's looks the same however often the list is opened. */
const cards = new Map<string, string>();
/** A small picture that takes a moment to draw: null until it is there. `key` says what it is of. */
export function useDrawn(key: string, draw: () => Promise<string | null>): string | null {
  const [drawn, setDrawn] = useState<{ key: string; url: string } | null>(null);
  const begin = useEffectEvent(draw);
  const known = cards.get(key) ?? null;
  useEffect(() => {
    if (cards.has(key)) return;
    let gone = false;
    void begin().then(
      (url) => {
        if (url === null) return;
        cards.set(key, url);
        if (!gone) setDrawn({ key, url });
      },
      () => {},
    );
    return () => void (gone = true);
  }, [key]);
  return known ?? (drawn?.key === key ? drawn.url : null);
}

/** Where the small picture is that goes along with the pointer, in points of the window; `inRoom`: the piece itself is seen there in its place. */
type Carried = { readonly x: number; readonly y: number; readonly inRoom: boolean };

/**
 * A piece in the list. A press puts one into the room. Pressed and moved on, it is carried there, and put where it is let
 * go; let go anywhere else, or by Escape, nothing came of it. A finger that moves up or down scrolls the list: the browser
 * then takes the pointer for itself.
 */
export function PieceCard({ style, room, id, name, onAdd, remove }: { style: string; room: RoomTemplate; id: string; name: string; onAdd(): void; /** It can be deleted: what is said before that. */ remove?: { readonly says: string; does(): void } }): React.JSX.Element {
  const [asks, setAsks] = useState(false);
  const bin = useRef<HTMLButtonElement>(null);
  const url = useDrawn(`${style}:${id}`, () => roomArrange.card(room, id));
  /** The press that is on, from where it began. */
  const press = useRef<{ readonly pointer: number; readonly x: number; readonly y: number } | null>(null);
  /** The press went on to be a carrying, however that ended: the click that comes after it is none. */
  const wasCarried = useRef(false);
  const [carried, setCarried] = useState<Carried | null>(null);
  const carries = carried !== null;
  const end = (drops: boolean): void => {
    if (press.current === null) return;
    press.current = null;
    if (!wasCarried.current) return;
    roomArrange.letGo(drops);
    setCarried(null);
  };
  const cancel = useEffectEvent(() => end(false));
  useEffect(() => {
    if (!carries) return;
    const pressed = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      // It is for what is in the hand alone, and not for the piece that is picked.
      event.preventDefault();
      cancel();
    };
    window.addEventListener('keydown', pressed, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', pressed, true);
      window.removeEventListener('blur', cancel);
      // The list can go while a piece of it is in the hand: with another tab, or another room.
      cancel();
    };
  }, [carries]);
  return (
    <li>
      <button
        type="button"
        className="piece-card"
        title={tr`把${name}放進房間`}
        data-carried={carries ? '' : undefined}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          wasCarried.current = false;
          press.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
          // From here on the pointer is followed over the room too.
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const from = press.current;
          if (from === null || event.pointerId !== from.pointer) return;
          // The button came up where the page could not see it.
          if ((event.buttons & 1) === 0) return end(false);
          if (!wasCarried.current && Math.hypot(event.clientX - from.x, event.clientY - from.y) < PICK_UP_AFTER) return;
          wasCarried.current = true;
          setCarried({ x: event.clientX, y: event.clientY, inRoom: roomArrange.carry(id, [event.clientX, event.clientY]) });
        }}
        onPointerUp={(event) => event.pointerId === press.current?.pointer && end(true)}
        onPointerCancel={() => end(false)}
        onLostPointerCapture={() => end(false)}
        // The keyboard's Enter is a click with no press before it.
        onClick={(event) => (event.detail === 0 || !wasCarried.current) && onAdd()}
      >
        <span className="piece-card-picture">{url !== null && <img src={url} alt="" draggable={false} />}</span>
        <span className="piece-card-name">{name}</span>
      </button>
      {remove !== undefined && (
        <button ref={bin} type="button" className="asked-drop" aria-label={tr`刪除「${name}」`} title={tr`刪除`} aria-haspopup="dialog" aria-expanded={asks} onClick={() => setAsks(!asks)}>
          <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      )}
      {asks && remove !== undefined && (
        <Popover at={bin} edge="right" label={tr`刪除「${name}」`} role="dialog" onClose={() => setAsks(false)}>
          <Sure asks={tr`要刪除「${name}」嗎？`} says={remove.says} does={tr`刪除`} onDo={remove.does} onClose={() => setAsks(false)} />
        </Popover>
      )}
      {carried !== null && !carried.inRoom && url !== null && createPortal(<img className="piece-carried" src={url} alt="" style={{ left: carried.x, top: carried.y }} />, document.body)}
    </li>
  );
}
