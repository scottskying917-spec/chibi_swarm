import type { Board, Seat, SeatKind } from '../contracts/board.ts';
import { isBlock } from './board.ts';
import { glideAt, ZOOMS } from './room-shell.ts';

/**
 * Where everything on the board is: each seat's block, the lines between them, and how the whole is looked at. The
 * tree grows from left to right: the one who leads, then a column for each step away from there.
 */

export type Point = { readonly x: number; readonly y: number };
export type Size = { readonly width: number; readonly height: number };
export type Box = Point & Size;
/** `at` and `of`: which of its brothers it is, from 1, and how many they are. */
export type Block = { readonly seat: Seat; readonly depth: number; readonly at: number; readonly of: number; readonly box: Box };

const SEAT: Size = { width: 268, height: 56 };
const SIZES: Readonly<Partial<Record<SeatKind, Size>>> = { controller: { width: 232, height: 128 }, group: { width: 184, height: 56 }, talk: { width: 184, height: 56 }, helper: { width: 232, height: 50 } };
const sizeOf = (seat: Seat): Size => SIZES[seat.kind] ?? SEAT;

/** Between two columns, between two brothers, and between two parts of the work. */
const COLUMN_GAP = 60;
const BROTHER_GAP = 12;
const GROUP_GAP = 28;
const gapOver = (seat: Seat): number => (isBlock(seat) ? GROUP_GAP : BROTHER_GAP);

export const childrenOf = (board: Board, id: string): readonly Seat[] => board.seats.filter((seat) => seat.under === id);

/** A seat's id and those of everything that hangs under it, however far down. */
export function branchOf(board: Board, id: string): ReadonlySet<string> {
  const branch = new Set([id]);
  // A set gives what is added to it while it is gone through.
  for (const one of branch) for (const child of childrenOf(board, one)) branch.add(child.id);
  return branch;
}

/**
 * Every block, each parent before what hangs under it. A seat with a place of its own is there, and what hangs under
 * it is moved from where the tree would have it by as much as the seat is.
 */
export function placed(board: Board): readonly Block[] {
  const root = board.seats.find((seat) => seat.under === null)!;
  const widths: number[] = [];
  const measure = (seat: Seat, depth: number): void => {
    widths[depth] = Math.max(widths[depth] ?? 0, sizeOf(seat).width);
    for (const child of childrenOf(board, seat.id)) measure(child, depth + 1);
  };
  measure(root, 0);
  const columns = widths.map((_, depth) => widths.slice(0, depth).reduce((x, width) => x + width + COLUMN_GAP, 0));

  /** The seat's branch from `top` down, as the tree has it: the seat's own block first. `bottom`: where the branch ends. */
  const grown = (seat: Seat, depth: number, top: number, at: number, of: number): { blocks: Block[]; bottom: number } => {
    const size = sizeOf(seat);
    const children = childrenOf(board, seat.id);
    const under: Block[] = [];
    const own: Box[] = [];
    let bottom = top;
    children.forEach((child, i) => {
      const branch = grown(child, depth + 1, i === 0 ? top : bottom + gapOver(child), i + 1, children.length);
      under.push(...branch.blocks);
      own.push(branch.blocks[0]!.box);
      bottom = branch.bottom;
    });
    const middle = own.length === 0 ? top + size.height / 2 : (own[0]!.y + own.at(-1)!.y + own.at(-1)!.height) / 2;
    // A parent taller than what hangs under it would stand out over the top: then all of it goes down by as much.
    const down = Math.max(0, top - (middle - size.height / 2));
    const y = middle - size.height / 2 + down;
    const lower = under.map((block) => ({ ...block, box: { ...block.box, y: block.box.y + down } }));
    return { blocks: [{ seat, depth, at, of, box: { x: columns[depth]!, y, ...size } }, ...lower], bottom: Math.max(bottom + down, y + size.height) };
  };

  // The block for discussions stands over all others and takes its room upward: a board it is put on keeps what it had where that was.
  const [first, second] = childrenOf(board, root.id);
  const over = first?.kind === 'talk' && second !== undefined ? grown(first, 1, 0, 1, 1).bottom + gapOver(second) : 0;
  const aside = new Map<string, Point>();
  return grown(root, 0, 0 - over, 1, 1).blocks.map((block) => {
    const { seat, box } = block;
    const carried = aside.get(seat.under ?? '') ?? { x: 0, y: 0 };
    const by = seat.at === null ? carried : { x: seat.at.x - box.x, y: seat.at.y - box.y };
    aside.set(seat.id, by);
    return { ...block, box: { ...box, x: box.x + by.x, y: box.y + by.y } };
  });
}

