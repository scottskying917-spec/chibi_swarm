import { useEffect, useRef, useState } from 'react';
import { PHRASE_MOST, PHRASES_MOST, type Phrase } from '../../contracts/phrases.ts';
import { notKept, phraseChanged, phraseWords, withoutPhrase, withPhrase } from '../../domain/phrases.ts';
import { Popover } from '../frame/popover.tsx';
import './phrases.css';
import { tr } from '../../words/tr.ts';

/** The sentences the person says often (「常用的話」): a button at the input, and the list it opens. */

export type PhrasesProps = {
  phrases: readonly Phrase[];
  /** What is written in the input just now. */
  draft: string;
  /** Nothing can be written there. */
  disabled: boolean;
  /** Puts one into the input. */
  onPut(words: string): void;
  /** All of them, as they are to be from now on; whether that was kept. */
  onSave(phrases: readonly Phrase[]): Promise<boolean>;
};

const NOT_KEPT: Readonly<Record<NonNullable<ReturnType<typeof notKept>>, string>> = {
  long: tr`太長了，一句最多 ${PHRASE_MOST} 個字。`,
  there: tr`這句已經在裡面了。`,
  full: tr`已經有 ${PHRASES_MOST} 句了，先刪掉一句才能再存。`,
};
const PEN = 'M3 13l.6-2.8L10.7 3a1.4 1.4 0 0 1 2.1 2.1L5.8 12.4zM9.5 4.4l2.1 2.1';
const BIN = 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v3.5M9 7v3.5';
const Icon = ({ path }: { path: string }): React.JSX.Element => (
  <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
    <path d={path} />
  </svg>
);

/** One being changed, in its own place. */
function PhraseField({ all, one, onDone }: { all: readonly Phrase[]; one: Phrase; onDone(words: string | null): void }): React.JSX.Element {
  const [words, setWords] = useState(phraseWords(one));
  const why = notKept(all, words, one.id);
  return (
    <div className="phrase-change">
      <textarea aria-label={tr`改這句話`} rows={2} maxLength={PHRASE_MOST} autoFocus value={words} onFocus={(event) => event.target.select()} onChange={(event) => setWords(event.target.value)} />
      {why !== null && <p className="popover-note">{NOT_KEPT[why]}</p>}
      <div className="phrase-row">
        <button type="button" className="btn btn-plain btn-small" onClick={() => onDone(null)}>
          {tr`取消`}
        </button>
        <button type="button" className="btn btn-confirm btn-small" disabled={words.trim() === '' || why !== null} onClick={() => onDone(words)}>
          {tr`存起來`}
        </button>
      </div>
    </div>
  );
}

