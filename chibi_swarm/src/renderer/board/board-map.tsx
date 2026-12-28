import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { SeatsAtWork } from '../../contracts/app-api.ts';
import type { Board } from '../../contracts/board.ts';
import { leadOf } from '../../domain/board.ts';
import { GRID, isMoved, moved, tidied } from '../../domain/board-edit.ts';
import { branchOf, canNearer, childrenOf, DIRECTIONS, fitted, isDirection, lines, linesOf, linesTo, nextBlock, placed, revealed, stepped, type Point, type Size, type View } from '../../domain/board-tree.ts';
import { wheelTurn } from '../../domain/room-shell.ts';
import { ZoomButtons } from '../frame/zoom-buttons.tsx';
import { BoardBlock } from './board-block.tsx';
import { seatShown, type Known } from './board-words.ts';
import { useGlide } from './use-glide.ts';
import { tr } from '../../words/tr.ts';

/**
 * The board to look around on: the blocks of the tree over their lines, which the person drags, brings nearer, and
 * moves about block by block. It is looked at as the room is: by the same steps, at the pointer, gliding from one to
 * the next. A press on a block opens its settings.
 */
export type BoardMapProps = {
  board: Board;
  known: Known;
  /** Which seats are at work just now. */
  atWork: SeatsAtWork;
  /** The seat whose settings are open: they cover the board's right side, by `DRAWER_WIDTH`. */
  open: string | null;
  /** Something else lies over that side. */
  aside?: boolean;
  /** It is only looked at: no block of it can be moved. */
  fixed?: boolean;
  /** What stands at the corner of a seat's block, by the seat. */
  marks?: ReadonlyMap<string, string>;
  /** False: it glides nowhere, but is there at once. */
  moves: boolean;
  onOpen(seat: string | null): void;
  /** `run`: more of the same are one step with this one, when it is taken back. */
  onEdit(board: Board, words?: string, run?: string): void;
};

export const DRAWER_WIDTH = 312;
/** The board's room before it is measured: what a window of 1280 leaves it. */
const FIRST_SIZE: Size = { width: 1256, height: 670 };
/** A press that moves less than this is a click. */
export const CLICK_WITHIN = 5;

