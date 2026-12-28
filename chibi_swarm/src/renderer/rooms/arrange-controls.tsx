import { useSyncExternalStore } from 'react';
import { ZoomButtons } from '../frame/zoom-buttons.tsx';
import { roomArrange } from './room-arrange.ts';
import './rooms.css';
import { tr } from '../../words/tr.ts';

const ICONS = {
  chair: 'M6.5 11V8.2A3.7 3.7 0 0 1 10.2 4.5h3.6a3.7 3.7 0 0 1 3.7 3.7V11M4.5 12.8a2 2 0 0 1 4 0v2.7h7v-2.7a2 2 0 0 1 4 0v5.7h-15zM7 18.5V20M17 18.5V20',
  done: 'M5 12.5l4.5 4.5L19 7.5',
  turn: 'M18.5 12a6.5 6.5 0 1 1-2.2-4.9M18.8 4v4.2h-4.2',
  out: 'M4.5 8.5h15v3h-15zM6 11.5V19h12v-7.5M10 14.5h4',
  back: 'M9 5.5 4.5 10 9 14.5M5 10h8.5a5 5 0 0 1 0 10H11',
  before: 'M14.5 5.5 8 12l6.5 6.5',
  next: 'M9.5 5.5 16 12l-6.5 6.5',
  again: 'M15 5.5l4.5 4.5-4.5 4.5M19 10h-8.5a5 5 0 0 0 0 10H13',
} as const;
export const Icon = ({ of, size = 18 }: { of: keyof typeof ICONS; size?: number }): React.JSX.Element => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d={ICONS[of]} />
  </svg>
);

/**
 * The button at the room's corner that begins the arranging, and ends it: the same one, so that the person who pressed
 * it finds the way out where they came in. `waits`: something waits for the person meanwhile, whose bubbles are put away.
 */
export function ArrangeButton({ on, can, waits, onPress }: { on: boolean; can: boolean; waits: boolean; onPress(): void }): React.JSX.Element {
  const wait = on && waits;
  return (
    <button
      type="button"
      className="office-menu arrange-button"
      data-on={on ? '' : undefined}
      disabled={!can}
      title={on ? tr`佈置好了，回到平常的辦公室` : tr`搬家具、換擺法`}
      aria-label={!on ? tr`佈置` : wait ? tr`完成佈置，有事在等你決定` : tr`完成佈置`}
      onClick={onPress}
    >
      <Icon of={on ? 'done' : 'chair'} size={17} />
      <span>{on ? tr`完成` : tr`佈置`}</span>
      {wait && (
        <b className="arrange-waits" aria-hidden="true">
          !
        </b>
      )}
    </button>
  );
}

/** The row under the room while it is arranged: nearer and farther as ever, a step back or forth, and what came of the last one, or what can be done. */
export type ArrangeBarProps = {
  zoom: { nearer: boolean; farther: boolean };
  whole: boolean;
  onNearer(): void;
  onFarther(): void;
  onFit(): void;
  back: boolean;
  again: boolean;
  onBack(): void;
  onAgain(): void;
  picked: boolean;
  said: string;
};
export function ArrangeBar(props: ArrangeBarProps): React.JSX.Element {
  return (
    <div className="room-tools arrange-bar">
      <ZoomButtons zoom={props.zoom} whole={props.whole} all={tr`看整個房間`} onNearer={props.onNearer} onFarther={props.onFarther} onFit={props.onFit} />
      <span className="room-tools-rule" aria-hidden="true" />
      <button type="button" className="btn btn-frame arrange-step" disabled={!props.back} title={tr`復原（Ctrl+Z）`} onClick={props.onBack}>
        <Icon of="back" />
        {tr`復原`}
      </button>
      <button type="button" className="btn btn-frame arrange-step" disabled={!props.again} title={tr`重做（Ctrl+Y）`} onClick={props.onAgain}>
        <Icon of="again" />
        {tr`重做`}
      </button>
      <p className="arrange-said">
        {/* Only what came of something is read out: what can be done is there all the while. */}
        <span role="status">{props.said}</span>
        {/* What the keys do to the one picked stays there, under what was said: whoever picked it by the keyboard needs it then. */}
        {(props.said === '' || props.picked) && <small data-under={props.said === '' ? undefined : ''}>{props.picked ? tr`方向鍵搬一格，R 轉向，Delete 收起來` : tr`按住家具就能搬，右邊可以拿新的`}</small>}
      </p>
    </div>
  );
}

/**
 * The two buttons at the room's lower right that go from piece to piece: they pick as a press on a piece does, so that the
 * keyboard comes to those that are in the room already. Not while one is in the hand.
 */
export function PieceSteps({ onStep }: { onStep(by: 1 | -1): void }): React.JSX.Element {
  const step = (by: 1 | -1) => (): void => {
    if (!roomArrange.seen().held) onStep(by);
  };
  return (
    <div className="piece-steps" role="group" aria-label={tr`家具`}>
      <button type="button" title={tr`上一件`} onClick={step(-1)}>
        <Icon of="before" size={15} />
        {tr`上一件`}
      </button>
      <button type="button" title={tr`下一件`} onClick={step(1)}>
        {tr`下一件`}
        <Icon of="next" size={15} />
      </button>
    </div>
  );
}

/** Room for the two small buttons over the piece, in window points, below the room's own corner; else they go under it. */
const OVER = 92;
/** The two small buttons beside the piece that is picked. Not while it is in the hand. */
export function PieceButtons({ name, turns, onTurn, onOut }: { name: string; turns: boolean; onTurn(): void; onOut(): void }): React.JSX.Element | null {
  const { at, held } = useSyncExternalStore(roomArrange.watch, roomArrange.seen);
  if (at === null || held) return null;
  const over = at.top > OVER;
  return (
    <div className="piece-buttons" role="group" aria-label={name} data-over={over} style={{ '--at-x': `${Math.round(at.x)}px`, '--at-y': `${Math.round(over ? at.top : at.bottom)}px` } as React.CSSProperties}>
      {turns && (
        <button type="button" onClick={onTurn}>
          <Icon of="turn" size={15} />
          {tr`轉向`}
        </button>
      )}
      <button type="button" onClick={onOut}>
        <Icon of="out" size={15} />
        {tr`收起來`}
      </button>
    </div>
  );
}
