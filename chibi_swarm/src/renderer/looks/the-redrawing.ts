import type { Painter } from '../../maker/painter.ts';
import { ask } from '../app-link.ts';
import { roomLooks } from '../room-stage.ts';
import { createRedrawn } from './redrawn.ts';

/** The one that is at work in the app: see `redrawn.ts`. The wardrobe is large, and is read only when something is to be drawn. */

const KEY = 'chibi.drawn-by';
/** The app has better things to do as it begins. */
const FIRST_MS = 4_000;
let painter: Painter | null = null;

export const redrawn = createRedrawn({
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
      return true;
    } catch {
      return false;
    }
  },
  async draw(how) {
    const [{ readWhole }, { makePictures }, { openPainter }] = await Promise.all([import('../../maker/wearing.ts'), import('../../maker/pictures.ts'), import('../../maker/painter.ts')]);
    const look = readWhole(how);
    if (look === null) return 'not-one';
    // One helper, and the graphics card is left to the room.
    painter ??= openPainter({ count: 1 });
    const pictures = await makePictures(painter, look, { isQuiet: true });
    return typeof pictures === 'string' ? 'failed' : pictures;
  },
  keep: async (id, how, pictures) => (await ask({ type: 'look-redraw', id, how, pictures })).ok,
  rest() {
    painter?.end();
    painter = null;
  },
  onNow: () => roomLooks.drawnNow(redrawn.isNow),
  later: (does) => void setTimeout(does, FIRST_MS),
});
roomLooks.drawnNow(redrawn.isNow);
