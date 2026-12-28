import { createContext, useContext, useState } from 'react';
import type { Mode } from '../../contracts/chat.ts';
import type { Later, Laters } from '../../contracts/later.ts';
import { ALONE_WORDS, dayWords, whenWords } from '../../domain/queue-words.ts';
import './discussion.css';
import './later-card.css';
import { tr } from '../../words/tr.ts';

/**
 * What the person wants said at another time, in the conversation, as they told the one who leads: it is arranged once
 * they press the button. Whether it is, the list of those that wait there tells, where each has the same name as here.
 */

/**
 * Those that wait in the conversation on the screen, by their ids, and what the models may do in it. `last`: the turn with
 * the newest of these cards, the only one that can be pressed: what was said since holds.
 */
export const LaterThere = createContext<{ readonly there: ReadonlySet<string>; readonly mode: Mode; readonly last: number | null }>({ there: new Set(), mode: 'ask', last: null });

export type Arranged = 'done' | 'full' | 'past' | 'not-kept' | 'failed';
const SAID: Readonly<Record<Arranged, string>> = {
  done: '',
  full: tr`這個對話已經排滿了。先在輸入框上面拿掉幾句，再按一次。`,
  past: tr`時間已經過了。跟他們說一個新的時間，再排一次。`,
  'not-kept': tr`沒能存進這台電腦。看看硬碟是不是滿了，再按一次。`,
  failed: tr`沒有成功，請再按一次。`,
};

const Line = ({ one: { text, at, every }, now, off = false }: { one: Later; now: number; off?: boolean }): React.JSX.Element => (
  <li data-off={off ? '' : undefined}>
    <b>{every === 'once' ? dayWords(at, now) : whenWords({ is: 'at', at, every }, false, now)}</b>
    <span>{text}</span>
    {off ? <small>{tr`不再送`}</small> : every !== 'once' && Date.parse(at) > now && <small>{tr`第一次是 ${dayWords(at, now)}`}</small>}
  </li>
);

/** `turn.over`: until then the one who leads may still put it right. */
export function LaterCard({ laters: { puts, takes }, turn, onLater }: { laters: Laters; turn: { readonly number: number | null; readonly over: boolean }; onLater(laters: Laters): Promise<Arranged> }): React.JSX.Element {
  const { there, mode, last } = useContext(LaterThere);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Arranged>('done');
  const now = Date.now();
  const isPast = ({ at, every }: Later): boolean => every === 'once' && Date.parse(at) <= now;
  const open: Laters = { puts: puts.filter((one) => !there.has(one.id)), takes: takes.filter((one) => there.has(one.id)) };
  // All of it is arranged, or nothing: with the time of one of them over it takes another card.
  const isLate = open.puts.some(isPast);
  const isOpen = turn.number === last && !isLate && open.puts.length + open.takes.length > 0;
  const isSet = puts.some((one) => there.has(one.id));
  const headOff = (): string => (isOpen ? tr`要取消這些嗎？` : open.takes.length > 0 ? tr`沒有取消` : takes.some(isPast) ? tr`時間已經過了` : tr`已經取消了`);
  const headOn = (): string => (isOpen ? tr`要這樣排嗎？` : isSet ? tr`已經排好了` : isLate ? tr`時間已經過了` : tr`這個現在沒有排`);
  const does = async (): Promise<void> => {
    setBusy(true);
    setSaid('done');
    setSaid(await onLater(open).catch((): Arranged => 'failed'));
    setBusy(false);
  };
  return (
    <section className="talk-card later" aria-label={tr`排時間送出`}>
      <h3>{puts.length === 0 ? headOff() : headOn()}</h3>
      <ul className="later-lines">
        {puts.map((one) => (
          <Line key={one.id} one={one} now={now} />
        ))}
        {takes.map((one) => (
          <Line key={one.id} one={one} now={now} off />
        ))}
      </ul>
      {puts.length > 0 && (isOpen || isSet) && (
        <p className="later-foot">
          {ALONE_WORDS[mode]}
          <br />
          {tr`電腦和 Chibi Swarm 都要開著，才送得出去。`}
        </p>
      )}
      <div className="later-go">
        {isOpen && (
          <button type="button" className="btn btn-confirm" disabled={!turn.over || busy} onClick={() => void does()}>
            {puts.length === 0 ? tr`不再送` : tr`排好`}
          </button>
        )}
        <span role="status">{SAID[said]}</span>
      </div>
    </section>
  );
}
