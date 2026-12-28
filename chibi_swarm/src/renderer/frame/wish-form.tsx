import { useId } from 'react';
import { PURPOSES } from '../../contracts/board.ts';
import { MATTER_NAMES, MATTERS, MORE_MOST, OTHER_MOST, type Wish } from '../../domain/proposal.ts';
import { PURPOSE_NAMES } from '../../domain/ready-boards.ts';
import './wish-form.css';
import { tr } from '../../words/tr.ts';

/** What a board is wanted for (「請大家幫我排」): asked in the same way beside the board and in the card that calls a meeting. */

type Choice<T extends string> = readonly (readonly [T, string])[];
function Chips<T extends string>({ label, choices, value, busy, onValue }: { label: string; choices: Choice<T>; value: T; busy: boolean; onValue(value: T): void }): React.JSX.Element {
  return (
    <div className="wish-chips" role="radiogroup" aria-label={label}>
      {choices.map(([id, name]) => (
        <button key={id} type="button" className="wish-chip" role="radio" aria-checked={id === value} disabled={busy} onClick={() => id !== value && onValue(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

const WORK: Choice<Wish['purpose']> = [...PURPOSES.map((purpose) => [purpose, PURPOSE_NAMES[purpose]] as const), ['other', tr`其他…`]];
const MOST: Choice<Wish['matter']> = MATTERS.map((matter) => [matter, MATTER_NAMES[matter]] as const);

export function WishForm({ wish, busy, onWish }: { wish: Wish; /** It is being asked just now: nothing can be changed. */ busy: boolean; onWish(wish: Wish): void }): React.JSX.Element {
  const more = useId();
  return (
    <div className="wish">
      <p className="wish-label">{tr`這張板子主要用來做`}</p>
      <Chips label={tr`這張板子主要用來做`} choices={WORK} value={wish.purpose} busy={busy} onValue={(purpose) => onWish({ ...wish, purpose })} />
      {wish.purpose === 'other' && (
        <input className="wish-field" aria-label={tr`用來做什麼`} placeholder={tr`例如：剪 Podcast、整理相簿`} value={wish.other} maxLength={OTHER_MOST} readOnly={busy} onChange={(event) => onWish({ ...wish, other: event.target.value })} />
      )}
      <p className="wish-label">{tr`最在意`}</p>
      <Chips label={tr`最在意`} choices={MOST} value={wish.matter} busy={busy} onValue={(matter) => onWish({ ...wish, matter })} />
      <label className="wish-label" htmlFor={more}>
        {tr`還想補充`}<small>{tr`可以不寫`}</small>
      </label>
      <textarea id={more} className="wish-field" rows={2} value={wish.more} maxLength={MORE_MOST} readOnly={busy} placeholder={tr`例如：我自己會畫草稿，想請他們上色`} onChange={(event) => onWish({ ...wish, more: event.target.value })} />
    </div>
  );
}
