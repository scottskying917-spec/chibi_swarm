import { ask } from '../app-link.ts';
import { pageTrip } from '../looks/the-page-trip.ts';
import { createPagePictures } from './page-picture.ts';
import { chatRoom } from './use-chat.ts';

/** Under this name it is kept in the window's own storage under which turns nothing is offered any more. */
const KEY = 'chibi.page-pictures-away';

/** The pictures for conversations that are made on Gemini's page. */
export const pagePictures = createPagePictures({
  ask,
  read: chatRoom.picture,
  trip: pageTrip,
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
        // Not kept: it is offered again after the next start.
      }
    },
  },
});
