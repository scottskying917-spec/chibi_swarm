import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import type { Look, LookSlot } from '../../contracts/looks.ts';
import { poseArtIn } from '../../domain/figure-view.ts';
import { artOf, lookPicture } from '../../domain/looks.ts';
import { isHand, setOf } from '../../domain/pose-words.ts';
import type { BuiltIn } from '../built-in.ts';
import type { InSquare } from './pose-square.tsx';

/** Whose legs and forearms are seen the best: a stride and the hands at the keys are drawn after that one's, for a long skirt shows nobody how to walk. */
const CLEAREST: Vendor = 'gemini';
/** Whose picture of a pose one is drawn after, where it would be that of `who`. Claude stretches with a book on the head: nobody else is to have that drawn along. */
export const drawnAfter = (who: Vendor, slot: LookSlot): Vendor => (setOf(slot) === null && !slot.startsWith('stretch') ? who : CLEAREST);

/** A look's own picture in the square of the poses; null where it has none. */
export const pictureOf = (look: Look, slot: LookSlot): InSquare | null => {
  const its = look.pictures[slot];
  return its === undefined ? null : { src: lookPicture(its.file), art: artOf(slot, its) };
};
/** What is seen faintly behind a picture there is: a hand by itself is of nobody, so the one who types is there. */
export const behindOf = (look: Look, slot: LookSlot): InSquare | null => (isHand(slot) ? pictureOf(look, slot.endsWith('dl') ? 'type0@dl' : 'type0@dr') : null);

/** The app's own picture of a pose: this one's, or of one of the others where it has none by itself. */
export function exampleOf(images: BuiltIn, who: Vendor, slot: LookSlot): InSquare | null {
  const art = poseArtIn(images);
  for (const vendor of [who, ...VENDORS]) {
    const its = art(`${vendor}-${slot}`);
    if (its !== undefined) return { src: `./${images[`${vendor}-${slot}`]!.file}`, art: its };
  }
  return null;
}
