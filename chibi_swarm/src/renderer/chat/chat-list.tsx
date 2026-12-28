import { useEffect, useRef, useState } from 'react';
import type { ChatRow } from '../../contracts/app-api.ts';
import type { QueueNews } from '../../contracts/queue.ts';
import { agoWords, rowMark, troubleWords, type Why } from '../../domain/chat-view.ts';
import { menuKeys, Popover, type Spot } from '../frame/popover.tsx';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { Found, SearchField, SearchPlaces, useSearch, type OnSearch } from './chat-search.tsx';
import { useDismiss } from './dismiss.ts';
import { LeftChats, type LeftChatsProps } from './left-chats.tsx';
import './chat-list.css';
import { sendsBy } from './talk-input.tsx';
import { sentences, tr } from '../../words/tr.ts';

/**
 * The project's conversations, in a drawer that slides out over the chat: each a card of its own, with the head of the
 * one who leads it. What can be done with one is in a menu, at its 「…」 or at the pointer's other button. Those the
 * person pinned are first.
 */
export type ChatListProps = {
  project: { readonly label: string };
  chats: readonly ChatRow[];
  open: string | null;
  pinned: readonly string[];
  /** The conversations that wait for the person's answer. */
  waiting: readonly string[];
  /** What the person has said for later, by the conversation. */
  queues: Readonly<Record<string, QueueNews>>;
  now: number;
  /** The button it came from. */
  button: React.RefObject<HTMLElement | null>;
  onOpen(chat: string): void;
  onSearch: OnSearch;
  /** Opens a conversation at one of its turns. */
  onFound(chat: string, turn: number): void;
  /** The other projects there are; left out, there is only this one. */
  others?: Others;
  onClose(): void;
  onPin(chat: string, pinned: boolean): void;
  /** Null: done. */
  onRename(chat: string, title: string): Promise<Why | null>;
  onRemove(chat: string): Promise<Why | null>;
} & Pick<LeftChatsProps, 'onLeft' | 'onTake'>;

/** The conversations of the projects that are not shown, the one last spoken in first. `nameOf`: what the project of one is called. `onOpen`: goes to that project and opens it there, at this turn if one is named. */
export type Others = { readonly chats: readonly ChatRow[]; nameOf(row: ChatRow): string; onOpen(row: ChatRow, turn: number | null): void };

export const titleOf = (row: Pick<ChatRow, 'title'>): string => row.title ?? tr`新的對話`;
const MARK_WORDS = { waits: tr`等你決定`, works: tr`工作中` } as const;

/** What one row is turned to: the field for its name; or its menu, at its button or where the pointer was, with the question whether it is really to go when `sure`. */
export type RowShow = { readonly is: 'rename' } | { readonly is: 'menu'; readonly spot: Spot | null; readonly sure: boolean };

const ICONS = {
  pin: 'M6 2.5h4l-.5 4 2.5 2.5v1.5H4V9l2.5-2.5zM8 10.5V14',
  edit: 'M3 13l.6-2.8L10.7 3a1.4 1.4 0 0 1 2.1 2.1L5.8 12.4zM9.5 4.4l2.1 2.1',
  remove: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v3.5M9 7v3.5',
} as const;
const Icon = ({ of }: { of: keyof typeof ICONS }): React.JSX.Element => (
  <svg className="chat-row-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path d={ICONS[of]} />
  </svg>
);

/** What can be done with a conversation; to be rid of it is asked about first, in the same place. */
export function RowMenu({ title, pinned, busy, sure, onPin, onRename, onSure, onRemove, onClose }: { title: string; pinned: boolean; /** Something goes on in it. */ busy: boolean; sure: boolean; onPin(): void; onRename(): void; onSure(): void; onRemove(): void; onClose(): void }): React.JSX.Element {
  if (sure)
    return (
      <div className="tab-sure" role="group" aria-label={tr`要刪除「${title}」嗎？`}>
        <p className="tab-sure-words">{tr`要刪除「${title}」嗎？`}</p>
        <p className="popover-note">
          {sentences(busy && tr`它現在還有事在做，會一起停止。`, tr`會刪除這台電腦上的對話紀錄，不能復原。各家程式自己保存的紀錄不受影響。`)}
        </p>
        <div className="tab-sure-row">
          <button type="button" className="btn btn-reject btn-small" onClick={onRemove}>
            {tr`刪除`}
          </button>
          {/* What costs nothing has the keyboard. */}
          <button type="button" className="btn btn-plain btn-small" autoFocus onClick={onClose}>
            {tr`取消`}
          </button>
        </div>
      </div>
    );
  return (
    <>
      <button type="button" className="popover-item" role="menuitem" data-first="" onClick={onPin}>
        <Icon of="pin" />
        {pinned ? tr`取消釘選` : tr`釘選`}
      </button>
      <button type="button" className="popover-item" role="menuitem" onClick={onRename}>
        <Icon of="edit" />
        {tr`編輯名稱`}
      </button>
      <hr className="popover-rule" />
      <button type="button" className="popover-item chat-row-remove" role="menuitem" onClick={onSure}>
        <Icon of="remove" />
        {tr`刪除`}
      </button>
    </>
  );
}

