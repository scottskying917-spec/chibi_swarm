import type { Piece, RoomTemplate } from '../contracts/office-data.ts';
import type { Arrangement } from '../contracts/rooms.ts';
import { choicesOf, isDark, ROOM_COLOURS } from './room-colours.ts';
import type { OwnRooms } from './room-history.ts';
import { DEFAULT_ROOM, ROOMS } from './room.ts';

/** A room and the style it is of, by the style's id. */
export type StyledRoom = { readonly style: string; readonly room: RoomTemplate };

const written = (piece: Piece): string =>
  [piece.id, piece.kind, piece.turned ? 1 : 0, ...('on' in piece ? ['on', piece.on, piece.dx, piece.dy] : 'wall' in piece ? [piece.wall, piece.at, piece.height] : [piece.x, piece.y])].join(',');

/** What tells one arrangement of a style from another. */
function keyOf(style: string, own: Arrangement): string {
  const { wall, floor, size } = choicesOf(own);
  return [style, wall, floor, size, ...own.pieces.map(written)].join(';');
}
export type Arranged = { readonly style: string; readonly own: Arrangement };
/** Whether both are the same room, piece for piece. */
export const sameRoom = (one: Arranged, other: Arranged): boolean => one.style === other.style && one.own.pieces.length === other.own.pieces.length && keyOf(one.style, one.own) === keyOf(other.style, other.own);

/**
 * What the person arranged and has nowhere else, when `next` comes in the place of the room they see (`own` null: that
 * style as it came): the room they see, and what they once arranged in the style of `next`. What is one of `there`
 * (their templates, say) or `next` itself is not gone.
 */
export function goneBy(next: { readonly style: string; readonly own: Arrangement | null }, { style, kept }: OwnRooms, there: readonly Arranged[]): readonly Arranged[] {
  const still = next.own === null ? there : [...there, { style: next.style, own: next.own }];
  return [...new Set([style, next.style])].flatMap((one) => {
    const own = Object.hasOwn(kept, one) ? kept[one] : undefined;
    return own === undefined || still.some((other) => sameRoom({ style: one, own }, other)) ? [] : [{ style: one, own }];
  });
}

/** So many rooms are remembered: more than are gone between without a look at others. */
const REMEMBERED = 24;
const remembered = new Map<string, RoomTemplate>();

/**
 * The room of this style as somebody arranged it; without anything said, as the style came. What draws a room tells
 * rooms apart by which object they are, so the same pieces between the same walls give the same room, however often
 * they were written and read. What is written over it goes by the walls there are: with other walls a room can be dark
 * whose style is light.
 */
export function roomWith(asked: string, own: Arrangement | null | undefined): StyledRoom {
  const style = Object.hasOwn(ROOMS, asked) ? asked : DEFAULT_ROOM;
  const usual = ROOMS[style]!;
  // What was arranged in a style there is not is of no use in another.
  if (own === null || own === undefined || style !== asked) return { style, room: usual };
  const choices = choicesOf(own);
  const { wall } = choices;
  const key = keyOf(style, own);
  const room = remembered.get(key) ?? { ...usual, ...choices, ...(wall !== undefined && { dark: isDark(ROOM_COLOURS.wall[wall]!.paint) }), pieces: [...own.pieces] };
  // The one used last is forgotten last.
  remembered.delete(key);
  remembered.set(key, room);
  if (remembered.size > REMEMBERED) remembered.delete(remembered.keys().next().value!);
  return { style, room };
}
