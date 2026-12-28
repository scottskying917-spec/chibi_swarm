import { useState } from 'react';
import type { Applied, Better, BoardChange } from '../../contracts/better.ts';
import { changeWords, headOf, noteOf, startsTicked } from '../../domain/better.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { Made } from './better-acts.ts';
import './discussion.css';
import './better-card.css';
import { sentences, tr } from '../../words/tr.ts';

/**
 * Changes to the board, in the conversation, that are made once the person has ticked them: what a meeting over how the
 * work could go better came to (「怎麼讓大家更有效率」), with what was counted, or what they asked for in their own words.
 */

const SAID: Readonly<Record<Made, string | null>> = {
  done: null,
  some: tr`沒改的那幾項，是已經那樣了、現在的分工板上沒有那一席，或是放不下了。`,
  same: tr`分工板上已經是這樣了，沒有東西要改。`,
  elsewhere: tr`現在用的分工板上沒有這幾個席位，所以沒有改。可能是換了範本，或改過名字。`,
  full: tr`分工板上放不下了。先到分工板拿掉幾個席位，再套用。`,
  other: tr`這些是替另一張分工板排的，所以沒有改。換回那一張再套用，或在聊天裡再說一次。`,
  gone: tr`那張分工板已經刪掉了，沒有東西可以換回來。`,
  touched: tr`這幾個席位你後來又改過，不能直接換回來。要改的話，到分工板上改。`,
  untold: tr`分工板已經改了，只是這張卡片沒有記下來。到分工板看看現在的樣子，要改回來就在那裡改。`,
  overtaken: tr`這次的改動沒有記到這張卡片上；這段時間分工板又有別的改動，所以沒有把它改回去。到分工板看看現在的樣子，要改回來就在那裡改。`,
  failed: tr`沒有成功，請再按一次。`,
};

const Change = ({ change, ticked, fixed, onTick }: { change: BoardChange; ticked: boolean; fixed: boolean; onTick(): void }): React.JSX.Element => {
  const note = noteOf(change);
  return (
    <li>
      <label className="better-change">
        <input type="checkbox" checked={ticked} disabled={fixed} onChange={onTick} />
        <span>
          <b>{changeWords(change)}</b>
          {change.why !== null && <span>{change.why}</span>}
          {note !== null && <span>{note}</span>}
          {change.against !== null && <span className="better-against">{tr`${NAMES[change.against.who]} 不同意：${change.against.words}`}</span>}
        </span>
      </label>
    </li>
  );
};

export type BetterCardProps = {
  better: Better;
  applied: Applied | null;
  /** The turn is over: until then the one who leads may still put it right. */
  over: boolean;
  /** Makes those at these places, or none of them. */
  onMake(ticked: readonly number[]): Promise<Made>;
  onBack(applied: Applied): Promise<Made>;
};

export function BetterCard({ better, applied, over, onMake, onBack }: BetterCardProps): React.JSX.Element {
  const { changes, counts, few } = better;
  const asked = better.asked === true;
  const [ticked, setTicked] = useState<ReadonlySet<number>>(() => new Set(changes.flatMap((one, at) => (startsTicked(one, asked) ? [at] : []))));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const made = applied !== null && applied.which.length > 0 ? applied : null;
  const does = async (what: () => Promise<Made>): Promise<void> => {
    setBusy(true);
    setSaid(null);
    const came = await what().catch((): Made => 'failed');
    setBusy(false);
    setSaid(SAID[came]);
  };
  const shows = made === null ? ticked : new Set(made.which);
  return (
    <section className="talk-card better" aria-label={asked ? tr`分工板的改動` : tr`建議的改動`}>
      <h3>{headOf(better)}</h3>
      {!asked && (
        <>
          <p className="better-aside">{sentences(tr`最近 30 天的次數，由程式自己數的。`, few && tr`次數還很少，先用一陣子再開一次會比較準。`)}</p>
          <ul className="better-counts" aria-label={tr`最近 30 天`}>
            {counts.map(({ times, words }) => (
              <li key={words}>
                <b>{tr`${times} 次`}</b>
                {words}
              </li>
            ))}
          </ul>
        </>
      )}
      {changes.length > 0 && (
        <>
          <h4>{made !== null ? tr`已經改好了，下一句話開始照新的分工` : asked ? tr`還沒改，按「套用」才會改` : tr`想改哪幾項？勾起來的才會改`}</h4>
          <ul className="better-changes">
            {changes.map((change, at) => (
              <Change
                key={at}
                change={change}
                ticked={shows.has(at)}
                fixed={made !== null || busy}
                onTick={() => {
                  const next = new Set(ticked);
                  if (!next.delete(at)) next.add(at);
                  setTicked(next);
                  setSaid(null);
                }}
              />
            ))}
          </ul>
          <div className="better-go">
            {made === null ? (
              <>
                <button type="button" className="btn btn-confirm" disabled={!over || busy || ticked.size === 0} onClick={() => void does(() => onMake([...ticked].toSorted((a, b) => a - b)))}>
                  {tr`套用勾選的 ${ticked.size} 項`}
                </button>
                {applied === null && (
                  <button type="button" className="btn btn-plain" disabled={!over || busy} onClick={() => void does(() => onMake([]))}>
                    {tr`先不用`}
                  </button>
                )}
              </>
            ) : made.copied === true ? (
              <p className="talk-quiet">{tr`這是從另一個對話帶過來的。想復原，請到原本的那個對話裡按。`}</p>
            ) : (
              <button type="button" className="btn btn-plain" disabled={busy} onClick={() => void does(() => onBack(made))}>
                {tr`復原`}
              </button>
            )}
            <span role="status">{said ?? (made === null && applied !== null ? tr`分工板沒有改。想改的時候，隨時可以套用。` : '')}</span>
          </div>
        </>
      )}
    </section>
  );
}
