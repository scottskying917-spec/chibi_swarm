import { useEffect, useRef } from 'react';
import { BOARDS_MOST, type Proposal } from '../../contracts/board.ts';
import type { Conclusion } from '../../contracts/chat.ts';
import type { Vendor } from '../../contracts/activity.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { changeWords, goneWords, reasonWords, unaskedWords, type Compared } from '../../domain/proposal.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { TalkSign } from '../frame/talk-sign.tsx';
import { LOCKED_WORDS } from './board-words.ts';
import { tr } from '../../words/tr.ts';

/** A board that is only looked at (「提議」). `chat`: the conversation it was worked out in; null: it is a ready one. `differ`: what the four do not agree on; null: it was not talked over. */
export type Shown = { readonly proposal: Proposal; readonly chat: string | null; readonly differ: Conclusion['differ'] | null };

export type ProposalPanelProps = {
  shown: Shown;
  compared: Compared;
  /** Who leads: does what nobody is named for. */
  lead: Vendor;
  /** What the board in use is called: it is not written over. */
  used: string;
  /** The seat that is looked at on the board. */
  seat: string | null;
  full: boolean;
  /** Someone is at work: it is there to be looked at only. */
  locked: boolean;
  saving: boolean;
  onSeat(seat: string | null): void;
  onKeep(): void;
  /** To the conversation it is from, to say what should be different; or, for a ready one, to ask the four for their view. */
  onMore(): void;
  onClose(): void;
};

/** What is different from the person's own board, and why; and what can be done with it. */
export function ProposalPanel({ shown: { proposal, chat, differ }, compared: { changes, gone, unasked }, lead, used, seat, full, locked, saving, onSeat, onKeep, onMore, onClose }: ProposalPanelProps): React.JSX.Element {
  const card = useRef<HTMLElement>(null);
  useEffect(() => card.current!.focus({ preventScroll: true }), []);
  // The one looked at on the board has its card in sight.
  useEffect(() => {
    if (seat !== null) card.current!.querySelector(`[data-change="${seat}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [seat]);
  return (
    <aside ref={card} className="drawer proposal-panel" aria-label={tr`提議的分工板：${proposal.name}`} tabIndex={-1}>
      <header className="drawer-head drawer-head-talk">
        <div>
          <h2>
            <TalkSign />
            {chat === null ? tr`現成範本：${proposal.name}` : differ === null ? tr`主控排的：${proposal.name}` : tr`大家的建議：${proposal.name}`}
          </h2>
          <p>{chat === null ? tr`不花額度，先看看合不合用` : differ === null ? tr`這一張沒有請大家討論` : tr`主控整理成這一張`}</p>
        </div>
        <button type="button" className="drawer-icon" aria-label={tr`不看提議了`} title={tr`回到我的分工板`} onClick={onClose}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </header>
      <div className="drawer-body">
        <p className="drawer-label">{tr`和你現在的板子哪裡不同`}</p>
        {changes.length === 0 && gone.length === 0 && <p className="drawer-quiet">{tr`做的事都一樣，沒有不同的地方。`}</p>}
        {unasked.length > 0 && (
          <div className="change change-unasked">
            <b>{unaskedWords(unasked)}</b>
            <span>{tr`你現在的板子開始前會先問你。這張由主控自己做，沒有要交給誰，就不會問。`}</span>
          </div>
        )}
        {changes.map((change) => {
          const who = change.seat.picks[0]?.vendor ?? lead;
          return (
            <button key={change.seat.id} type="button" className={`change vendor-${who}`} data-change={change.seat.id} aria-pressed={change.seat.id === seat} onClick={() => onSeat(change.seat.id === seat ? null : change.seat.id)}>
              <b>
                <HeadPicture vendor={who} size="card" />
                {changeWords(change)}
              </b>
              <span>{reasonWords(change)}</span>
            </button>
          );
        })}
        {gone.length > 0 && (
          <div className="change">
            <b>{goneWords(gone)}</b>
            <span>{tr`這種工作用不到。原本的範本還在，要用再切回去。`}</span>
          </div>
        )}
        {differ !== null && differ.length > 0 && (
          <>
            <p className="drawer-label">{tr`意見不同`}</p>
            {differ.map(({ about, ways }) => (
              <div key={about} className="change-differ">
                <b>{about}</b>
                {ways.map((way) => (
                  <span key={way.name}>{`${way.name}${way.who.length === 0 ? '' : tr`：${way.who.map((vendor) => NAMES[vendor]).join(tr`、`)}`}${way.advised ? tr`（這張照這個排）` : ''}`}</span>
                ))}
              </div>
            ))}
          </>
        )}
      </div>
      <footer className="proposal-go">
        <button type="button" className="btn btn-confirm" disabled={full || saving || locked} onClick={onKeep}>
          {tr`存成新範本`}
        </button>
        <p className="drawer-quiet">{locked ? LOCKED_WORDS : full ? tr`範本已經有 ${BOARDS_MOST} 份，先刪掉一份才能存` : tr`你原本的「${used}」不會被蓋掉`}</p>
        <button type="button" className="btn btn-plain" onClick={onMore}>
          {chat === null ? tr`請大家看看怎麼改` : tr`我想補充，再請他們改`}
        </button>
      </footer>
    </aside>
  );
}
