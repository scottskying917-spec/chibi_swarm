import { useEffect, useId, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { OwnSay } from '../../contracts/own-settings.ts';
import { isOwnShown, NOT_WHOLE, OWN_KIND_WORDS, OWN_LINES, ownGroups, placeWords, shutWords, TRUST_WORDS } from '../../domain/brings-words.ts';
import type { Brings } from './brings.ts';
import './brings-card.css';
import { tr } from '../../words/tr.ts';

/**
 * Over the chat: that the project brings settings along that act by themselves, and are shut. Its list says each of
 * them, and there the person leaves them shut or lets them be used. What costs nothing is the button that stands out.
 */
export function BringsCard({ brings, lead, shutOut }: { brings: Brings; lead: Vendor; /** The last message, when it was not taken because of them. */ shutOut: string | null }): React.JSX.Element | null {
  const { own, open, onOpen, onSay, onAgain } = brings;
  const [doing, setDoing] = useState<'nothing' | 'saying' | 'failed'>('nothing');
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  // Opened from the project's menu, which is gone by then: whoever uses the keyboard goes on here.
  useEffect(() => {
    if (open) list.current?.focus();
  }, [open]);
  // They can have come since they were last looked for, and what the message says points here.
  useEffect(() => {
    if (shutOut !== null) onAgain();
  }, [shutOut, onAgain]);
  if (own === null || own.state === 'none' || !(open || isOwnShown(own, lead))) return null;
  const isUsed = own.state === 'used';
  const say = async (word: OwnSay): Promise<void> => {
    if (doing === 'saying') return;
    setDoing('saying');
    const kept = await onSay(word);
    setDoing(kept ? 'nothing' : 'failed');
    if (kept) onOpen(false);
  };
  return (
    <section className="brings" data-state={own.state} aria-label={tr`專案自己帶的設定`}>
      <div className="brings-head">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M8 1.6 13.4 3.6V7.6C13.4 11 11.2 13.4 8 14.6 4.8 13.4 2.6 11 2.6 7.6V3.6ZM8 5v3.4M8 10.9v.1" />
        </svg>
        <p>{OWN_LINES[own.state]}</p>
        <button type="button" className="btn btn-plain btn-small" aria-expanded={open} aria-controls={id} onClick={() => onOpen(!open)}>
          {open ? tr`收起來‖清單` : tr`看內容`}
        </button>
      </div>
      {open && (
        <div ref={list} id={id} className="brings-list" tabIndex={-1} role="group" aria-label={tr`這些設定會做什麼`}>
          <div className="brings-things">
            {ownGroups(own.things).map((group) => (
              <div key={group.vendor}>
                <h4>{group.name}</h4>
                <ul>
                  {group.things.map((thing, at) => (
                    <li key={at}>
                      <p>{OWN_KIND_WORDS[thing.kind]}</p>
                      {thing.words.map((word, place) => (
                        <code key={place}>{word}</code>
                      ))}
                      <p className="brings-place">{tr`寫在 ${placeWords(thing.file)}`}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {own.more > 0 && <p>{tr`還有 ${own.more} 項沒有列出來。`}</p>}
          </div>
          <p className="brings-note">{isUsed ? TRUST_WORDS : shutWords(own)}</p>
          {!isUsed && <p className="brings-note">{own.mark === null ? NOT_WHOLE : TRUST_WORDS}</p>}
          <div className="brings-acts">
            {isUsed ? (
              <>
                <button type="button" className="btn btn-confirm btn-small" onClick={() => void say('leave')}>
                  {tr`關掉`}
                </button>
                <button type="button" className="btn btn-plain btn-small" onClick={() => onOpen(false)}>
                  {tr`繼續開著`}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-confirm btn-small" onClick={() => void say('leave')}>
                  {tr`先關著`}
                </button>
                {own.mark !== null && (
                  <button type="button" className="btn btn-plain btn-small" onClick={() => void say('use')}>
                    {tr`信任這個專案，打開`}
                  </button>
                )}
              </>
            )}
          </div>
          {doing === 'failed' && (
            <p className="brings-note" role="alert">
              {tr`沒有做成：內容可能剛剛又變了，再看一次上面列的。`}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
