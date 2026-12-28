import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import type { Board, Pick, Seat } from '../../contracts/board.ts';
import { firstPick, pickOfVendor } from '../../domain/board-edit.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { SeatStep, type SeatActs } from '../setup/setup-acts.tsx';
import { stepOf, STEPS } from '../setup/setup-words.ts';
import '../setup/setup.css';
import { cannotWords, ELSEWHERE_WORDS, looksElsewhere, vendorAside, type Known } from './board-words.ts';
import { ModelParts } from './model-parts.tsx';
import { tr } from '../../words/tr.ts';

/** Choosing who stands at one place of a seat's row: which of the four, which of its models, and how hard it thinks. */
export type PickEditorProps = {
  board: Board;
  seat: Seat;
  /** 0: the one that fills the seat; the others take over in order. */
  index: number;
  known: Known;
  acts: SeatActs;
  onPick(pick: Pick): void;
};

export function PickEditor({ board, seat, index, known, acts, onPick }: PickEditorProps): React.JSX.Element {
  const { vendors } = known;
  const pick = seat.picks[index]!;
  const first = firstPick(seat, index, vendors);
  const step = stepOf(pick.vendor, vendors, known.setups);
  const vendorChoice = (vendor: Vendor) => {
    const cannot = cannotWords(seat, vendor);
    const aside = cannot === null ? vendorAside(vendor, known) : { short: cannot, whole: cannot };
    const next = vendor === pick.vendor ? pick : pickOfVendor(board, seat, index, vendor, vendors);
    const best = first?.vendor === vendor;
    const elsewhere = looksElsewhere(seat, vendor);
    const said = [NAMES[vendor], best ? tr`推薦` : null, aside.whole, elsewhere ? ELSEWHERE_WORDS : null].filter((part) => part !== null).join(tr`，`);
    return (
      <button key={vendor} type="button" className={`pick-vendor vendor-${vendor}`} role="radio" aria-checked={vendor === pick.vendor} aria-label={said} title={said} disabled={next === null} onClick={() => next !== null && vendor !== pick.vendor && onPick(next)}>
        <HeadPicture vendor={vendor} size="toolbar" />
        <span className="pick-vendor-words">
          <span className="pick-vendor-name">
            {NAMES[vendor]}
            {best && <span className="pick-best">{tr`推薦`}</span>}
          </span>
          <small>{aside.short}</small>
          {elsewhere && <small>{ELSEWHERE_WORDS}</small>}
        </span>
      </button>
    );
  };
  return (
    <div className="pick">
      <div className="pick-vendors" role="radiogroup" aria-label={tr`由誰來做`}>
        {VENDORS.map(vendorChoice)}
      </div>
      {step !== 'ready' && step !== 'unsure' && step !== 'cut-off' && step !== 'checking' && step !== 'updating' && step !== 'not-updated' && (
        <div className="setup-seat" role="group" aria-label={`${NAMES[pick.vendor]}${STEPS[step].chip}`}>
          <SeatStep key={pick.vendor} vendor={pick.vendor} step={step} row={known.setups.find((one) => one.vendor === pick.vendor)} acts={acts} />
        </div>
      )}
      <ModelParts board={board} seat={seat} index={index} known={known} onPick={onPick} />
    </div>
  );
}
