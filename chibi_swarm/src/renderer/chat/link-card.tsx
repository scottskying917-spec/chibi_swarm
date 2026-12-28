import { useCallback, useEffect, useRef, useState } from 'react';
import { tabRound } from '../frame/popover.tsx';
import type { ChatRoom } from './chat-room.ts';
import { useDismiss } from './dismiss.ts';
import { tr } from '../../words/tr.ts';

/** An address from the conversation, whole, before anything is opened. `failed`: it was to be opened, and was not. */
export type LinkStands = 'asks' | 'opening' | 'failed';
export function LinkCard({ url, stands, onOpen, onClose }: { url: string; stands: LinkStands; onOpen(): void; onClose(): void }): React.JSX.Element {
  const card = useRef<HTMLDivElement>(null);
  const not = useRef<HTMLButtonElement>(null);
  useDismiss(card, null, onClose);
  useEffect(() => {
    const before = document.activeElement;
    not.current?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div ref={card} className="link-card" role="dialog" aria-modal="true" aria-label={tr`要打開這個網址嗎？`} tabIndex={-1} onKeyDown={tabRound}>
      <p>{tr`要用瀏覽器打開這個網址嗎？`}</p>
      <pre className="wants-box" tabIndex={0}>
        {url}
      </pre>
      {stands === 'failed' && (
        <p className="talk-note" role="alert">
          {tr`網頁沒有打開，再試一次看看`}
        </p>
      )}
      <div className="link-card-row">
        <button ref={not} type="button" className="btn btn-plain btn-small" onClick={onClose}>
          {tr`不用了`}
        </button>
        <button type="button" className="btn btn-confirm btn-small" aria-disabled={stands === 'opening' || undefined} onClick={() => stands !== 'opening' && onOpen()}>
          {tr`打開`}
        </button>
      </div>
    </div>
  );
}

/** The card for an address, null while there is none, and what puts one there. */
export function useLink(room: Pick<ChatRoom, 'link'>): readonly [React.JSX.Element | null, (url: string) => void] {
  const [link, setLink] = useState<{ readonly url: string; readonly stands: LinkStands } | null>(null);
  const ask = useCallback((url: string) => setLink({ url, stands: 'asks' }), []);
  const card = link !== null && (
    <LinkCard
      url={link.url}
      stands={link.stands}
      onOpen={async () => {
        const going = { ...link, stands: 'opening' } as const;
        setLink(going);
        const opened = await room.link(going.url);
        // Closed meanwhile, it stays closed.
        setLink((was) => (was !== going ? was : opened ? null : { ...going, stands: 'failed' }));
      }}
      onClose={() => setLink(null)}
    />
  );
  return [card || null, ask];
}
