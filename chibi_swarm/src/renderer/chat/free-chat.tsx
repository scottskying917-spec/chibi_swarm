import { useState } from 'react';
import { tr } from '../../words/tr.ts';

/** The way to a chat for whoever has no folder to choose (「先聊聊，不選資料夾」): on the page that has no project yet, and as an `item` of the menu that adds one. `onFree`: makes the project and shows its chat; false where that could not be done. */
export function FreeChat({ item = false, onFree }: { item?: boolean; onFree(): Promise<boolean> }): React.JSX.Element {
  const [stands, setStands] = useState<'begins' | 'going' | 'blocked'>('begins');
  return (
    <>
      <button
        type="button"
        {...(item ? { className: 'popover-item', role: 'menuitem' } : { className: 'btn btn-confirm' })}
        aria-disabled={stands === 'going' || undefined}
        onClick={async () => {
          if (stands === 'going') return;
          setStands('going');
          setStands((await onFree().catch(() => false)) ? 'begins' : 'blocked');
        }}
      >
        {tr`先聊聊，不選資料夾`}
      </button>
      {stands === 'blocked' && (
        <p className={item ? 'popover-note' : 'chat-empty-more'} role="status">
          {tr`準備不了聊天用的資料夾。請按上方的「＋」，用「選一個資料夾…」自己選一個，就能開始聊。`}
        </p>
      )}
    </>
  );
}
