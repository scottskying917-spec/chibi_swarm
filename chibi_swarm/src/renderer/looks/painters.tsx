import { useEffect, useState } from 'react';
import { HANDS, painterIn, type Hand } from '../../contracts/drawing.ts';
import type { Allowance, VendorState } from '../../contracts/vendor-state.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { lengthWords } from '../../domain/took-words.ts';
import { tr } from '../../words/tr.ts';
import { canGetReady, cannotDraw, HAND_NAMES, isAskable, onlyPage } from './can-do.ts';
import type { PageTrip } from './page-trip.ts';
import { PageWays } from './page-way.tsx';
import { lastBy, type Task } from './took.ts';

/** Who draws for the person: the same choice wherever something is to be drawn. */

export type PainterParts = { readonly vendors: readonly VendorState[]; readonly allowances: readonly Allowance[]; /** The way to Gemini's page on the web. */ readonly trip: PageTrip; /** To the page on which the four are got ready. */ onSetup(): void };

/** What is to be known before a picture is had from the page on the web: why it is that one, where none of the others can, and who presses there. */
export const BeforePage = ({ onSetup, ...parts }: PainterParts): React.JSX.Element => (
  <>
    {onlyPage(parts) && (
      <div className="look-row">
        <p className="look-note">{tr`App 裡的 Gemini 和 GPT 現在都不能畫，先用備用的 Gemini 網頁版。`}</p>
        {canGetReady(parts) && (
          <button type="button" className="btn btn-plain btn-small" onClick={onSetup}>
            {tr`串接 AI`}
          </button>
        )}
      </div>
    )}
    <PageWays {...parts} />
  </>
);

/** What is said under the name of one who can be asked: why not just now, or how long they took the last time. */
export const UnderName = ({ says, last }: { says: string | null; last: number | null }): React.JSX.Element | null => (says === null && last === null ? null : <small>{says ?? tr`上次花了 ${lengthWords(last!)}`}</small>);

/** `disabled`: something is being drawn, and by whom is settled. */
export function PainterChoice({ hand, task, disabled, onChoose, ...parts }: PainterParts & { hand: Hand | null; task: Task; disabled: boolean; onChoose(hand: Hand): void }): React.JSX.Element {
  return (
    <>
      <div className="look-draw-who" role="radiogroup" aria-label={tr`請誰畫`}>
        {HANDS.filter(isAskable).map((one) => {
          const says = cannotDraw(one, parts.vendors, parts.allowances);
          return (
            <button key={one} type="button" role="radio" aria-checked={one === hand} className={`look-draw-one vendor-${painterIn(one)}`} disabled={disabled || says !== null} onClick={() => onChoose(one)}>
              <HeadPicture vendor={painterIn(one)} size="card" />
              <span>
                {HAND_NAMES[one]}
                <UnderName says={says ?? (one === 'gemini-web' ? tr`備用，另一份額度` : null)} last={lastBy(task, one)} />
              </span>
            </button>
          );
        })}
      </div>
      {hand === 'gemini-web' && !disabled && <BeforePage {...parts} />}
    </>
  );
}

/** Just after the start: who can is known in a moment. */
export const WhoCan = (): React.JSX.Element => <p className="look-note">{tr`正在確認誰能畫…`}</p>;

/** How long it has been going on, told anew each second. */
export function Since({ since }: { since: number }): React.JSX.Element {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="look-draw-since">{lengthWords(now - since)}</span>;
}