type Turned = { readonly id: string; readonly is: 'change' | 'sure' } | null;
/** What is in the list. `turned`: the one that is being changed, or that the person is asked about before it goes. */
export function PhraseList({ phrases, draft, turned, failed, saving, onTurned, onPut, onChange }: Pick<PhrasesProps, 'phrases' | 'draft' | 'onPut'> & { turned: Turned; failed: boolean; /** The last change is on its way: the next one is made to what comes of it. */ saving: boolean; onTurned(turned: Turned): void; onChange(phrases: readonly Phrase[]): void }): React.JSX.Element {
  const list = useRef<HTMLUListElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  // What was changed or asked about is a row again: the keyboard goes on there, or at the first one where it is gone.
  const was = useRef<Turned>(null);
  useEffect(() => {
    if (turned === null && was.current !== null) {
      const rows = [...(list.current?.querySelectorAll<HTMLElement>('.phrase-put') ?? [])];
      (rows.find((row) => row.dataset.phrase === was.current!.id) ?? rows[0] ?? keep.current ?? list.current?.closest<HTMLElement>('[role="dialog"]'))?.focus();
    }
    was.current = turned;
  }, [turned]);
  const count = useRef(phrases.length);
  // One more is at the end: it is to be seen that it is there.
  useEffect(() => {
    if (phrases.length > count.current) list.current!.scrollTop = list.current!.scrollHeight;
    count.current = phrases.length;
  }, [phrases.length]);
  const why = notKept(phrases, draft);
  return (
    <>
      <p className="phrases-head">
        {tr`常用的話`}
        <small>{tr`按一下就放進輸入框，不會直接送出`}</small>
      </p>
      {phrases.length === 0 ? (
        <p className="popover-note phrases-none">{tr`還沒有常用的話。在輸入框寫一句，再回來這裡存。`}</p>
      ) : (
        <ul ref={list} className="phrases-list">
          {phrases.map((one) => {
            const words = phraseWords(one);
            if (turned?.id === one.id && turned.is === 'change') {
              return (
                <li key={one.id}>
                  <PhraseField
                    all={phrases}
                    one={one}
                    onDone={(next) => {
                      onTurned(null);
                      if (next !== null) onChange(phraseChanged(phrases, one.id, next));
                    }}
                  />
                </li>
              );
            }
            if (turned?.id === one.id) {
              return (
                <li key={one.id} className="phrase-sure" role="group" aria-label={tr`要刪除這句嗎？`}>
                  <p>{words}</p>
                  <div className="phrase-row">
                    <b>{tr`要刪除這句嗎？`}</b>
                    <button type="button" className="btn btn-plain btn-small" autoFocus onClick={() => onTurned(null)}>
                      {tr`取消`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-reject btn-small"
                      onClick={() => {
                        onTurned(null);
                        onChange(withoutPhrase(phrases, one.id));
                      }}
                    >
                      {tr`刪除`}
                    </button>
                  </div>
                </li>
              );
            }
            return (
              <li key={one.id} className="phrase">
                <button type="button" className="phrase-put" data-phrase={one.id} title={words} onClick={() => onPut(words)}>
                  <span>{words}</span>
                </button>
                <button type="button" className="phrase-act" disabled={saving} aria-label={tr`改「${words}」`} title={tr`改這句話`} onClick={() => onTurned({ id: one.id, is: 'change' })}>
                  <Icon path={PEN} />
                </button>
                <button type="button" className="phrase-act" disabled={saving} aria-label={tr`刪除「${words}」`} title={tr`刪除`} onClick={() => onTurned({ id: one.id, is: 'sure' })}>
                  <Icon path={BIN} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {failed && (
        <p className="popover-note phrases-failed" role="alert">
          {tr`沒有存起來，等一下再試一次。`}
        </p>
      )}
      {draft.trim() !== '' && (
        <>
          <button ref={keep} type="button" className="popover-item phrases-keep" disabled={saving || why !== null} onClick={() => onChange(withPhrase(phrases, crypto.randomUUID(), draft))}>
            {tr`＋ 把現在寫的存成常用的話`}
          </button>
          {why !== null && <p className="popover-note">{NOT_KEPT[why]}</p>}
        </>
      )}
    </>
  );
}

export function PhrasesButton({ phrases, draft, disabled, onPut, onSave }: PhrasesProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [turned, setTurned] = useState<Turned>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const show = (next: boolean): void => {
    setOpen(next);
    setTurned(null);
    setFailed(false);
  };
  return (
    <>
      <button ref={button} type="button" className="btn btn-icon phrases-button" aria-label={tr`常用的話`} title={tr`常用的話：按一句就放進輸入框`} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => show(!open)}>
        <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
          <path d="M3.4 2.6h9.2a1.4 1.4 0 0 1 1.4 1.4v5.6a1.4 1.4 0 0 1-1.4 1.4H7.6L4.6 13.6V11H3.4A1.4 1.4 0 0 1 2 9.6V4a1.4 1.4 0 0 1 1.4-1.4zM5 5.5h6M5 8h3.6" />
        </svg>
      </button>
      {open && (
        <Popover
          at={button}
          edge="left"
          label={tr`常用的話`}
          role="dialog"
          className="phrases"
          onClose={() => show(false)}
          // Escape leaves what is being changed, or asked about, before it closes the list.
          onEscape={() => {
            if (turned === null) return false;
            setTurned(null);
            return true;
          }}
        >
          <PhraseList
            phrases={phrases}
            draft={draft}
            turned={turned}
            failed={failed}
            saving={saving}
            onTurned={setTurned}
            onPut={(words) => {
              show(false);
              onPut(words);
            }}
            onChange={(next) => {
              setFailed(false);
              setSaving(true);
              void onSave(next).then((kept) => {
                setFailed(!kept);
                setSaving(false);
              });
            }}
          />
        </Popover>
      )}
    </>
  );
}
