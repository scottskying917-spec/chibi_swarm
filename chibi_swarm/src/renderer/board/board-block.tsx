import type { SeatsAtWork } from '../../contracts/app-api.ts';
import type { Seat } from '../../contracts/board.ts';
import { isBlock } from '../../domain/board.ts';
import type { Block } from '../../domain/board-tree.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { doingWords, OFF_WORDS, type SeatShown } from './board-words.ts';
import { tr } from '../../words/tr.ts';

/** The small amber star of whatever wants a look. */
export const Star = ({ className = '' }: { className?: string }): React.JSX.Element => (
  <svg className={`board-star ${className}`} viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path d="M6 .8 Q6.9 5.1 11.2 6 Q6.9 6.9 6 11.2 Q5.1 6.9 .8 6 Q5.1 5.1 6 .8Z" />
  </svg>
);

type Look = 'lead' | 'group' | 'helper' | 'seat';
const lookOf = (seat: Seat): Look => (seat.kind === 'controller' ? 'lead' : isBlock(seat) ? 'group' : seat.kind === 'helper' ? 'helper' : 'seat');

export type BoardBlockProps = {
  block: Block;
  shown: SeatShown;
  /** What it is at in the work under way; null when nothing. */
  work: SeatsAtWork[string] | null;
  /** What stands at its corner: how it differs from the person's own board, while another one is looked at. */
  mark?: string | null;
  /** Whether anything hangs under it. */
  parent: boolean;
  /** Its settings are open. */
  open: boolean;
  /** The one of the tree the keyboard comes to. */
  reached: boolean;
  dragged: boolean;
} & Pick<React.HTMLAttributes<HTMLButtonElement>, 'onClick' | 'onFocus' | 'onKeyDown' | 'onPointerDown'>;

/** One seat of the board as a block: whose it is, who fills it, and what is not right with it. */
export function BoardBlock({ block, shown, work, mark = null, parent, open, reached, dragged, ...hears }: BoardBlockProps): React.JSX.Element {
  const { seat, box } = block;
  const look = lookOf(seat);
  const backups = shown.backups === 0 ? null : look === 'lead' ? tr`備用 ${shown.backups} 位` : tr`備 ${shown.backups}`;
  const model = <span className="board-block-model">{shown.model}</span>;
  const doing = work === null ? null : doingWords(work, shown.who);
  const said = [shown.said, doing, mark].filter((one) => one !== null).join(tr`，`);
  const effort = shown.effort !== null && <span className="board-effort">{shown.effort}</span>;
  return (
    <button
      type="button"
      className={`board-block board-${look}${shown.who === null ? '' : ` vendor-${shown.who}`}`}
      role="treeitem"
      aria-level={block.depth + 1}
      aria-posinset={block.at}
      aria-setsize={block.of}
      aria-expanded={parent ? true : undefined}
      aria-selected={open}
      aria-label={said}
      title={said}
      tabIndex={reached ? 0 : -1}
      data-seat={seat.id}
      data-off={seat.on ? undefined : ''}
      data-doing={work?.doing}
      data-out={shown.out ? '' : undefined}
      data-dragged={dragged ? '' : undefined}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      {...hears}
    >
      {work?.doing === 'working' && <span className={`board-run vendor-${work.by}`} aria-hidden="true" />}
      {look === 'lead' && <span className="board-lead-band">{tr`主控（總指揮）`}</span>}
      {shown.who !== null && <HeadPicture vendor={shown.who} size="toolbar" />}
      <span className="board-block-text">
        {look === 'lead' ? model : <span className="board-block-name">{seat.name}</span>}
        {look === 'group' ? (
          <span className="board-block-does">{shown.model}</span>
        ) : (
          <span className="board-block-who">
            {look !== 'lead' && model}
            {effort}
            {look === 'lead' && backups !== null && <span className="board-block-does">{backups}</span>}
          </span>
        )}
      </span>
      {doing !== null ? (
        <span className="board-pill board-doing">{doing}</span>
      ) : look !== 'group' && !seat.on ? (
        <span className="board-pill">{OFF_WORDS}</span>
      ) : (
        look !== 'lead' && backups !== null && <span className="board-pill">{backups}</span>
      )}
      {shown.asks && (
        <svg className="board-hand" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <path d="M5 8.4V4.1a1 1 0 0 1 2 0V7.4M7 7V2.9a1 1 0 0 1 2 0V7M9 7.2V3.7a1 1 0 0 1 2 0V8M11 7.6V5.6a1 1 0 0 1 2 0v4a4.4 4.4 0 0 1-4.4 4.4c-1.9 0-2.9-.8-3.8-2.4L3.2 9a1 1 0 0 1 1.8-.8" />
        </svg>
      )}
      {shown.star && <Star />}
      {mark !== null && <span className="board-mark">{mark}</span>}
      {shown.note !== null && <span className="board-note">{shown.note}</span>}
    </button>
  );
}
