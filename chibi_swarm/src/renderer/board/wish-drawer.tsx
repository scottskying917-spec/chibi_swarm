import { useEffect, useId, useRef } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { Board, Purpose } from '../../contracts/board.ts';
import { readiness } from '../../domain/board.ts';
import { noteWords, type Why } from '../../domain/chat-view.ts';
import { calledOn, COME_LEAST, comingOf, hostOf, tooFew, tooFewWords } from '../../domain/meeting.ts';
import { wishedFor, type Wish } from '../../domain/proposal.ts';
import { NOT_READY } from '../chat/chat-panel.tsx';
import { boardQuestion, costWords, MeetingWho, TURNS_WORDS, TWO_WORDS, type Question } from '../frame/meeting.tsx';
import { lastHost } from '../frame/meeting-turn.ts';
import { TalkSign } from '../frame/talk-sign.tsx';
import { WishForm } from '../frame/wish-form.tsx';
import { vendorAside, type Known } from './board-words.ts';
import { tr } from '../../words/tr.ts';

/** 「請大家幫我排」 beside the board: what it is for, and either a ready one is shown at once, or the four are asked. */

/** What was put into the drawer so far. */
export type Wished = { readonly wish: Wish; readonly leftOut: ReadonlySet<Vendor> };
export type WishDrawerProps = {
  /** The board as it is saved: a meeting goes by that one. */
  board: Board;
  known: Known;
  /** Where the office is just now: a meeting is held in a project. */
  place: 'project' | 'none' | 'tryout';
  /** A meeting of that project is under way. */
  meets: boolean;
  wished: Wished;
  /** The meeting is being begun; why the last try did not begin. */
  busy: boolean;
  refused: Why | null;
  onWished(wished: Wished): void;
  onReady(purpose: Purpose): void;
  onMeet(question: Question): void;
  onClose(): void;
};

/** Why the four cannot be asked now; null when they can. */
function whyNot({ board, known, place, meets }: Pick<WishDrawerProps, 'board' | 'known' | 'place' | 'meets'>): string | null {
  if (place !== 'project') return place === 'none' ? tr`先回辦公室選一個專案，才能請大家討論` : tr`試玩的時候不能請大家討論`;
  if (meets) return tr`他們正在開會，等這一場結束再請大家討論`;
  const { why } = readiness(board, known.vendors, known.allowances);
  if (why === 'not-saved') return tr`先把分工板儲存一次，才能請大家討論`;
  if (tooFew(calledOn(board, known).guests)) return tooFewWords(known.vendors);
  return why === null ? null : NOT_READY[why].whole;
}

export function WishDrawer({ board, known, place, meets, wished, busy, refused, onWished, onReady, onMeet, onClose }: WishDrawerProps): React.JSX.Element {
  const card = useRef<HTMLElement>(null);
  const who = useId();
  useEffect(() => card.current!.focus({ preventScroll: true }), []);
  const { wish, leftOut } = wished;
  const { lead, guests } = calledOn(board, known);
  const coming = comingOf(guests, leftOut);
  const host = hostOf(coming, lastHost());
  const enough = coming.length >= COME_LEAST;
  const not = whyNot({ board, known, place, meets });
  return (
    <aside ref={card} className="drawer" aria-label={tr`請大家幫我排`} tabIndex={-1}>
      <header className="drawer-head drawer-head-talk">
        <div>
          <h2>
            <TalkSign />
            {tr`請大家幫我排`}
          </h2>
          <p>{tr`先說你要做什麼，再決定要不要請他們討論`}</p>
        </div>
        <button type="button" className="drawer-icon" aria-label={tr`關上`} title={tr`關上`} onClick={onClose}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </header>
      <div className="drawer-body">
        <WishForm wish={wish} busy={busy} onWish={(next) => onWished({ ...wished, wish: next })} />
        <p className="drawer-label" id={who}>
          {tr`參加討論`}<small>{TURNS_WORDS}</small>
        </p>
        <MeetingWho host={host} guests={guests} leftOut={leftOut} busy={busy} aside={({ vendor }) => [vendorAside(vendor, known).short]} labelled={who} onLeftOut={(next) => onWished({ ...wished, leftOut: next })} />
        {refused !== null && (
          <p className="meeting-refused" role="alert">
            {noteWords(refused, host ?? lead)}
          </p>
        )}
      </div>
      <footer className="proposal-go">
        <button type="button" className="btn btn-confirm" disabled={not !== null || busy || !enough || wishedFor(wish) === ''} aria-busy={busy} onClick={() => onMeet(boardQuestion(wish, coming, { host: host!, lead }))}>
          {busy ? tr`準備中…` : tr`請大家討論（用你的額度）`}
        </button>
        <p className="drawer-quiet">{not ?? (enough ? costWords(coming.length, false) : TWO_WORDS)}</p>
        <button type="button" className="btn btn-plain" disabled={wish.purpose === 'other'} title={wish.purpose === 'other' ? tr`沒有這種用途的現成範本` : undefined} onClick={() => wish.purpose !== 'other' && onReady(wish.purpose)}>
          {tr`先用現成的範本（不花額度）`}
        </button>
      </footer>
    </aside>
  );
}