/** The name as it is being changed, in its own place: Enter or a press elsewhere keeps it, Escape leaves it as it was. */
function NameOfRow({ title, onDone }: { title: string; onDone(title: string | null): void }): React.JSX.Element {
  const [text, setText] = useState(title);
  const over = useRef(false);
  const done = (next: string | null): void => {
    if (over.current) return;
    over.current = true;
    onDone(next === null || next.trim() === '' || next === title ? null : next);
  };
  return (
    <input
      type="text"
      className="chat-row-field"
      aria-label={tr`對話的名稱`}
      maxLength={60}
      autoFocus
      value={text}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => done(text)}
      onKeyDown={(event) => {
        if (sendsBy({ key: event.key, shiftKey: event.shiftKey, keyCode: event.keyCode, isComposing: event.nativeEvent.isComposing })) done(text);
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        done(null);
      }}
    />
  );
}

export function ChatRowItem({ row, current, pinned, waiting, queued = 0, now, show, onShow, ...on }: { row: ChatRow; current: boolean; pinned: boolean; waiting: readonly string[]; /** So many sentences wait there to go out. */ queued?: number; now: number; show: RowShow | null; onShow(show: RowShow | null): void } & Pick<ChatListProps, 'onOpen' | 'onPin' | 'onRename' | 'onRemove'>): React.JSX.Element {
  const [why, setWhy] = useState<Why | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const mark = rowMark(row, waiting);
  const title = titleOf(row);
  const opens = (spot: Spot | null) => {
    setWhy(null);
    onShow({ is: 'menu', spot, sure: false });
  };
  const line = (
    <>
      <HeadPicture vendor={row.vendor} size="card" />
      <span className="chat-row-title">{show?.is === 'rename' ? <NameOfRow title={title} onDone={(next) => { onShow(null); if (next !== null) void on.onRename(row.chat, next).then(setWhy); }} /> : title}</span>
      <span className="chat-row-aside">
        {pinned && (
          <span className="chat-row-pinned" role="img" aria-label={tr`已釘選`}>
            <Icon of="pin" />
          </span>
        )}
        {/* At work and with more to come, there is no room for when it was last: that is now. */}
        {(mark === null || queued === 0) && agoWords(row.lastAt, now)}
        {mark !== null && <b className={`chat-row-mark chat-row-${mark}`}>{MARK_WORDS[mark]}</b>}
        {queued > 0 && <span className="chat-row-queued">{tr`排著 ${queued} 句`}</span>}
      </span>
    </>
  );
  return (
    <li
      className={`chat-row vendor-${row.vendor}`}
      data-current={current ? '' : undefined}
      data-menu={show?.is === 'menu' ? '' : undefined}
      onContextMenu={(event) => {
        if (show !== null) return;
        event.preventDefault();
        opens({ x: event.clientX, y: event.clientY });
      }}
    >
      {show?.is === 'rename' ? (
        <div className="chat-row-open">{line}</div>
      ) : (
        <button type="button" className="chat-row-open" aria-current={current ? 'true' : undefined} title={title} onClick={() => on.onOpen(row.chat)}>
          {line}
        </button>
      )}
      <button ref={more} type="button" className="chat-row-more" aria-label={tr`「${title}」的選單`} aria-haspopup="menu" aria-expanded={show?.is === 'menu'} onClick={() => (show?.is === 'menu' ? onShow(null) : opens(null))}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      {show?.is === 'menu' && (
        <Popover at={more} spot={show.spot} edge="right" label={tr`「${title}」的選單`} className="chat-row-menu" onClose={() => onShow(null)} onKeyDown={menuKeys}>
          <RowMenu
            title={title}
            pinned={pinned}
            busy={mark !== null}
            sure={show.sure}
            onPin={() => {
              onShow(null);
              on.onPin(row.chat, !pinned);
            }}
            onRename={() => onShow({ is: 'rename' })}
            onSure={() => onShow({ ...show, sure: true })}
            onRemove={() => {
              onShow(null);
              void on.onRemove(row.chat).then(setWhy);
            }}
            onClose={() => onShow(null)}
          />
        </Popover>
      )}
      {why !== null && (
        <p className="chat-row-why" role="alert">
          {troubleWords(why, row.vendor).words}
        </p>
      )}
    </li>
  );
}