/** Whether there is less than the usual between two blocks, or one lies over the other. */
const isClose = (a: Box, b: Box): boolean => a.x < b.x + b.width + BROTHER_GAP && b.x < a.x + a.width + BROTHER_GAP && a.y < b.y + b.height + BROTHER_GAP && b.y < a.y + a.height + BROTHER_GAP;

/** Where the block `id` has to go so that neither it nor what hangs under it lies over another block: straight up, no farther than it must. Null: it lies over none where it is. */
export function roomOver(board: Board, id: string): Point | null {
  const branch = branchOf(board, id);
  const blocks = placed(board);
  const own = blocks.filter((block) => branch.has(block.seat.id)).map((block) => block.box);
  const others = blocks.filter((block) => !branch.has(block.seat.id)).map((block) => block.box);
  let up = 0;
  while (own.some((a) => others.some((b) => isClose({ ...a, y: a.y - up }, b)))) up += BROTHER_GAP;
  const { x, y } = blocks.find((block) => block.seat.id === id)!.box;
  return up === 0 ? null : { x: Math.round(x), y: Math.round(y - up) };
}

/**
 * Where the new block `id`, with nothing under it yet, has to go so that it lies over no other: right under the one
 * `beside` it where that was put somewhere by hand, else where the tree has it, or the nearest free place straight down
 * or up from there. Null: there is room where the tree has it.
 */
export function roomBeside(board: Board, id: string, beside: string): Point | null {
  const blocks = placed(board);
  const own = blocks.find((block) => block.seat.id === id)!.box;
  const others = blocks.filter((block) => block.seat.id !== id).map((block) => block.box);
  const by = blocks.find((block) => block.seat.id === beside && block.seat.at !== null)?.box;
  const from = by === undefined ? own : { ...own, x: by.x, y: by.y + by.height + BROTHER_GAP };
  // There, or right under or over one of the others: as near as can be, and rather farther down than up. Under the lowest there is always room.
  const free = [from.y, ...others.flatMap((other) => [other.y + other.height + BROTHER_GAP, other.y - from.height - BROTHER_GAP])].filter((y) => !others.some((other) => isClose({ ...from, y }, other)));
  const y = free.reduce((best, one) => (Math.abs(one - from.y) - Math.abs(best - from.y) || best - one) < 0 ? one : best);
  return from === own && y === own.y ? null : { x: Math.round(from.x), y: Math.round(y) };
}

/** The line from a block to one that hangs under it: how it is drawn, and its two ends. */
export type Line = { readonly from: string; readonly to: string; readonly path: string; readonly ends: readonly [Point, Point] };

const CORNER = 10;

/** A line through `points` with every corner rounded; its pieces go straight across or straight down. */
function rounded(points: readonly Point[]): string {
  const length = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const toward = (a: Point, b: Point, by: number): Point => (length(a, b) === 0 ? a : { x: a.x + (Math.sign(b.x - a.x) * by), y: a.y + (Math.sign(b.y - a.y) * by) });
  const say = ({ x, y }: Point) => `${x} ${y}`;
  const middle = points.slice(1, -1).map((corner, i) => {
    const [before, after] = [points[i]!, points[i + 2]!];
    const round = Math.min(CORNER, length(before, corner) / 2, length(corner, after) / 2);
    return `L${say(toward(corner, before, round))}Q${say(corner)} ${say(toward(corner, after, round))}`;
  });
  return `M${say(points[0]!)}${middle.join('')}L${say(points.at(-1)!)}`;
}

