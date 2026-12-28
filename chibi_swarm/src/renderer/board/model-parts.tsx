import { useState } from 'react';
import type { Board, Pick as Chosen, Seat } from '../../contracts/board.ts';
import { effortsOf, firstPick, isGone, offered, pickOf } from '../../domain/board-edit.ts';
import { isOlder } from '../../domain/model-order.ts';
import { effortWords, modelWords } from '../../domain/model-words.ts';
import { Roving } from '../frame/roving.tsx';
import { GONE_WORDS, type Known } from './board-words.ts';
import './picks.css';
import { tr } from '../../words/tr.ts';

/** Which of its models the one at this place of a seat's row stands there with, and how hard it thinks. */
export type ModelPartsProps = {
  board: Board;
  seat: Seat;
  /** 0: the one that fills the seat; the others take over in order. */
  index: number;
  known: Pick<Known, 'vendors' | 'newModels'>;
  onPick(pick: Chosen): void;
};

export const RECOMMENDED = tr`（推薦）`;

/** The models of the one chosen, the newest at the top: those that came since the person looked last before all others, and the older ones folded away under them. */
function Models({ board, seat, index, known, onPick }: ModelPartsProps) {
  const { vendors, newModels } = known;
  const pick = seat.picks[index]!;
  const first = firstPick(seat, index, vendors);
  const all = offered(seat, index, pick.vendor, vendors);
  const its = vendors.find((one) => one.vendor === pick.vendor)?.models ?? [];
  const isNew = (model: string | null) => newModels.some((one) => one.vendor === pick.vendor && one.id === model);
  const isOld = (model: string | null) => model !== null && isOlder(model, its);
  const older = all.filter(isOld);
  const [shown, setShown] = useState(isOld(pick.model));
  const row = (model: string | null) => {
    const best = first !== null && first.vendor === pick.vendor && first.model === model;
    return (
      <button key={model ?? ''} type="button" className="pick-model" role="radio" aria-checked={model === pick.model} onClick={() => model !== pick.model && onPick(pickOf(board, seat, index, pick.vendor, model, vendors))}>
        <span>
          {model === null ? tr`照它自己的預設` : modelWords({ ...pick, model }, vendors)}
          {best && <span className="pick-aside">{RECOMMENDED}</span>}
          {isNew(model) && <span className="pick-new">{tr`新`}</span>}
        </span>
        {isGone({ ...pick, model }, vendors) && <small className="pick-gone">{GONE_WORDS}</small>}
      </button>
    );
  };
  return (
    <Roving className="pick-models" role="radiogroup" aria-label={tr`模型`}>
      {[...all.filter(isNew), ...all.filter((model) => !isNew(model) && !isOld(model))].map(row)}
      {older.length > 0 && (
        <button type="button" className="pick-older" aria-expanded={shown} onClick={() => setShown(!shown)}>
          {tr`較舊的模型（${older.length}）${shown ? '▴' : '▾'}`}
        </button>
      )}
      {shown && older.map(row)}
    </Roving>
  );
}

export function ModelParts({ board, seat, index, known, onPick }: ModelPartsProps): React.JSX.Element {
  const pick = seat.picks[index]!;
  const efforts = effortsOf(pick, known.vendors);
  return (
    <>
      <p className="drawer-label">{tr`模型`}</p>
      <Models key={pick.vendor} board={board} seat={seat} index={index} known={known} onPick={onPick} />
      {efforts.length > 0 && (
        <>
          <p className="drawer-label">
            {tr`強度`}<small>{tr`越高想得越久，也用掉越多額度`}</small>
          </p>
          <Roving className="pick-efforts" role="radiogroup" aria-label={tr`強度`}>
            {efforts.map((effort) => (
              <button key={effort} type="button" className="pick-effort" role="radio" aria-checked={effort === pick.effort} onClick={() => onPick({ ...pick, effort })}>
                {effortWords(effort)}
              </button>
            ))}
          </Roving>
        </>
      )}
    </>
  );
}
