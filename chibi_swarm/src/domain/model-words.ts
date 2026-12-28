import type { Effort, Pick } from '../contracts/board.ts';
import type { VendorState } from '../contracts/vendor-state.ts';
import { NAMES } from './name-tags.ts';
import { tr } from '../words/tr.ts';

/** A model and how hard it thinks, as people say them. */

const EFFORT_WORDS: Readonly<Record<Effort, string>> = { low: tr`低`, medium: tr`中`, high: tr`高`, xhigh: tr`很高`, max: tr`最高` };
export const effortWords = (effort: Effort): string => EFFORT_WORDS[effort];

const isNumber = (part: string): boolean => /^\d{1,3}$/.test(part);
const capital = (part: string): string => part.charAt(0).toUpperCase() + part.slice(1);

/** A model's id read as a name: `claude-opus-5-6` is 「Opus 5.6」. A day it was made on is left out. */
function wordsOfId(id: string): string {
  const parts: string[] = [];
  for (const part of id.split(/[-_:]+/).filter((one) => one !== '' && !/^\d{8}$/.test(one))) {
    // A version written in pieces: `5-6` is 5.6.
    if (isNumber(part) && isNumber(parts.at(-1)?.split('.').at(-1) ?? '')) parts.push(`${parts.pop()}.${part}`);
    else parts.push(part);
  }
  const [first, ...rest] = parts;
  if (first === undefined) return id;
  if (first === 'claude' && rest.length > 0) return rest.map(capital).join(' ');
  if (first === 'gpt' && rest.length > 0) return `GPT-${rest.map(capital).join(' ')}`;
  return parts.map(capital).join(' ');
}

/** What a model is called: as its vendor's own list has it, else read from its id. */
export function modelWords(pick: Pick, vendors: readonly VendorState[]): string {
  if (pick.model === null) return tr`${NAMES[pick.vendor]} 預設模型`;
  const label = vendors.find((one) => one.vendor === pick.vendor)?.models.find((one) => one.id === pick.model)?.label;
  return label === undefined || label === pick.model ? wordsOfId(pick.model) : label;
}
