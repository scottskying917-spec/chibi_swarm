import { Piece } from '../contracts/office-data.ts';
import type { Arrangement } from '../contracts/rooms.ts';
import { choicesOf } from './room-colours.ts';
import { soundOf } from './room-edit.ts';
import { ROOMS } from './room.ts';

/** What of a kept arrangement can be shown, in a room of the size it says; null for a style there is not. */
export function soundIn(style: string, kept: { readonly pieces: readonly unknown[]; readonly wall?: unknown; readonly floor?: unknown; readonly size?: unknown }): Arrangement | null {
  if (!Object.hasOwn(ROOMS, style)) return null;
  const choices = choicesOf(kept);
  const read = kept.pieces.flatMap((piece) => {
    const { success, data } = Piece.safeParse(piece);
    return success ? [data] : [];
  });
  return { ...choices, pieces: soundOf({ ...ROOMS[style]!, ...choices }, read) };
}
