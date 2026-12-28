import { useEffect, useRef, useState } from 'react';
import type { Attention, ProjectRow, RecentRow } from '../../contracts/app-api.ts';
import { MOVE_WORDS, type MoveEnd } from '../../domain/move-words.ts';
import { FreeChat } from '../chat/free-chat.tsx';
import { menuKeys, Popover } from './popover.tsx';
import './project-tabs.css';
import { tr } from '../../words/tr.ts';

/**
 * The projects as tabs along the top, like the ears of folders in the colours of the room shown. A tab says the
 * project's name and, by a small mark before it, what is going on there. The one shown has a small button by which it is
 * taken off; 「＋」 at the end adds a project.
 */
export type ProjectTabsProps = {
  projects: readonly ProjectRow[];
  /** The key of the one shown; null while there is none. */
  current: string | null;
  attention: Readonly<Record<string, Attention | null>>;
  onPick(key: string): void;
  /** False: it is still there, for the work in it could not be ended. */
  onRemove(key: string): Promise<boolean>;
  /** Has the person say where its folder is now. */
  onMove(key: string): Promise<MoveEnd>;
  /** Shows what the project shown brings along that acts by itself; null: it brings nothing. */
  onBrings: (() => void) | null;
  /** Folders worked in lately that are no projects yet. */
  recent(): Promise<readonly RecentRow[]>;
  onAdd(key: string): void;
  /** Opens the system's own dialog for a folder. */
  onBrowse(): void;
  /** Shows the chat for which no folder has to be chosen; false: it could not be made. */
  onFree(): Promise<boolean>;
};

/** What each mark says, for whoever hears the page and for the hint. */
export const MARK_WORDS: Readonly<Record<Attention, string>> = { need: tr`有事要你決定`, work: tr`正在工作`, done: tr`做完了，來看看` };

const STAR = 'M6 .8 Q6.9 5.1 11.2 6 Q6.9 6.9 6 11.2 Q5.1 6.9 .8 6 Q5.1 5.1 6 .8Z';

/** What is done shows on the whole tab: it lights up again and again, with two small stars that twinkle, until it is looked at. */
export const TabShine = (): React.JSX.Element => (
  <span className="tab-shine" aria-hidden="true">
    <i />
    {[13, 10].map((size) => (
      <svg key={size} viewBox="0 0 12 12" width={size} height={size}>
        <path d={STAR} />
      </svg>
    ))}
  </span>
);

/** The mark before a project's name: a star that breathes, or three dots that hop. */
export function TabMark({ attention }: { attention: Exclude<Attention, 'done'> }): React.JSX.Element {
  if (attention === 'work')
    return (
      <span className="tab-mark tab-mark-work" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    );
  return (
    <svg className="tab-mark tab-mark-need" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d={STAR} />
    </svg>
  );
}

/** What is said under the question whether a project is to go: before it is answered, while the work in it is being ended, and when that did not work. */
export const REMOVE_WORDS = {
  sure: tr`不會刪除電腦裡的資料夾，對話也都還在，之後可以再加回來。只有「回到改之前」用的舊內容會清掉。`,
  going: tr`先讓這裡的工作停下來…`,
  stuck: tr`這裡的工作還沒停下來，所以先不移除。等一下再按一次。`,
} as const;

/** Where the project's folder is now: what goes along is said first, then the system's own dialog asks for it. */
export function MovePart({ label, onMove, onClose, begins = 'asks' }: { label: string; onMove(): Promise<MoveEnd>; onClose(): void; begins?: keyof typeof MOVE_WORDS }): React.JSX.Element {
  const [stands, setStands] = useState(begins);
  if (stands === 'some') {
    return (
      <div className="tab-sure" role="group" aria-label={tr`「${label}」搬好了`}>
        <p className="popover-note" role="status">
          {MOVE_WORDS.some}
        </p>
        <button type="button" className="btn btn-confirm btn-small" autoFocus onClick={onClose}>
          {tr`知道了`}
        </button>
      </div>
    );
  }
  return (
    <div className="tab-sure" role="group" aria-label={tr`「${label}」搬到哪裡了？`}>
      <p className="tab-sure-words">{tr`「${label}」搬到哪裡了？`}</p>
      <p className="popover-note" role="status">
        {MOVE_WORDS[stands]}
      </p>
      <div className="tab-sure-row">
        <button
          type="button"
          className="btn btn-confirm btn-small"
          autoFocus
          aria-disabled={stands === 'going' || undefined}
          onClick={async () => {
            if (stands === 'going') return;
            setStands('going');
            const end = await onMove();
            if (end !== 'moved') setStands(end ?? 'asks');
          }}
        >
          {tr`選資料夾`}
        </button>
        <button type="button" className="btn btn-plain btn-small" onClick={onClose}>
          {tr`取消`}
        </button>
      </div>
    </div>
  );
}

