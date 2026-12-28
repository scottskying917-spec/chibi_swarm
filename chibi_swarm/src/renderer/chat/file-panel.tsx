import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { FileLook, FileTable } from '../../contracts/file-look.ts';
import { appLink, ask } from '../app-link.ts';
import { layers } from '../frame/layers.ts';
import { Whole } from './attached.tsx';
import { OpenFile } from './beside.ts';
import type { ChatRoom } from './chat-room.ts';
import { useLink } from './link-card.tsx';
import { ModelWords } from './words.tsx';
import './file-panel.css';
import { tr } from '../../words/tr.ts';

/** A file of the project that a conversation tells of, looked at over the chat (「看檔案」). What is in it is never taken for a part of the page. */

const GONE_WORDS = tr`打不開，可能已經搬走或刪掉了。`;
/** Why there is nothing of it to be seen here. */
const NOT_SHOWN = {
  other: tr`這種檔案這裡看不了。`,
  heavy: tr`這個檔案太大，這裡不顯示。`,
  secret: tr`這個檔案可能有密碼，這裡不顯示。`,
  folder: tr`這是一個資料夾。`,
  outside: tr`這個檔案不在專案資料夾裡，或是連到別的地方，這裡不顯示。`,
} as const;

/** How heavy a file is, as a person reads it. */
export const sizeWords = (bytes: number): string => (bytes === 0 ? '0 KB' : bytes < 1000 ? tr`不到 1 KB` : bytes < 1_000_000 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

/** So many rows are put there at once, and more once the person is near the end of them: a computer takes seconds for all the cells of a large table. */
const ROWS_AT_ONCE = 200;
export function TableView({ table: { head, rows, moreRows, moreColumns } }: { table: FileTable }): React.JSX.Element {
  const [shown, setShown] = useState(ROWS_AT_ONCE);
  const more = [moreRows > 0 && tr`還有 ${moreRows.toLocaleString()} 列`, moreColumns > 0 && tr`還有 ${moreColumns.toLocaleString()} 欄`].filter((one) => one !== false);
  return (
    <>
      <div
        className="file-table"
        tabIndex={0}
        role="group"
        aria-label={tr`表格`}
        onScroll={({ currentTarget: { scrollTop, clientHeight, scrollHeight } }) => {
          if (shown < rows.length && scrollTop + clientHeight * 3 > scrollHeight) setShown(shown + ROWS_AT_ONCE);
        }}
      >
        <table>
          <thead>
            <tr>
              {head.map((cell, n) => (
                <th key={n}>{cell}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((row, r) => (
              <tr key={r}>
                {row.map((cell, n) => (
                  <td key={n}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more.length > 0 && <p className="file-note">{tr`表格太大，只顯示前面的部分，${more.join(tr`、`)}。`}</p>}
    </>
  );
}

/** A page of the web as it looks, in a frame in which nothing can run. */
const PageView = ({ html, name }: { html: string; name: string }): React.JSX.Element => (
  <>
    <p className="file-note">{tr`這是安全預覽：網頁裡的程式不會跑，也不會連到網路，所以可能和真的打開時不太一樣。`}</p>
    <iframe className="file-page" title={name} sandbox="" referrerPolicy="no-referrer" srcDoc={html} />
  </>
);

function PictureView({ look: { name, type, bytes } }: { look: Extract<FileLook, { is: 'picture' }> }): React.JSX.Element {
  const [url, setUrl] = useState<string | null>(null);
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    const made = URL.createObjectURL(new Blob([bytes], { type: `image/${type}` }));
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [bytes, type]);
  if (url === null) return <></>;
  return (
    <>
      <button type="button" className="file-picture" aria-label={tr`看大圖：${name}`} onClick={() => setWhole(true)}>
        <img src={url} alt="" draggable={false} />
      </button>
      {whole && <Whole url={url} name={name} onClose={() => setWhole(false)} />}
    </>
  );
}

function Seen({ look, onLink }: { look: FileLook; onLink(url: string): void }): React.JSX.Element {
  switch (look.is) {
    case 'words':
    case 'text':
      if (look.text.trim() === '') return <p className="file-none">{tr`裡面是空的。`}</p>;
      return look.is === 'text' ? (
        <pre className="file-text" tabIndex={0} aria-label={look.name}>
          {look.text}
        </pre>
      ) : (
        <div className="file-words" tabIndex={0} role="group" aria-label={look.name}>
          {/* What stands in it is meant from where it lies, and not from the conversation. */}
          <OpenFile value={null}>
            <ModelWords text={look.text} onLink={onLink} />
          </OpenFile>
        </div>
      );
    case 'table':
      return look.table.head.length === 0 ? <p className="file-none">{tr`裡面是空的。`}</p> : <TableView table={look.table} />;
    case 'page':
      return <PageView html={look.html} name={look.name} />;
    case 'picture':
      return <PictureView look={look} />;
    case 'pdf':
      // The browser's own viewer, without its row of tools: what is saved or printed is so from the folder.
      return <iframe className="file-pdf" title={look.name} src={`${look.at}#toolbar=0&navpanes=0&view=FitH`} />;
    default:
      return <p className="file-none">{NOT_SHOWN[look.is]}</p>;
  }
}

/** `place`: where the file is, as it stands in the conversation. `from`: where the keyboard was as it was pressed, to which it goes back. `covered`: something lies over this too. */
export function FilePanel({ chat, place, room, from, covered, onClose }: { chat: string; place: string; room: Pick<ChatRoom, 'link'>; from: Element | null; covered: boolean; onClose(): void }): React.JSX.Element {
  const [look, setLook] = useState<FileLook | 'gone' | null>(null);
  /** It could not be shown in its folder. */
  const [failed, setFailed] = useState(false);
  const [link, onLink] = useLink(room);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    let isOver = false;
    void ask({ type: 'file-look', chat, place }).then((reply) => {
      if (!isOver) setLook(reply.ok ? reply.value : 'gone');
    });
    return () => void (isOver = true);
  }, [chat, place]);
  useEffect(() => {
    panel.current?.focus();
    return () => {
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, [from]);
  const close = useEffectEvent(onClose);
  useEffect(() => appLink.hear((news) => void (news.type === 'escape' && panel.current?.contains(document.activeElement) === true && close())), []);
  useEffect(() => {
    const escape = (event: KeyboardEvent): void => {
      // While the input method is choosing a word, or something lies over the page, it is not for this; nor is it for one who is somewhere else in the window.
      if (event.key !== 'Escape' || event.isComposing || layers.over() || document.querySelector('dialog[open]') !== null || panel.current?.closest('[inert]') !== null) return;
      const at = document.activeElement;
      if (at !== null && at !== document.body && panel.current.closest('.chat-card')?.contains(at) !== true) return;
      event.stopPropagation();
      close();
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, []);
  const show = async (): Promise<void> => {
    setFailed(false);
    setFailed(!(await ask({ type: 'file-show', chat, place })).ok);
  };
  const isThere = look !== null && look !== 'gone';
  const name = isThere && look.is !== 'outside' ? look.name : place;
  return (
    <section ref={panel} className="file-panel" aria-label={tr`看檔案：${name}`} tabIndex={-1} inert={covered}>
      <header className="file-head">
        <h3 title={name}>{name}</h3>
        {isThere && 'size' in look && <span className="file-size">{sizeWords(look.size)}</span>}
        <button type="button" className="btn btn-icon file-close" aria-label={tr`關上`} title={tr`關上`} onClick={onClose}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </header>
      <div className="file-body">{look === null ? <p className="file-none">{tr`正在打開…`}</p> : look === 'gone' ? <p className="file-none">{GONE_WORDS}</p> : <Seen look={look} onLink={onLink} />}</div>
      {isThere && look.is !== 'outside' && (
        <footer className="file-foot">
          {failed && (
            <p className="talk-note" role="alert">
              {GONE_WORDS}
            </p>
          )}
          <button type="button" className="btn btn-plain btn-small" onClick={() => void show()}>
            {tr`在資料夾裡顯示`}
          </button>
        </footer>
      )}
      {link}
    </section>
  );
}
