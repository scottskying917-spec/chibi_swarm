import { useState } from 'react';
import type { FileNow, FileTrouble, Ticked, Way, Went } from '../../contracts/undo.ts';
import { askedFor, backWords, BUSY_WORDS, canGoForth, canTick, changedLine, FAILED_WORDS, GONE_WORDS, GROUP_WORDS, groupsOf, NOT_KEPT_WORDS, tickedFirst, TROUBLE_WORDS, wentWords, type Group } from '../../domain/changed-files.ts';
import type { Part } from '../../domain/chat-view.ts';
import './changed-card.css';
import { FilePath } from './wants.tsx';
import { tr } from '../../words/tr.ts';

/** The files a turn changed, on one line that opens to all of them; and there they can be put back to how they were before it (「回到改之前」), and forth again. */

type Refused = 'busy' | 'gone' | 'failed';
export type FilesActs = {
  /** How the files of a turn are now. */
  onFiles(turn: number): Promise<readonly FileNow[] | Refused>;
  onFilesGo(turn: number, way: Way, files: readonly Ticked[]): Promise<Went | Refused>;
};
type Changed = Extract<Part, { is: 'changed' }>;

const REFUSED: Readonly<Record<Refused, string>> = { busy: BUSY_WORDS, gone: GONE_WORDS, failed: FAILED_WORDS };
export const CHANGES = { added: tr`新增‖檔案`, modified: tr`修改‖檔案`, deleted: tr`刪除‖檔案` } as const;

type GroupProps = {
  group: Group;
  ticked: ReadonlySet<string>;
  /** Why those that were left as they are were, the last time. */
  left: ReadonlyMap<string, FileTrouble>;
  fixed: boolean;
  onTick(paths: readonly string[], on: boolean): void;
};
/** The files that stand together, each on its line, with a box where it can be ticked. */
export function FileGroup({ group: { name, files }, ticked, left, fixed, onTick }: GroupProps): React.JSX.Element {
  const ticks = canTick(name);
  const all = files.every(({ path }) => ticked.has(path));
  return (
    <section className={`changed-group changed-${name}`} aria-label={GROUP_WORDS[name]}>
      <h4>
        <span>{GROUP_WORDS[name]}</span>
        {ticks && files.length > 1 && (
          <button type="button" className="changed-all" disabled={fixed} onClick={() => onTick(files.map(({ path }) => path), !all)}>
            {all ? tr`全不選` : tr`全選`}
          </button>
        )}
      </h4>
      <ul>
        {files.map((file) => {
          const why = left.get(file.path) ?? (name === 'no' ? file.no : null);
          const note = why !== null ? TROUBLE_WORDS[why] : ticks ? backWords(file) : null;
          const line = (
            <>
              {file.change !== null && <b className={`file-did file-${file.change}`}>{CHANGES[file.change]}</b>}
              <FilePath file={{ path: file.path, inProject: true }} opens={file.change !== 'deleted'} />
              {note !== null && <small className={why !== null ? 'changed-why' : undefined}>{note}</small>}
            </>
          );
          return (
            <li key={file.path}>
              {ticks ? (
                <label>
                  <input type="checkbox" checked={ticked.has(file.path)} disabled={fixed} onChange={({ target }) => onTick([file.path], target.checked)} />
                  <span>{line}</span>
                </label>
              ) : (
                <span>{line}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const NONE: ReadonlyMap<string, FileTrouble> = new Map();

export function ChangedCard({ part, turn, acts }: { part: Changed; turn: number; acts: FilesActs }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  /** How the files are now; null: not known yet. */
  const [now, setNow] = useState<readonly FileNow[] | Refused | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [left, setLeft] = useState(NONE);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const { kept } = part;
  const groups = typeof now === 'string' || now === null ? [] : groupsOf(part, now);

  async function look(): Promise<void> {
    setNow(null);
    setLeft(NONE);
    setSaid(null);
    const came = await acts.onFiles(turn).catch((): Refused => 'failed');
    setNow(came);
    if (typeof came !== 'string') setTicked(new Set(tickedFirst(groupsOf(part, came))));
  }
  async function go(way: Way, files: readonly Ticked[]): Promise<void> {
    setBusy(true);
    setSaid(null);
    const came = await acts.onFilesGo(turn, way, files).catch((): Refused => 'failed');
    setBusy(false);
    if (typeof came === 'string') {
      if (came === 'gone') setNow(came);
      return setSaid(REFUSED[came]);
    }
    setNow(came.files);
    setLeft(new Map(came.not.map(({ path, why }) => [path, why])));
    setSaid(wentWords(came, way));
    // What stays ticked was asked for and did not go; one that has changed since is the person's to tick anew.
    const still = new Set(came.not.filter(({ why }) => why !== 'later').map(({ path }) => path));
    setTicked(way === 'back' ? still : new Set(tickedFirst(groupsOf(part, came.files))));
  }

  const asked = askedFor(groups, ticked);
  const forth = canGoForth(groups);
  return (
    <div className="fold steps changed">
      <button
        type="button"
        className="fold-line"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (!open && kept === 'yes') void look();
        }}
      >
        <span className="fold-words">{changedLine(part)}</span>
        {kept === 'yes' && !open && part.files.length > 0 && <span className="fold-count">{tr`可以回到改之前`}</span>}
        <svg className="fold-arrow" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
          <path d="M3 6l5 5 5-5" />
        </svg>
      </button>
      {open && (
        <div className="fold-more">
          {kept !== 'yes' || now === 'gone' ? (
            <>
              {part.files.length > 0 && (
                <ul className="step-lines changed-list">
                  {part.files.map((file) => (
                    <li key={file.path} className="step-line">
                      {file.change !== null && <b className={`file-did file-${file.change}`}>{CHANGES[file.change]}</b>}
                      <FilePath file={{ path: file.path, inProject: true }} opens={file.change !== 'deleted'} />
                    </li>
                  ))}
                </ul>
              )}
              <p className="talk-quiet">{kept !== 'yes' ? NOT_KEPT_WORDS[kept] : GONE_WORDS}</p>
            </>
          ) : now === null ? (
            <p className="talk-quiet">{tr`正在看檔案現在的樣子…`}</p>
          ) : typeof now === 'string' ? (
            <p className="talk-quiet">{REFUSED[now]}</p>
          ) : (
            <>
              <div className="changed-list">
                {groups.map((group) => (
                  <FileGroup
                    key={group.name}
                    group={group}
                    ticked={ticked}
                    left={left}
                    fixed={busy}
                    onTick={(paths, on) => {
                      const next = new Set(ticked);
                      for (const path of paths) if (on) next.add(path); else next.delete(path);
                      setTicked(next);
                      setSaid(null);
                    }}
                  />
                ))}
              </div>
              {part.more > 0 && <p className="talk-quiet">{tr`還有 ${part.more} 個沒有列出來，也不會動到。`}</p>}
              <div className="better-go">
                {groups.some(({ name }) => canTick(name)) && (
                  <button type="button" className="btn btn-confirm" disabled={busy || asked.length === 0} onClick={() => void go('back', asked)}>
                    {asked.length === 0 ? tr`勾選的回到改之前` : tr`勾選的 ${asked.length} 個回到改之前`}
                  </button>
                )}
                {forth.length > 0 && (
                  <button type="button" className="btn btn-plain" disabled={busy} onClick={() => void go('forth', forth)}>
                    {tr`${forth.length} 個換回改過的`}
                  </button>
                )}
                <span role="status">{busy ? tr`正在換…` : (said ?? '')}</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
