import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { CALL_SHORT, FAILED_SHORT } from './name-tags.ts';
import type { DeskView } from './office.ts';
import { tr } from '../words/tr.ts';

/**
 * One line over the room that says how the whole room stands: how many of the four wait for the person's decision,
 * how many have something that was not done, how many something done to look at, how many are at work. Counted from what the desks show, not from where
 * the figures are, so a character in the hand or on its way still counts as what its work is. Those who rest are not
 * listed: when all four rest there is nothing to say.
 */

/** The line for the four desks: what wants the person first, each part as 「2 位工作中」, the parts joined by 「・」. Empty when nobody wants the person and nobody is at work. */
export function summaryOf(views: Readonly<Record<Vendor, DeskView>>): string {
  const count = (is: (view: DeskView) => boolean) => VENDORS.filter((vendor) => is(views[vendor])).length;
  const parts: readonly (readonly [number, string])[] = [
    [count((view) => view.call === 'need'), CALL_SHORT.need],
    [count((view) => view.call === 'done' && view.failed), FAILED_SHORT],
    [count((view) => view.call === 'done' && !view.failed), CALL_SHORT.done],
    [count((view) => view.call === null && view.mood !== null), tr`工作中`],
  ];
  return parts
    .filter(([many]) => many > 0)
    .map(([many, words]) => tr`${many} 位${words}`)
    .join(tr`・`);
}
