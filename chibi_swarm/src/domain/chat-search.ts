import type { ChatRecord } from '../contracts/chat.ts';
import type { SearchHit } from '../contracts/host.ts';
import { changedOnRecord } from './chat-log.ts';
import { conclusionWords } from './meeting.ts';
import { betterWords } from './better.ts';
import { proposalWords } from './proposal.ts';
import { laterWords } from './queue-words.ts';

/** Where words were said in a conversation: in what the person wrote, and in what the models answered, the teammates and what they came to together too. */

/** How many places of one conversation are shown, and how many characters stand before and after what was found. */
export const HITS_SHOWN = 3;
const BEFORE = 14;
const AFTER = 40;

/** Text as it is looked through and shown on one line: what only marks it up is left out, and every gap is one space. */
const plain = (text: string): string => text.replace(/\*\*|`+|^\s*#+\s/gm, '').replace(/\s+/g, ' ').trim();
/** Letters large or small count as the same; the few that change their length by it are left as they are. */
function folded(text: string): string {
  const low = text.toLowerCase();
  return low.length === text.length ? low : text;
}

/** The words to look for, or null when there is nothing to look for. */
export const soughtIn = (words: string): string | null => folded(plain(words)) || null;

/**
 * What stands in a text before `end` or from `start` on, by whole characters, with a sign where there is more of it. Only
 * as much of the text as may be needed is taken apart, a character being two of its units at most: it can be a long one.
 */
const before = (text: string, end: number, most: number): string => {
  const near = [...text.slice(Math.max(0, end - 2 * most - 2), end)];
  return near.length <= most ? near.join('') : `…${near.slice(-most).join('')}`;
};
const after = (text: string, start: number, most: number): string => {
  const near = [...text.slice(start, start + 2 * most + 2)];
  return near.length <= most ? near.join('') : `${near.slice(0, most).join('')}…`;
};

/** What stands in a JSON text for what cannot stand there as it is. */
const ESCAPED: Readonly<Record<string, string>> = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
/**
 * A text with nothing left of it but what `plain` and `folded` never take away or bring in: no gap, no mark, and every
 * letter small. (The Greek one that is written another way at the end of a word is one letter here.)
 */
const bareOf = (text: string): string => text.toLowerCase().replaceAll('ς', 'σ').replace(/[\s*`#]+/g, '');
/** What the app adds words of its own to when it is looked through. */
const IN_OUR_WORDS = /"(?:conclusion|proposal|better)":\{/;
const SAID = '"text":"';

/**
 * Whether `searchIn` can find these words in the record that is written in `raw`, told by its text alone and without
 * reading it line by line. It says so too often rather than once too seldom. The words are in one string of it; or an
 * answer that came in pieces has them where these meet, the end of one string and the beginning of a later one; or they
 * are among what the app says itself of what several came to, and stand nowhere in it.
 */
export function mayHold(raw: string, words: string): boolean {
  const text = bareOf(raw.replace(/\\(?:u([0-9a-fA-F]{4})|([^]))/g, (_, code: string | undefined, one: string) => (code === undefined ? (ESCAPED[one] ?? one) : String.fromCharCode(Number.parseInt(code, 16)))));
  const sought = bareOf(words);
  if (text.includes(sought) || IN_OUR_WORDS.test(text)) return true;
  // The shortest end of the words that a piece begins with; what comes before it has to end another.
  let from = 0;
  for (let at = text.indexOf(SAID); at >= 0; at = text.indexOf(SAID, at + 1)) {
    for (let end = sought.length - 1; end > from; end--) if (text.startsWith(sought.slice(end), at + SAID.length)) from = end;
  }
  for (let end = 1; end <= from; end++) if (text.includes(`${sought.slice(0, end)}"`)) return true;
  return false;
}

/** How often the words were said, and the latest places. A message that began no turn is not looked in: there is no turn to go to; nor is one the person has changed since, with what was answered to it. */
export function searchIn(records: readonly ChatRecord[], words: string): { readonly count: number; readonly hits: readonly SearchHit[] } {
  const sought = soughtIn(words);
  if (sought === null) return { count: 0, hits: [] };
  const prompts = new Map<string, string>();
  const changed = changedOnRecord(records);
  const past = new Set<number>();
  const said: { turn: number; by: SearchHit['by']; text: string }[] = [];
  /** Where among them is what the person put in while a turn was under way. */
  const putIn = new Map<string, number>();
  /** An answer is on the record in pieces: what is looked for can lie across two of them. */
  const answers = new Map<string, (typeof said)[number]>();
  for (const record of records) {
    if (record.type === 'prompt') prompts.set(record.message, record.text);
    if (record.type !== 'event' || record.event.turn === null) continue;
    const e = record.event;
    if (e.type === 'turn-started' && changed.has(e.prompt)) past.add(e.turn!);
    if (past.has(e.turn!)) continue;
    if (e.type === 'turn-started') said.push({ turn: e.turn!, by: 'person', text: prompts.get(e.prompt) ?? '' });
    // Said once, whatever becomes of it; and what went out some other way is found there.
    if (e.type === 'put-in' && e.state === 'waiting') putIn.set(e.word, said.push({ turn: e.turn!, by: 'person', text: e.text }) - 1);
    if (e.type === 'put-in' && e.state === 'moved' && putIn.has(e.word)) said[putIn.get(e.word)!]!.text = '';
    const piece = e.type === 'text' ? e.text : e.type === 'teammate' ? e.answer : e.type === 'discussion' && e.conclusion !== null ? conclusionWords(e.conclusion) : e.type === 'board-proposed' && e.proposal !== null ? proposalWords(e.proposal) : e.type === 'changes-proposed' && e.better !== null ? betterWords(e.better) : e.type === 'later-proposed' ? laterWords(e.laters) : null;
    if (piece === null) continue;
    const key = e.type === 'text' ? `${e.connection} ${e.message}` : e.type === 'teammate' ? `teammate ${e.ask}` : e.type === 'discussion' ? `discussion ${e.talk}` : `${e.type} ${e.turn}`;
    const answer = answers.get(key) ?? { turn: e.turn!, by: 'model', text: '' };
    if (!answers.has(key)) said.push(answer);
    answers.set(key, answer);
    // All but the words of the one who leads are told whole each time: what was said at a meeting once more, where another one takes it over.
    answer.text = e.type === 'text' ? answer.text + piece : piece;
  }
  let count = 0;
  const latest: { readonly turn: number; readonly by: SearchHit['by']; readonly whole: string; readonly at: number }[] = [];
  for (const { turn, by, text } of said) {
    const whole = plain(text);
    const low = folded(whole);
    for (let at = low.indexOf(sought); at >= 0; at = low.indexOf(sought, at + sought.length)) {
      count += 1;
      latest.push({ turn, by, whole, at });
      if (latest.length > HITS_SHOWN) latest.shift();
    }
  }
  const hits = latest.reverse().map(({ turn, by, whole, at }): SearchHit => {
    const end = at + sought.length;
    return { turn, by, before: before(whole, at, BEFORE), found: whole.slice(at, end), after: after(whole, end, AFTER) };
  });
  return { count, hits };
}
