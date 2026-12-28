import { useContext } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { faceOf, lookPicture } from '../../domain/looks.ts';
import { DressedAs, inHead } from '../looks/dressed.tsx';
import type { Head, HeadState } from '../../domain/heads.ts';
import { MusicBar, type MusicBarProps } from './music-bar.tsx';
import { ZoomButtons } from './zoom-buttons.tsx';
import { tr } from '../../words/tr.ts';

/**
 * The row under the room: bring the room nearer, farther, or show the whole office (the whole room, the chat folded
 * away); then the four plates, one of which is picked, each with the character's head, its name and its state in a few
 * words; at its end the background music.
 */
export type RoomToolbarProps = {
  /** Whether the room can go nearer and farther. */
  zoom: { nearer: boolean; farther: boolean };
  /** The room fitted and the chat folded: the whole office is shown, there is nothing more to show. */
  whole: boolean;
  onNearer(): void;
  onFarther(): void;
  /** Show the whole office: the room fitted and the chat folded away. */
  onFit(): void;
  heads: readonly Head[];
  picked: Vendor;
  onPick(vendor: Vendor): void;
  music: MusicBarProps;
};

/**
 * A character's round head: the top of its standing picture, never mirrored or recoloured, inside a ring of its
 * colour. `toolbar` is the size under the room, `card` the size on a card in the chat. A picture of its own and not a
 * background: Chromium draws a background made this much smaller with jagged lines.
 */
export function HeadPicture({ vendor, size }: { vendor: Vendor; size: 'toolbar' | 'card' }): React.JSX.Element {
  const look = useContext(DressedAs)[vendor];
  const own = look === undefined ? null : faceOf(look);
  return (
    <span className={`head-picture head-picture-${size} vendor-${vendor}`} aria-hidden="true">
      {own === null ? <img src={`./characters/${vendor}/stand.dl.webp`} alt="" draggable={false} /> : <img src={lookPicture(own.file)} alt="" draggable={false} style={inHead(own)} />}
    </span>
  );
}

/** The badge of a plate that wants the person, with a mark of its own for each want so that the two differ by shape as well as by colour: 「!」 for a decision, a tick for something done. The other states have none. */
const BADGES: Partial<Readonly<Record<HeadState, React.JSX.Element>>> = {
  need: <path d="M8 3.5v5M8 12h.01" />,
  done: <path d="M3.5 8.5l3 3 6-6.5" />,
};

/**
 * The plate an arrow key goes to from the picked one, as in any group of which one is picked: the next (right, down)
 * or the one before (left, up), round the ends. Null for any other key, or when the picked one has no plate.
 */
export function plateByKey(heads: readonly Head[], picked: Vendor, key: string): Vendor | null {
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  const at = heads.findIndex((head) => head.vendor === picked);
  if (step === 0 || at < 0) return null;
  return heads[(at + step + heads.length) % heads.length]!.vendor;
}

/** The row under the room. */
export function RoomToolbar(props: RoomToolbarProps): React.JSX.Element {
  return (
    <div className="room-tools">
      <ZoomButtons zoom={props.zoom} whole={props.whole} all={tr`看全辦公室`} onNearer={props.onNearer} onFarther={props.onFarther} onFit={props.onFit} />
      <span className="room-tools-rule" aria-hidden="true" />
      <div
        className="room-plates"
        role="radiogroup"
        aria-label={tr`選角色`}
        // Tab comes to the picked plate only; the arrows go round the four, picking as they go.
        onKeyDown={(event) => {
          const next = plateByKey(props.heads, props.picked, event.key);
          if (next === null) return;
          event.preventDefault();
          props.onPick(next);
          event.currentTarget.querySelector<HTMLElement>(`.room-plate.vendor-${next}`)?.focus();
        }}
      >
        {props.heads.map((head) => {
          const badge = BADGES[head.state];
          return (
            <button
              key={head.vendor}
              type="button"
              className={`room-plate vendor-${head.vendor}`}
              role="radio"
              data-state={head.state}
              aria-checked={head.vendor === props.picked}
              tabIndex={head.vendor === props.picked ? 0 : -1}
              aria-label={tr`${head.name}，${head.words}`}
              title={head.line}
              onClick={() => props.onPick(head.vendor)}
            >
              <HeadPicture vendor={head.vendor} size="toolbar" />
              <span className="room-plate-text">
                <span className="room-plate-name">{head.name}</span>
                <span className="room-plate-words">{head.words}</span>
              </span>
              {badge !== undefined && (
                <span className="room-plate-badge" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="10" height="10">
                    {badge}
                  </svg>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <MusicBar {...props.music} />
    </div>
  );
}
