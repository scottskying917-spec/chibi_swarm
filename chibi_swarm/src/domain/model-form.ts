import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { plainBlock, plainLine } from '../contracts/plain-text.ts';

/** Reading a form that a model filled in with a tool call: a model fills one in more or less right. */

export type Fields = Readonly<Record<string, unknown>>;
export const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
/** What a model wrote as text where a list or a form was wanted, taken for that where it is one. */
function unfolded(value: unknown): unknown {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}
export function fieldsOf(value: unknown): Fields {
  const from = unfolded(value);
  return isFields(from) ? from : {};
}
export const listOf = (value: unknown): readonly unknown[] => {
  const list = unfolded(value);
  return Array.isArray(list) ? list : list === undefined || list === null || list === '' ? [] : [list];
};

/** Cut by whole characters, so that none is cut in half. */
function within(text: string, most: number): string {
  if (text.length <= most) return text;
  let kept = '';
  for (const one of text) {
    if (kept.length + one.length > most - 1) break;
    kept += one;
  }
  return `${kept.trimEnd()}…`;
}
export const block = (value: unknown, most: number): string => (typeof value === 'string' ? within(plainBlock(value).trim(), most) : '');
export const line = (value: unknown, most: number): string => (typeof value === 'string' ? within(plainLine(value).trim(), most) : '');

const NAMED: Readonly<Record<Vendor, RegExp>> = { claude: /claude|opus|sonnet|haiku|fable/i, gpt: /gpt|codex|openai/i, gemini: /gemini|google/i, grok: /grok|xai/i };
/** Whether a word names this one of the four: by its own name, or by a model's. */
export const names = (word: string, vendor: Vendor): boolean => NAMED[vendor].test(word);
/** Which of the four a word names; null where it names none, or more than one. */
export function namedBy(word: string): Vendor | null {
  const those = VENDORS.filter((vendor) => names(word, vendor));
  return those.length === 1 ? those[0]! : null;
}
