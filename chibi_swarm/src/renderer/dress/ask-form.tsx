import { useState } from 'react';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import { DRESS_WISH_MOST, type NoneDressed } from '../../contracts/dressing.ts';
import { NOT_TAKEN } from '../../domain/look-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { lengthWords } from '../../domain/took-words.ts';
import { tr } from '../../words/tr.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { cannotDo, isAskable } from '../looks/can-do.ts';
import { onWhite } from '../looks/drawing.ts';
import type { HalfMade } from '../looks/half-made.ts';
import { Since, UnderName, type PainterParts } from '../looks/painters.tsx';
import { took, type Task } from '../looks/took.ts';
import { TakePicture } from '../looks/trial.tsx';
import { useAsking, type Asking } from './asking.ts';
import { Sign } from './bits.tsx';
import '../looks/looks.css';
import './ask-form.css';

/** What the form says, of a character or of a room. */
export type AskSays = {
  /** The field: what it asks for, and what can be written there. */
  readonly wish: string;
  readonly hint: string;
  /** Wishes to begin with: a press writes one down, and it can be changed. */
  readonly wishes: readonly string[];
  readonly picture: string;
  readonly take: string;
  /** What the picture is that was given. */
  readonly given: string;
  readonly who: string;
  /** The same as a name for the four to choose from. */
  readonly whoName: string;
  /** What it is like to have it done, under the button. */
  readonly note: string;
  /** None of the four can. */
  readonly nobody: string;
  asks(name: string): string;
  /** `last`: how long it took them the last time, in words; null: they have not done it here yet. */
  goesOn(name: string, last: string | null): string;
  failed(not: NoneDressed, vendor: Vendor): string;
};
export type AskFormProps = {
  readonly id: string;
  readonly asking: Asking<{ readonly name: string }>;
  readonly says: AskSays;
  /** What is asked for, by which it is known how long it took. */
  readonly task: Task;
  readonly half: HalfMade;
  /** Why none can be asked for just now, in a sentence. */
  readonly inTheWay: string | null;
} & Pick<PainterParts, 'vendors' | 'allowances' | 'onSetup'>;

const ASKED = VENDORS.filter(isAskable);

/** Has one of them put something together: by a line of what it is to be like, a picture, or both. */
export function AskForm({ id, asking, says, task, half, inTheWay, vendors, allowances, onSetup }: AskFormProps): React.JSX.Element {
  const { vendor: chosen, wish, picture, doing, not } = useAsking(asking);
  const [why, setWhy] = useState<string | null>(null);
  const can = ASKED.filter((vendor) => cannotDo(vendor, vendors, allowances) === null);
  const hand = doing?.vendor ?? (chosen !== null && can.includes(chosen) ? chosen : (can[0] ?? null));
  const last = doing === null ? null : took.last(task, doing.vendor);
  const nothing = wish.trim() === '' && picture === null;
  return (
    <>
      <div className="dress-ask-words">
        <label htmlFor={id}>{says.wish}</label>
        <textarea id={id} rows={3} maxLength={DRESS_WISH_MOST} disabled={doing !== null} placeholder={says.hint} value={wish} onChange={(event) => asking.wish(event.target.value)} />
        <div className="dress-ask-some" role="group" aria-label={tr`可以這樣寫`}>
          <span className="dress-ask-try">{tr`點一個試試：`}</span>
          {says.wishes.map((one) => (
            <button key={one} type="button" className="dress-chip" disabled={doing !== null} onClick={() => asking.wish(one)}>
              {one}
            </button>
          ))}
        </div>
      </div>
      <div className="dress-ask-picture">
        <p className="dress-ask-name">{says.picture}</p>
        {picture === null ? (
          <TakePicture
            label={says.take}
            half={half}
            says={tr`也可以拖進來，或按 Ctrl＋V 貼上。`}
            onDots={(dots) => {
              setWhy(null);
              void onWhite(dots)
                .catch(() => null)
                .then((given) => (given === null ? setWhy(NOT_TAKEN.unreadable) : asking.take(given)));
            }}
          />
        ) : (
          <div className="dress-ask-given">
            <img src={picture.src} alt={says.given} />
            <button type="button" className="btn btn-plain btn-small" disabled={doing !== null} onClick={() => asking.take(null)}>
              {tr`拿掉這張`}
            </button>
          </div>
        )}
        {why !== null && (
          <p className="look-why" role="alert">
            {why}
          </p>
        )}
      </div>
      <div>
        <p className="dress-ask-name">{says.who}</p>
        <div className="look-draw-who" role="radiogroup" aria-label={says.whoName}>
          {ASKED.map((one) => {
            const cannot = cannotDo(one, vendors, allowances);
            return (
              <button key={one} type="button" role="radio" aria-checked={one === hand} className={`look-draw-one vendor-${one}`} disabled={doing !== null || cannot !== null} onClick={() => asking.choose(one)}>
                <HeadPicture vendor={one} size="card" />
                <span>
                  {NAMES[one]}
                  <UnderName says={cannot} last={took.last(task, one)} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {not !== null && not.why !== 'stopped' && (
        <p className="look-why" role="alert">
          {says.failed(not, not.vendor)}
        </p>
      )}
      {doing !== null ? (
        <div className="look-row dress-ask-busy">
          <i aria-hidden="true" />
          <span className="look-draw-doing" role="status">
            {says.goesOn(NAMES[doing.vendor], last === null ? null : lengthWords(last))}
          </span>
          <Since since={doing.since} />
          <button type="button" className="btn btn-plain btn-small" onClick={asking.stop}>
            {tr`停下來`}
          </button>
        </div>
      ) : hand === null ? (
        <div className="look-row">
          <p className="look-note">{says.nobody}</p>
          <button type="button" className="btn btn-plain btn-small" onClick={onSetup}>
            {tr`串接 AI`}
          </button>
        </div>
      ) : (
        <div className="dress-ask-does">
          <div className="look-row">
            <button type="button" className="btn btn-confirm" disabled={nothing || inTheWay !== null} onClick={() => void asking.begin(hand)}>
              <Sign name="star" />
              {says.asks(NAMES[hand])}
            </button>
            {(inTheWay !== null || nothing) && <span className="look-draw-doing">{inTheWay ?? tr`先寫一句話，或放一張圖`}</span>}
          </div>
          <p className="look-note">{says.note}</p>
        </div>
      )}
    </>
  );
}
