import { DRESS_WISH_MOST, DRESSED_MOST } from '../contracts/dressing.ts';
import { plainLine, seenBlock } from '../contracts/plain-text.ts';

/**
 * What asking a model for one JSON object has in common, whatever is asked for (a character, a room): how the person's
 * wish stands in the words, and how the object is found in what comes back.
 */

/** The first of `text`, no longer than this, and cut between two signs. */
export function cut(text: string, most: number): string {
  let kept = '';
  for (const sign of text) {
    if (kept.length + sign.length > most) break;
    kept += sign;
  }
  return kept.trimEnd();
}
/** What the person wrote, on one line, with nothing in it that cannot be seen. */
export const wishLine = (wish: string): string => cut(seenBlock(wish).replace(/\s+/g, ' ').trim(), DRESS_WISH_MOST);
/** The wish as a text of JSON on a line of its own between two marks: whatever is in it, it cannot end there and go on as if the app were speaking. */
export const wishBlock = (said: string): readonly string[] => ['What they wrote is the one line between the two marks, as a JSON string:', '--- the wish begins ---', JSON.stringify(said), '--- the wish ends ---'];

/** Of what a model says for the person to read, the most that is shown. */
export const SAYS_MOST = 120;
export const MISSING_MOST = 8;
export const MISSING_LINE_MOST = 24;
/** Something it says for the person to read, on one plain line, with nothing in it that cannot be seen: a name of such signs would be an empty one. */
export const saidLine = (one: unknown, most: number): string => (typeof one === 'string' ? cut(plainLine(seenBlock(one)).trim(), most) : '');
/** What it says there is not, line by line. */
export const missingLines = (missing: unknown): readonly string[] => (Array.isArray(missing) ? missing : []).map((one: unknown) => saidLine(one, MISSING_LINE_MOST)).filter((one) => one !== '').slice(0, MISSING_MOST);

/** So many places at which an object could begin are tried: nobody writes so many before the one that counts. */
const TRIES_MOST = 50;

/** Where the object that begins at `from` ends; -1: nowhere. */
function endOf(text: string, from: number): number {
  let depth = 0;
  let isText = false;
  for (let at = from; at < text.length; at++) {
    const sign = text[at];
    if (isText) {
      if (sign === '\\') at++;
      else if (sign === '"') isText = false;
    } else if (sign === '"') isText = true;
    else if (sign === '{') depth++;
    else if (sign === '}' && --depth === 0) return at + 1;
  }
  return -1;
}
export type Raw = Readonly<Record<string, unknown>>;
function objectIn(text: string): Raw | null {
  try {
    return JSON.parse(text) as Raw;
  } catch {
    return null;
  }
}

/**
 * What `read` makes of the last whole object in an answer that it makes something of. It may stand in the middle of
 * other words or between fences, or lie in another that is none itself. Null: there is none.
 */
export function lastIn<T>(answer: string, read: (raw: Raw) => T | null): T | null {
  const text = answer.slice(0, DRESSED_MOST);
  const begins = /\{\s*"/g;
  let found: T | null = null;
  for (let tries = 0; tries < TRIES_MOST; tries++) {
    const at = begins.exec(text)?.index;
    if (at === undefined) break;
    const end = endOf(text, at);
    const raw = end === -1 ? null : objectIn(text.slice(at, end));
    const one = raw === null ? null : read(raw);
    if (one === null) {
      begins.lastIndex = at + 1;
      continue;
    }
    begins.lastIndex = end;
    found = one;
  }
  return found;
}
