import { useRef, useState } from 'react';
import { VENDORS } from '../../contracts/activity.ts';
import { menuKeys, Popover } from './popover.tsx';
import { passWheel } from './quota-list.tsx';
import './office-menu.css';
import { tr } from '../../words/tr.ts';

/**
 * The menu at the room's top right corner: four little tiles and the word for it, which open the ways to the office's back, and the styles this
 * project's room can have. Until the board has been set up once the button says so and wears a small star, so that a
 * new person finds it.
 */
export type OfficeMenuProps = {
  known: boolean;
  onBoard(): void;
  onSetup(): void;
  onHelp(): void;
  onLooks(): void;
  /** The styles there are, with the name each goes by, and the one the room has; null while the room is no project's. */
  room: { readonly styles: readonly { readonly id: string; readonly name: string }[]; readonly style: string; onStyle(style: string): void } | null;
  /** Which version of the app this is; null until that is known. */
  version: string | null;
};

const Star = (): React.JSX.Element => (
  <svg className="office-menu-star" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
    <path d="M6 .8 Q6.9 5.1 11.2 6 Q6.9 6.9 6 11.2 Q5.1 6.9 .8 6 Q5.1 5.1 6 .8Z" />
  </svg>
);

/** What is in it. */
export function OfficeMenuList({ onBoard, onSetup, onHelp, onLooks, room, version }: Omit<OfficeMenuProps, 'known'>): React.JSX.Element {
  return (
    <>
      <button type="button" className="popover-item popover-two" role="menuitem" data-first="" onClick={onBoard}>
        {tr`分工板`}
        <small>{tr`誰負責做什麼、用哪個模型`}</small>
      </button>
      <button type="button" className="popover-item popover-two" role="menuitem" onClick={onSetup}>
        {tr`串接 AI`}
        <small>{tr`安裝、登入四家的程式`}</small>
      </button>
      <button type="button" className="popover-item popover-two" role="menuitem" onClick={onLooks}>
        {tr`換造型`}
        <small>{tr`自己捏一個，或請 AI 幫你搭`}</small>
      </button>
      <button type="button" className="popover-item popover-two" role="menuitem" onClick={onHelp}>
        {tr`說明`}
        <small>{tr`新手教學、常見問題、版本`}</small>
      </button>
      {room !== null && (
        <>
          <hr className="popover-rule" />
          <p className="popover-title">{tr`房間風格`}</p>
          {room.styles.map(({ id, name }) => (
            <button key={id} type="button" className="popover-item" role="menuitemradio" aria-checked={id === room.style} onClick={() => room.onStyle(id)}>
              <span className="tab-swatch" data-room={id} aria-hidden="true" />
              {name}
              <span className="popover-check" aria-hidden="true">
                {id === room.style ? '✓' : ''}
              </span>
            </button>
          ))}
        </>
      )}
      <p className="popover-version">Chibi Swarm {version ?? ''}</p>
    </>
  );
}

export function OfficeMenu({ known, onBoard, onSetup, onHelp, onLooks, room, version }: OfficeMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const goes = (to: () => void) => () => {
    setOpen(false);
    to();
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className="office-menu"
        aria-label={tr`選單`}
        title={tr`選單`}
        aria-haspopup="menu"
        aria-expanded={open}
        data-known={known}
        onClick={() => setOpen(!open)}
        onWheel={(event) => passWheel(event.nativeEvent, event.currentTarget.closest('.room-corner')!)}
      >
        <svg className="office-menu-sign" viewBox="0 0 16 16" width="17" height="17" aria-hidden="true">
          {VENDORS.map((vendor, i) => (
            <rect key={vendor} className={`vendor-${vendor}`} x={i % 2 === 0 ? 0.9 : 8.9} y={i < 2 ? 0.9 : 8.9} width="6.2" height="6.2" rx="2" />
          ))}
        </svg>
        <span>{known ? tr`選單` : tr`分工`}</span>
        {!known && <Star />}
      </button>
      {open && (
        <Popover at={button} edge="right" label={tr`選單`} onClose={() => setOpen(false)} onKeyDown={menuKeys}>
          <OfficeMenuList onBoard={goes(onBoard)} onSetup={goes(onSetup)} onHelp={goes(onHelp)} onLooks={goes(onLooks)} room={room && { ...room, onStyle: (style) => goes(() => room.onStyle(style))() }} version={version} />
        </Popover>
      )}
    </>
  );
}
