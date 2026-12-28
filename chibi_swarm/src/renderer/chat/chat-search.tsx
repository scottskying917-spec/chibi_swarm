import { useEffect, useRef, useState } from 'react';
import { SEARCHED_MOST, type ChatRow } from '../../contracts/app-api.ts';
import type { Search, SearchHit } from '../../contracts/host.ts';
import { soughtIn } from '../../domain/chat-search.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { tr } from '../../words/tr.ts';

/** Looking for words in the project's conversations, or in those of all projects: the field over the list, and what stands in the list's place while something is looked for. */

/** The names are looked through at once; what was said, once the person has stopped writing for this long. */
const WAIT = 250;

/** `searched`: what was found in what was said, for those words. Null: not looked yet. `failed`: it could not be. */
export type Looked = { readonly words: string; readonly searched: readonly Search[] | null; readonly failed: boolean };
/** Where these words were said, in the project's conversations or in those of all projects; null: that could not be looked for. `overtaken`: something else was looked for before that was over, and the answer to that is still to come. */
export type OnSearch = (words: string, everywhere: boolean) => Promise<readonly Search[] | 'overtaken' | null>;

export function useSearch(onSearch: OnSearch, everywhere: boolean): readonly [Looked | null, string, (text: string) => void] {
  const [text, setText] = useState('');
  const [looked, setLooked] = useState<Looked | null>(null);
  const words = soughtIn(text);
  const wasEverywhere = useRef(everywhere);
  useEffect(() => {
    if (words === null) return setLooked(null);
    let isOver = false;
    const isElsewhere = wasEverywhere.current !== everywhere;
    wasEverywhere.current = everywhere;
    // What was found before stays until there is something new to show: the list does not flicker at every key. What was found elsewhere does not: it says nothing of these.
    setLooked((was) => ({ words, searched: isElsewhere ? null : (was?.searched ?? null), failed: false }));
    const timer = setTimeout(() => {
      void onSearch(words, everywhere).then((searched) => {
        if (!isOver && searched !== 'overtaken') setLooked({ words, searched: searched ?? [], failed: searched === null });
      });
    }, WAIT);
    return () => {
      isOver = true;
      clearTimeout(timer);
    };
    // Only new words are looked for anew, and the same ones in other places.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, everywhere]);
  return [looked, text, setText];
}

/** `project`: the one whose conversations are looked through; null: those of all of them. */
export function SearchField({ project, text, onText }: { project: string | null; text: string; onText(text: string): void }): React.JSX.Element {
  const field = useRef<HTMLInputElement>(null);
  const invites = project === null ? tr`搜尋全部專案的對話` : tr`搜尋「${project}」的對話`;
  return (
    <div className="chat-search" role="search">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9M10.4 10.4L14 14" />
      </svg>
      <input
        ref={field}
        type="text"
        value={text}
        maxLength={200}
        placeholder={invites}
        aria-label={invites}
        onChange={(event) => onText(event.target.value)}
      />
      {text !== '' && (
        <button
          type="button"
          className="chat-search-clear"
          aria-label={tr`清掉搜尋`}
          title={tr`清掉`}
          onClick={() => {
            onText('');
            field.current?.focus();
          }}
        >
          <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      )}
    </div>
  );
}

/** Where is looked: under the field, while something is looked for. */
export function SearchPlaces({ everywhere, onEverywhere }: { everywhere: boolean; onEverywhere(everywhere: boolean): void }): React.JSX.Element {
  return (
    <div className="chat-search-places" role="radiogroup" aria-label={tr`在哪裡找`}>
      {[false, true].map((all) => (
        <button key={String(all)} type="button" role="radio" aria-checked={all === everywhere} onClick={() => onEverywhere(all)}>
          {all ? tr`全部專案` : tr`這個專案`}
        </button>
      ))}
    </div>
  );
}

/** What was looked for, marked where it stands in a name. */
function Marked({ text, words }: { text: string; words: string }): React.JSX.Element {
  const low = text.toLowerCase();
  const at = low.length === text.length ? low.indexOf(words) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + words.length)}</mark>
      {text.slice(at + words.length)}
    </>
  );
}
const Hit = ({ hit }: { hit: SearchHit }): React.JSX.Element => (
  <>
    <b>{hit.by === 'person' ? tr`你：` : tr`回答：`}</b>
    {hit.before}
    <mark>{hit.found}</mark>
    {hit.after}
  </>
);

/** The conversations with the words in their name or in what was said, in the order of `rows`: each with the places, and a press leads there. `elsewhere`: what the project of one is called that is not of the one shown, else null; given, all projects were looked through, and no more than a few conversations are shown. */
export function Found({ looked, rows, titleOf, elsewhere, onOpen, onFound }: { looked: Looked; rows: readonly ChatRow[]; titleOf(row: ChatRow): string; elsewhere?(row: ChatRow): string | null; onOpen(row: ChatRow): void; onFound(row: ChatRow, turn: number): void }): React.JSX.Element {
  const { words, searched, failed } = looked;
  const all = rows.flatMap((row) => {
    const said = searched?.find((one) => one.chat === row.chat);
    return said === undefined && !titleOf(row).toLowerCase().includes(words) ? [] : [{ row, said }];
  });
  const found = elsewhere === undefined ? all : all.slice(0, SEARCHED_MOST);
  if (found.length === 0) return <p className="chat-list-none">{searched === null ? tr`正在找…` : failed ? tr`現在找不了，等一下再試一次。` : tr`找不到。換幾個字試試看。`}</p>;
  return (
    <>
      <ul aria-label={tr`找到的對話`}>
        {found.map(({ row, said }) => {
          const project = elsewhere?.(row) ?? null;
          return (
            <li key={row.chat} className={`chat-row found vendor-${row.vendor}`}>
              <button type="button" className="found-title" onClick={() => onOpen(row)}>
                <HeadPicture vendor={row.vendor} size="card" />
                <span>
                  <Marked text={titleOf(row)} words={words} />
                  {project !== null && <small>{project}</small>}
                </span>
              </button>
              {said?.hits.map((hit, at) => (
                <button key={at} type="button" className="found-hit" onClick={() => onFound(row, hit.turn)}>
                  <Hit hit={hit} />
                </button>
              ))}
              {said !== undefined && said.count > said.hits.length && <p className="found-more">{tr`還有 ${said.count - said.hits.length} 處`}</p>}
            </li>
          );
        })}
      </ul>
      {elsewhere !== undefined && found.length === SEARCHED_MOST && <p className="chat-list-none">{tr`只列出最近的 ${SEARCHED_MOST} 個對話。多打幾個字，會找得更準。`}</p>}
    </>
  );
}
