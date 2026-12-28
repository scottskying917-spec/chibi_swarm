import { useRef, useState } from 'react';
import type { KeptDrawing } from '../../contracts/drawing.ts';
import { drawnPicture } from '../../domain/looks.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { Popover } from '../frame/popover.tsx';
import { tr } from '../../words/tr.ts';

const dayOf = (at: string): string => {
  const day = new Date(at);
  return `${day.getMonth() + 1}/${day.getDate()} ${String(day.getHours()).padStart(2, '0')}:${String(day.getMinutes()).padStart(2, '0')}`;
};
const inMb = (all: readonly KeptDrawing[]): string => `${Math.max(0.1, Math.round(all.reduce((sum, { drawn, given }) => sum + drawn.bytes + given.bytes, 0) / 100_000) / 10)} MB`;

function One({ drawing, name, isHere, disabled, onOpen, onRemove }: { drawing: KeptDrawing; /** What it is told by, where it is only read out. */ name: string; isHere: boolean; disabled: boolean; onOpen(): void; onRemove(): void }): React.JSX.Element {
  const [asks, setAsks] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <li>
      <button type="button" className="look-card" aria-pressed={isHere} aria-label={tr`拿出來：${name}`} disabled={disabled} onClick={onOpen}>
        <img className="look-drawn-picture" src={drawnPicture(drawing.drawn)} alt="" loading="lazy" decoding="async" />
        <span>
          {NAMES[drawing.vendor]}
          <small>{dayOf(drawing.at)}</small>
        </span>
      </button>
      <button ref={button} type="button" className="look-remove" aria-label={tr`刪除：${name}`} title={tr`刪除這張`} aria-haspopup="dialog" aria-expanded={asks} onClick={() => setAsks(!asks)}>
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
          <path d="M3 4.5h10M6.4 4.5V3h3.2v1.5M4.4 4.5l.6 8.5h6l.6-8.5M6.9 7v3.8M9.1 7v3.8" />
        </svg>
      </button>
      {asks && (
        <Popover at={button} edge="right" label={tr`刪除：${name}`} role="dialog" onClose={() => setAsks(false)}>
          <div className="tab-sure" role="group">
            <p className="tab-sure-words">{tr`要刪除這張嗎？`}</p>
            <p className="popover-note">{tr`連同你當時放的圖一起刪掉，找不回來。用它做好的造型不受影響。`}</p>
            <div className="tab-sure-row">
              <button
                type="button"
                className="btn btn-reject btn-small"
                onClick={() => {
                  setAsks(false);
                  onRemove();
                }}
              >
                {tr`刪除`}
              </button>
              <button type="button" className="btn btn-plain btn-small" data-first="" onClick={() => setAsks(false)}>
                {tr`取消`}
              </button>
            </div>
          </div>
        </Popover>
      )}
    </li>
  );
}

/** What was drawn before (「畫過的」): each can be taken up again, or deleted. `here`: the one that lies above just now. */
export function DrawnList({ drawings, here, disabled, onOpen, onRemove }: { drawings: readonly KeptDrawing[]; here: string | null; /** One is being drawn: nothing can be laid over it. */ disabled: boolean; onOpen(drawing: KeptDrawing): void; onRemove(drawing: KeptDrawing): void }): React.JSX.Element {
  return (
    <section className="look-drawn" aria-label={tr`畫過的`}>
      <h4>
        {tr`畫過的 `}<small>{tr`${drawings.length} 張，共 ${inMb(drawings)}`}</small>
      </h4>
      <p className="look-note">{tr`畫好的會自動存在這裡，關掉程式也在。按一下就能拿出來，做成造型或再畫一次。`}</p>
      <ul className="looks-list">
        {drawings.map((one, i) => (
          <One key={one.id} drawing={one} name={tr`第 ${drawings.length - i} 張，${NAMES[one.vendor]} ${dayOf(one.at)}`} isHere={one.id === here} disabled={disabled} onOpen={() => onOpen(one)} onRemove={() => onRemove(one)} />
        ))}
      </ul>
    </section>
  );
}
