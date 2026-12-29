import { useEffect, useRef, useState } from 'react';
import type { SkillCheck } from '../../contracts/skill.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { notCheckedWords } from '../../domain/skill-check.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import type { Ask } from './papers.tsx';
import { tr } from '../../words/tr.ts';

/** Having the one who leads read a skill through before the person puts it in. It says what it found, and the yes stays the person's. */

const FOUND: Readonly<Record<Extract<SkillCheck, { verdict: unknown }>['verdict'], string>> = {
  danger: tr`看起來有危險，建議不要裝`,
  careful: tr`裝之前，先知道這幾件事`,
  fine: tr`沒有看到可疑的地方`,
};

/** `onFound`: what came of it. */
export function CheckFirst({ id, ask, onFound }: { readonly id: string; ask: Ask; onFound(check: SkillCheck): void }): React.JSX.Element {
  const [state, setState] = useState<'ready' | 'reading' | SkillCheck>('ready');
  /** It is being read: gone with this page, nobody would hear of it. */
  const reads = useRef(false);
  const stop = (): void => void (reads.current && void ask({ type: 'look-draw-stop' }));
  useEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps
  const read = async (): Promise<void> => {
    setState('reading');
    reads.current = true;
    const reply = await ask({ type: 'skill-check', id });
    reads.current = false;
    const check: SkillCheck = reply.ok ? reply.value : { vendor: null, why: 'unknown' };
    setState(check);
    onFound(check);
  };
  if (typeof state === 'object' && 'verdict' in state) {
    const { vendor, verdict, does, points, whole } = state;
    return (
      <div className="install-check" data-verdict={verdict} role="status">
        <p className="install-check-who">
          <HeadPicture vendor={vendor} size="card" />
          <b>{FOUND[verdict]}</b>
        </p>
        {does !== '' && <p>{does}</p>}
        {points.length > 0 && (
          <ul>
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}
        {!whole && <p>{tr`它太長，或有 ${NAMES[vendor]} 讀不了的檔案，所以只看了一部分。`}</p>}
        <small>{tr`這是 ${NAMES[vendor]} 看過的意見，也可能看漏。不認識是誰寫的，就先不要裝。`}</small>
      </div>
    );
  }
  return (
    <div className="install-check" role="status">
      <p>
        <b>{state === 'reading' ? tr`正在幫你看…` : tr`裝之前，請 AI 先看一遍`}</b>
      </p>
      <p>{typeof state === 'object' ? notCheckedWords(state.why, state.vendor) : tr`主控會把內容讀過一遍，告訴你有沒有危險。它只讀，不會執行，會用一點額度。`}</p>
      <div className="install-row">
        {state === 'reading' ? (
          <button key="stop" type="button" className="btn btn-plain btn-small" onClick={stop}>
            {tr`不看了`}
          </button>
        ) : (
          <button key="read" type="button" className="btn btn-confirm btn-small" onClick={() => void read()}>
            {state === 'ready' ? tr`幫我看` : tr`再看一次`}
          </button>
        )}
      </div>
    </div>
  );
}
