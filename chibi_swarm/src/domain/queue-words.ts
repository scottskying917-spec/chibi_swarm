import type { Mode } from '../contracts/chat.ts';
import type { Later, Laters } from '../contracts/later.ts';
import type { Held, QueueNews, QueueWhen } from '../contracts/queue.ts';
import { tr } from '../words/tr.ts';
import { clock, resetWords } from './quota-words.ts';

/** What the page says of the sentences that wait to go out, and of when they do. */

/** Why nothing goes out by itself until the person says so. */
const HELD_WORDS: Readonly<Record<Held, string>> = {
  paused: tr`先停在這裡，等你說可以再送`,
  stopped: tr`你按了停止，後面的先不送`,
  declined: tr`你剛才沒有同意，後面的先不送`,
  refused: tr`剛才那句它沒辦法回答，後面的先不送`,
  'max-tokens': tr`剛才的回答太長、沒寫完，後面的先不送`,
  failed: tr`剛才沒有做成，後面的先不送`,
  interrupted: tr`剛才做到一半斷掉了，後面的先不送`,
  restart: tr`Chibi Swarm 重新開過了，後面的先不送`,
  missed: tr`時間到的時候 Chibi Swarm 沒開，或電腦睡著了，還沒送出去`,
  terminal: tr`這個對話開在終端機裡，後面的先不送`,
  files: tr`要一起附上的東西沒有留著。把那句放回輸入框，再附一次`,
  'not-sent': tr`剛才沒有送成功，後面的先不送`,
  spent: tr`額度接連用完好幾次了，先停在這裡`,
};

/** Why a conversation does not go on by itself any more, where nothing waits in it; null: there is nothing to say of that. */
export const aloneHeldWords = (held: Held | null): string | null => (held === 'spent' ? HELD_WORDS.spent : held === 'not-sent' ? tr`剛才想自己接著做，沒有成功` : null);

/** How many wait there, and what for. `refill`: nobody who may lead has allowance left. */
export function queueWords({ held, items }: QueueNews, refill: boolean): string {
  const follows = items.filter(({ when }) => when.is === 'next').length;
  if (follows === 0) return tr`排好時間的有 ${items.length} 句`;
  if (held !== null) return HELD_WORDS[held];
  if (items.every(({ when, soon }) => when.is !== 'next' || soon)) return tr`排著 ${follows} 句，馬上交給他們`;
  return refill ? tr`排著 ${follows} 句，額度補滿後接著送` : tr`排著 ${follows} 句，做完就接著送`;
}

/** By `getDay`. */
const EACH_WEEK = [tr`每週日`, tr`每週一`, tr`每週二`, tr`每週三`, tr`每週四`, tr`每週五`, tr`每週六`] as const;
/** When one of them goes out, in a word or two. */
export function whenWords(when: QueueWhen, refill: boolean, now: number): string {
  if (when.is === 'next') return refill ? tr`補滿後` : tr`接著送`;
  const at = new Date(when.at);
  switch (when.every) {
    case 'once':
      return resetWords(when.at, now);
    case 'day':
      return tr`每天 ${clock(at)}`;
    case 'weekdays':
      return tr`週一到週五 ${clock(at)}`;
    case 'week':
      return `${EACH_WEEK[at.getDay()]!} ${clock(at)}`;
  }
}

/** Of one that is not arranged yet: with its day in any case, so that a wrong one is seen. */
export const dayWords = (at: string, now: number): string => (new Date(at).toDateString() === new Date(now).toDateString() ? tr`今天 ${clock(new Date(at))}` : resetWords(at, now));
/** The same where it is read at any time: with the day itself. */
const onDay = (at: string): string => `${new Date(at).getMonth() + 1}/${new Date(at).getDate()} ${clock(new Date(at))}`;
const laterLine = ({ text, at, every }: Later): string => `${every === 'once' ? onDay(at) : whenWords({ is: 'at', at, every }, false, 0)}：${text}`;
/** What a card of these says, in plain words. */
export const laterWords = ({ puts, takes }: Laters): string =>
  [...(puts.length === 0 ? [] : [tr`想排時間送出的（按了「排好」才會送）`, ...puts.map((one) => `- ${laterLine(one)}`)]), ...(takes.length === 0 ? [] : [tr`想取消的（按了才會取消）`, ...takes.map((one) => `- ${laterLine(one)}`)])].join('\n');

/** What the models may do when it goes out, with nobody there: by what the conversation has then. */
export const ALONE_WORDS: Readonly<Record<Mode, string>> = {
  ask: tr`到時候照「每次先問」做：要改檔案、執行指令時，會停下來等你回答。`,
  edits: tr`到時候照「自動改檔」做：檔案直接改，要執行指令時會停下來等你回答。`,
  plan: tr`到時候照「先規劃」做：只看不改，先把計畫寫給你看。`,
  auto: tr`到時候照「自動」做：改檔案、執行指令都不會問你。`,
};
