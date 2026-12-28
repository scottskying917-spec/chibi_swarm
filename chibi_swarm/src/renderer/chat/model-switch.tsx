import { useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { NewModel } from '../../contracts/app-api.ts';
import type { Board, Pick as Chosen } from '../../contracts/board.ts';
import type { VendorState } from '../../contracts/vendor-state.ts';
import { leadsAt, withPick } from '../../domain/board-edit.ts';
import { leadOf } from '../../domain/board.ts';
import { effortWords, modelWords } from '../../domain/model-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { ModelParts } from '../board/model-parts.tsx';
import { Popover } from '../frame/popover.tsx';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import './model-switch.css';
import { sentences, tr } from '../../words/tr.ts';

export type ModelSwitchProps = {
  /** Who leads here. */
  vendor: Vendor;
  /** It is at work here just now: what it is at goes on as it began. */
  atWork: boolean;
  board: Board;
  vendors: readonly VendorState[];
  newModels: readonly NewModel[];
  /** The board with this one as its lead. False when it was not saved. */
  onLead(board: Board): Promise<boolean>;
};

/** At the input, which model the one who leads goes by and how hard it thinks: a press opens both, and what is chosen holds from the next message on, on the board as well. */
export function ModelSwitch({ vendor, atWork, board: saved, vendors, newModels, onLead }: ModelSwitchProps): React.JSX.Element | null {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The board as it is being saved: a second choice right after the first is made on top of it, and not of the one from before. */
  const [ahead, setAhead] = useState<Board | null>(null);
  const saves = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  const board = ahead ?? saved;
  const seat = leadOf(board);
  const at = leadsAt(board, vendor);
  const pick = seat.picks[at];
  // The one at work was taken off the row meanwhile: whoever leads next is not here yet.
  if (pick === undefined) {
    if (open) setOpen(false);
    return null;
  }
  const model = modelWords(pick, vendors);
  const effort = pick.effort === null ? null : effortWords(pick.effort);
  const choose = (next: Chosen): void => {
    const led = withPick(board, seat.id, at, next);
    setFailed(false);
    if (led === board) return;
    const mine = ++saves.current;
    setAhead(led);
    void onLead(led)
      .catch(() => false)
      .then((done) => {
        if (mine !== saves.current) return;
        setFailed(!done);
        setAhead(null);
      });
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`btn models-button vendor-${vendor}`}
        aria-label={effort === null ? tr`${NAMES[vendor]} 的模型：${model}` : tr`${NAMES[vendor]} 的模型：${model}，強度：${effort}`}
        title={tr`換主控的模型和強度`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setFailed(false);
          setOpen(!open);
        }}
      >
        <HeadPicture vendor={vendor} size="card" />
        <span className="models-name">{model}</span>
        {effort !== null && <span className="models-effort">{effort}</span>}
        <svg className="modes-mark" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
          <path d="M2 3.5l3 3 3-3" />
        </svg>
      </button>
      {open && (
        <Popover at={button} edge="left" label={tr`主控的模型和強度`} role="dialog" className="models-card" onClose={() => setOpen(false)}>
          <ModelParts board={board} seat={seat} index={at} known={{ vendors, newModels }} onPick={choose} />
          <p className="popover-note" role={failed ? 'alert' : undefined}>
            {failed ? tr`這次沒有換成，再試一次。` : sentences(atWork ? tr`正在做的這次照舊，從下一句話開始換。` : tr`從下一句話開始換。`, tr`分工板的主控會一起改，其他對話也會跟著換。想換別家當主控，按聊天室最上面的「主控」。`)}
          </p>
        </Popover>
      )}
    </>
  );
}