/** What can be done with the project shown. Taking it off the bar is asked about before it is done. */
export function TabMenu({ label, onBrings, onMove, onRemove, onClose, begins = 'no' }: { label: string; onBrings: (() => void) | null; onMove(): Promise<MoveEnd>; onRemove(): Promise<boolean>; onClose(): void; begins?: 'no' | 'moving' | keyof typeof REMOVE_WORDS }): React.JSX.Element {
  const [removing, setRemoving] = useState(begins);
  if (removing === 'moving') return <MovePart label={label} onMove={onMove} onClose={onClose} />;
  if (removing === 'no') {
    return (
      <>
        {onBrings !== null && (
          <button type="button" className="popover-item" role="menuitem" data-first="" onClick={onBrings}>
            {tr`專案自己帶的設定…`}
          </button>
        )}
        <button type="button" className="popover-item" role="menuitem" {...(onBrings === null && { 'data-first': '' })} onClick={() => setRemoving('moving')}>
          {tr`選新位置…`}
        </button>
        <button type="button" className="popover-item" role="menuitem" onClick={() => setRemoving('sure')}>
          {tr`移除專案`}
        </button>
      </>
    );
  }
  return (
    <div className="tab-sure" role="group" aria-label={tr`要移除「${label}」嗎？`}>
      <p className="tab-sure-words">{tr`要移除「${label}」嗎？`}</p>
      <p className="popover-note" role="status">
        {REMOVE_WORDS[removing]}
      </p>
      <div className="tab-sure-row">
        <button
          type="button"
          className="btn btn-reject btn-small"
          aria-disabled={removing === 'going' || undefined}
          onClick={async () => {
            if (removing === 'going') return;
            setRemoving('going');
            if (!(await onRemove())) setRemoving('stuck');
          }}
        >
          {tr`移除`}
        </button>
        {/* What costs nothing has the keyboard. */}
        <button type="button" className="btn btn-plain btn-small" autoFocus onClick={onClose}>
          {tr`取消`}
        </button>
      </div>
    </div>
  );
}

