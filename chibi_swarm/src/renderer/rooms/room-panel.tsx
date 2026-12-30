import { lazy, Suspense, useRef, useState } from 'react';
import { plainLine } from '../../contracts/plain-text.ts';
import { TEMPLATE_NAME_MOST, TEMPLATES_MOST, type SavedRoom } from '../../contracts/rooms.ts';
import { offeredIn } from '../../domain/room-edit.ts';
import type { StyledRoom } from '../../domain/own-room.ts';
import { ROOMS } from '../../domain/room.ts';
import { sendsBy } from '../chat/talk-input.tsx';
import { menuKeys, Popover } from '../frame/popover.tsx';
import { PieceCard, useDrawn } from './piece-card.tsx';
import { roomArrange } from './room-arrange.ts';
import type { OwnPiecesProps } from './own-pieces.tsx';
import type { RoomAskPageProps } from './room-ask-page.tsx';
import { ShellPage, type ShellPageProps } from './shell-page.tsx';
import { freeName } from './template-name.ts';
import './rooms.css';
import { sentences, tr } from '../../words/tr.ts';

/**
 * What lies over the chat while a room is arranged: the furniture this style has, to be put in with a press or carried
 * over; the colours and the size of the room (「牆地」); the arrangements saved under a name (「模板」), to be used in any
 * project's room; and one of the four who arranges it (「AI 幫我排」).
 */
export type RoomPanelProps = {
  /** The room as it is now. */
  room: StyledRoom;
  onColour: ShellPageProps['onColour'];
  onSize: ShellPageProps['onSize'];
  templates: readonly SavedRoom[];
  onAdd(kind: string): void;
  onUse(template: SavedRoom): void;
  onOriginal(): void;
  /** Saves the room as it is now, as a new one (null) or in the place of one there is. False: it was not saved. */
  onSave(name: string, id: string | null): Promise<boolean>;
  onRename(id: string, name: string): Promise<boolean>;
  onRemove(id: string): Promise<boolean>;
  tab: RoomTab;
  onTab(tab: RoomTab): void;
  /** What 「AI 幫我排」 needs besides. */
  ask: Omit<RoomAskPageProps, 'room' | 'templates' | 'onMake'>;
  /** What 「自己畫的」 does. */
  own: Omit<OwnPiecesProps, 'onSetup'>;
};
/** With the form and all that opens a picture: loaded when it is first opened. */
const OwnPieces = lazy(() => import('./own-pieces.tsx').then((its) => ({ default: its.OwnPieces })));
const RoomAskPage = lazy(() => import('./room-ask-page.tsx').then((its) => ({ default: its.RoomAskPage })));

const styleName = (style: string): string => ROOMS[style]?.name ?? style;

