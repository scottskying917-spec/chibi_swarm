import type { Piece } from '../contracts/office-data.ts';
import { onFloor, type Kinds, type OnFloor } from './room.ts';
import { deskBefore, drawOrder, iso, rectOf, seatOffset, type DeskBefore, type Rect } from './room-view.ts';

/**
 * A room with the people in it: what is drawn, in which order, and where each one is on the picture. Ported from the
 * approved sample's drawing of a room, whose own answers for its six rooms, with everyone at work and with everyone
 * at rest, are the test material. Nothing here draws.
 */

/** One in the room: the tile point it is at and how high, the seat it is on, and whether its hands are out to type. They are drawn only on a keyboard in reach on the desk before its seat. One held up by the pointer is not in the room's order: it is drawn over everything. */
export type Present<Id> = { who: Id; x: number; y: number; z: number; seat: number | null; held: boolean; hands: boolean };

/** One thing to draw. A `shadow` lies under a piece, on its tiles; `ground` is the shadow under one who stands. */
export type Drawn<Id> =
  | { is: 'piece'; piece: Piece }
  | { is: 'shadow'; under: Rect }
  | { is: 'ground'; who: Id; at: [number, number] }
  | { is: 'person'; who: Id; at: [number, number] }
  | { is: 'hands'; who: Id; at: [number, number] };

/** A figure is drawn this far below its spot. */
export const BELOW = 4;
/** How much room one who stands takes, from its middle to each side, when it comes to who is before whom. */
const GIRTH = 0.28;
/** How far from the middle of a seat for two each of the two sits. */
const APART = 0.2;

const seatOf = (pieces: readonly Piece[], one: { seat: number | null }): OnFloor | undefined => (one.seat === null ? undefined : pieces.find((piece): piece is OnFloor => piece.id === one.seat && onFloor(piece)));

/** On a seat longer than it is deep, each sits a little toward its own end. On one that seats one to a tile, each sits in the middle of its tile. */
function apart(kinds: Kinds, seat: OnFloor, one: { x: number; y: number }): [number, number] {
  const r = rectOf(kinds, seat);
  const [w, d] = [r.x1 - r.x0, r.y1 - r.y0];
  const by = kinds[seat.kind]!.open ? 0 : APART;
  return w === d ? [0, 0] : w > d ? [Math.sign(one.x - (r.x0 + r.x1) / 2) * by, 0] : [0, Math.sign(one.y - (r.y0 + r.y1) / 2) * by];
}

type Placed = { x: number; y: number; z: number; seat: number | null };
/** Where one is: the seat it is on, the desk before that seat, and its spot on the picture. */
type Place = { seat: OnFloor | undefined; before: DeskBefore | null; spot: [number, number] };

/** Where one is, each thing looked for once. Sitting, its spot is where its seat has it: toward the seat's front, and square before the keyboard. */
function placeOf(kinds: Kinds, pieces: readonly Piece[], one: Placed): Place {
  const seat = seatOf(pieces, one);
  if (seat === undefined) return { seat, before: null, spot: iso(one.x, one.y, one.z) };
  const before = deskBefore(kinds, pieces, seat);
  const [toFront, toKeys] = [seatOffset(kinds, pieces, seat, before), apart(kinds, seat, one)];
  return { seat, before, spot: iso(one.x + toFront[0] + toKeys[0], one.y + toFront[1] + toKeys[1], one.z) };
}

/** The point of the picture one is at: its spot. */
export const spotOf = (kinds: Kinds, pieces: readonly Piece[], one: Placed): [number, number] => placeOf(kinds, pieces, one).spot;

/**
 * Everything of a room in the order it is drawn: what lies on the floor, what hangs on the walls, the shadows, then
 * what stands, the farthest first, each with whoever sits on it and whatever is on it. Hands at a keyboard come right
 * after the keyboard, so that what stands nearer on the desk covers them.
 */
