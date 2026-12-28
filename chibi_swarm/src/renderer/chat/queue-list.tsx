import type { QueueNews, QueueRow } from '../../contracts/queue.ts';
import { queueWords, whenWords } from '../../domain/queue-words.ts';
import './queue-list.css';
import { tr } from '../../words/tr.ts';

/** What the person has said for later in this conversation, over the input: the next to go out first. */

const ICONS = {
  now: 'M8 13V3.5M4 7.5l4-4 4 4M3.5 1.8h9',
  up: 'M8 12.5v-8M4.5 8L8 4.5 11.5 8',
  down: 'M8 3.5v8M4.5 8L8 11.5 11.5 8',
  back: 'M3 13l.6-2.8L10.7 3a1.4 1.4 0 0 1 2.1 2.1L5.8 12.4zM9.5 4.4l2.1 2.1',
  gone: 'M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6',
} as const;
const Act = ({ of, label, disabled = false, about, onPress }: { of: keyof typeof ICONS; label: string; disabled?: boolean; /** What it is done to. */ about: string; onPress(button: HTMLElement): void }): React.JSX.Element => (
  // Not `disabled`: the keyboard is still on it when the row has come to its end by it.
  <button type="button" className="queue-act" aria-label={label} title={label} aria-describedby={about} aria-disabled={disabled} onClick={(event) => !disabled && onPress(event.currentTarget)}>
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d={ICONS[of]} />
    </svg>
  </button>
);

export type QueueListProps = {
  queue: QueueNews;
  /** Nobody who may lead has allowance left. */
  refill: boolean;
  /** Something is under way that can be stopped for one of them. */
  stops: boolean;
  now: number;
  /** What waits goes out by itself, or is held. */
  onGo(on: boolean): void;
  onInPlace(id: string): void;
  onMove(id: string, by: -1 | 1): void;
  /** Back into the input. */
  onBack(id: string): void;
  onRemove(id: string): void;
  /** The last of them was taken away with the keyboard on it. */
  onEmpty(): void;
};

export function QueueList({ queue, refill, stops, now, onGo, onInPlace, onMove, onBack, onRemove, onEmpty }: QueueListProps): React.JSX.Element {
  const follows = queue.items.filter(({ when }) => when.is === 'next');
  // Those with a time come after, the soonest first, wherever they stand in the list.
  const timed = queue.items.flatMap((row) => (row.when.is === 'at' ? [{ row, at: Date.parse(row.when.at) }] : [])).toSorted((a, b) => a.at - b.at);
  /** The keyboard goes to the one beside it: the button it is on goes with the row. */
  const remove = (id: string, button: HTMLElement): void => {
    const row = button.closest('li');
    const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('.queue-act:last-child');
    if (next == null) onEmpty();
    else next.focus();
    onRemove(id);
  };
  /** Where the others wait for something else, those that go to the ones at work in a moment say so themselves. */
  const isMixed = follows.some(({ soon }) => !soon);
  const line = (row: QueueRow) => {
    const at = follows.indexOf(row);
    const about = `queued-${row.id}`;
    return (
      <li key={row.id} className="queue-row" data-timed={row.when.is === 'at' ? '' : undefined}>
        <span className="queue-when">{whenWords(row.when, refill, now)}</span>
        <span id={about} className="queue-words" title={row.text}>
          {row.text}
          {row.with.length > 0 && <small>{tr`附上：${row.with.join(tr`、`)}`}</small>}
          {row.soon && isMixed && <small>{tr`馬上交給他們`}</small>}
          {row.lost && <small className="queue-lost">{tr`重開後附件沒有留著，放回輸入框再附一次`}</small>}
          {row.unsure && <small className="queue-lost">{tr`可能已經送出去了，看一下上面再決定`}</small>}
          {row.missed !== null && <small className="queue-lost">{tr`${whenWords({ is: 'at', at: row.missed, every: 'once' }, refill, now)} 那次沒送出去`}</small>}
        </span>
        <span className="queue-acts">
          {stops && at >= 0 && <Act of="now" about={about} label={tr`先停下來，改做這句`} onPress={() => onInPlace(row.id)} />}
          {follows.length > 1 && at >= 0 && (
            <>
              <Act of="up" about={about} label={tr`往前排`} disabled={at === 0} onPress={() => onMove(row.id, -1)} />
              <Act of="down" about={about} label={tr`往後排`} disabled={at === follows.length - 1} onPress={() => onMove(row.id, 1)} />
            </>
          )}
          {/* One with a time would lose it there: that is changed by telling them. */}
          {(at >= 0 || row.lost) && <Act of="back" about={about} label={tr`放回輸入框修改`} onPress={() => onBack(row.id)} />}
          <Act of="gone" about={about} label={tr`不送這句了`} onPress={(button) => remove(row.id, button)} />
        </span>
      </li>
    );
  };
  const isHeld = follows.length > 0 && queue.held !== null;
  return (
    <section className="queue-list" aria-label={tr`排著等送出的話`} data-held={isHeld ? '' : undefined}>
      <div className="queue-head">
        <p role="status">{queueWords(queue, refill)}</p>
        {follows.length > 0 && (
          <button type="button" className={`btn btn-small ${isHeld ? 'btn-confirm' : 'btn-plain'}`} onClick={() => onGo(isHeld)}>
            {isHeld ? tr`接著送‖按鈕` : tr`先暫停`}
          </button>
        )}
      </div>
      <ul>{[...follows, ...timed.map(({ row }) => row)].map(line)}</ul>
    </section>
  );
}
