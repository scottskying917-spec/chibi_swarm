import type { Vendor } from '../contracts/activity.ts';
import { FIGURE_HEIGHT, figureView, type Affine, type PoseArt, type Stance } from './figure-view.ts';
import { CHARACTERS } from './poses.ts';

/**
 * One of the four standing and waving on a page of its own, away from the room: the same pictures, moved the same way
 * as in the room, as places over one round of the wave that is shown again and again. Nothing here draws.
 */
export type WavePart = {
  readonly picture: string;
  /** How large the picture is on the page, in pixels. */
  readonly width: number;
  readonly height: number;
  /** Where it is over the round, evenly apart in time: each takes the picture, drawn at that size with its corner at 0,0, to its place, measured from the middle under the feet. */
  readonly places: readonly Affine[];
};
export type WaveRound = { /** The farthest first. */ readonly parts: readonly WavePart[]; readonly ms: number };

/** So many places a second: the fastest of the four swings its arm there and back in half a second. */
const RATE = 60;
/** On a page to be read, each holds its hand still this much longer between two waves than in the room, in seconds. */
const PAUSE = 1.4;

/** Null when a picture it takes is not known. `tall`: how high the one standing there is, in pixels. */
export function waveRound(vendor: Vendor, art: (picture: string) => PoseArt | undefined, tall: number): WaveRound | null {
  const { swing, times, rest } = CHARACTERS[vendor].wave;
  const waves = swing * times;
  const larger = tall / FIGURE_HEIGHT;
  const spritesAt = (seconds: number) => {
    // Past its last swing it is at rest, for however long.
    const stance: Stance = { figure: { is: 'acting', act: 'wave', frame: 0, seconds: 0 }, facing: 'y+', seconds: Math.min(seconds, waves), turning: null, swing: 0, landing: false, atTable: false };
    return figureView(vendor, stance, art)?.sprites ?? [];
  };
  const first = spritesAt(0);
  // Without its arm it is shown by another picture, which does not wave.
  if (!first.some((sprite) => sprite.picture.includes('wavearm'))) return null;
  const count = Math.round((waves + rest + PAUSE) * RATE);
  const round = Array.from({ length: count + 1 }, (_, i) => spritesAt(i / RATE));
  const parts = first.map(({ picture, to }, part): WavePart => {
    const [width, height] = [Math.hypot(to[0], to[1]) * larger, Math.hypot(to[2], to[3]) * larger];
    const places = round.map((sprites): Affine => {
      const [a, b, c, d, x, y] = sprites[part]!.to;
      return [(a * larger) / width, (b * larger) / width, (c * larger) / height, (d * larger) / height, x * larger, y * larger];
    });
    return { picture, width, height, places };
  });
  return { parts, ms: (count / RATE) * 1000 };
}