function Furniture({ room: { style, room }, onAdd, own, ask }: Pick<RoomPanelProps, 'room' | 'onAdd' | 'own' | 'ask'>): React.JSX.Element {
  return (
    <>
      <Suspense>
        <OwnPieces {...own} room={{ style, room }} onAdd={onAdd} onSetup={ask.onSetup} />
      </Suspense>
      {offeredIn(room).map(({ group, kinds }) => (
        <section key={group} className="piece-group">
          <h3>{group}</h3>
          <ul>
            {kinds.map(({ id, name }) => (
              <PieceCard key={id} style={style} room={room} id={id} name={name} onAdd={() => onAdd(id)} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** A name being written: for a new one, or for one there is. Enter and the button keep it, Escape leaves it. */
export function NameForm({ label, first, does, most = TEMPLATE_NAME_MOST, onName, onClose }: { label: string; first: string; does: string; most?: number; onName(name: string): void; onClose(): void }): React.JSX.Element {
  const [text, setText] = useState(first);
  // A mark that came along unseen with what was pasted goes: a name with one in it is not taken.
  const name = plainLine(text).replace(/\s+/g, ' ').trim();
  return (
    <form
      className="template-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (name !== '') onName(name);
      }}
    >
      <input
        type="text"
        className="template-field"
        aria-label={label}
        maxLength={most}
        autoFocus
        value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // An Enter that ends the choosing of a word is not one that saves.
          if (event.key === 'Enter' && !sendsBy({ key: event.key, shiftKey: event.shiftKey, keyCode: event.keyCode, isComposing: event.nativeEvent.isComposing })) event.preventDefault();
          if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
          event.stopPropagation();
          onClose();
        }}
      />
      <button type="submit" className="btn btn-confirm btn-small" disabled={name === ''}>
        {does}
      </button>
      <button type="button" className="btn btn-plain btn-small" onClick={onClose}>
        {tr`取消`}
      </button>
    </form>
  );
}

type Shows = null | 'menu' | 'over' | 'remove' | 'name';
function TemplateCard({ one, here, onUse, onSave, onRename, onRemove }: { one: SavedRoom; /** The style of the room now. */ here: string } & Pick<RoomPanelProps, 'onUse' | 'onSave' | 'onRename' | 'onRemove'>): React.JSX.Element {
  const [shows, setShows] = useState<Shows>(null);
  const [failed, setFailed] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const does = (work: Promise<boolean>): void => {
    setShows(null);
    setFailed(false);
    void work.then((ok) => setFailed(!ok));
  };
  return (
    <li className="template-card">
      <img className="template-picture" src={one.picture} alt="" draggable={false} />
      {shows === 'name' ? (
        <NameForm label={tr`模板的名字`} first={one.name} does={tr`改好了`} onName={(name) => does(name === one.name ? Promise.resolve(true) : onRename(one.id, name))} onClose={() => setShows(null)} />
      ) : (
        <>
          <p className="template-name">{one.name}</p>
          <p className="template-style">
            <span className="tab-swatch" data-room={one.style} aria-hidden="true" />
            {styleName(one.style)}
            {one.style !== here && tr`，套用會換風格`}
          </p>
          <div className="template-row">
            <button type="button" className="btn btn-plain btn-small" aria-label={tr`套用「${one.name}」`} onClick={() => onUse(one)}>
              {tr`套用`}
            </button>
            <button ref={more} type="button" className="chat-row-more template-more" aria-label={tr`「${one.name}」的選單`} aria-haspopup="menu" aria-expanded={shows === 'menu'} onClick={() => setShows(shows === null ? 'menu' : null)}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <circle cx="3" cy="8" r="1.5" />
                <circle cx="8" cy="8" r="1.5" />
                <circle cx="13" cy="8" r="1.5" />
              </svg>
            </button>
          </div>
        </>
      )}
      {failed && (
        <p className="template-why" role="alert">
          {tr`這次沒有存起來，再試一次。`}
        </p>
      )}
      {(shows === 'menu' || shows === 'over' || shows === 'remove') && (
        <Popover key={shows} at={more} edge="right" label={tr`「${one.name}」的選單`} role={shows === 'menu' ? 'menu' : 'dialog'} onClose={() => setShows(null)} {...(shows === 'menu' && { onKeyDown: menuKeys })}>
          {shows === 'menu' ? (
            <>
              <button type="button" className="popover-item" role="menuitem" data-first="" onClick={() => setShows('name')}>
                {tr`改名字`}
              </button>
              <button type="button" className="popover-item" role="menuitem" onClick={() => setShows('over')}>
                {tr`改成現在的樣子`}
              </button>
              <hr className="popover-rule" />
              <button type="button" className="popover-item chat-row-remove" role="menuitem" onClick={() => setShows('remove')}>
                {tr`刪除`}
              </button>
            </>
          ) : (
            <div className="tab-sure" role="group">
              <p className="tab-sure-words">{shows === 'over' ? tr`把「${one.name}」改成現在這個房間的樣子？` : tr`要刪除「${one.name}」嗎？`}</p>
              <p className="popover-note">{sentences(shows === 'over' ? tr`原來存的樣子就沒有了。` : tr`刪掉就找不回來了。`, tr`用過它的房間不會變。`)}</p>
              <div className="tab-sure-row">
                <button type="button" className={shows === 'over' ? 'btn btn-confirm btn-small' : 'btn btn-reject btn-small'} onClick={() => does(shows === 'over' ? onSave(one.name, one.id) : onRemove(one.id))}>
                  {shows === 'over' ? tr`改掉` : tr`刪除`}
                </button>
                <button type="button" className="btn btn-plain btn-small" data-first="" onClick={() => setShows(null)}>
                  {tr`取消`}
                </button>
              </div>
            </div>
          )}
        </Popover>
      )}
    </li>
  );
}

/** The first name of a new one: the style's, with a number where that is taken. */
export const firstName = (style: string, templates: readonly Pick<SavedRoom, 'name'>[]): string => freeName(tr`我的${styleName(style)}`, templates);

function Templates({ room, templates, onUse, onOriginal, onSave, onRename, onRemove }: Pick<RoomPanelProps, 'room' | 'templates' | 'onUse' | 'onOriginal' | 'onSave' | 'onRename' | 'onRemove'>): React.JSX.Element {
  const [state, setState] = useState<'rest' | 'naming' | 'saving' | 'saved' | 'failed'>('rest');
  const usual = ROOMS[room.style]!;
  const original = useDrawn(`${room.style}:original`, () => roomArrange.photo(usual));
  const full = templates.length >= TEMPLATES_MOST;
  return (
    <>
      <div className="template-new">
        {state === 'naming' ? (
          <NameForm
            label={tr`新模板的名字`}
            first={firstName(room.style, templates)}
            does={tr`存起來`}
            onName={(name) => {
              setState('saving');
              void onSave(name, null).then((ok) => setState(ok ? 'saved' : 'failed'));
            }}
            onClose={() => setState('rest')}
          />
        ) : (
          <button type="button" className="btn btn-confirm" disabled={full || state === 'saving'} onClick={() => setState('naming')}>
            {tr`把現在的存成模板`}
          </button>
        )}
        <p className="template-note" role="status">
          {full ? tr`已經有 ${TEMPLATES_MOST} 個了，要先刪掉幾個。` : state === 'saved' ? tr`存好了，每個專案的房間都能用。` : state === 'failed' ? tr`這次沒有存起來，再試一次。` : ''}
        </p>
      </div>
      <ul className="template-list">
        <li className="template-card">
          {original === null ? <span className="template-picture" /> : <img className="template-picture" src={original} alt="" draggable={false} />}
          <p className="template-name">{tr`原本的樣子`}</p>
          <p className="template-style">
            <span className="tab-swatch" data-room={room.style} aria-hidden="true" />
            {styleName(room.style)}
          </p>
          <div className="template-row">
            <button type="button" className="btn btn-plain btn-small" aria-label={tr`換回原本的樣子`} disabled={room.room === usual} onClick={onOriginal}>
              {room.room === usual ? tr`現在就是` : tr`套用`}
            </button>
          </div>
        </li>
        {templates.map((one) => (
          <TemplateCard key={one.id} one={one} here={room.style} onUse={onUse} onSave={onSave} onRename={onRename} onRemove={onRemove} />
        ))}
      </ul>
    </>
  );
}

const TABS = [
  { id: 'pieces', name: tr`家具` },
  { id: 'shell', name: tr`牆地` },
  { id: 'templates', name: tr`模板` },
  { id: 'ask', name: tr`AI 幫我排` },
] as const;
export type RoomTab = (typeof TABS)[number]['id'];

export function RoomPanel(props: RoomPanelProps): React.JSX.Element {
  const { tab, onTab } = props;
  const list = useRef<HTMLDivElement>(null);
  return (
    <section className="room-panel" aria-label={tr`佈置`}>
      <div
        ref={list}
        className="room-panel-tabs"
        role="tablist"
        aria-label={tr`佈置`}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const other = TABS[(TABS.findIndex(({ id }) => id === tab) + (event.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length]!.id;
          onTab(other);
          list.current!.querySelector<HTMLElement>(`[data-tab="${other}"]`)?.focus();
        }}
      >
        {TABS.map(({ id, name }) => (
          <button key={id} type="button" role="tab" id={`room-tab-${id}`} data-tab={id} aria-selected={tab === id} aria-controls="room-panel-page" tabIndex={tab === id ? 0 : -1} onClick={() => onTab(id)}>
            {name}
          </button>
        ))}
      </div>
      <div key={tab} className="room-panel-page" role="tabpanel" id="room-panel-page" aria-labelledby={`room-tab-${tab}`}>
        {tab === 'pieces' ? (
          <Furniture {...props} />
        ) : tab === 'shell' ? (
          <ShellPage room={props.room} onColour={props.onColour} onSize={props.onSize} />
        ) : tab === 'templates' ? (
          <Templates {...props} />
        ) : (
          <Suspense>
            <RoomAskPage
              {...props.ask}
              room={props.room}
              templates={props.templates}
              onMake={(some) => {
                props.own.making.want(some);
                onTab('pieces');
              }}
            />
          </Suspense>
        )}
      </div>
    </section>
  );
}
