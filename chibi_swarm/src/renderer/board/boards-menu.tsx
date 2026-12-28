import { useEffect, useRef, useState } from 'react';
import { BOARDS_MOST, DEFAULT_BOARD, type BoardSet, type NamedBoard } from '../../contracts/board.ts';
import { freeName, isFull, usedIn } from '../../domain/board-set.ts';
import { Popover } from '../frame/popover.tsx';
import { LOCKED_WORDS } from './board-words.ts';
import { tr } from '../../words/tr.ts';

/**
 * The person's boards (「範本」), at a button of the head line that says which one is in use. A press on a name puts that
 * one in use; a copy can be given another name or taken away right in its line; and what is on the board now can be
 * kept as one more.
 */
export type BoardsMenuActs = {
  onUse(id: string): void;
  onRename(id: string, name: string): void;
  onRemove(id: string): void;
  onAdd(name: string): void;
};

/** The name a board gets when the person thinks of no other. */
export const NEW_NAME = tr`我的分工`;
export const NAME_MOST = 24;

/** A name to be typed, with the button that takes it. Enter takes it too. */
export function NameField({ first, label, words, onName, onCancel }: { first: string; label: string; words: string; onName(name: string): void; onCancel(): void }): React.JSX.Element {
  const [name, setName] = useState(first);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  return (
    <form
      className="name-field"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() !== '') onName(name);
      }}
    >
      <input ref={field} aria-label={label} value={name} maxLength={NAME_MOST} onChange={(event) => setName(event.target.value)} />
      <button type="submit" className="btn btn-confirm board-tool" disabled={name.trim() === ''}>
        {words}
      </button>
      <button type="button" className="btn btn-plain board-tool" onClick={onCancel}>
        {tr`取消`}
      </button>
    </form>
  );
}

const Pencil = (): React.JSX.Element => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path d="M3 13l.7-3L10.6 3.1a1.2 1.2 0 0 1 1.7 0l.6.6a1.2 1.2 0 0 1 0 1.7L6 12.3z M9.5 4.3l2.2 2.2" />
  </svg>
);
const Bin = (): React.JSX.Element => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path d="M3 4.5h10M6.2 4.5V3h3.6v1.5M4.3 4.5l.6 8.5h6.2l.6-8.5M6.9 7v3.8M9.1 7v3.8" />
  </svg>
);

/** What a line of the list is being used for besides itself: `new` is the last one, which adds. */
type Busy = { readonly id: string; readonly does: 'name' | 'remove' } | 'new';

