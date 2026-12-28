import { appLink, ask } from '../app-link.ts';
import { cannotDo } from './can-do.ts';
import { createPageTrip } from './page-trip.ts';

/** Under this name it is kept in the window's own storage who presses on Gemini's page. */
const KEY = 'chibi.page';

/** The one way to Gemini's page that is under way, if one is. */
export const pageTrip = createPageTrip({
  ask,
  now: Date.now,
  later(run, ms) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
  address: (file) => URL.createObjectURL(file),
  release: (address) => URL.revokeObjectURL(address),
  canPress() {
    const { vendors, allowances } = appLink.state() ?? { vendors: [], allowances: [] };
    return cannotDo('claude', vendors, allowances) === null;
  },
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
