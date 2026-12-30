import type { FurnitureKind } from '../contracts/office-data.ts';
import type { OwnPiece } from '../contracts/own-pieces.ts';
import { tr } from '../words/tr.ts';
import type { Kinds } from './room.ts';

/** The furniture that was drawn for the person, as kinds of furniture. */
export const kindsOf = (pieces: readonly OwnPiece[]): Kinds =>
  Object.fromEntries(pieces.map(({ id, name, tiles: [w, d], width, drop }): [string, FurnitureKind] => [id, { name, group: tr`自己畫的`, footprint: [w, d], width, drop }]));
/** Where the picture of one is read from. */
export const piecePicture = (file: string): string => `made/${file}.webp`;