export function BoardsList({ boards, changed, locked = false, onUse, onRename, onRemove, onAdd }: BoardsMenuActs & { boards: BoardSet; /** The one in use has changes that are not saved. */ changed: boolean; /** Someone is at work: which there are can be seen, and nothing of it changed. */ locked?: boolean }): React.JSX.Element {
  const [busy, setBusy] = useState<Busy | null>(null);
  const list = useRef<HTMLDivElement>(null);
  /** The line the keyboard goes back to once what was done in it is over. */
  const back = useRef<string | null>(null);
  useEffect(() => {
    if (busy !== null || back.current === null) return;
    const line = list.current!.querySelector<HTMLElement>(`[data-board="${back.current}"]`) ?? list.current!.querySelector<HTMLElement>('[data-first]');
    line?.focus();
    back.current = null;
  }, [busy]);
  const over = (id: string): void => {
    back.current = id;
    setBusy(null);
  };
  // Begun before the work was: it is over with that.
  if (locked && busy !== null) setBusy(null);
  const full = isFull(boards);
  const line = ({ id, name }: NamedBoard): React.JSX.Element => {
    const used = id === boards.used;
    if (busy !== null && busy !== 'new' && busy.id === id && busy.does === 'name')
      return (
        <NameField
          first={name}
          label={tr`「${name}」的新名字`}
          words={tr`改名`}
          onCancel={() => over(id)}
          onName={(next) => {
            onRename(id, next);
            over(id);
          }}
        />
      );
    if (busy !== null && busy !== 'new' && busy.id === id)
      return (
        <div className="boards-sure" role="alertdialog" aria-label={tr`刪除「${name}」`}>
          <strong>
            {tr`刪除「${name}」？`}
            {used && <small>{changed ? tr`還沒儲存的修改也會不見，接著會用「預設分工」` : tr`接著會用「預設分工」`}</small>}
          </strong>
          <button
            type="button"
            className="btn btn-reject board-tool"
            onClick={() => {
              onRemove(id);
              over(DEFAULT_BOARD);
            }}
          >
            {tr`刪除`}
          </button>
          {/* Where the bin was: a second press there takes nothing away. */}
          <button type="button" className="btn btn-plain board-tool" autoFocus onClick={() => over(id)}>
            {tr`取消`}
          </button>
        </div>
      );
    return (
      <div className="boards-line" data-used={used ? '' : undefined}>
        <button type="button" className="boards-name" role="radio" aria-checked={used} data-board={id} data-first={used ? '' : undefined} disabled={locked && !used} onClick={() => onUse(id)}>
          <span className="boards-tick" aria-hidden="true">
            {used ? '✓' : ''}
          </span>
          <span className="popover-name">{name}</span>
          {used && <small>{changed ? tr`改過，還沒儲存` : tr`使用中`}</small>}
        </button>
        {id !== DEFAULT_BOARD && !locked && (
          <>
            <button type="button" className="boards-tool" aria-label={tr`改「${name}」的名字`} title={tr`改名字`} onClick={() => setBusy({ id, does: 'name' })}>
              <Pencil />
            </button>
            <button type="button" className="boards-tool" aria-label={tr`刪除「${name}」`} title={tr`刪除`} onClick={() => setBusy({ id, does: 'remove' })}>
              <Bin />
            </button>
          </>
        )}
      </div>
    );
  };
  return (
    <div ref={list} className="boards">
      <p className="popover-title">{tr`選一份分工來用`}</p>
      <div role="radiogroup" aria-label={tr`分工範本`}>
        {boards.boards.map((board) => (
          <div key={board.id}>{line(board)}</div>
        ))}
      </div>
      <hr className="popover-rule" />
      {locked ? (
        <p className="popover-note">{LOCKED_WORDS}</p>
      ) : busy === 'new' ? (
        <NameField first={freeName(boards, NEW_NAME)!} label={tr`新範本的名字`} words={tr`新增`} onCancel={() => over(boards.used)} onName={onAdd} />
      ) : (
        <button type="button" className="popover-item popover-two" disabled={full} onClick={() => setBusy('new')}>
          {tr`＋ 新增範本`}
          <small>{full ? tr`最多 ${BOARDS_MOST} 份，先刪掉一份` : tr`把現在畫面上的分工複製一份，再慢慢改`}</small>
        </button>
      )}
    </div>
  );
}

export function BoardsMenu({ boards, changed, locked, onUse, onAdd, ...acts }: BoardsMenuActs & { boards: BoardSet; changed: boolean; locked: boolean }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  /** Chosen: the list is done with, and the keyboard is back at its button. */
  const done = (then: () => void) => {
    setOpen(false);
    button.current?.focus();
    then();
  };
  return (
    <>
      <button ref={button} type="button" className="btn btn-frame board-tool boards-button" aria-haspopup="dialog" aria-expanded={open} title={tr`範本：${usedIn(boards).name}`} onClick={() => setOpen(!open)}>
        <span className="popover-name">{tr`範本：${usedIn(boards).name}`}</span> ▾
      </button>
      {open && (
        <Popover at={button} edge="right" label={tr`範本`} role="dialog" className="boards-card" onClose={() => setOpen(false)}>
          <BoardsList boards={boards} changed={changed} locked={locked} {...acts} onUse={(id) => done(() => onUse(id))} onAdd={(name) => done(() => onAdd(name))} />
        </Popover>
      )}
    </>
  );
}
