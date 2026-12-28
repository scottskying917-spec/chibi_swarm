import { ask } from '../app-link.ts';
import { createDrawing, onWhite } from './drawing.ts';
import { openPicture } from './take-in.ts';
import { pageTrip } from './the-page-trip.ts';
import { took } from './took.ts';

/** Under this name it is kept in the window's own storage how the person likes to have a character drawn. */
const KEY = 'chibi.draw';

/** The one character that is being drawn anew, if one is. */
export const drawing = createDrawing({
  ask,
  now: Date.now,
  took: (vendor, changes, ms) => took.tell(changes ? 'change' : 'picture', vendor, ms),
  address: (file) => URL.createObjectURL(file),
  release: (address) => URL.revokeObjectURL(address),
  read: async (address) => (await fetch(address)).blob(),
  async give(file) {
    const dots = await openPicture(file);
    return typeof dots === 'string' ? null : onWhite(dots);
  },
  page: { go: (goes) => pageTrip.go({ ...goes, shape: '3:4', whose: 'looks', run: null, more: false }), stop: () => void pageTrip.stop('looks'), isTaken: () => pageTrip.state().trip !== null },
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
        // Not kept: the next start begins as it comes.
      }
    },
  },
});
