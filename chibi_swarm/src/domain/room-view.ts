import type { Piece } from '../contracts/office-data.ts';
import { facingOf, footprintOf, FURNITURE, onFloor, type Kinds, type OnFloor, type OnWall } from './room.ts';

/**
 * Where the things of a room are on the picture and which is drawn over which. The room is seen from a corner: x runs
 * down to the right, y down to the left, z straight up. Ported from the approved sample, whose own answers for its six
 * rooms are the test material.
 */

const { tile: T, rise: HH } = FURNITURE.grid;
export type OnTop = Extract<Piece, { on: number }>;
export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type Box = { x: number; y: number; w: number; h: number };

/** A point of the room on the picture. */
export const iso = (x: number, y: number, z: number = 0): [number, number] => [(x - y) * T, (x + y) * HH - z];
/** The point of the floor under a point of the picture. */
export const floorAt = (sx: number, sy: number): [number, number] => [(sx / T + sy / HH) / 2, (sy / HH - sx / T) / 2];

/** The tiles a piece on the floor takes. */
export function rectOf(kinds: Kinds, piece: OnFloor): Rect {
  const [w, d] = footprintOf(kinds[piece.kind]!, piece.turned);
  return { x0: piece.x, y0: piece.y, x1: piece.x + w, y1: piece.y + d };
}

/**
 * The pieces in the order one goes through them, one after the other: what hangs, from left to right along both walls;
 * then the floor, row by row from the back, and after each table what is on it. It does not depend on the order given.
 */
export function inTurn(pieces: readonly Piece[]): Piece[] {
  // The left wall runs from the front to the corner, the right one from there to the front again.
  const along = ({ wall, at }: OnWall): number => (wall === 'x0' ? -at : at);
  const hanging = pieces.filter((piece): piece is OnWall => 'wall' in piece).sort((a, b) => along(a) - along(b) || b.height - a.height || a.id - b.id);
  const standing = pieces.filter(onFloor).sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
  return [...hanging, ...standing.flatMap((piece) => [piece, ...onTopOf(pieces, piece).sort((a, b) => a.dy - b.dy || a.dx - b.dx || a.id - b.id)])];
}

export const DESKS: ReadonlySet<string> = new Set(['desk', 'leaddesk']);
/** How far from the desk's edge on the sitter's side a keyboard lies when it can be typed on, and how much room it wants on each side. */
export const KEYS = { deep: 0.36, reach: 0.62 } as const;
const onTopOf = (pieces: readonly Piece[], host: OnFloor): OnTop[] => pieces.filter((piece): piece is OnTop => 'on' in piece && piece.on === host.id);
/** A thing on a desk: how far along the desk's long side it lies, and how far in from the sitter's side. */
const along = (thing: OnTop, desk: OnFloor): [number, number] => (desk.turned ? [thing.dx, thing.dy] : [thing.dy, thing.dx]);
/** Whether a thing on a desk is where the hands go that type on the keyboard there. */
export const beforeKeys = (desk: OnFloor, keys: OnTop, thing: OnTop): boolean => Math.abs(along(thing, desk)[0] - along(keys, desk)[0]) < KEYS.reach;

export type DeskBefore = {
  desk: OnFloor;
  /** Whether the one sitting there can type: the keyboard is within reach, on the sitter's side, with nothing in front of it. */
  ok: boolean;
  /** How far the sitter moves along the desk to sit square before the keyboard. */
  slide: number;
};

/** The desk straight before a seat to work at, or null when there is none. */
export function deskBefore(kinds: Kinds, pieces: readonly Piece[], seat: OnFloor): DeskBefore | null {
  if (kinds[seat.kind]!.work !== true) return null;
  const alongX = facingOf(kinds[seat.kind]!, seat.turned) === 'x';
  const [cx, cy] = [seat.x + (alongX ? 1 : 0), seat.y + (alongX ? 0 : 1)];
  const desk = pieces.filter(onFloor).find((piece) => {
    if (!DESKS.has(piece.kind)) return false;
    const r = rectOf(kinds, piece);
    return cx >= r.x0 && cx < r.x1 && cy >= r.y0 && cy < r.y1;
  });
  if (desk === undefined) return null;
  const things = onTopOf(pieces, desk);
  const keys = things.find((thing) => thing.kind === 'keyboard');
  // A desk whose long side runs away from the seat is being sat at from its end: no typing there.
  if (keys === undefined || desk.turned === alongX) return { desk, ok: false, slide: 0 };
  const [at, depth] = along(keys, desk);
  const slide = (alongX ? desk.y : desk.x) + at - (alongX ? seat.y : seat.x) - 0.5;
  const clear = !things.some((thing) => thing !== keys && beforeKeys(desk, keys, thing));
  return { desk, ok: Math.abs(slide) <= 0.55 && Math.abs(depth - KEYS.deep) < 0.03 && clear, slide };
}

