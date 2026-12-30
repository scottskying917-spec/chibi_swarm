import { OWN_PIECES_MOST } from '../../contracts/own-pieces.ts';
import { appLink, ask } from '../app-link.ts';
import { pageTrip } from '../looks/the-page-trip.ts';
import { took } from '../looks/took.ts';
import { createMaking } from './making.ts';

/** Under this name it is kept in the window's own storage whom the person has draw furniture. */
const KEY = 'chibi.piece.draw';
/** With all that opens a picture: loaded when the first one is drawn. */
const sheets = () => import('./piece-sheets.ts');

/** The furniture that is being drawn for the person, if some is. */
export const making = createMaking({
  ask,
  now: Date.now,
  isFull: () => (appLink.state()?.pieces.length ?? 0) >= OWN_PIECES_MOST,
  took: (vendor, ms) => took.tell('piece', vendor, ms),
  tiles: async (size) => (await sheets()).tilesSheet(size),
  room: async (style) => (await sheets()).roomSheetOf(style),
  cut: async (file, size) => (await sheets()).pieceFrom(file, size),
  page: { go: (goes) => pageTrip.go({ ...goes, shape: '1:1', whose: 'rooms', run: null, more: false }), stop: () => void pageTrip.stop('rooms'), isTaken: () => pageTrip.state().trip !== null },
  kept: {
    read() {
      try {
        return localStorage.getItem(KEY);
      } catch {
        return null;
      }
    },
    write(text) {
      try {
        localStorage.setItem(KEY, text);
      } catch {
        // Not kept: the next start begins with the first who can.
      }
    },
  },
});
