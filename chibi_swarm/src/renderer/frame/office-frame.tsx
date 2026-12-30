import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { type ChatEvent, type ChatShow, chatAfter, chatLeaving, chatShowAt, chatShown, glideOf, overRoom, stripShown, waitOf } from '../../domain/frame-peek.ts';
import { sidesOf, splitAt, splitByKey, splitStart, splitWithin, STRIP } from '../../domain/frame-layout.ts';
import type { TalkSize, Theme } from '../../domain/prefs.ts';
import type { Changing } from '../room-change.ts';
import { Sweep } from './sweep.tsx';
import { useChatMove } from './use-chat-move.ts';
import { TurnOver, useTurn } from './turn-over.tsx';
import '../fonts/page-font.css';
import './theme.css';
import './frame.css';
import './frame-peek.css';
import { tr } from '../../words/tr.ts';

/**
 * The frame around the room: the top bar, the room's card at the left, the chat's card at the right, and between them
 * a divider the person can drag to give one side more room, with a button that folds the chat away to a thin strip.
 * Folding and unfolding glide; a mouse resting on the strip makes the chat spring out over the room until the pointer
 * leaves it, and a press in it makes it stay (frame-peek.ts). Taken by its head, the chat can be carried to the other
 * side, and the room makes way (use-chat-move.ts). It only draws what it is given and says what the person
 * asked for; what is remembered is the caller's.
 */
export type OfficeFrameProps = {
  theme: Theme;
  /** The style of the room shown: the whole frame takes its colours. */
  style: string;
  /** Whether what moves for the look of it moves: the scenery, the light over a change of project, the office turning over. */
  effects: boolean;
  /** The change to another project that is under way. */
  /** What lies over all of it, if anything. */
  over?: React.ReactNode;
  changing: Changing | null;
  /** The office is turned over: its back is what shows. */
  turned: boolean;
  /** Its front is there, and can be reached. */
  onFront?(): void;
  /** What is on the back, and what that is called; drawn only while any of it can be seen. */
  back: React.ReactNode;
  backName: string;
  /** Told when the back hides the front wholly, and when it no longer does. */
  onCovered(covered: boolean): void;
  /** The room side's share, as frame-layout.ts means it; null while the person has not moved the divider, shown as frame-layout.ts starts it. */
  split: number | null;
  /** The chat side folded to a strip. */
  folded: boolean;
  /** What is on the chat's side now: the chat, or what lies over it. */
  sideName?: string;
  /** How many things wait for the person (shown on the strip). */
  pending: number;
  onSplit(split: number): void;
  /** The chat is on the left and the room on the right. */
  chatLeft: boolean;
  onChatLeft(left: boolean): void;
  onFolded(folded: boolean): void;
  bar: React.ReactNode;
  /** The room's own element: it stays in the same place in the tree whatever the theme, the split or the fold. */
  room: React.ReactNode;
  /** One line over the room saying how the whole room stands; not drawn while it is the empty text. */
  summary: string;
  /** What stands beside that line, at the room's top right corner. */
  corner: React.ReactNode;
  /** Whether the room is dark now, so that the line over it is drawn to be read on it. */
  dark: boolean;
  /** Whether the chat's side is dark, by the person's own word: that is not the room's. */
  chatDark: boolean;
  talkSize: TalkSize;
  toolbar: React.ReactNode;
  /** The chat card's content, not drawn while folded, except while it springs out over the room. */
  chat: React.ReactNode;
};

/** The keys that move the divider; every other key is left to the page. */
const DIVIDER_KEYS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];

/** A share as the divider says it: whole percent. */
const percent = (share: number) => Math.round(share * 100);

/** The inner width of the frame's main part, measured before the first paint and again whenever it changes; null until then. */
function useWidth(main: React.RefObject<HTMLElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = main.current!;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [main]);
  return width;
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
/** Follows whether the person asked for reduced motion. */
function subscribeMotion(changed: () => void): () => void {
  const query = matchMedia(REDUCED_MOTION);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
}
/** Whether the person asked for reduced motion; no, where there is no window to ask. */
const useStill = () => useSyncExternalStore(subscribeMotion, () => matchMedia(REDUCED_MOTION).matches, () => false);

/** What the chat side shows, and the fold and the width that is for. */
type Held = { readonly show: ChatShow; readonly folded: boolean; readonly width: number | null };
const after = (held: Held, event: ChatEvent, still: boolean): Held => {
  const show = chatAfter(held.show, event, still);
  return show === held.show ? held : { ...held, show };
};
/** The same for the fold and the width there are now, whatever changed them. */
function heldFor(held: Held, folded: boolean, width: number | null, still: boolean): Held {
  if (held.folded === folded && held.width === width) return held;
  const turned = held.folded === folded ? held : after(held, { kind: folded ? 'fold' : 'unfold' }, still);
  // The window changed size while the sides glide: the glide is over at once, so that the sides take their new
  // widths as they do at rest and do not chase the window.
  const { show } = held.width !== width && held.width !== null && glideOf(turned.show) !== null ? after(turned, { kind: 'time' }, still) : turned;
  return { show, folded, width };
}

