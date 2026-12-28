import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { Conclusion } from '../contracts/chat.ts';
import { block, fieldsOf, isFields, line, listOf, names as isNamed, type Fields } from './model-form.ts';

/** What a discussion came to, read from what the leading model wrote into its tool call: a model writes a form more or less right. */

/** A mark before a line of a list. A sign or a point right before a number is the number's own: `-20%`, `1.5`. */
const MARK = /^(?:(?:[-*+]|\d+[.)])(?:\s+|$)|•\s*|(?:[＋－]|\d+、)(?:\s+|(?!\d)))/;
/** One short sentence on each line of a list: a mark a model put before it goes. */
const lines = (value: unknown, count: number): string[] =>
  listOf(value)
    .map((one) => block(one, 400).replace(MARK, ''))
    .filter((one) => one !== '')
    .slice(0, count);

export type Read = { readonly ok: true; readonly conclusion: Conclusion } | { readonly ok: false; readonly why: string };

/** `spoke`: who said something, and as what: only they can be for a way. */
export function conclusionFrom(args: unknown, spoke: readonly { readonly vendor: Vendor; readonly seatName: string }[]): Read {
  const fields = fieldsOf(args);
  const advice = block(fields['advice'], 2000);
  if (advice === '') return { ok: false, why: '"advice" is empty: say what you advise.' };
  const whoOf = (value: unknown): Vendor[] => {
    const names = listOf(value).filter((one) => typeof one === 'string');
    return VENDORS.filter((vendor) => spoke.some((one) => one.vendor === vendor && names.some((name) => isNamed(name, vendor) || name.includes(one.seatName))));
  };
  const differ: Conclusion['differ'] = [];
  for (const one of listOf(fields['differ'])) {
    const { about, ways }: Fields = isFields(one) ? one : {};
    const called = block(about, 400);
    const read = listOf(ways)
      .filter(isFields)
      .map((way) => ({ name: line(way['name'], 80), who: whoOf(way['who']), good: lines(way['good'], 4), bad: lines(way['bad'], 4), advised: way['advised'] === true || way['advised'] === 'true' }))
      .filter((way) => way.name !== '');
    if (called === '') return { ok: false, why: 'Each of "differ" needs "about": what is to be chosen, as a short question.' };
    if (read.length < 2 || read.length > 3) return { ok: false, why: `"${called}" needs two or three "ways", each with a "name". What leaves nothing to choose does not belong under "differ".` };
    if (new Set(read.map((way) => way.name)).size !== read.length) return { ok: false, why: `The ways of "${called}" need names that differ.` };
    // One is advised at the most: the first that is.
    const first = read.findIndex((way) => way.advised);
    differ.push({ about: called, ways: read.map((way, at) => ({ ...way, advised: at === first })) });
  }
  if (differ.length > 4) return { ok: false, why: 'At most four things under "differ": keep those that matter most to the person.' };
  const whole = Conclusion.safeParse({ advice, agreed: lines(fields['agreed'], 8), differ });
  return whole.success ? { ok: true, conclusion: whole.data } : { ok: false, why: 'It does not have the form that the tool asks for.' };
}
