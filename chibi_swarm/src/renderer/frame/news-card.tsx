import { useEffect, useRef } from 'react';
import type { About } from '../../contracts/update.ts';
import { newsNow } from '../../domain/update-words.ts';
import { tr } from '../../words/tr.ts';
import { layers } from './layers.ts';
import { Gift } from './update-card.tsx';
import './news-card.css';

/** After the app became a newer one: what is new in it, over everything else. A press anywhere beside it, or Escape, puts it away and does nothing else. */
export function NewsCard({ about, onClose }: { about: About; onClose(): void }): React.JSX.Element {
  const box = useRef<HTMLDialogElement>(null);
  /** It fades away first, where things move at all, and takes the presses for as long. */
  const leave = (): void => {
    const own = box.current!;
    own.dataset.leaving = '';
    void Promise.allSettled(own.getAnimations().map((one) => one.finished)).then(() => own.close());
  };
  useEffect(() => {
    box.current!.showModal();
    // The dialog itself has the keyboard: no ring is drawn round a part of it that was not asked for.
    box.current!.focus();
    return layers.came();
  }, []);
  return (
    <dialog ref={box} className="news-over" tabIndex={-1} aria-labelledby="news-title" onClose={onClose} onCancel={(event) => (event.preventDefault(), leave())} onClick={(event) => event.target === event.currentTarget && leave()}>
      <div className="news-card">
        <Gift />
        <h2 id="news-title">{tr`更新好了！`}</h2>
        <p className="news-of">{tr`這是 ${about.version} 改了的地方`}</p>
        <ul tabIndex={0}>
          {newsNow(about).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="news-hint">{tr`點旁邊任何地方就能關掉`}</p>
      </div>
    </dialog>
  );
}
