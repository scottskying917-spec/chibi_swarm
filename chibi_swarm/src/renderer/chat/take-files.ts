import { ATTACHED_MOST } from '../../contracts/chat.ts';
import { plainLine } from '../../contracts/plain-text.ts';
import { hand } from '../app-link.ts';
import type { Attachment } from './chat-room.ts';
import { drawnAnew, holdPicture } from './pictures.ts';
import { tr } from '../../words/tr.ts';

/**
 * Makes what the person pasted, dropped or chose ready to go with a message: a picture as the page draws it, and
 * everything else, a picture that cannot be drawn among it, by the place it has on this computer. `lost`: something
 * was neither.
 */
export async function takeFiles(files: readonly File[]): Promise<{ readonly items: readonly Attachment[]; readonly lost: boolean }> {
  const items: Attachment[] = [];
  let lost = false;
  // One more than may go along, so that it is said that there were too many.
  for (const file of files.slice(0, ATTACHED_MOST + 1)) {
    // One that goes wrong is lost, and only that one.
    const place = await hand(file).catch(() => null);
    const drawn = file.type.startsWith('image/') ? await drawnAnew(file).catch(() => null) : null;
    if (drawn !== null) {
      const id = crypto.randomUUID();
      holdPicture(id, drawn);
      items.push({ is: 'picture', id, ...drawn, name: place === null ? tr`貼上的圖片` : plainLine(place.name).slice(0, 200) || tr`圖片`, ...(place !== null && { file: place.id }) });
    } else if (place !== null) items.push({ is: 'file', ...place });
    else lost = true;
  }
  return { items, lost };
}