export function sceneOrder<Id>(kinds: Kinds, pieces: readonly Piece[], people: readonly Present<Id>[]): Drawn<Id>[] {
  const out: Drawn<Id>[] = [];
  const draw = (piece: Piece): void => void out.push({ is: 'piece', piece });
  const inRoom = people.filter((one) => !one.held);
  // Each one's seat, the desk before it and its spot are looked for once, not again for every piece.
  const places = new Map(inRoom.map((one): [Present<Id>, Place] => [one, placeOf(kinds, pieces, one)]));
  const seatedOn = (one: Present<Id>): OnFloor | undefined => places.get(one)!.seat;
  const spot = (one: Present<Id>): [number, number] => places.get(one)!.spot;
  const at = (one: Present<Id>): [number, number] => [spot(one)[0], spot(one)[1] + BELOW];
  const sitters = new Map<number, Present<Id>[]>();
  // Who types at each desk: the first whose hands are out and whose keyboard there is in reach.
  const typists = new Map<Piece, Present<Id>>();
  for (const one of inRoom) {
    const { seat, before } = places.get(one)!;
    if (seat === undefined) continue;
    sitters.set(seat.id, [...(sitters.get(seat.id) ?? []), one]);
    if (one.hands && before?.ok && !typists.has(before.desk)) typists.set(before.desk, one);
  }
  const person = (one: Present<Id>): void => {
    if (seatedOn(one) === undefined) out.push({ is: 'ground', who: one.who, at: iso(one.x, one.y) });
    out.push({ is: 'person', who: one.who, at: at(one) });
  };

  for (const piece of pieces) if (onFloor(piece) && kinds[piece.kind]!.floor !== undefined) draw(piece);
  for (const piece of pieces) if ('wall' in piece) draw(piece);

  type Node = Rect & ({ piece: OnFloor } | { one: Present<Id> });
  const nodes: Node[] = [];
  for (const piece of pieces) {
    if (!onFloor(piece) || kinds[piece.kind]!.floor !== undefined) continue;
    const kind = kinds[piece.kind]!;
    // A small thing set on the floor takes the middle of its tile and throws no shadow.
    const under = kind.top ? { x0: piece.x + 0.2, y0: piece.y + 0.2, x1: piece.x + 0.8, y1: piece.y + 0.8 } : rectOf(kinds, piece);
    // A partition's shadow is a strip along the edge it stands on.
    if (kind.edge) out.push({ is: 'shadow', under: piece.turned ? { x0: piece.x - 0.08, y0: piece.y, x1: piece.x + 0.2, y1: piece.y + 2 } : { x0: piece.x, y0: piece.y - 0.08, x1: piece.x + 2, y1: piece.y + 0.2 } });
    else if (!kind.top) out.push({ is: 'shadow', under });
    nodes.push({ ...under, piece });
  }
  for (const one of inRoom) if (seatedOn(one) === undefined) nodes.push({ x0: one.x - GIRTH, y0: one.y - GIRTH, x1: one.x + GIRTH, y1: one.y + GIRTH, one });

  for (const node of drawOrder(nodes)) {
    if ('one' in node) {
      person(node.one);
      continue;
    }
    const { piece } = node;
    const kind = kinds[piece.kind]!;
    // On one seat the nearer sitter is drawn later, and covers the farther.
    const onIt = [...(sitters.get(piece.id) ?? [])].sort((a, b) => spot(a)[1] - spot(b)[1] || spot(a)[0] - spot(b)[0]);
    // A seat whose back is to the viewer covers the lower half of its sitter: the sitter first. On any other, the seat first.
    if (kind.away && !kind.open) {
      onIt.forEach(person);
      draw(piece);
    } else {
      draw(piece);
      onIt.forEach(person);
    }
    const typist = typists.get(piece);
    const things = pieces.filter((thing): thing is Extract<Piece, { on: number }> => 'on' in thing && thing.on === piece.id);
    // The keyboard typed on is the first there is, as for whether it is in reach.
    const keys = things.find((thing) => thing.kind === 'keyboard');
    for (const thing of [...things].sort((a, b) => a.dx + a.dy - b.dx - b.dy)) {
      draw(thing);
      if (typist !== undefined && thing === keys) out.push({ is: 'hands', who: typist.who, at: at(typist) });
    }
  }
  return out;
}