/** The way to any folder, the chat without one, and the folders worked in lately. */
function AddMenu({ recent, onAdd, onBrowse, onFree }: Pick<ProjectTabsProps, 'recent' | 'onAdd' | 'onBrowse' | 'onFree'>) {
  const [rows, setRows] = useState<readonly RecentRow[] | null>(null);
  useEffect(() => {
    let here = true;
    void recent().then((found) => {
      if (here) setRows(found);
    });
    return () => void (here = false);
    // Asked once as the menu opens: it does not change under the person's pointer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <button type="button" className="popover-item popover-strong" role="menuitem" data-first="" onClick={onBrowse}>
        {tr`選一個資料夾…`}
      </button>
      <FreeChat item onFree={onFree} />
      {rows !== null && rows.length > 0 && (
        <>
          <hr className="popover-rule" />
          <p className="popover-title">{tr`最近用過的專案`}</p>
          {rows.map((row) => (
            <button key={row.key} type="button" className="popover-item" role="menuitem" onClick={() => onAdd(row.key)}>
              <span className="popover-name">{row.label}</span>
              {row.parent !== null && <span className="popover-aside">{tr`在 ${row.parent} 裡`}</span>}
            </button>
          ))}
        </>
      )}
    </>
  );
}

export function ProjectTabs(props: ProjectTabsProps): React.JSX.Element {
  const [open, setOpen] = useState<'none' | 'tab' | 'add'>('none');
  const more = useRef<HTMLButtonElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const shown = props.projects.find((project) => project.key === props.current);
  const close = () => setOpen('none');
  // The tab shown is always in sight, also when there are more than the bar has room for.
  useEffect(() => {
    // It gives a promise back, which must not be taken for this effect's way to clean up.
    void strip.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [props.current]);
  /** The arrow keys go along the tabs, as in every row of tabs; Enter or a space shows the one they are on. */
  const along: React.KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
    const at = tabs.indexOf(document.activeElement as HTMLElement);
    if (at === -1) return;
    event.preventDefault();
    tabs[(at + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]!.focus();
  };
  return (
    <div className="tabs">
      <div
        ref={strip}
        className="tabs-strip"
        role="tablist"
        aria-label={tr`專案`}
        onKeyDown={along}
        // A wheel turned up or down over more tabs than there is room for goes along them.
        onWheel={(event) => {
          if (event.deltaY !== 0) event.currentTarget.scrollLeft += event.deltaY;
        }}
      >
        {props.projects.map((project) => {
          const selected = project.key === props.current;
          const mark = props.attention[project.key] ?? null;
          const said = [project.label, project.parent === null ? '' : tr`在 ${project.parent} 裡`, mark === null ? '' : MARK_WORDS[mark]].filter((part) => part !== '').join(tr`，`);
          return (
            <div key={project.key} className="tab" data-selected={selected}>
              {mark === 'done' && <TabShine />}
              <button
                type="button"
                className="tab-name"
                role="tab"
                aria-selected={selected}
                tabIndex={selected || (shown === undefined && project === props.projects[0]) ? 0 : -1}
                title={said}
                aria-label={said}
                onClick={() => props.onPick(project.key)}
              >
                {mark !== null && mark !== 'done' && <TabMark attention={mark} />}
                <span className="tab-words">{project.label}</span>
              </button>
              {selected && (
                <button ref={more} type="button" className="tab-more" aria-label={tr`${project.label} 的選單`} title={tr`${project.label} 的選單`} aria-haspopup="menu" aria-expanded={open === 'tab'} onClick={() => setOpen(open === 'tab' ? 'none' : 'tab')}>
                  <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                    <path d="M2.5 4.5 6 8l3.5-3.5" />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button ref={add} type="button" className={props.projects.length === 0 ? 'tab-add tab-add-first' : 'tab-add'} aria-label={tr`新增專案`} title={tr`新增專案`} aria-haspopup="menu" aria-expanded={open === 'add'} onClick={() => setOpen(open === 'add' ? 'none' : 'add')}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M6 1.5v9M1.5 6h9" />
        </svg>
        {props.projects.length === 0 && <span>{tr`加入你的專案`}</span>}
      </button>
      {open === 'tab' && shown !== undefined && (
        <Popover at={more} edge="left" label={tr`${shown.label} 的選單`} onClose={close} onKeyDown={menuKeys}>
          <TabMenu
            // Another project's is another menu: what was asked about the one is not asked about the other.
            key={shown.key}
            label={shown.label}
            onBrings={
              props.onBrings === null
                ? null
                : () => {
                    close();
                    props.onBrings?.();
                  }
            }
            onClose={() => {
              close();
              more.current?.focus();
            }}
            onMove={async () => {
              const end = await props.onMove(shown.key);
              if (end === 'moved') close();
              return end;
            }}
            onRemove={async () => {
              const gone = await props.onRemove(shown.key);
              if (gone) close();
              return gone;
            }}
          />
        </Popover>
      )}
      {open === 'add' && (
        <Popover at={add} edge="left" label={tr`新增專案`} onClose={close} onKeyDown={menuKeys}>
          <AddMenu
            recent={props.recent}
            onAdd={(key) => {
              close();
              props.onAdd(key);
            }}
            onBrowse={() => {
              close();
              props.onBrowse();
            }}
            onFree={async () => {
              const done = await props.onFree();
              if (done) close();
              return done;
            }}
          />
        </Popover>
      )}
    </div>
  );
}