export function ChatList({ project, chats, open, pinned, waiting, queues, now, button, onOpen, onSearch, onFound, others: elsewhere, onClose, onPin, onRename, onRemove, onLeft, onTake }: ChatListProps): React.JSX.Element {
  const drawer = useRef<HTMLElement>(null);
  const [shown, setShown] = useState<{ chat: string; show: RowShow } | null>(null);
  const [wide, setWide] = useState(false);
  const everywhere = wide && elsewhere !== undefined;
  const [looked, sought, seek] = useSearch(onSearch, everywhere);
  // A menu over it, or a name being changed, is what a press elsewhere and Escape are for first.
  useDismiss(drawer, button, onClose, shown !== null, () => {
    // Escape is for the words that are looked for before it is for the list.
    if (sought === '') return false;
    seek('');
    drawer.current!.querySelector('input')?.focus();
    return true;
  });
  useEffect(() => (drawer.current!.querySelector<HTMLElement>('[aria-current]') ?? drawer.current!.querySelector<HTMLElement>('.chat-row-open') ?? drawer.current!).focus(), []);
  const [first, others] = [chats.filter((row) => pinned.includes(row.chat)), chats.filter((row) => !pinned.includes(row.chat))];
  const rows = (of: readonly ChatRow[], label: string) =>
    of.length > 0 && (
      <ul aria-label={label}>
        {of.map((row) => (
          <ChatRowItem
            key={row.chat}
            row={row}
            current={row.chat === open}
            pinned={pinned.includes(row.chat)}
            waiting={waiting}
            queued={queues[row.chat]?.items.length ?? 0}
            now={now}
            show={shown?.chat === row.chat ? shown.show : null}
            onShow={(show) => setShown(show === null ? null : { chat: row.chat, show })}
            onOpen={onOpen}
            onPin={onPin}
            onRename={onRename}
            onRemove={onRemove}
          />
        ))}
      </ul>
    );
  return (
    <aside ref={drawer} className="chat-list" aria-label={tr`對話清單`} tabIndex={-1}>
      {(chats.length > 0 || elsewhere !== undefined) && <SearchField project={everywhere ? null : project.label} text={sought} onText={seek} />}
      {looked !== null && elsewhere !== undefined && <SearchPlaces everywhere={everywhere} onEverywhere={setWide} />}
      {looked !== null && everywhere ? (
        <Found
          looked={looked}
          rows={[...chats, ...elsewhere.chats].sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt))}
          titleOf={titleOf}
          elsewhere={(row) => (elsewhere.chats.includes(row) ? elsewhere.nameOf(row) : null)}
          onOpen={(row) => (elsewhere.chats.includes(row) ? elsewhere.onOpen(row, null) : onOpen(row.chat))}
          onFound={(row, turn) => (elsewhere.chats.includes(row) ? elsewhere.onOpen(row, turn) : onFound(row.chat, turn))}
        />
      ) : looked !== null ? (
        <Found looked={looked} rows={[...first, ...others]} titleOf={titleOf} onOpen={(row) => onOpen(row.chat)} onFound={(row, turn) => onFound(row.chat, turn)} />
      ) : (
        <>
          {chats.length === 0 && <p className="chat-list-none">{tr`還沒有對話。在下面說第一句話，就會有一個。`}</p>}
          {first.length > 0 && <p className="chat-list-part">{tr`釘選‖標題`}</p>}
          {rows(first, tr`釘選的對話`)}
          {first.length > 0 && others.length > 0 && <p className="chat-list-part">{tr`其他對話`}</p>}
          {rows(others, tr`對話`)}
          <LeftChats project={project} onLeft={onLeft} onTake={onTake} />
        </>
      )}
    </aside>
  );
}