/** From one block's side to the other's: the sides that face each other, so that a block moved to the left or right under its parent is still joined the short way. */
function joined(from: Box, to: Box): readonly Point[] {
  const middleOf = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const [a, b] = [middleOf(from), middleOf(to)];
  const beside = to.x >= from.x + from.width || to.x + to.width <= from.x;
  if (beside || (to.y < from.y + from.height && to.y + to.height > from.y)) {
    const right = b.x >= a.x;
    const [start, end] = [right ? from.x + from.width : from.x, right ? to.x : to.x + to.width];
    const half = (start + end) / 2;
    return [{ x: start, y: a.y }, { x: half, y: a.y }, { x: half, y: b.y }, { x: end, y: b.y }];
  }
  const down = b.y >= a.y;
  const [start, end] = [down ? from.y + from.height : from.y, down ? to.y : to.y + to.height];
  const half = (start + end) / 2;
  return [{ x: a.x, y: start }, { x: a.x, y: half }, { x: b.x, y: half }, { x: b.x, y: end }];
}

/** Every line of the tree: one for each block that hangs under another. */
export function lines(blocks: readonly Block[]): readonly Line[] {
  const boxes = new Map(blocks.map((block) => [block.seat.id, block.box]));
  return blocks.flatMap(({ seat, box }) => {
    if (seat.under === null) return [];
    const points = joined(boxes.get(seat.under)!, box);
    return [{ from: seat.under, to: seat.id, path: rounded(points), ends: [points[0]!, points.at(-1)!] as const }];
  });
}

/** The lines a block is on the way of: up to the one who leads, and down to everything under it. */
export function linesOf(board: Board, all: readonly Line[], id: string): ReadonlySet<Line> {
  const below = branchOf(board, id);
  const up = new Set<string>();
  for (let at = board.seats.find((seat) => seat.id === id); at !== undefined && at.under !== null; at = board.seats.find((seat) => seat.id === at!.under)) up.add(at.id);
  return new Set(all.filter((line) => up.has(line.to) || below.has(line.from)));
}

/** The lines from the one who leads to each of these blocks. */
export function linesTo(board: Board, all: readonly Line[], ids: readonly string[]): ReadonlySet<Line> {
  const up = new Set<string>();
  for (const id of ids) for (let at = board.seats.find((seat) => seat.id === id); at !== undefined && at.under !== null; at = board.seats.find((seat) => seat.id === at!.under)) up.add(at.id);
  return new Set(all.filter((line) => up.has(line.to)));
}

/** How the board is looked at: a point of the board is on the screen at `x + zoom * point.x`, and so for y. */
export type View = Point & { readonly zoom: number };
/** The nearest the whole board is shown by itself, and what is kept free around it. */
const FIT_MOST = 1.2;
const FIT_EDGE = 20;

/** The whole board in the middle of `room`. */
export function fitted(blocks: readonly Block[], room: Size): View {
  const boxes = blocks.map((block) => block.box);
  const [left, top] = [Math.min(...boxes.map((box) => box.x)), Math.min(...boxes.map((box) => box.y))];
  const [width, height] = [Math.max(...boxes.map((box) => box.x + box.width)) - left, Math.max(...boxes.map((box) => box.y + box.height)) - top];
  const zoom = Math.max(0.05, Math.min(FIT_MOST, (room.width - 2 * FIT_EDGE) / width, (room.height - 2 * FIT_EDGE) / height));
  return { zoom, x: (room.width - width * zoom) / 2 - left * zoom, y: (room.height - height * zoom) / 2 - top * zoom };
}

/** So near to a step of the zoom counts as on it. */
const HAIR = 1.001;
/** Whether the board can be looked at nearer than `view`: by the steps the room has, of the size that shows it `whole`. */
export const canNearer = (view: View, whole: View): boolean => view.zoom * HAIR < whole.zoom * ZOOMS.at(-1)!;

