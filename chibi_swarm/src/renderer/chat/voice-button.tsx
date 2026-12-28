import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Popover } from '../frame/popover.tsx';
import './voice-button.css';
import { tr } from '../../words/tr.ts';

export type VoiceButtonProps = {
  /** What is written in the input just now: with the first words there what is said here is out of the way. */
  draft: string;
  /** Nothing can be written there. */
  disabled: boolean;
  /** The person knows who listens: they have said yes to it once. */
  known: boolean;
  onKnown(): void;
  /** The keyboard goes to the input: what Windows hears is written where it is. */
  onField(): void;
  /** Has Windows listen. False: it could not be asked to. */
  onVoice(): Promise<boolean>;
};

/** At the input, for whoever would rather say it: it opens Windows' own voice typing there. What is said goes to Windows and never through the app; that is told before the first time. */
export function VoiceButton({ draft, disabled, known, onKnown, onField, onVoice }: VoiceButtonProps): React.JSX.Element {
  const [asks, setAsks] = useState(false);
  /** How the last press goes, and what was written when Windows was there. */
  const [stands, setStands] = useState<{ readonly is: 'opening' | 'failed' } | { readonly is: 'open'; readonly draft: string } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const written = useRef(draft);
  useEffect(() => void (written.current = draft), [draft]);
  const opens = (): void => {
    onField();
    // A second press while the first is on its way would switch it off again.
    if (stands?.is === 'opening') return;
    setStands({ is: 'opening' });
    void onVoice()
      .catch(() => false)
      .then((open) => setStands(open ? { is: 'open', draft: written.current } : { is: 'failed' }));
  };
  const isOver = stands === null || disabled || (stands.is === 'open' && stands.draft !== draft);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="voice-button"
        aria-label={tr`用說的`}
        title={tr`用說的：打開 Windows 的語音輸入，說的話會變成字`}
        disabled={disabled}
        aria-busy={stands?.is === 'opening'}
        {...(!known && { 'aria-haspopup': 'dialog', 'aria-expanded': asks })}
        // The input keeps the keyboard, as Windows writes where that is.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => (known ? opens() : setAsks(!asks))}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.8a2.2 2.2 0 0 1 2.2 2.2v3.6a2.2 2.2 0 0 1-4.4 0V4A2.2 2.2 0 0 1 8 1.8zM3.6 7.4a4.4 4.4 0 0 0 8.8 0M8 11.8v2.4M5.8 14.2h4.4" />
        </svg>
      </button>
      {asks && !disabled && (
        <Popover at={button} edge="right" label={tr`用說的`} role="dialog" className="voice-asks" onClose={() => setAsks(false)}>
          <p>{tr`這裡用的是 Windows 內建的語音輸入。你說的話由 Windows 傳到微軟辨識成文字，不會經過 Chibi Swarm。`}</p>
          <p>{tr`聽哪種語言，照 Windows 現在的輸入法。`}</p>
          <button
            type="button"
            className="btn btn-confirm"
            onClick={() => {
              onKnown();
              setAsks(false);
              opens();
            }}
          >
            {tr`知道了，開始說`}
          </button>
        </Popover>
      )}
      {/* Always there, so that what comes into it is read out. */}
      <div role="status">{!isOver && <VoiceNote is={stands.is} onClose={() => setStands((now) => (now?.is === 'opening' ? now : null))} />}</div>
    </>
  );
}

/** Over the input, how it goes on from here. It is gone with the first words, with Escape, or with any press, which does what it is for all the same. */
function VoiceNote({ is, onClose }: { is: 'opening' | 'open' | 'failed'; onClose(): void }): React.JSX.Element {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    const over = (): void => close();
    const byKey = (event: KeyboardEvent): void => void (event.key === 'Escape' && close());
    window.addEventListener('pointerdown', over);
    window.addEventListener('keydown', byKey);
    return () => {
      window.removeEventListener('pointerdown', over);
      window.removeEventListener('keydown', byKey);
    };
  }, []);
  return (
    <div className="voice-note">
      {is === 'opening' && <p>{tr`正在打開語音輸入…`}</p>}
      {is === 'open' && (
        <>
          <p>{tr`等螢幕上出現麥克風的小視窗，就可以說了。`}</p>
          <small>{tr`說的話會出現在輸入框裡。小視窗沒出現的話，同時按鍵盤的 Windows 鍵和 H。`}</small>
        </>
      )}
      {is === 'failed' && (
        <>
          <p>{tr`沒辦法自動打開語音輸入。`}</p>
          <small>{tr`點一下輸入框，再同時按鍵盤的 Windows 鍵和 H，就可以用說的。`}</small>
        </>
      )}
    </div>
  );
}
