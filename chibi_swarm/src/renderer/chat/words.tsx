import { Fragment, memo, use, useMemo } from 'react';
import { SHOWN_MOST } from '../../contracts/chat.ts';
import { isFileCode, namesFilm, picturesOf, readMarkdown, type Block, type Inline } from '../../domain/markdown.ts';
import type { ShownPicture } from '../../domain/chat-view.ts';
import { useCopy } from '../use-copy.ts';
import type { ReadPicture } from './attached.tsx';
import { OpenFile } from './beside.ts';
import { FilmThere, ShownOne, type ReadFilm } from './film.tsx';
import './words.css';
import { tr } from '../../words/tr.ts';

/** The words of a model on the page: made of elements one by one, never of HTML. */

/** Copies `text`. */
export function CopyButton({ text, label }: { text: string; label: string }): React.JSX.Element {
  const [said, copy] = useCopy();
  return (
    <button type="button" className="copy" aria-label={said === null ? label : undefined} onClick={() => copy(text)}>
      {said ?? tr`複製`}
    </button>
  );
}

/** The pictures and films these words show, by the places as they stand there. `over`: no more of them come. `film`: a film nothing was kept of. */
export type Shows = { readonly pictures: ReadonlyMap<string, ShownPicture> | undefined; readonly over: boolean; read: ReadPicture; film: ReadFilm };
/** `past`: those that are more than are shown at once. */
type Acts = { onLink(url: string): void; /** Null: no file is opened from here. */ readonly onFile: ((place: string) => void) | null; readonly shows: (Shows & { readonly past: ReadonlySet<string> }) | null };

const hasPicture = (nodes: readonly Inline[]): boolean => nodes.some((node) => node.is === 'picture' || ('in' in node && hasPicture(node.in)));
/** A paragraph; one with a picture in it, which can open over all, is no `p`. */
const Lines = ({ of, ...rest }: { of: readonly Inline[] } & React.HTMLAttributes<HTMLElement>): React.JSX.Element => (hasPicture(of) ? <div {...rest} className={`words-lines ${rest.className ?? ''}`} /> : <p {...rest} />);

/** A picture or a film in its place among the words: until it is there, and where none can be, its name. */
function Picture({ path, name, shows }: { path: string; name: string; shows: Acts['shows'] }): React.JSX.Element {
  const picture = shows?.pictures?.get(path);
  const kind = namesFilm(path) ? tr`影片` : tr`圖片`;
  if (picture === undefined && shows?.past.has(path)) return <span className="words-no-picture">{tr`${kind}：${name}（一次最多放 ${SHOWN_MOST} 個）`}</span>;
  if (picture === undefined && shows?.over === true && namesFilm(path)) return <FilmThere key={path} place={path} name={name} read={shows.film} />;
  if (picture === undefined) return <span className="words-no-picture">{shows?.over === true ? tr`圖片「${name}」放不上來` : tr`${kind}：${name}`}</span>;
  return (
    <span className="words-picture">
      <ShownOne one={{ ...picture, name }} read={shows!.read} />
    </span>
  );
}

/** The name of a file, to be looked at when it is pressed. */
const File = ({ place, onFile, children }: { place: string; onFile(place: string): void; children: React.ReactNode }): React.JSX.Element => (
  <button type="button" className="words-link words-file" title={tr`打開來看`} onClick={() => onFile(place)}>
    {children}
  </button>
);

const inline = (nodes: readonly Inline[], acts: Acts): React.ReactNode =>
  nodes.map((node, at) => {
    switch (node.is) {
      case 'text':
        return node.text;
      case 'break':
        return <br key={at} />;
      case 'code': {
        const code = <code className="words-code">{node.text}</code>;
        return acts.onFile !== null && isFileCode(node.text) ? (
          <File key={at} place={node.text} onFile={acts.onFile}>
            {code}
          </File>
        ) : (
          <Fragment key={at}>{code}</Fragment>
        );
      }
      case 'strong':
        return <strong key={at}>{inline(node.in, acts)}</strong>;
      case 'em':
        return <em key={at}>{inline(node.in, acts)}</em>;
      case 'link':
        return (
          <button key={at} type="button" className="words-link" onClick={() => acts.onLink(node.url)}>
            {inline(node.in, { ...acts, onFile: null })}
          </button>
        );
      case 'file':
        return acts.onFile === null ? (
          <Fragment key={at}>{inline(node.in, acts)}</Fragment>
        ) : (
          <File key={at} place={node.place} onFile={acts.onFile}>
            {inline(node.in, { ...acts, onFile: null })}
          </File>
        );
      case 'picture':
        return <Picture key={at} path={node.path} name={node.name} shows={acts.shows} />;
    }
  });

const blocks = (tree: readonly Block[], acts: Acts): React.ReactNode =>
  tree.map((block, at) => {
    switch (block.is) {
      case 'paragraph':
        return (
          <Lines key={at} of={block.in}>
            {inline(block.in, acts)}
          </Lines>
        );
      case 'heading':
        return (
          <Lines key={at} of={block.in} className={`words-head words-head-${Math.min(block.level, 4)}`} role="heading" aria-level={Math.min(block.level + 2, 6)}>
            {inline(block.in, acts)}
          </Lines>
        );
      case 'code':
        return (
          <div key={at} className="words-block">
            <pre tabIndex={0} aria-label={tr`程式碼`}>
              {block.text}
            </pre>
            <CopyButton text={block.text} label={tr`複製這段程式碼`} />
          </div>
        );
      case 'list': {
        const items = block.items.map((item, n) => <li key={n}>{blocks(item, acts)}</li>);
        return block.start === null ? (
          <ul key={at}>{items}</ul>
        ) : (
          <ol key={at} start={block.start}>
            {items}
          </ol>
        );
      }
      case 'quote':
        return <blockquote key={at}>{blocks(block.in, acts)}</blockquote>;
      case 'table':
        return (
          <div key={at} className="words-table" tabIndex={0} role="group" aria-label={tr`表格`}>
            <table>
              <thead>
                <tr>
                  {block.head.map((cell, n) => (
                    <th key={n}>{inline(cell, acts)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, n) => (
                      <td key={n}>{inline(cell, acts)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'rule':
        return <hr key={at} />;
    }
  });

/** `coming`: more of it may follow. `onLink`: an address was pressed; nothing is opened here. `pictures`, `over`, `read`, `film`: as in `Shows`; without the last two a picture is only its name. */
export const ModelWords = memo(function ModelWords({ text, coming = false, onLink, pictures, over = false, read, film }: { text: string; coming?: boolean; onLink(url: string): void } & Partial<Shows>): React.JSX.Element {
  const tree = useMemo(() => readMarkdown(text, coming), [text, coming]);
  const past = useMemo(() => new Set(picturesOf(tree).slice(SHOWN_MOST)), [tree]);
  const openFile = use(OpenFile);
  return <div className="words">{blocks(tree, { onLink, onFile: coming ? null : openFile, shows: read === undefined || film === undefined ? null : { pictures, over, past, read, film } })}</div>;
});