/**
 * One step nearer (1) or farther (-1) than `aim`, with what is under the point `at` of the screen staying under it:
 * `drawn` is where the board has got to on its way there. Null: the whole board again, which is as far as it goes.
 */
export function stepped(aim: View, drawn: View, whole: View, at: Point, by: 1 | -1): View | null {
  const near = aim.zoom / whole.zoom;
  // One that has come to show less than the whole (the window has grown since) goes nearer from there on as from the whole.
  const step = by === 1 ? ZOOMS.find((one) => one > Math.max(near, 1) * HAIR) : ZOOMS.findLast((one) => one * HAIR < near);
  if (by === 1 && step === undefined) return aim;
  if (step === undefined || step === ZOOMS[0]) return null;
  const zoom = step * whole.zoom;
  const times = zoom / drawn.zoom;
  return { zoom, x: at.x - (at.x - drawn.x) * times, y: at.y - (at.y - drawn.y) * times };
}

/** The view `part` of the way (0 to 1, by the time gone) through a glide from one to another, as the room glides: what stays under the pointer at both ends stays there all the way. */
export function between(from: View, to: View, part: number): View {
  const zoom = glideAt(from.zoom, to.zoom, part);
  const share = part >= 1 ? 1 : Math.abs(to.zoom - from.zoom) < 1e-6 ? 1 - (1 - part) ** 3 : (zoom - from.zoom) / (to.zoom - from.zoom);
  return { zoom, x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

/** The view moved just so far that the whole block is in `room`; the same one when it is already. */
export function revealed(view: View, box: Box, room: Size): View {
  const into = (start: number, length: number, end: number): number => (start < FIT_EDGE ? FIT_EDGE - start : start + length > end - FIT_EDGE ? Math.max(FIT_EDGE - start, end - FIT_EDGE - start - length) : 0);
  const x = into(view.x + box.x * view.zoom, box.width * view.zoom, room.width);
  const y = into(view.y + box.y * view.zoom, box.height * view.zoom, room.height);
  return x === 0 && y === 0 ? view : { ...view, x: view.x + x, y: view.y + y };
}

export const DIRECTIONS = { ArrowRight: { x: 1, y: 0 }, ArrowLeft: { x: -1, y: 0 }, ArrowDown: { x: 0, y: 1 }, ArrowUp: { x: 0, y: -1 } } as const satisfies Record<string, Point>;
export type Direction = keyof typeof DIRECTIONS;
export const isDirection = (key: string): key is Direction => Object.hasOwn(DIRECTIONS, key);

/**
 * The block an arrow key goes to from the block `id`: of those wholly on that side the nearest, one straight ahead
 * before one off to the side; where none is wholly there, of those whose middle is. The one it hangs under comes before
 * all others across from it. Null at the edge of the board.
 */
export function nextBlock(blocks: readonly Block[], id: string, key: Direction): string | null {
  const from = blocks.find((block) => block.seat.id === id);
  if (from === undefined) return null;
  const step = DIRECTIONS[key];
  const away = ({ box }: Block) => {
    const [x, y] = [box.x + box.width / 2 - from.box.x - from.box.width / 2, box.y + box.height / 2 - from.box.y - from.box.height / 2];
    const ahead = x * step.x + y * step.y;
    const reach = step.x === 0 ? (box.height + from.box.height) / 2 : (box.width + from.box.width) / 2;
    return { ahead, clear: ahead >= reach, far: ahead + 2 * Math.abs(step.x === 0 ? x : y) };
  };
  const there = blocks.filter((block) => block !== from).map((block) => ({ id: block.seat.id, ...away(block) })).filter((one) => one.ahead > 0);
  const clear = there.filter((one) => one.clear);
  if (step.y === 0 && clear.some((one) => one.id === from.seat.under)) return from.seat.under;
  return (clear.length > 0 ? clear : there).reduce<(typeof there)[number] | null>((best, one) => (best === null || one.far < best.far ? one : best), null)?.id ?? null;
}
