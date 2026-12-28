import { useEffect, useRef, useState } from 'react';
import { isFilm } from '../../contracts/chat.ts';
import type { ShownPicture } from '../../domain/chat-view.ts';
import { Thumb, type ReadPicture } from './attached.tsx';
import { addressOf, usePicture, type Shown } from './pictures.ts';
import './film.css';
import { tr } from '../../words/tr.ts';

/** A film of a model's, played where it is told of. */

/** What is in a film that the words tell of by this place; null: there is none to be played. */
export type ReadFilm = (place: string) => Promise<Shown | null>;

/** What it is saved as: what the person sees it called, with what a file's name cannot have left out. */
export function fileNameOf(name: string, type: ShownPicture['type']): string {
  const plain = name.replace(/\.(?:mp4|m4v|mov|webm)$/i, '').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 80);
  return `${plain === '' ? tr`影片` : plain}.${type}`;
}

function Player({ url, name, type }: { url: string; name: string; type: ShownPicture['type'] }): React.JSX.Element {
  const [cannot, setCannot] = useState(false);
  return (
    <span className="film">
      {cannot ? (
        <span className="film-cannot">{tr`這種格式這裡放不了。存到電腦後，可以用別的播放器開。`}</span>
      ) : (
        <video src={url} controls preload="metadata" playsInline disablePictureInPicture controlsList="nodownload noremoteplayback" aria-label={tr`影片：${name}`} onError={() => setCannot(true)} />
      )}
      <span className="film-foot">
        <span className="film-name" title={name}>
          {name}
        </span>
        <a className="btn btn-plain btn-small" href={url} download={fileNameOf(name, type)}>
          {tr`存到電腦`}
        </a>
      </span>
    </span>
  );
}

const Coming = ({ name, own }: { name: string; own?: React.RefObject<HTMLSpanElement | null> }): React.JSX.Element => (
  <span ref={own} className="words-no-picture">
    {tr`影片：${name}`}
  </span>
);

/** A film can be as heavy as a hundred pictures: it is only read once it has nearly come into view. */
function Near({ name, children }: { name: string; children: React.ReactNode }): React.ReactNode {
  const [isNear, setNear] = useState(false);
  const place = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const watch = new IntersectionObserver((seen) => void (seen.some((one) => one.isIntersecting) && setNear(true)), { scrollMargin: '300px' });
    watch.observe(place.current!);
    return () => watch.disconnect();
  }, []);
  return isNear ? children : <Coming name={name} own={place} />;
}

/** One that is kept with the conversation. */
function KeptFilm({ film: { id, type, name }, read }: { film: ShownPicture; read: ReadPicture }): React.JSX.Element {
  const url = usePicture(id, type, () => read(id));
  if (url === null) return <Coming name={name} />;
  return url === 'gone' ? <span className="words-no-picture">{tr`影片「${name}」已經不在了`}</span> : <Player url={url} name={name} type={type} />;
}

/** One nothing was kept of when it was told of: it is played for as long as it is where it was. */
export const FilmThere = (film: { place: string; name: string; read: ReadFilm }): React.JSX.Element => (
  <Near name={film.name}>
    <PlayedThere {...film} />
  </Near>
);
function PlayedThere({ place, name, read }: { place: string; name: string; read: ReadFilm }): React.JSX.Element {
  const [found, setFound] = useState<{ readonly url: string; readonly type: ShownPicture['type'] } | 'none' | null>(null);
  useEffect(() => {
    let isOver = false;
    let url: string | null = null;
    void read(place).then((film) => {
      if (isOver) return;
      if (film !== null) url = addressOf(film);
      setFound(url === null ? 'none' : { url, type: film!.type });
    });
    return () => {
      isOver = true;
      if (url !== null) URL.revokeObjectURL(url);
    };
    // Which film it is never changes: each has a key of its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (found === null) return <Coming name={name} />;
  return found === 'none' ? <span className="words-no-picture">{tr`影片「${name}」放不上來：檔案不在了，或是超過 100 MB`}</span> : <Player url={found.url} name={name} type={found.type} />;
}

/** What a model shows: a small picture that a press shows whole, or a film. */
export const ShownOne = ({ one, read }: { one: ShownPicture; read: ReadPicture }): React.JSX.Element => 
  isFilm(one.type) ? (
    <Near name={one.name}>
      <KeptFilm film={one} read={read} />
    </Near>
  ) : (
    <Thumb picture={one} read={read} />
  );
