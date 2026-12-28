import { LATER_WORDS_MOST, LATERS_MOST, REPEATS, type Later, type Laters, type Repeat } from '../contracts/later.ts';
import { block, fieldsOf, listOf, type Fields } from './model-form.ts';
import { firstTime, nextTime } from './queue-time.ts';

/** What the person wants said at another time, read from what the leading model made of their words. */

const two = (value: number): string => String(value).padStart(2, '0');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** A moment by the clock on the person's wall, as a model reads and writes one. */
export function wallTime(at: number): string {
  const day = new Date(at);
  return `${DAYS[day.getDay()]!} ${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())} ${two(day.getHours())}:${two(day.getMinutes())}`;
}

/** `now`: by this computer's clock. `waits`: those with a time that are arranged in the conversation. */
export type LaterAround = { readonly now: number; readonly waits: readonly Later[]; newId(): string };
export type ReadLater = { readonly ok: true; readonly laters: Laters } | { readonly ok: false; readonly faults: readonly string[] };

const YEAR = 366 * 24 * 60 * 60_000;
/** The moment that is named, or what is wrong with how it is. */
function momentOf(one: Fields, every: Repeat, now: number): number | string {
  const [minutes, day, time] = [one['in_minutes'], one['day'] ?? '', one['time'] ?? ''];
  if (minutes !== undefined && minutes !== null && minutes !== '') {
    const count = Number(minutes);
    if (day !== '' || time !== '') return 'say either "in_minutes", or "time" with or without "day"';
    if (!Number.isInteger(count) || count < 1 || count * 60_000 > YEAR) return '"in_minutes" is a whole number of minutes from now, at least 1 and at most a year';
    return now + count * 60_000;
  }
  const [, hour, minute] = (typeof time === 'string' ? /^\s*(\d{1,2}):(\d{2})\s*$/.exec(time) : null)?.map(Number) ?? [];
  if (hour === undefined || minute === undefined || hour > 23 || minute > 59) return 'say when: "in_minutes", or "time" as HH:MM by the 24-hour clock';
  if (day === '' && every === 'week') return 'for "week" say "day" as well: a date on that day of the week';
  if (day === '') {
    const today = new Date(now);
    const at = new Date(today.getFullYear(), today.getMonth(), today.getDate(), hour, minute).getTime();
    // The next time the clock says so.
    return at > now ? at : nextTime(at, 'day', now)!;
  }
  const [, year, month, date] = (typeof day === 'string' ? /^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/.exec(day) : null)?.map(Number) ?? [];
  if (year === undefined || month === undefined || date === undefined) return '"day" is written as YYYY-MM-DD';
  const at = new Date(year, month - 1, date, hour, minute);
  if (at.getFullYear() !== year || at.getMonth() !== month - 1 || at.getDate() !== date) return `there is no day ${String(day).trim()}`;
  if (every === 'once' && at.getTime() <= now) return `${wallTime(at.getTime())} is over`;
  if (at.getTime() - now > YEAR) return `${wallTime(at.getTime())} is more than a year from now`;
  // One that comes again and again may be told by a day that is over: it begins with the next time.
  return at.getTime() > now ? at.getTime() : nextTime(at.getTime(), every, now)!;
}

function laterFrom(value: unknown, { now, newId }: LaterAround): Later | string {
  const one = fieldsOf(value);
  const said = one['every'] ?? 'once';
  const every = REPEATS.find((repeat) => repeat === said);
  if (every === undefined) return `"every" is one of ${REPEATS.join(', ')}`;
  const text = block(one['message'], Infinity);
  if (text === '') return '"message" is what is to be said then';
  if (text.length > LATER_WORDS_MOST) return `"message" is longer than ${LATER_WORDS_MOST} characters`;
  const at = momentOf(one, every, now);
  return typeof at === 'string' ? at : { id: newId(), text, at: new Date(firstTime(at, every)).toISOString(), every };
}

export function latersFrom(args: unknown, around: LaterAround): ReadLater {
  const form = fieldsOf(args);
  const [wanted, off] = [listOf(form['arrange']), [...new Set(listOf(form['take_away']))]];
  const read = wanted.map((one) => laterFrom(one, around));
  const faults = read.flatMap((one, at) => (typeof one === 'string' ? [`${wanted.length > 1 ? `number ${at + 1}: ` : ''}${one}`] : []));
  const takes = off.flatMap((id) => around.waits.find((one) => one.id === id) ?? []);
  if (wanted.length + off.length === 0) faults.push('say what to "arrange", or what to "take_away"');
  if (takes.length < off.length) faults.push('"take_away" names something that is not arranged here');
  if (Math.max(wanted.length, off.length) > LATERS_MOST) faults.push(`at most ${LATERS_MOST} at once`);
  return faults.length > 0 ? { ok: false, faults } : { ok: true, laters: { puts: read.filter((one) => typeof one !== 'string'), takes } };
}