/** How far from the middle of its tile a seat (and whoever sits on it) is drawn: toward its front, and square before the keyboard. One who has looked for the desk before the seat already hands it over. */
export function seatOffset(kinds: Kinds, pieces: readonly Piece[], seat: OnFloor, before: DeskBefore | null = deskBefore(kinds, pieces, seat)): [number, number] {
  const kind = kinds[seat.kind]!;
  const toFront = kind.push || kind.lean || 0;
  const slide = before?.ok ? before.slide : 0;
  return facingOf(kind, seat.turned) === 'x' ? [toFront, slide] : [slide, toFront];
}

/** Where a piece's picture goes: its frame on the picture, for a picture `w` wide and `h` high. A rug has no picture. */
export function boxOf(kinds: Kinds, pieces: readonly Piece[], piece: Piece, picture: { w: number; h: number }): Box {
  const kind = kinds[piece.kind]!;
  const w = kind.width!;
  const h = (picture.h * w) / picture.w;
  if ('wall' in piece) {
    const middle = piece.at + kind.wall!.length / 2;
    const cx = piece.wall === 'x0' ? -middle * T : middle * T;
    return { x: cx - w / 2, y: middle * HH + w / 4 - piece.height - h, w, h };
  }
  const drop = kind.drop ?? 0;
  if ('on' in piece) {
    const host = pieces.find((other): other is OnFloor => other.id === piece.on && onFloor(other))!;
    const [sx, sy] = iso(host.x + piece.dx, host.y + piece.dy, kinds[host.kind]!.surface);
    return { x: sx - w / 2, y: sy + drop - h, w, h };
  }
  const r = rectOf(kinds, piece);
  // A partition is drawn on the inner edge of its tiles; a thing with `back` is drawn that much nearer the wall behind it.
  const [ux, uy] = kind.push ? seatOffset(kinds, pieces, piece) : kind.back ? (facingOf(kind, piece.turned) === 'y' ? [0, -kind.back] : [-kind.back, 0]) : [0, 0];
  const [sx, sy] = kind.edge ? (piece.turned ? iso(piece.x, piece.y + 1) : iso(piece.x + 1, piece.y)) : iso((r.x0 + r.x1) / 2 + ux, (r.y0 + r.y1) / 2 + uy);
  return { x: sx - w / 2, y: sy + drop - h, w, h };
}

const EPS = 0.01;
/** Whether `a` is behind `b`: drawn first, so that `b` covers it where they meet. */
function behind(a: Rect, b: Rect): boolean {
  const aClear = a.x1 <= b.x0 + EPS || a.y1 <= b.y0 + EPS;
  const bClear = b.x1 <= a.x0 + EPS || b.y1 <= a.y0 + EPS;
  if (aClear !== bClear) return aClear;
  if (aClear) return false;
  return a.x0 + a.x1 + a.y0 + a.y1 < b.x0 + b.x1 + b.y0 + b.y1;
}

/** The order to draw things that stand on the floor in, the farthest first, so that each covers what is behind it. */
export function drawOrder<N extends Rect>(nodes: readonly N[]): N[] {
  const seen = new Set<N>();
  const order: N[] = [];
  const visit = (node: N): void => {
    if (seen.has(node)) return;
    seen.add(node);
    for (const other of nodes) if (other !== node && behind(other, node)) visit(other);
    order.push(node);
  };
  for (const node of [...nodes].sort((a, b) => a.x0 + a.y0 - b.x0 - b.y0)) visit(node);
  return order;
}
