import { useEffect, useEffectEvent, useState } from 'react';
import type { LeftRow } from '../../contracts/app-api.ts';
import { LEFT_WORDS, leftCount, leftSure } from '../../domain/move-words.ts';
import { tr } from '../../words/tr.ts';

export type LeftChatsProps = {
  readonly project: { readonly label: string };
  /** The projects whose folders are not there any more, but for this one. */
  onLeft(): Promise<readonly LeftRow[]>;
  /** Puts the conversations of one of them with this project; whether that was done. */
  onTake(key: string): Promise<boolean>;
};

/** One of them. That its conversations are to go over is asked about first: nobody can tell them apart afterwards. */
export function LeftItem({ row, project, onTake, begins = 'no' }: { row: LeftRow; project: string; onTake(): Promise<boolean>; begins?: 'no' | 'sure' | 'going' | 'failed' }): React.JSX.Element {
  const [stands, setStands] = useState(begins);
  return (
    <li className="chat-left">
      <span className="chat-left-name">{row.label}</span>
      <span className="chat-left-count">{leftCount(row)}</span>
      {stands === 'no' ? (
        <button type="button" className="btn btn-plain btn-small" aria-label={tr`把「${row.label}」的對話接到這裡`} onClick={() => setStands('sure')}>
          {tr`接到這裡`}
        </button>
      ) : (
        <div className="chat-left-sure" role="group" aria-label={tr`把「${row.label}」的對話接到這裡`}>
          <p role="status">{stands === 'failed' ? LEFT_WORDS.failed : leftSure(row, project)}</p>
          <button
            type="button"
            className="btn btn-confirm btn-small"
            aria-disabled={stands === 'going' || undefined}
            onClick={async () => {
              if (stands === 'going') return;
              setStands('going');
              if (!(await onTake())) setStands('failed');
            }}
          >
            {stands === 'going' ? tr`正在接…` : tr`接過來`}
          </button>
          {/* What costs nothing has the keyboard. */}
          <button type="button" className="btn btn-plain btn-small" autoFocus onClick={() => stands !== 'going' && setStands('no')}>
            {tr`取消`}
          </button>
        </div>
      )}
    </li>
  );
}

/** Under the conversations of a project: those that stayed behind with a folder that is not there any more. Nothing where there are none. */
export function LeftChats({ project, onLeft, onTake }: LeftChatsProps): React.JSX.Element | null {
  const [rows, setRows] = useState<readonly LeftRow[]>([]);
  const looks = useEffectEvent(onLeft);
  useEffect(() => {
    let here = true;
    void looks().then((found) => {
      if (here) setRows(found);
    });
    return () => void (here = false);
  }, []);
  if (rows.length === 0) return null;
  return (
    <>
      <p className="chat-list-part">{LEFT_WORDS.part}</p>
      <p className="chat-left-note">{LEFT_WORDS.note}</p>
      <ul aria-label={LEFT_WORDS.part}>
        {rows.map((row) => (
          <LeftItem
            key={row.key}
            row={row}
            project={project.label}
            onTake={async () => {
              const done = await onTake(row.key);
              if (done) setRows((all) => all.filter(({ key }) => key !== row.key));
              return done;
            }}
          />
        ))}
      </ul>
    </>
  );
}
