import { useEffect, useRef } from 'react';
import { changesTo } from '../../domain/handover.ts';
import './change-said.css';
import { sendsBy } from './talk-input.tsx';
import { tr } from '../../words/tr.ts';

/** What the person said last, changed where it stands and sent again. */

/** `words`: what stands in the field; null: it is not being changed. */
export type Change = { readonly words: string | null; onWords(words: string | null): void; onSend(words: string): void };

export const ChangeButton = ({ button, onPress }: { button: React.RefObject<HTMLButtonElement | null>; onPress(): void }): React.JSX.Element => (
  <button ref={button} type="button" className="change-button" aria-label={tr`改一下`} title={tr`改一下`} onClick={onPress}>
    <svg viewBox="0 0 16 16" width="17" height="17" aria-hidden="true">
      <path d="M3.4 12.6l.7-3 6.4-6.4 2.3 2.3-6.4 6.4zM9.2 4.5l2.3 2.3" />
    </svg>
  </button>
);

/** The message as a field with its words in it. `children`: what went with it, which stays as it is. `pressed`: the person has just opened it, and has the keyboard in it; come upon where they left it, it takes that from nothing. */
export function ChangeField({ said, words, pressed, onWords, onSend, children }: { said: string; words: string; pressed: boolean; children: React.ReactNode } & Pick<Change, 'onWords' | 'onSend'>): React.JSX.Element {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!pressed) return;
    field.current!.focus();
    field.current!.setSelectionRange(words.length, words.length);
    // Only as it opens: from then on the cursor is the person's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sends = changesTo(said, words);
  return (
    <div className="said change-said">
      <textarea
        ref={field}
        className="change-field"
        rows={1}
        value={words}
        aria-label={tr`改這句話`}
        maxLength={400_000}
        onChange={(event) => onWords(event.target.value)}
        onKeyDown={(event) => {
          const { key, shiftKey, keyCode } = event;
          const { isComposing } = event.nativeEvent;
          if (key === 'Escape' && !isComposing && keyCode !== 229) {
            event.stopPropagation();
            return onWords(null);
          }
          if (!sendsBy({ key, shiftKey, keyCode, isComposing })) return;
          event.preventDefault();
          if (sends && !event.repeat) onSend(words);
        }}
      />
      {children}
      <div className="change-row">
        <button type="button" className="btn btn-plain btn-small" onClick={() => onWords(null)}>
          {tr`取消`}
        </button>
        <button type="button" className="btn btn-confirm btn-small" disabled={!sends} onClick={() => onSend(words)}>
          {tr`重新送出`}
        </button>
      </div>
    </div>
  );
}
