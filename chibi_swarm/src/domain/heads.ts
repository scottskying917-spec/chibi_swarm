import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Member } from './cast.ts';
import { NAMES, tagFor, tagOf } from './name-tags.ts';
import type { DeskView } from './office.ts';
import { ownWords } from './own-words.ts';
import { tr } from '../words/tr.ts';

/**
 * The four plates under the room: for each of the four, in at most four characters, what it wants of the person or
 * how it is seen in the room, and the same said whole. What a character wants of the person comes first, whatever
 * its figure is seen doing; without that, a plate says what the tag of the figure says, so the two never differ.
 */

export type HeadState = 'rest' | 'work' | 'need' | 'done' | 'sleep' | 'fail' | 'away';
/**
 * `words`: the state in at most four characters. `line`: the name and the same said whole; for one away from its
 * seat whose work goes on meanwhile, also that work, which nothing else in the room says then.
 */
export type Head = { readonly vendor: Vendor; readonly name: string; readonly state: HeadState; readonly words: string; readonly line: string };

/** Whether one of the four is away from its seat: carried, falling, dizzy or walking. */
const awayIs = (member: Member): boolean => member.doing.is === 'held' || member.doing.is === 'falling' || member.doing.is === 'dizzy' || member.doing.is === 'walking';

/**
 * What one of the four is doing, said whole and without its name, as its plate hints it: what it wants of the person
 * first; else what its figure is seen doing, and for one away from its seat whose work goes on meanwhile, that work in
 * brackets.
 */
export function wholeOf(member: Member, desk: DeskView): string {
  if (desk.call !== null) return tagOf(member.vendor, desk, false).doing;
  const meanwhile = awayIs(member) && desk.text !== null ? tr`（${desk.text}）` : '';
  return `${tagFor(member, desk).tag.doing}${meanwhile}`;
}

/**
 * What one of the four is seen doing, said whole and without its name, as the room says it of the one the pointer is
 * on or that is in the hand: what its figure is seen doing, and for one away from its seat, in brackets what goes on
 * meanwhile: what it wants of the person, else the work on its desk. One in the hand, coming down or dizzy says so in
 * words of its own, the next ones each `time` it is picked up (counted from 0); its plate says plainly what it is.
 */
export function seenOf(member: Member, desk: DeskView, time = 0): string {
  const { tag } = tagFor(member, desk);
  if (tag.tone === 'call' || !awayIs(member)) return tag.doing;
  const { doing } = member;
  const says = doing.is === 'walking' ? tag.doing : ownWords(member.vendor, doing.is === 'dizzy' || ((doing.is === 'held' || doing.is === 'falling') && doing.dizzy), time);
  return desk.text === null ? says : tr`${says}（${desk.text}）`;
}

/** One of the four: wanting the person first; then away from its seat (carried, falling, dizzy or walking), asleep, at work or failing, else at rest. */
function headOf(member: Member, desk: DeskView): Head {
  const name = NAMES[member.vendor];
  const line = tr`${name}：${wholeOf(member, desk)}`;
  if (desk.call !== null) return { vendor: member.vendor, name, state: desk.call, words: tagOf(member.vendor, desk, false).short, line };
  const { tag, napping } = tagFor(member, desk);
  const { doing } = member;
  // One with no place to be seen at work says the work of its desk.
  const shown = doing.is === 'seated' && doing.on === 'own' ? (doing.work?.mood ?? null) : member.talk === undefined ? desk.mood : null;
  const state: HeadState = awayIs(member) ? 'away' : napping ? 'sleep' : tag.tone !== 'work' ? 'rest' : shown === 'oops' ? 'fail' : 'work';
  return { vendor: member.vendor, name, state, words: tag.short, line };
}

/** The four, in the order of VENDORS, as they are seen in the room: `cast` is the day's cast, `views` what their desks show. One not in the cast is at rest. */
export function headsOf(cast: readonly Member[], views: Readonly<Record<Vendor, DeskView>>): readonly Head[] {
  return VENDORS.map((vendor) => {
    const member = cast.find((one) => one.vendor === vendor);
    if (member !== undefined) return headOf(member, views[vendor]);
    const rest = tagOf(vendor, { ...views[vendor], mood: null, sign: null, text: null, call: null }, false);
    return { vendor, name: rest.name, state: 'rest', words: rest.short, line: tr`${rest.name}：${rest.doing}` };
  });
}
