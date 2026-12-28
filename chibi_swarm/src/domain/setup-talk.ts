import type { Vendor } from '../contracts/activity.ts';
import { inAll, tr } from '../words/tr.ts';

/**
 * What can be told of a program that gets one of the four ready, from the words on its screen. Each vendor's has words
 * of its own and may have others tomorrow: what is not known here is left unsaid, and the person is shown the screen
 * when nothing new comes for a while.
 */

/** What the app's own script says between a vendor's installer and the signing in: until then the installer is still at work, also where its program is there already. */
export const signInNext = (): string => tr`程式裝好了，接著登入。`;
/** Whether that is in `words`, whichever language it was begun in. */
export const saysSignInNext = (words: string): boolean => inAll('程式裝好了，接著登入。').some((said) => words.includes(said));

/** A question by its words alone, wherever it stands. */
const WAITS: readonly RegExp[] = [/[[(]\s*y(?:es)?\s*[/|]\s*n(?:o)?\s*[\])]/i, /\[Y\].*\[N\]/i, /\bpress (?:enter|return|any key)\b/i, /按.{0,6}(?:enter|任意鍵)/i];
/** The words of one that stands where the person's answer goes. */
const ASKS: readonly RegExp[] = [...WAITS, /\b(?:paste|enter|type|input)\b.{0,60}\b(?:code|token|key|choice|number|answer)\b.{0,30}[:>?]\s*$/i, /[?？]\s*$/];
/** A list to choose from, and what is said with one. The cursor may be anywhere then. */
const CHOICE = /^\s*[❯›]\s*(?:\d+[.)]|yes\b|no\b)|(?:\barrow keys\b|↑.{0,3}↓).{0,40}\b(?:select|choose|move|navigate)\b|\benter to (?:select|confirm|continue)\b/i;
/** What stands higher than this is over. */
const CHOICE_LINES = 8;
/** Claude's own program keeps a place for a code all the while the person signs in, and hardly ever needs one. */
const ASKS_NOTHING = /\bif (?:prompted|asked|needed)\b/i;

const isThere = (line: string): boolean => line.trim() !== '';
/** Whether a screen with the cursor on the line `at` puts a question to the person. */
export function isAsking(lines: readonly string[], at: number): boolean {
  const line = lines[at] ?? '';
  if (ASKS_NOTHING.test(line)) return false;
  const above = isThere(line) ? undefined : lines.slice(0, at).findLast(isThere);
  if (isThere(line) ? ASKS.some((words) => words.test(line)) : above !== undefined && WAITS.some((words) => words.test(above))) return true;
  return lines.filter(isThere).slice(-CHOICE_LINES).some((one) => CHOICE.test(one));
}
/** Whether what was said last is that something is being fetched: the installers say nothing more until it is there, however long that takes. */
export const isLoading = (lines: readonly string[]): boolean => /download|fetching|下載/i.test(lines.findLast(isThere) ?? '');

/** Where each of the four has its people sign in: at one of these names, or one under it. */
const SIGN_IN_AT: Readonly<Record<Vendor, readonly string[]>> = {
  claude: ['claude.ai', 'claude.com', 'anthropic.com'],
  gpt: ['openai.com', 'chatgpt.com'],
  gemini: ['google.com', 'antigravity.google'],
  grok: ['x.ai', 'grok.com', 'cursor.com', 'cursor.sh'],
};
/** The page to sign in at that a program has told of, the last one of them. Null when there is none, or when it is not one of the vendor's own. */
export function signInPage(vendor: Vendor, lines: readonly string[]): string | null {
  const isOne = (address: string): boolean => {
    const url = URL.parse(address);
    return url !== null && url.protocol === 'https:' && SIGN_IN_AT[vendor].some((name) => url.hostname === name || url.hostname.endsWith(`.${name}`)) && /auth|login|device|activate|sign-?in/i.test(url.href);
  };
  return lines.flatMap((line) => line.match(/https:\/\/[^\s"'<>]+/g) ?? []).map((address) => address.replace(/[.,;:!)\]]+$/, '')).findLast(isOne) ?? null;
}

/** The signs by which a program shows that it is still there, one after the other in the same place: they are nothing new. */
const TURNING = /[\u2800-\u28ff|/\\\-◐◓◑◒◴◷◶◵✶✻✽✳✢·*●○]/g;
/** What there is to read on a screen: the same as long as nothing new came. */
export const toRead = (lines: readonly string[]): string => lines.join('\n').replace(TURNING, '').trimEnd();
