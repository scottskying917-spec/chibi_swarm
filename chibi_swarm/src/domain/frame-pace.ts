/*
 * How often what moves is drawn anew: a certain number of times a second at the most, however often the screen shows a
 * picture. A screen of 144 pictures a second would otherwise have the room drawn 144 times.
 */

/**
 * So much too early (ms) is still in time: a screen never shows its pictures at exactly even moments. Halfway between
 * a screen of 75, all of whose pictures are drawn, and one of 90, where every third is left out.
 */
const EARLY = 4.5;

/**
 * Asked at every picture of the screen, with its moment in ms: whether to draw at this one. Over time that is `most`
 * times a second. A screen that shows about as many as that, or fewer, has every one drawn: leaving one out now and
 * then to keep the number exact would be seen as a jolt. Whoever asks again about the same moment hears the same.
 */
export function framePace(most: number): (now: number) => boolean {
  const least = 1000 / most;
  let due = -Infinity;
  let asked: number | null = null;
  /** How many it has drawn one right after the other, up to the moment last asked about. */
  let inRow = 0;
  return (now) => {
    if (now === asked) return inRow > 0;
    asked = now;
    if (now < due - EARLY) {
      inRow = 0;
      return false;
    }
    inRow += 1;
    // From the moment it was due, so that a little late now does not make all that follow late; from now on after a
    // pause, and on a screen that shows no more than this.
    due = (inRow < 3 && now - due < least ? due : now) + least;
    return true;
  };
}
