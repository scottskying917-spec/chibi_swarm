import type { Vendor } from '../../contracts/activity.ts';
import type { NewModel } from '../../contracts/app-api.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { HeadPicture } from './room-toolbar.tsx';
import './model-notice.css';
import { tr } from '../../words/tr.ts';

/** How many models are named; of more it is only said how many there are. */
const NAMED_MOST = 2;

/** The notice in a sentence, up to the board's name. */
export function noticeWords(models: readonly NewModel[]): string {
  const who = [...new Set(models.map((one) => one.vendor))].map((vendor) => NAMES[vendor]).join(tr`、`);
  const which = models.length > NAMED_MOST ? tr`${models.length} 個` : models.map((one) => one.label).join(tr`、`);
  return tr`${who} 有新模型囉（${which}），可到`;
}

/** A card at the room's bottom left, of one of the four. A press on it leads somewhere. */
function Notice({ vendor, onGo, onClose, children }: { vendor: Vendor; onGo(): void; onClose?: (() => void) | undefined; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className={`model-notice vendor-${vendor}`} role="status">
      <button type="button" className="model-notice-go" onClick={onGo}>
        <HeadPicture vendor={vendor} size="card" />
        <span>{children}</span>
      </button>
      {onClose !== undefined && (
        <button type="button" className="model-notice-close" aria-label={tr`關上通知`} title={tr`關上`} onClick={onClose}>
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      )}
    </div>
  );
}

/** One of the vendors has a model it did not have before. It leads to the board, where that can be given a seat. */
export function ModelNotice({ models, onBoard, onClose }: { models: readonly NewModel[]; onBoard(): void; onClose(): void }): React.JSX.Element | null {
  const vendor: Vendor | undefined = models[0]?.vendor;
  if (vendor === undefined) return null;
  return (
    <Notice vendor={vendor} onGo={onBoard} onClose={onClose}>
      {noticeWords(models)}
      <strong>{tr`分工板`}</strong>{tr`設定！`}
    </Notice>
  );
}

/** Something was being made for the person, a character, what one does, or a room, and that is over. */
export const DrawnNotice = ({ vendor, words, onLooks, onClose }: { vendor: Vendor; words: string; onLooks(): void; /** Not there: it waits for a word of the person's, and is gone with that. */ onClose?: (() => void) | undefined }): React.JSX.Element => (
  <Notice vendor={vendor} onGo={onLooks} onClose={onClose}>
    {tr`${words}‖後面接去看看`}
    <strong>{tr`去看看`}</strong>
  </Notice>
);

/** One of the four is being got ready, or was and is not: it goes on while the person is in the office. It leads to where that is seen to; what is over can be put away. */
export const SetupNotice = ({ vendor, words, onSetup, onClose }: { vendor: Vendor; words: string; onSetup(): void; onClose?: (() => void) | undefined }): React.JSX.Element => (
  <Notice vendor={vendor} onGo={onSetup} onClose={onClose}>
    {tr`${words}，`}<strong>{tr`去看看`}</strong>
  </Notice>
);
