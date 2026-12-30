import * as z from 'zod';
import { PAINTERS } from './drawing.ts';
import { LOOK_SIDE_MOST } from './looks.ts';
import { plainLine } from './plain-text.ts';

/**
 * The furniture that was drawn for the person (「自己畫的」): each piece is a kind of its own, which every room of theirs
 * can have as often as they like. It stands on the floor; nothing is put on it, and nobody sits on it.
 */
export const OWN_PIECES_MOST = 60;
export const PIECE_NAME_MOST = 20;
/** The heaviest picture of one, in bytes: the page draws it as large as it is shown and no larger. */
export const PIECE_BYTES_MOST = 1_000_000;

export const PieceKindId = z.string().regex(/^own_[0-9a-f]{12}$/);
export const PieceName = z
  .string()
  .min(1)
  .max(PIECE_NAME_MOST)
  .refine((text) => plainLine(text).trim() === text, 'one plain line');
const side = z.number().int().positive().max(LOOK_SIDE_MOST);
/** How it stands: the tiles it takes, how wide it is drawn, and how far it reaches below the middle of them. */
const Stands = { tiles: z.tuple([z.number().int().min(1).max(3), z.number().int().min(1).max(3)]).readonly(), width: z.number().positive().max(400), drop: z.number().nonnegative().max(300) };
/** One the page has just cut out. */
export const NewPiece = z.strictObject({ name: PieceName, vendor: z.enum(PAINTERS), ...Stands, w: side, h: side, picture: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 0 && bytes.length <= PIECE_BYTES_MOST, 'a picture that is one, and not too heavy') });
export type NewPiece = Readonly<z.infer<typeof NewPiece>>;
/** One that is kept; its picture goes by what is in it. */
export const OwnPiece = z.strictObject({ id: PieceKindId, name: PieceName, vendor: z.enum(PAINTERS), at: z.iso.datetime({ offset: true }), ...Stands, w: side, h: side, file: z.string().regex(/^[0-9a-f]{64}$/) });
export type OwnPiece = Readonly<z.infer<typeof OwnPiece>>;
/** The file, as it is read. What does not read is not shown, and stays kept. */
export const KeptPieces = z.strictObject({ v: z.literal(1), pieces: z.array(z.unknown()).max(4 * OWN_PIECES_MOST) });
export type KeptPieces = z.infer<typeof KeptPieces>;
