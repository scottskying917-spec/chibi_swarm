import { Graphics } from 'pixi.js';

/**
 * The parcel by the door: while there is a newer one of the app it shines, and a click on it brings the card that tells
 * of it. In a room without a parcel the card alone tells of it.
 */

let opens: (() => void) | null = null;
const watchers = new Set<() => void>();
export const parcel = {
  /** What a click on it does while it shines; null: it is a piece of furniture like any other. */
  shines(does: (() => void) | null): void {
    const was = opens !== null;
    opens = does;
    if (was !== (does !== null)) for (const told of watchers) told();
  },
  isShining: (): boolean => opens !== null,
  open: (): void => opens?.(),
  watch(told: () => void): () => void {
    watchers.add(told);
    return () => void watchers.delete(told);
  },
};

const GOLD = 0xffd54a;
/** It breathes once in so many milliseconds. */
const BREATH = 1800;
const RINGS = 14;
/** Where its sparks are, out from its middle in halves of its width and height, and how late each is. */
const SPARKS = [[-0.95, -0.75, 0], [0.9, -0.95, 0.35], [0.05, -1.35, 0.65]] as const;

export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
/** Draws the light behind it and the sparks before it, as they are at a moment. `still`: nothing is to move. */
export function drawShine(behind: Graphics, before: Graphics, { x, y, w, h }: Box, now: number, still: boolean): void {
  const at = still ? 0.25 : (now % BREATH) / BREATH;
  const strong = 0.5 + 0.5 * Math.sin(at * 2 * Math.PI);
  const [cx, cy] = [x + w / 2, y + h / 2];
  behind.clear();
  // So many rings one over the other that no edge of theirs is seen.
  for (let ring = RINGS; ring > 0; ring--) {
    const size = (0.45 + (0.95 * ring) / RINGS) * (0.94 + 0.08 * strong);
    behind.ellipse(cx, cy, w * size, h * size).fill({ color: GOLD, alpha: 0.05 * (0.55 + 0.6 * strong) });
  }
  before.clear();
  for (const [dx, dy, late] of SPARKS) {
    const own = still ? 0.8 : Math.max(0, Math.sin((at + late) * 2 * Math.PI));
    const r = Math.max(w, h) * 0.13 * own;
    if (r < 0.2) continue;
    const [sx, sy, thin] = [cx + (dx * w) / 2, cy + (dy * h) / 2, r * 0.22];
    before.poly([sx, sy - r, sx + thin, sy - thin, sx + r, sy, sx + thin, sy + thin, sx, sy + r, sx - thin, sy + thin, sx - r, sy, sx - thin, sy - thin]).fill({ color: 0xfff6d0, alpha: 0.55 + 0.45 * own });
  }
}
