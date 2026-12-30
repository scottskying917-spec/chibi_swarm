/**
 * The two sides of the window: the room on the left, the chat on the right (or the other way round, once the person
 * carried the chat over there: `chatLeft`), and between them a divider the person
 * can drag or move with the keys. What size each side is, from the frame's inner width (window pixels) and the
 * split: the room side's share of the width less the divider. Nothing here draws.
 */

/** The share of the width the room side has until the person moves the divider: 0.56 in a frame narrower than 1600, 0.6 from 1600. */
export function splitStart(width: number): number {
  return width < 1600 ? 0.56 : 0.6;
}

/** How wide the divider between the two sides is, and how wide the chat side is when folded to a strip. */
export const DIVIDER = 12;
export const STRIP = 48;
/** How far one key press moves the divider: this share of the width. */
const KEY_STEP = 0.02;

/** The least each side may be: 440, or more in a wide window (the room 28 % of the width, the chat 26 %), to the nearest pixel. */
export function leastSides(width: number): { room: number; chat: number } {
  return { room: Math.max(440, Math.round(width * 0.28)), chat: Math.max(440, Math.round(width * 0.26)) };
}

/**
 * `split` (the room side's share of the width less the divider) brought to where both sides have their least. When
 * the width cannot hold both, the room side keeps its least, or all there is, and the chat side has what is left.
 */
export function splitWithin(width: number, split: number): number {
  const space = width - DIVIDER;
  if (space <= 0) return 1;
  const least = leastSides(width);
  const low = least.room / space;
  const high = (space - least.chat) / space;
  if (high < low) return Math.min(1, low);
  return Math.min(high, Math.max(low, split));
}

/** The split when the divider's middle is dragged to `x` (pixels from the frame's inner left edge), within the least. */
export function splitAt(width: number, x: number, chatLeft = false): number {
  return splitWithin(width, ((chatLeft ? width - x : x) - DIVIDER / 2) / (width - DIVIDER));
}

/** Where each side begins, from the frame's inner left edge. */
export type Starts = { readonly room: number; readonly chat: number };
export const startsOf = ({ room, chat }: Starts, chatLeft: boolean): Starts => (chatLeft ? { chat: 0, room: chat + DIVIDER } : { room: 0, chat: room + DIVIDER });

/** How much of the way over the chat is carried until the two sides change places: less than half, for a hand soon has enough of it. */
const OVER = 0.4;
/** Whether the chat, taken where it was `wasLeft` and carried until its left edge is at `at`, is to be on the left. */
export function chatIsLeft(sides: Starts, wasLeft: boolean, at: number): boolean {
  const way = sides.room + DIVIDER;
  return at < way * (wasLeft ? OVER : 1 - OVER);
}

const MIRRORED: Readonly<Record<string, string>> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft', Home: 'End', End: 'Home' };
/** The split after a key on the divider: ArrowLeft / ArrowRight move it by 2 % of the width, Home / End to either least. Any other key: unchanged. The divider goes where the key points, whichever side the room is on. */
export function splitByKey(width: number, split: number, key: string, chatLeft = false): number {
  if (chatLeft) return splitByKey(width, split, MIRRORED[key] ?? key);
  const step = (KEY_STEP * width) / (width - DIVIDER);
  switch (key) {
    // From where the divider is shown, which is within the least whatever was kept.
    case 'ArrowLeft':
      return splitWithin(width, splitWithin(width, split) - step);
    case 'ArrowRight':
      return splitWithin(width, splitWithin(width, split) + step);
    case 'Home':
      return splitWithin(width, 0);
    case 'End':
      return splitWithin(width, 1);
    default:
      return split;
  }
}

/**
 * How wide each side is, in whole pixels that add up to `width - DIVIDER` (for a whole `width`; nothing in a window
 * narrower than the divider). Folded, the chat side is `STRIP` and the room side has the rest. Unfolded, the split is
 * first brought within the least.
 */
export function sidesOf(width: number, split: number, folded: boolean): { room: number; chat: number } {
  const space = Math.max(0, width - DIVIDER);
  const chat = folded ? Math.min(STRIP, space) : space - Math.round(splitWithin(width, split) * space);
  return { room: space - chat, chat };
}
