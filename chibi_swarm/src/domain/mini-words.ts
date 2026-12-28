import type { Vendor } from '../contracts/activity.ts';
import { tr } from '../words/tr.ts';
import { NAMES } from './name-tags.ts';

/** What the small label over a helper says while the pointer is on it: whose it is, and in a few words what it is to do. */

/** So many signs of what it is to do are shown: of Han signs and the like, others being half as wide. */
export const TASK_SHOWN = 14;
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u;
const signs = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** `text` as far as there is room for it, with 「…」 in the place of the rest. */
export function shortTask(text: string, most: number = TASK_SHOWN): string {
  const all = Array.from(signs.segment(text), ({ segment }) => segment);
  const wide = (sign: string): number => (WIDE.test(sign) ? 1 : 0.5);
  if (all.reduce((sum, sign) => sum + wide(sign), 0) <= most) return text;
  let [cut, room] = ['', most - 1];
  for (const sign of all) {
    room -= wide(sign);
    if (room < 0) break;
    cut += sign;
  }
  return `${cut.trimEnd()}…`;
}

/** `does`: what it is to do, or null where nobody said. */
export const helperWords = (vendor: Vendor, does: string | null): { readonly name: string; readonly text: string } => ({ name: tr`${NAMES[vendor]} 的子代理`, text: does === null ? '' : shortTask(does) });