/**
 * What the chat side shows (frame-peek.ts), moved on by `folded` as it changes, by what `send` is given, and by the
 * end of each state's wait. `pin` makes the chat over the room stay and asks for it to be unfolded; false when it is
 * not over the room.
 *
 * What is drawn is worked out from what is held and the fold there is now, and only then held: so no paint shows the
 * new width with the old state. (Set while drawing, React can lose it again to an earlier event that changed nothing,
 * and then the strip stands in the unfolded side for good.)
 */
function useChatShow(folded: boolean, onFolded: (folded: boolean) => void, width: number | null) {
  const still = useStill();
  const [held, setHeld] = useState<Held>(() => ({ show: chatShowAt(folded), folded, width }));
  const shown = heldFor(held, folded, width, still);
  const { show } = shown;
  useLayoutEffect(() => {
    if (shown !== held) setHeld((was) => heldFor(was, folded, width, still));
  });
  const send = (event: ChatEvent) => setHeld((was) => after(heldFor(was, folded, width, still), event, still));
  const timeUp = useEffectEvent(() => send({ kind: 'time' }));
  const escaped = useEffectEvent(() => send({ kind: 'escape' }));
  useEffect(() => {
    const wait = waitOf(show);
    if (wait === null) return;
    const timer = setTimeout(timeUp, wait);
    return () => clearTimeout(timer);
  }, [show, still]);
  // Escape puts it away from anywhere while it peeks, or is about to.
  const awaits = show === 'resting' || show === 'peek' || show === 'leaving';
  useEffect(() => {
    if (!awaits) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') escaped();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [awaits, still]);
  const pin = () => {
    if (chatAfter(show, { kind: 'pin' }, still) !== 'pinned') return false;
    send({ kind: 'pin' });
    onFolded(false);
    return true;
  };
  return { show, send, pin };
}

/** The whole frame, filling the window. The room's element is always the first card's first child, so nothing here ever remounts it. */
export function OfficeFrame(props: OfficeFrameProps): React.JSX.Element {
  const { folded, pending, onSplit, onFolded, sideName = tr`聊天` } = props;
  const main = useRef<HTMLElement>(null);
  const width = useWidth(main);
  // Not moved yet: where the divider starts for this width; before the width is known, where it starts at the common sizes.
  const split = props.split ?? splitStart(width ?? 0);
  // `open`: how wide the chat side is unfolded, which its content keeps while the side glides or while it is over the room.
  const sides = width === null ? null : { ...sidesOf(width, split, folded), open: sidesOf(width, split, false).chat };
  // Until the width is known, the sides share it as the split says, so that the first measured paint does not jump.
  const roomStyle: React.CSSProperties = sides !== null ? { flex: 'none', width: sides.room } : { flex: folded ? 1 : split };
  const chatStyle: React.CSSProperties =
    sides !== null
      ? ({ flex: 'none', width: sides.chat, '--chat-open': `${sides.open}px` } as React.CSSProperties)
      : folded
        ? { flex: 'none', width: STRIP }
        : { flex: 1 - split };
  const side = useTurn(props.turned, props.effects);
  const front = useEffectEvent(() => props.onFront?.());
  useEffect(() => {
    if (side === 'front') front();
  }, [side]);
  const covered = side === 'back';
  const tell = useEffectEvent(props.onCovered);
  useEffect(() => tell(covered), [covered]);
  const { show, send, pin } = useChatShow(folded, onFolded, width);
  const over = overRoom(show);
  const still = useStill();
  const { room, chat, isLeft, isCarried, pointer: grip } = useChatMove({ left: props.chatLeft, sides, ready: show === 'open' && side === 'front', moves: props.effects && !still, onLeft: props.onChatLeft });
  // The pointer counts while the chat is folded or over the room; then the strip and the chat over the room are one place.
  const pointer: React.HTMLAttributes<HTMLElement> =
    folded || over !== null
      ? {
          onPointerEnter: (event) => send({ kind: 'over', mouse: event.pointerType === 'mouse', buttons: event.buttons }),
          onPointerMove: (event) => send({ kind: 'over', mouse: event.pointerType === 'mouse', buttons: event.buttons }),
          // A press while the mouse only rests there: the wait is off (the strip's click unfolds the chat by itself).
          onPointerDown: (event) => send({ kind: 'over', mouse: event.pointerType === 'mouse', buttons: event.buttons }),
          onPointerLeave: () => send({ kind: 'leave' }),
        }
      : {};

  // Where the divider was pressed, until the pointer has moved sideways from there: a press that only goes up or down
  // moves nothing, so nothing is remembered for it.
  const pressedAt = useRef<number | null>(null);
  /** Follows the pointer while the divider holds it. */
  const drag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (width === null || !event.currentTarget.hasPointerCapture(event.pointerId) || event.clientX === pressedAt.current) return;
    pressedAt.current = null;
    onSplit(splitAt(width, event.clientX - main.current!.getBoundingClientRect().left, isLeft));
  };
  const along = (share: number): number => (isLeft ? 100 - percent(share) : percent(share));
  const divider: React.HTMLAttributes<HTMLDivElement> = folded
    ? {}
    : {
        tabIndex: 0,
        // How far along the divider is, from the left.
        'aria-valuemin': width === null ? 0 : along(splitWithin(width, isLeft ? 1 : 0)),
        'aria-valuemax': width === null ? 100 : along(splitWithin(width, isLeft ? 0 : 1)),
        'aria-valuenow': along(width === null ? split : splitWithin(width, split)),
        onPointerDown: (event) => {
          // A press on the fold button is the button's, not the start of a drag.
          if (event.target !== event.currentTarget || event.button !== 0) return;
          event.preventDefault();
          send({ kind: 'divider' });
          event.currentTarget.setPointerCapture(event.pointerId);
          pressedAt.current = event.clientX;
        },
        onPointerMove: drag,
        onKeyDown: (event) => {
          // A key pressed on the fold button is the button's.
          if (width === null || event.target !== event.currentTarget || !DIVIDER_KEYS.includes(event.key)) return;
          event.preventDefault();
          send({ kind: 'divider' });
          onSplit(splitByKey(width, split, event.key, isLeft));
        },
      };
  const unfold = pending > 0 ? tr`展開${sideName}，${pending} 件待處理` : tr`展開${sideName}`;

  return (
    <div className="frame" data-theme={props.theme} data-room={props.style} data-effects={props.effects ? 'on' : 'off'} data-change={props.changing?.phase}>
      <header className="frame-bar">{props.bar}</header>
      <TurnOver side={side} back={props.back} backName={props.backName}>
      <main className="frame-main" ref={main} data-glide={glideOf(show) ?? undefined} data-chat-left={isLeft ? '' : undefined} data-carried={isCarried ? '' : undefined}>
        <section ref={room} className="frame-side frame-room" aria-label={tr`房間`} style={roomStyle}>
          <div className="frame-room-view" data-dark={props.dark}>
            {props.room}
            <div className="room-corner">
              {props.summary !== '' && (
                <p className="room-summary" aria-live="polite">
                  {props.summary}
                </p>
              )}
              {props.corner}
            </div>
          </div>
          <div className="frame-room-tools">{props.toolbar}</div>
        </section>
        <div
          className={folded ? 'frame-divider frame-divider-fixed' : 'frame-divider'}
          role="separator"
          aria-orientation="vertical"
          aria-label={tr`調整房間和${sideName}的寬度`}
          {...divider}
        >
          <button type="button" className="btn btn-frame frame-fold" aria-label={folded ? tr`展開${sideName}` : tr`收起${sideName}`} onClick={() => onFolded(!folded)}>
            <svg viewBox="0 0 12 24" width="10" height="20" aria-hidden="true">
              <path d={folded !== isLeft ? 'M8 6 3 12l5 6' : 'M4 6l5 6-5 6'} />
            </svg>
          </button>
        </div>
        <section ref={chat} className="frame-side frame-chat" aria-label={sideName} style={chatStyle} data-dark={props.chatDark ? '' : undefined} data-size={props.talkSize} data-peek={over ?? undefined} data-fixed={folded || over !== null ? '' : undefined} {...(folded || over !== null ? pointer : grip)}>
          {stripShown(show) && (
            <button type="button" className="frame-strip" aria-label={unfold} onClick={() => pin() || onFolded(false)}>
              <span className="frame-strip-words">{sideName}</span>
              {pending > 0 && <span className="frame-strip-badge">{pending}</span>}
            </button>
          )}
          {/* One element from the chat over the room to the side unfolded, gliding or still: its content is never remounted on the way. */}
          {chatShown(show) && (
            <div className="frame-chat-body" inert={chatLeaving(show)} onPointerDown={pin} onFocus={pin}>
              {props.chat}
            </div>
          )}
        </section>
      </main>
      </TurnOver>
      {props.over}
      {props.changing !== null && <Sweep key={props.changing.time} style={props.changing.to} />}
    </div>
  );
}
