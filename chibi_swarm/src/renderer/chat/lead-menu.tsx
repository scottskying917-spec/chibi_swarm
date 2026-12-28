import { useRef, useState } from 'react';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import type { Board } from '../../contracts/board.ts';
import type { Allowance, VendorState } from '../../contracts/vendor-state.ts';
import { ledBy } from '../../domain/board-edit.ts';
import { leadOf, usable, usedUp } from '../../domain/board.ts';
import { modelWords } from '../../domain/model-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { menuKeys, Popover } from '../frame/popover.tsx';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { tr } from '../../words/tr.ts';

export type LeadMenuProps = {
  /** Who leads here now. */
  vendor: Vendor;
  /** The one at work in the open conversation: it is not taken from them in the middle. */
  atWork: Vendor | null;
  /** Whose program is open in this conversation's terminal: it is ended as soon as another one goes on here. */
  inTerminal: Vendor | null;
  board: Board;
  vendors: readonly VendorState[];
  allowances: readonly Allowance[];
  /** The board with this one as its lead. False when it was not saved. */
  onLead(board: Board): Promise<boolean>;
  onBoard(): void;
};

/** Why this one cannot lead just now; null: nothing speaks against it. */
export function cannotLead(vendor: Vendor, { board, vendors, allowances }: Pick<LeadMenuProps, 'board' | 'vendors' | 'allowances'>): string | null {
  const state = vendors.find((one) => one.vendor === vendor);
  if (state === undefined || state.checkedAt === null) return tr`確認中`;
  if (!usable(state)) return tr`還沒串接`;
  if (state.updating === true) return tr`更新中`;
  if (usedUp(allowances.find((one) => one.vendor === vendor))) return tr`額度用完`;
  return ledBy(board, vendor, vendors) === null ? tr`沒有能用的模型` : null;
}

/** What there is to know before one of them is pressed, or why none can be. */
export function noteOf({ failed, atWork, inTerminal }: { failed: boolean; atWork: Vendor | null; inTerminal: Vendor | null }): string {
  if (failed) return tr`這次沒有換成，再試一次。`;
  if (atWork !== null) return tr`${NAMES[atWork]} 還在工作。等它做完，或先按停止，再換主控。`;
  const changes = tr`從下一句話開始換。分工板的主控會一起換，原本那位變成第一個備用。`;
  return inTerminal === null ? changes : tr`${changes}這個對話的終端機裡還開著 ${NAMES[inTerminal]}：換了以後，你一說話或再打開終端機，它就會關掉。`;
}

/** Over the chat, who leads: a press opens the four, and another one of them leads from the next message on, on the board as well. */
export function LeadMenu({ vendor, atWork, inTerminal, board, vendors, allowances, onLead, onBoard }: LeadMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const choose = (next: Vendor): void => {
    const led = next === vendor ? board : ledBy(board, next, vendors);
    if (led === board) return setOpen(false);
    if (led === null) return;
    setFailed(false);
    void onLead(led)
      .catch(() => false)
      .then((done) => (done ? setOpen(false) : setFailed(true)));
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`head-lead head-lead-button vendor-${vendor}`}
        title={tr`換主控`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setFailed(false);
          setOpen(!open);
        }}
      >
        <HeadPicture vendor={vendor} size="card" />
        {tr`主控：${NAMES[vendor]}`}
        <svg className="head-lead-arrow" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <Popover at={button} edge="left" label={tr`換主控`} className="lead-menu" onClose={() => setOpen(false)} onKeyDown={menuKeys}>
          {VENDORS.map((one) => {
            const cannot = cannotLead(one, { board, vendors, allowances });
            const leads = one === vendor;
            const pick = (leads ? board : (ledBy(board, one, vendors) ?? board)).seats.find(({ id }) => id === leadOf(board).id)!.picks.find((each) => each.vendor === one);
            return (
              <button key={one} type="button" className={`popover-item lead-one vendor-${one}`} role="menuitemradio" aria-checked={leads} disabled={!leads && (cannot !== null || atWork !== null)} {...(leads && { 'data-first': '' })} onClick={() => choose(one)}>
                <HeadPicture vendor={one} size="card" />
                <span className="lead-one-words">
                  {NAMES[one]}
                  <small>{cannot ?? (pick === undefined ? '' : modelWords(pick, vendors))}</small>
                </span>
                {leads && <span className="popover-check">✓</span>}
              </button>
            );
          })}
          <p className="popover-note" role={failed ? 'alert' : undefined}>
            {noteOf({ failed, atWork, inTerminal })}
          </p>
          <hr className="popover-rule" />
          <button
            type="button"
            className="popover-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onBoard();
            }}
          >
            {tr`打開分工板`}
          </button>
        </Popover>
      )}
    </>
  );
}