/** The board's own size, measured before the first paint and whenever it changes. */
function useSize(ground: React.RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState(FIRST_SIZE);
  useLayoutEffect(() => {
    const element = ground.current!;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, [ground]);
  return size;
}

/** What the pointer holds: a block (`seat`) or the ground (null), since where, and whether it has gone far enough to be more than a click. */
type Held = { readonly seat: string | null; readonly pointer: number; readonly from: Point; readonly view: View; readonly look: View | null; readonly by: Point; readonly going: boolean };

const NO_MARKS: ReadonlyMap<string, string> = new Map();

export function BoardMap({ board, known, atWork, open, aside = false, fixed = false, marks = NO_MARKS, moves, onOpen, onEdit }: BoardMapProps): React.JSX.Element {
  const ground = useRef<HTMLDivElement>(null);
  const size = useSize(ground);
  // Null: the whole board, fitted into what the open settings leave free.
  const [look, setLook] = useState<View | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  /** The pointer that was up last, until the next press. */
  const put = useRef<number | null>(null);
  const [reached, setReached] = useState<string | null>(null);
  /** What is left over of the wheel's turns since the last step. */
  const wheeled = useRef(0);
  /** What lies over the right side: the settings of a seat, by its id, or something else. */
  const over = open ?? (aside ? '' : null);
  const [wasOver, setWasOver] = useState(over);
  const freeOf = (what: string | null): Size => (what === null ? size : { ...size, width: Math.max(size.width - DRAWER_WIDTH, DRAWER_WIDTH) });
  const free = freeOf(wasOver);

  const carried = held !== null && held.seat !== null && held.going && !fixed ? { id: held.seat, by: { x: held.by.x / held.view.zoom, y: held.by.y / held.view.zoom } } : null;
  const seen = carried === null ? board : moved(board, carried.id, carried.by, 1);
  const blocks = placed(seen);
  const whole = fitted(blocks, free);
  const aim = look ?? whole;
  const [view, glide] = useGlide(aim);
  /** Has the board looked at so from now on; null: whole. */
  const goTo = (to: View | null, glides: boolean) => {
    setLook(to);
    glide(glides && moves && !matchMedia('(prefers-reduced-motion: reduce)').matches ? view : null);
  };
  const boxOf = (id: string) => blocks.find((block) => block.seat.id === id)?.box;
  // Opened or closed: what is moved out of the settings' way glides there with them.
  if (wasOver !== over) {
    setWasOver(over);
    const box = over === null ? undefined : boxOf(over);
    goTo(look === null || box === undefined ? look : revealed(look, box, freeOf(over)), true);
  }
  const all = lines(blocks);
  const lit = open === null ? null : linesOf(seen, all, open);
  const busy = linesTo(seen, all, seen.seats.filter((seat) => ['working', 'asking', 'waiting'].includes(atWork[seat.id]?.doing ?? '')).map((seat) => seat.id));
  const branch = carried === null ? null : branchOf(board, carried.id);
  const opened = board.seats.find((seat) => seat.id === open);
  const colour = opened === undefined ? null : seatShown(board, opened, known).who;
  const here = blocks.some((block) => block.seat.id === reached) ? reached : blocks[0]!.seat.id;

  const zoomAt = (at: Point, by: 1 | -1) => {
    if (by === 1 ? canNearer(aim, whole) : look !== null) goTo(stepped(aim, view, whole, at, by), true);
  };
  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    if (held !== null) return;
    // A wheel that tells of lines or pages, not pixels: each as a whole notch.
    const turned = wheelTurn(wheeled.current, event.deltaMode === 0 ? event.deltaY : Math.sign(event.deltaY) * 100);
    wheeled.current = turned.carried;
    const box = ground.current!.getBoundingClientRect();
    if (turned.step !== 0) zoomAt({ x: event.clientX - box.left, y: event.clientY - box.top }, turned.step);
  });
  // By hand: React listens to the wheel in a way that cannot keep the page from taking it.
  useEffect(() => {
    const element = ground.current!;
    const turn = (event: WheelEvent) => onWheel(event);
    element.addEventListener('wheel', turn, { passive: false });
    return () => element.removeEventListener('wheel', turn);
  }, []);

  const holding = held !== null;
  const putBack = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || held === null) return;
    // It is the one that is held that goes back, and nothing else that Escape would close.
    event.stopPropagation();
    if (held.going) goTo(held.look, false);
    setHeld(null);
  });
  useEffect(() => {
    if (!holding) return;
    const escape = (event: KeyboardEvent) => putBack(event);
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [holding]);

  const hold = (event: React.PointerEvent, seat: string | null) => {
    if (event.button !== 0 || held !== null) return;
    event.stopPropagation();
    ground.current!.setPointerCapture(event.pointerId);
    put.current = null;
    // The hand has the board now: a glide under way is over.
    glide(null);
    setHeld({ seat, pointer: event.pointerId, from: { x: event.clientX, y: event.clientY }, view: aim, look, by: { x: 0, y: 0 }, going: false });
  };
  const follow = (event: React.PointerEvent) => {
    if (held === null || event.pointerId !== held.pointer) return;
    const by = { x: event.clientX - held.from.x, y: event.clientY - held.from.y };
    if (!held.going && Math.hypot(by.x, by.y) < CLICK_WITHIN) return;
    // From here on the board stays where it is, whatever its blocks do.
    goTo(held.seat === null || fixed ? { ...held.view, x: held.view.x + by.x, y: held.view.y + by.y } : held.view, false);
    setHeld({ ...held, by, going: true });
  };
  const letGo = (event: React.PointerEvent) => {
    if (held === null || event.pointerId !== held.pointer) return;
    // The pointer is let go of right after it is up: that is no second end.
    if (event.type !== 'pointerup' && put.current === event.pointerId) return;
    setHeld(null);
    if (event.type !== 'pointerup') {
      // Taken away in the middle of it: everything is where it was.
      if (held.going) goTo(held.look, false);
      return;
    }
    put.current = event.pointerId;
    if (carried !== null) onEdit(moved(board, carried.id, carried.by, GRID));
    // A click: on a block it opens its settings, on the ground it closes them.
    if (!held.going) onOpen(held.seat);
  };

  const reach = (id: string) => {
    setReached(id);
    ground.current!.querySelector<HTMLElement>(`[data-seat="${id}"]`)?.focus({ preventScroll: true });
    const box = boxOf(id);
    if (box !== undefined && revealed(aim, box, free) !== aim) goTo(revealed(aim, box, free), true);
  };
  const onKey = (event: React.KeyboardEvent, id: string) => {
    if (!isDirection(event.key) || event.altKey || event.shiftKey || held !== null) return;
    event.preventDefault();
    if (event.ctrlKey) {
      if (fixed) return;
      const step = DIRECTIONS[event.key];
      goTo(aim, false);
      onEdit(moved(board, id, { x: step.x * GRID, y: step.y * GRID }, 1), undefined, `place ${id}`);
      return;
    }
    const next = nextBlock(blocks, id, event.key);
    if (next !== null) reach(next);
  };
  const middle = { x: free.width / 2, y: free.height / 2 };

  return (
    <div
      ref={ground}
      className="board-map"
      data-held={holding ? '' : undefined}
      data-holding={held?.going === true ? '' : undefined}
      style={{ '--dot-x': `${view.x}px`, '--dot-y': `${view.y}px`, '--dot-gap': `${20 * view.zoom}px` } as React.CSSProperties}
      onPointerDown={(event) => hold(event, null)}
      onPointerMove={follow}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
    >
      <div className="board-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
        <svg className={colour === null ? 'board-lines' : `board-lines vendor-${colour}`} width="1" height="1" aria-hidden="true">
          {all.map((line) => (
            <g key={line.to} data-lit={lit?.has(line) === true ? '' : undefined} data-soft={seen.seats.find((seat) => seat.id === line.to)!.kind === 'helper' ? '' : undefined}>
              <path d={line.path} />
              {busy.has(line) && <path className={`board-flow vendor-${atWork[leadOf(board).id]?.by ?? 'claude'}`} d={line.path} />}
              {line.ends.map((end, i) => (
                <circle key={i} cx={end.x} cy={end.y} r="3" />
              ))}
            </g>
          ))}
        </svg>
        {/* The keyboard is here while the block it was at is gone. */}
        <div role="tree" aria-label={tr`分工：誰負責做什麼`} tabIndex={-1}>
          {blocks.map((block) => {
            const { id } = block.seat;
            return (
              <BoardBlock
                key={id}
                block={block}
                shown={seatShown(seen, block.seat, known)}
                work={atWork[id] ?? null}
                mark={marks.get(id) ?? null}
                parent={childrenOf(board, id).length > 0}
                open={id === open}
                reached={id === here}
                dragged={branch?.has(id) === true}
                onPointerDown={(event) => hold(event, id)}
                onFocus={() => setReached(id)}
                onKeyDown={(event) => onKey(event, id)}
                // By the keyboard, or by a reader's own press: a pointer's is seen to where it is let go.
                onClick={(event) => {
                  if (event.detail === 0) onOpen(id);
                }}
              />
            );
          })}
        </div>
      </div>
      <div className="board-zoom" role="group" aria-label={tr`看近一點、看遠一點`} onPointerDown={(event) => event.stopPropagation()}>
        <ZoomButtons zoom={{ nearer: canNearer(aim, whole), farther: look !== null }} whole={look === null} all={tr`看整張分工板`} onNearer={() => zoomAt(middle, 1)} onFarther={() => zoomAt(middle, -1)} onFit={() => goTo(null, true)} />
        {isMoved(board) && !fixed && (
          <button
            type="button"
            className="btn btn-frame board-tidy"
            title={tr`方塊都回到原本的位置`}
            onClick={() => {
              goTo(null, true);
              onEdit(tidied(board));
            }}
          >
            {tr`排整齊`}
          </button>
        )}
      </div>
    </div>
  );
}
