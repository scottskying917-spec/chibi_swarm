import { drawOnCard } from './no-page.ts';
import type { Said, Work } from './painter.ts';
import { seen, slotPictures, small, walkSheet, whole } from './paint.ts';
import { readMade } from './wearing.ts';

/** A helper of the painter: draws what it is asked for, one after another, away from the page, which never stands still for it. */

type Outside = { onmessage: ((event: MessageEvent<{ readonly n: number; readonly work: Work }>) => void) | null; postMessage(said: Said, given: Transferable[]): void };
const outside = globalThis as unknown as Outside;

async function done(work: Work): Promise<{ readonly result: unknown; readonly given: Transferable[] }> {
  // Whole figures are for something that moves, and a stride is drawn while the room moves.
  drawOnCard(work.what !== 'figure' && work.what !== 'walk' && !(work.what === 'slots' && work.isQuiet));
  switch (work.what) {
    case 'figure': {
      const result = whole(work.look, work.as);
      return { result, given: [result.picture] };
    }
    case 'small': {
      const result = small(work.look, work.piece);
      return { result, given: [result] };
    }
    case 'seen':
      return { result: seen(work.look, work.others, work.views), given: [] };
    case 'slots': {
      const result = await slotPictures(work.look, work.slots);
      return { result, given: result.map(({ bytes }) => bytes.buffer as ArrayBuffer) };
    }
    case 'walk': {
      const made = readMade(work.how);
      if (made === null) throw new Error('no character in it');
      const result = await walkSheet(made.look, work.view);
      return { result, given: [result.bytes.buffer] };
    }
  }
}

outside.onmessage = async ({ data: { n, work } }) => {
  try {
    const { result, given } = await done(work);
    outside.postMessage({ n, result }, given);
  } catch (error) {
    outside.postMessage({ n, failed: String(error) }, []);
  }
};
