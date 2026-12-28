import { useState } from 'react';
import { branchTrouble, type Why } from '../../domain/chat-view.ts';
import { tr } from '../../words/tr.ts';

/** At the foot of a turn that is over: another conversation begins with all that was said up to here, and this one stays as it is. `onBranch` opens it, and says why where that could not be done. */
export function BranchButton({ turn, onBranch }: { turn: number; onBranch(turn: number): Promise<Why | null> }): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<Why | null>(null);
  return (
    <>
      <button
        type="button"
        className="copy"
        aria-disabled={busy || undefined}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          setWhy(null);
          setWhy(await onBranch(turn).catch((): Why => 'refused'));
          setBusy(false);
        }}
      >
        {busy ? tr`正在另開對話…` : tr`從這裡另開對話`}
      </button>
      <span className="turn-foot-said" role="status">
        {why === null ? '' : branchTrouble(why)}
      </span>
    </>
  );
}
