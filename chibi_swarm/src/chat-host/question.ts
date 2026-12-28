import { plainLine } from '../contracts/plain-text.ts';
import { list, obj, str } from './json.ts';

/** `text` in no more than `most` characters: one that is cut says so by its last. */
export const cutTo = (text: string, most: number): string => (text.length <= most ? text : `${text.slice(0, most - 1).replace(/[\ud800-\udbff]$/, '')}…`);

const LABEL_MOST = 200;

/** What a vendor offers to pick from, as the person reads it, where any space is one space: two that would read the same are told apart by a number. `words`: as the vendor has them. */
export function optionsOf(offered: unknown): readonly { readonly id: string; readonly words: string; readonly label: string }[] {
  const given = new Set<string>();
  return list(offered)
    .map((option) => str(obj(option).label) ?? '')
    .map((words) => ({ words, plain: plainLine(words).replace(/\s+/g, ' ').trim() }))
    .filter(({ plain }) => plain !== '')
    .map(({ words, plain }, at) => {
      let label = cutTo(plain, LABEL_MOST);
      for (let number = 2; given.has(label); number++) label = `${cutTo(plain, LABEL_MOST - ` (${number})`.length)} (${number})`;
      given.add(label);
      return { id: `o${at + 1}`, words, label };
    });
}
