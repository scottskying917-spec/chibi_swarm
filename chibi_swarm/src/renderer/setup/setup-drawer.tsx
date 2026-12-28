import { useEffect, useRef } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { SetupRow } from '../../contracts/app-api.ts';
import type { VendorState } from '../../contracts/vendor-state.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { useLink } from '../chat/link-card.tsx';
import { LeaveKey } from '../chat/terminal-side.tsx';
import { DrawerActs, type SetupActs } from './setup-acts.tsx';
import type { SetupScreens, SetupSide } from './setup-screens.ts';
import { needOf, overScreen, stepOf } from './setup-words.ts';
import { tr } from '../../words/tr.ts';

export type SetupDrawerProps = {
  /** Whose screen is shown, of `rows`. */
  readonly row: SetupRow;
  readonly rows: readonly SetupRow[];
  readonly vendors: readonly VendorState[];
  readonly screens: SetupScreens;
  readonly sides: ReadonlyMap<string, SetupSide>;
  readonly now: number;
  readonly acts: SetupActs;
  /** False: the page could not be opened. */
  openLink(url: string): Promise<boolean>;
  onTurn(vendor: Vendor): void;
  onFold(): void;
};

/** What the programs that get the four ready say themselves, one at a time, over the lower half of the page, with what the person is to make of it. */
export function SetupDrawer({ row, rows, vendors, screens, sides, now, acts, openLink, onTurn, onFold }: SetupDrawerProps): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const fold = useRef<HTMLButtonElement>(null);
  const [link, onLink] = useLink({ link: openLink });
  useEffect(() => screens.attach(row.terminal, box.current!, onLink, () => fold.current?.focus()), [screens, row.terminal, onLink]);
  // One that is over is only read: whoever opened it goes on from the buttons over it.
  useEffect(() => {
    if (row.stands !== 'going') fold.current?.focus();
    // Only as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const step = stepOf(row.vendor, vendors, rows, sides);
  const side = sides.get(row.terminal);
  const need = (one: SetupRow) => needOf(stepOf(one.vendor, vendors, rows, sides), one, sides.get(one.terminal), now);
  return (
    <section className="setup-drawer" aria-label={tr`細節：${NAMES[row.vendor]}`}>
      <header className="setup-drawer-head">
        <div className="setup-tabs" role="tablist" aria-label={tr`看誰的細節`}>
          {rows.map((one) => (
            <button key={one.vendor} type="button" role="tab" className={`setup-tab vendor-${one.vendor}`} aria-selected={one.vendor === row.vendor} onClick={() => onTurn(one.vendor)}>
              <i aria-hidden="true" />
              {NAMES[one.vendor]}
              {one.vendor !== row.vendor && need(one) === 'asks' && <b>{tr`等你回答`}</b>}
            </button>
          ))}
        </div>
        <button ref={fold} type="button" className="btn btn-plain btn-small" onClick={onFold}>
          {tr`收起細節`}
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M3.5 6l4.5 4.5L12.5 6" />
          </svg>
        </button>
      </header>
      <div className="setup-say" data-need={need(row) ?? undefined}>
        <span role="status">{overScreen(step, row, side, now)}</span>
        {row.stands === 'going' && <LeaveKey to={tr`收起細節`} />}
        <DrawerActs key={row.terminal} row={row} step={step} side={side} acts={acts} words={() => screens.words(row.terminal)} />
      </div>
      <div ref={box} className="terminal-box" onClick={() => screens.focus(row.terminal)} />
      {link}
    </section>
  );
}
