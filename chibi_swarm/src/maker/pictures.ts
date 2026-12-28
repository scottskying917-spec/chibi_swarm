import { LOOK_SLOTS, type LookSlot, type NewPicture } from '../contracts/looks.ts';
import { RANK, type Painter } from './painter.ts';
import type { Made } from './wearing.ts';

/** A look of the maker as a look of the app: every picture there can be of one, drawn by the painter's helpers side by side. */

export type MadePictures = Readonly<Record<LookSlot, NewPicture>>;

/** The two hands of one arm that something can hang before: what that is takes as long to find out as both hands do to draw, and is found out once for both. */
const TOGETHER: readonly (readonly LookSlot[])[] = [['handr0@dl', 'handr1@dl'], ['handl0@dr', 'handl1@dr']];
/** What is asked for at a time. The long ones come first: at the end nobody waits for one of them. */
const PORTIONS: readonly (readonly LookSlot[])[] = [...TOGETHER, ...LOOK_SLOTS.filter((slot) => !TOGETHER.flat().includes(slot)).map((slot) => [slot])];

let count = 0;
/** All of them, or none: `stopped` by the person or with the page, `failed` where one could not be drawn. `onDone`: how many there are, each time there are more. `isQuiet`: something else moves meanwhile, and they take longer. */
export async function makePictures(painter: Painter, look: Made, { onDone, signal, isQuiet = false }: { readonly onDone?: (done: number, all: number) => void; readonly signal?: AbortSignal; readonly isQuiet?: boolean } = {}): Promise<MadePictures | 'stopped' | 'failed'> {
  if (signal?.aborted) return 'stopped';
  const group = `pictures-${++count}`;
  const stop = (): void => painter.drop(group);
  signal?.addEventListener('abort', stop, { once: true });
  const pictures = new Map<LookSlot, NewPicture>();
  let hasFailed = false;
  await Promise.all(
    PORTIONS.map(async (slots) => {
      const drawn = await painter.slots(look, slots, { rank: RANK.saving, group, isQuiet });
      if (drawn === 'failed') {
        // One that is missing is one too many: the others are not waited for.
        hasFailed = true;
        stop();
      }
      if (typeof drawn === 'string') return;
      slots.forEach((slot, i) => pictures.set(slot, drawn[i]!));
      if (!hasFailed && !signal?.aborted) onDone?.(pictures.size, LOOK_SLOTS.length);
    }),
  );
  signal?.removeEventListener('abort', stop);
  if (hasFailed) return 'failed';
  if (signal?.aborted || pictures.size < LOOK_SLOTS.length) return 'stopped';
  return Object.fromEntries(LOOK_SLOTS.map((slot) => [slot, pictures.get(slot)!])) as MadePictures;
}
