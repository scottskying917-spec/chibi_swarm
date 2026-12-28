import type { PoseArt } from '../../domain/figure-view.ts';
import { POSE_CELL } from '../../domain/poses.ts';

/** A picture where it stands in the square the poses are drawn in: a slot of a look, or the app's own as an example. */
export type InSquare = { readonly src: string; readonly art: PoseArt };

/** How much more than the square is to be seen for all of these to be seen whole: long ears stand out above it. */
export const aroundOf = (all: readonly (InSquare | null)[]): number => Math.max(0, ...all.flatMap((one) => (one === null ? [] : [-one.art.ox, -one.art.oy, one.art.ox + one.art.w - POSE_CELL, one.art.oy + one.art.h - POSE_CELL])));

/**
 * The square, as large as whatever holds it: the example faint behind, and the picture before it. `around`: how much
 * more than the square is seen on every side, in its own points, where a picture may be made larger than it.
 */
export function PoseSquare({ example, own, around = 0, className = '' }: { example: InSquare | null; own: InSquare | null; around?: number; className?: string }): React.JSX.Element {
  const part = (points: number): string => `${((points / (POSE_CELL + 2 * around)) * 100).toFixed(3)}%`;
  const drawn = ({ src, art }: InSquare, isExample: boolean) => (
    <img src={src} alt="" draggable={false} data-example={isExample ? '' : undefined} style={{ left: part(art.ox + around), top: part(art.oy + around), width: part(art.w), height: part(art.h) }} />
  );
  return (
    <span className={`pose-square ${className}`} aria-hidden="true">
      {example !== null && drawn(example, true)}
      {own !== null && drawn(own, false)}
    </span>
  );
}
