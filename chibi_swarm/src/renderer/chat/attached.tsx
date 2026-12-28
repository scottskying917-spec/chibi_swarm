import { use, useEffect, useRef, useState } from 'react';
import { ATTACHED_MOST, type Attached } from '../../contracts/chat.ts';
import type { ShownPicture } from '../../domain/chat-view.ts';
import { DrawOn } from './beside.ts';
import type { Attachment } from './chat-room.ts';
import { usePicture } from './pictures.ts';
import { FilePath } from './wants.tsx';
import './attached.css';
import { tr } from '../../words/tr.ts';

/** What goes with a message: over the input while it waits to be sent, and at the message once it is said. */

const CROSS = 'M4 4l8 8M12 4l-8 8';
const Sign = ({ path }: { path: string }): React.JSX.Element => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d={path} />
  </svg>
);
const FILE = 'M4 2h5l3 3v9H4zM9 2v3h3';
const FOLDER = 'M2 4h4.5L8 5.5h6V13H2z';
const CLIP = 'M12.6 7.3L7.7 12.2a3 3 0 0 1-4.3-4.3l5.3-5.2a2 2 0 0 1 2.9 2.9L6.5 10.7a1 1 0 0 1-1.4-1.4l4.6-4.6';

/** A picture, whole, over the window: a press anywhere or Escape puts it away. */
export function Whole({ url, name, onClose }: { url: string; name: string; onClose(): void }): React.JSX.Element {
  const box = useRef<HTMLDialogElement>(null);
  const drawOn = use(DrawOn);
  useEffect(() => box.current!.showModal(), []);
  return (
    <dialog ref={box} className="picture-whole" aria-label={name} onClose={onClose} onClick={() => box.current!.close()}>
      <img src={url} alt={name} />
      <div className="picture-whole-row">
        <button type="button" className="btn btn-plain btn-small" autoFocus>
          {tr`關上`}
        </button>
        {drawOn !== null && (
          <button type="button" className="btn btn-confirm btn-small" disabled={drawOn.full} onClick={() => drawOn.begin({ url, name })}>
            {tr`圈出要改的地方`}
          </button>
        )}
        {drawOn?.full === true && <p>{tr`下一句已經附上 ${ATTACHED_MOST} 個東西了，先拿掉一個，才能圈這張圖。`}</p>}
      </div>
    </dialog>
  );
}

/** What is in a picture of the conversation, by its id; null when it is not there any more. */
export type ReadPicture = (id: string) => Promise<Uint8Array<ArrayBuffer> | null>;
/** A small picture that a press shows whole. */
export function Thumb({ picture, read }: { readonly picture: ShownPicture; read: ReadPicture }): React.JSX.Element {
  const { id, type, name } = picture;
  const url = usePicture(id, type, () => read(id));
  const [whole, setWhole] = useState(false);
  if (url === 'gone')
    return (
      <span className="thumb thumb-gone" role="img" aria-label={tr`圖片「${name}」已經不在了`} title={tr`圖片已經不在了`}>
        <Sign path={CROSS} />
      </span>
    );
  return (
    <>
      <button type="button" className="thumb" aria-label={tr`看大圖：${name}`} title={name} disabled={url === null} onClick={() => setWhole(true)}>
        {url !== null && <img src={url} alt="" draggable={false} />}
      </button>
      {whole && <Whole url={url!} name={name} onClose={() => setWhole(false)} />}
    </>
  );
}

/** What went with something the person said. */
export const SaidWith = ({ attached, read }: { attached: readonly Attached[]; read: ReadPicture }): React.JSX.Element => (
  <ul className="said-with" aria-label={tr`附上的東西`}>
    {attached.map((one, at) => (
      <li key={one.is === 'picture' ? one.id : at}>
        {one.is === 'picture' ? (
          <Thumb picture={one} read={read} />
        ) : (
          <span className="with-file">
            <Sign path={FILE} />
            <FilePath file={one} />
          </span>
        )}
      </li>
    ))}
  </ul>
);

/** What waits to be sent, each with a cross that takes it out again. A picture is read from what is to be sent: the page may have let go of what it showed of it. */
export const Waiting = ({ attached, onDetach }: { attached: readonly Attachment[]; onDetach(id: string): void }): React.JSX.Element => (
  <ul className="waiting-with" aria-label={tr`要一起送出的東西`}>
    {attached.map((one) => (
      <li key={one.id} className={one.is === 'picture' ? 'waiting-picture' : 'with-file'}>
        {one.is === 'picture' ? (
          <Thumb picture={{ id: one.id, type: one.type, name: one.name }} read={() => Promise.resolve(one.bytes)} />
        ) : (
          <>
            <Sign path={one.folder ? FOLDER : FILE} />
            <span className="with-name" title={one.name}>
              {one.name}
            </span>
          </>
        )}
        <button type="button" className="with-out" aria-label={tr`拿掉「${one.name}」`} title={tr`拿掉`} onClick={() => onDetach(one.id)}>
          <Sign path={CROSS} />
        </button>
      </li>
    ))}
  </ul>
);

/** The button that lets the person choose files. */
export function ClipButton({ disabled, onFiles }: { disabled: boolean; onFiles(files: readonly File[]): void }): React.JSX.Element {
  const field = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn btn-icon clip-button" aria-label={tr`附上圖片或檔案`} title={tr`附上圖片或檔案，也可以直接貼上，或拖進來`} disabled={disabled} onClick={() => field.current!.click()}>
        <Sign path={CLIP} />
      </button>
      <input
        ref={field}
        type="file"
        multiple
        hidden
        onChange={({ target }) => {
          const files = [...(target.files ?? [])];
          // The same file chosen once more is told of again.
          target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
    </>
  );
}

/** The files in what is pasted. Words that came with them are what was meant: a table copied from a sheet brings a picture of itself along. */
export const filesPasted = (data: Pick<DataTransfer, 'files' | 'getData'>): readonly File[] => (data.getData('text/plain') === '' ? [...data.files] : []);

/** Whether files are held over the chat, and what is to be listened to there for it. `onFiles`: null while nothing can be added. */
export function useDrop(onFiles: ((files: readonly File[]) => void) | null): readonly [boolean, React.HTMLAttributes<HTMLElement>] {
  const [over, setOver] = useState(false);
  const brings = (event: React.DragEvent): boolean => event.dataTransfer.types.includes('Files');
  const isOver = over && onFiles !== null;
  return [
    isOver,
    {
      onDragOver(event) {
        if (!brings(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = onFiles === null ? 'none' : 'copy';
        setOver(true);
      },
      onDragLeave(event) {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOver(false);
      },
      onDrop(event) {
        if (!brings(event)) return;
        event.preventDefault();
        setOver(false);
        onFiles?.([...event.dataTransfer.files]);
      },
    },
  ];
}
