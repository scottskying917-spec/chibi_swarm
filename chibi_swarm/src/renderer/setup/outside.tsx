import { useEffect, useRef, useState } from 'react';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import type { HookRow } from '../../contracts/app-api.ts';
import type { VendorState } from '../../contracts/vendor-state.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { useDismiss } from '../chat/dismiss.ts';
import { tabRound } from '../frame/popover.tsx';
import { PosePicture } from '../looks/dressed.tsx';
import { connectWords, FAILED, outsideShown } from './outside-words.ts';
import { useClock } from './use-clock.ts';
import './outside.css';
import { tr } from '../../words/tr.ts';

/** Has a vendor's program tell the app what it does, or no longer. False: that could not be done. */
export type OnHook = (vendor: Vendor, on: boolean) => Promise<boolean>;

const firstButton = (cell: Element | null): void => cell?.querySelector('button')?.focus({ preventScroll: true });

type CellProps = { readonly row: HookRow; /** Null: that is not known yet. */ readonly isThere: boolean | null; readonly now: number; onConnect(): void; readonly onHook: OnHook };
function Cell({ row, isThere, now, onConnect, onHook }: CellProps): React.JSX.Element {
  const { vendor } = row;
  const { chip, words, does, undo } = outsideShown(row, now);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ readonly at: string; readonly on: boolean } | null>(null);
  const cell = useRef<HTMLLIElement>(null);
  const pressed = useRef(false);
  // The button that was pressed can be gone by then: the keyboard goes on from the one in its place.
  useEffect(() => {
    if (busy || !pressed.current) return;
    pressed.current = false;
    if (document.activeElement === document.body) firstButton(cell.current);
  }, [busy]);
  const set = async (on: boolean): Promise<void> => {
    pressed.current = true;
    setBusy(true);
    const done = await onHook(vendor, on);
    setBusy(false);
    setFailed(done ? null : { at: row.state, on });
  };
  // One that is not on the computer has nothing to be told by, but can still have something of the app's in its settings.
  if (isThere !== true && !undo)
    return (
      <li className={`outside-cell vendor-${vendor}`} data-state="missing">
        <p>{isThere === null ? tr`檢查中…` : tr`${NAMES[vendor]} 還沒安裝`}</p>
      </li>
    );
  const wrong = failed?.at === row.state ? FAILED[failed.on ? 'on' : 'off'] : null;
  return (
    <li ref={cell} className={`outside-cell vendor-${vendor}`} data-state={row.state}>
      <div>
        <strong>{NAMES[vendor]}</strong>
        <span className="outside-chip">{chip}</span>
      </div>
      <p role={wrong === null ? undefined : 'alert'}>{wrong ?? words}</p>
      <div className="outside-acts">
        {does !== null && (
          <button type="button" className="btn btn-confirm btn-small" aria-label={tr`${does} ${NAMES[vendor]}‖按鈕`} disabled={busy} onClick={() => (does === tr`接上` ? onConnect() : void set(true))}>
            {busy ? tr`處理中…` : does}
          </button>
        )}
        {undo && (
          <button type="button" className="btn btn-plain btn-small" aria-label={tr`拿掉 ${NAMES[vendor]}`} disabled={busy} onClick={() => void set(false)}>
            {tr`拿掉‖接上的`}
          </button>
        )}
      </div>
    </li>
  );
}

/** Before anything is written in a file of the person's: which file, what goes into it, and what the app is told by it. */
function ConnectCard({ row, onHook, onClose }: { row: HookRow; onHook: OnHook; onClose(): void }): React.JSX.Element {
  const { vendor } = row;
  const { title, file, facts, then } = connectWords(row);
  const card = useRef<HTMLDivElement>(null);
  const not = useRef<HTMLButtonElement>(null);
  const [stands, setStands] = useState<'asks' | 'busy' | 'failed'>('asks');
  useDismiss(card, null, onClose);
  useEffect(() => {
    const before = document.activeElement;
    not.current?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
      else firstButton(document.querySelector(`.outside-cell.vendor-${vendor}`));
    };
  }, [vendor]);
  return (
    <div className="outside-over">
      <div ref={card} className={`outside-card vendor-${vendor}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={tabRound}>
        <PosePicture vendor={vendor} pose="wish" />
        <div>
          <h2>{title}</h2>
          <code>{file}</code>
          <ul>
            {facts.map((words) => (
              <li key={words}>{words}</li>
            ))}
          </ul>
          <p className="outside-then">{then}</p>
          {stands === 'failed' && <p role="alert">{FAILED.on}</p>}
          <div className="outside-card-acts">
            <button ref={not} type="button" className="btn btn-plain" onClick={onClose}>
              {tr`先不要`}
            </button>
            <button
              type="button"
              className="btn btn-confirm"
              aria-disabled={stands === 'busy' || undefined}
              onClick={async () => {
                if (stands === 'busy') return;
                setStands('busy');
                if (await onHook(vendor, true)) onClose();
                else setStands('failed');
              }}
            >
              {stands === 'busy' ? tr`接上中…` : tr`接上`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Under the four: which of them the office also sees at work in the person's own windows, a cell under each one's card.
 * It is the person who has them told of, one at a time; what is asked first lies over the whole page (`over`).
 */
export function useOutside({ hooks, vendors, onHook }: { hooks: readonly HookRow[]; vendors: readonly VendorState[]; onHook: OnHook }): { readonly panel: React.JSX.Element | null; readonly over: React.JSX.Element | null } {
  const [asked, setAsked] = useState<Vendor | null>(null);
  const now = useClock(hooks.some((row) => row.state === 'on' && row.heardAt !== null), 30_000);
  // It stays until the person is done with it, whatever becomes of the file meanwhile.
  const row = hooks.find((one) => one.vendor === asked);
  if (hooks.length === 0) return { panel: null, over: null };
  return {
    panel: (
      <section className="outside" aria-label={tr`在別的視窗用他們`}>
        <p>
          <strong>{tr`在別的視窗用他們時`}</strong>
          <span>{tr`接上以後，你在終端機或編輯器裡叫他們做事，這裡的角色也會跟著動。`}</span>
        </p>
        <ul>
          {VENDORS.flatMap((vendor) => {
            const one = hooks.find((each) => each.vendor === vendor);
            const state = vendors.find((each) => each.vendor === vendor);
            return one === undefined ? [] : [<Cell key={vendor} row={one} isThere={state === undefined || state.checkedAt === null ? null : state.installed} now={now} onConnect={() => setAsked(vendor)} onHook={onHook} />];
          })}
        </ul>
      </section>
    ),
    over: row === undefined ? null : <ConnectCard key={row.vendor} row={row} onHook={onHook} onClose={() => setAsked(null)} />,
  };
}
