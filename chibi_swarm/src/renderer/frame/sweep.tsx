import type { CSSProperties } from 'react';
import './sweep.css';

/**
 * The light that sweeps over the whole window, from the top right to the bottom left, while the office changes to
 * another project: under it the room, the scenery and the colours change. It wears the colours of the style it brings
 * and carries a few small things of that style's own. It is over by itself and takes no press.
 */

/** How long the light is on its way, and how long the whole change takes. */
export const SWEEP_MS = 680;
export const CHANGE_MS = 720;

/** Where each of the small things rides on the band: along it (from its middle, in vmin) and across it (from its middle, in points), how large, and how much later. */
const RIDERS: readonly (readonly [along: number, across: number, size: number, wait: number])[] = [
  [-34, -40, 1, 40],
  [-20, 60, 0.7, 0],
  [-6, -80, 0.85, 90],
  [8, 30, 1.1, 20],
  [21, -30, 0.75, 70],
  [34, 70, 0.95, 50],
  [-28, 100, 0.6, 110],
  [14, 110, 0.65, 100],
];

const SHAPES: Readonly<Record<string, { count: number; draw: React.JSX.Element }>> = {
  gaming: { count: 6, draw: <path fill="#FFFFFF" d="M10 0 Q11.6 8.4 20 10 Q11.6 11.6 10 20 Q8.4 11.6 0 10 Q8.4 8.4 10 0Z" /> },
  sea: { count: 8, draw: <><circle cx="10" cy="10" r="8.4" fill="#FFFFFF" fillOpacity="0.5" stroke="#FFFFFF" strokeWidth="1.8" /><circle cx="7" cy="7" r="2" fill="#FFFFFF" /></> },
  zen: { count: 8, draw: <path fill="#F6A9BC" d="M10 1 Q18 8 10 19 Q2 8 10 1Z" /> },
  royal: { count: 7, draw: <path fill="#D9A93C" d="M10 0 Q11.6 8.4 20 10 Q11.6 11.6 10 20 Q8.4 11.6 0 10 Q8.4 8.4 10 0Z" /> },
  loft: { count: 5, draw: <circle cx="10" cy="10" r="7" fill="#FFF3D6" fillOpacity="0.9" /> },
  office: { count: 1, draw: <path fill="#FFFFFF" stroke="#4A7BA6" strokeWidth="1.2" strokeLinejoin="round" d="M0 11 L20 2 L12 18 L9 12.6Z M9 12.6 L20 2" /> },
};

export function Sweep({ style }: { style: string }): React.JSX.Element {
  const shape = SHAPES[style] ?? SHAPES.gaming!;
  return (
    <div className="sweep" data-room={style} aria-hidden="true">
      <div className="sweep-band">
        {RIDERS.slice(0, shape.count).map(([along, across, size, wait], i) => (
          <svg key={i} className="sweep-rider" viewBox="-2 -2 24 24" style={{ '--along': `${along}vmin`, '--across': `${across}px`, '--size': `${(style === 'office' ? 56 : 24) * size}px`, animationDelay: `${wait}ms` } as CSSProperties}>
            {shape.draw}
          </svg>
        ))}
      </div>
    </div>
  );
}
