import type { Repeat } from '../contracts/later.ts';

/** When what the person said for later goes out, by the clock on their wall. All times in milliseconds. */

/** One that is no later than this is still sent: the computer woke up a little late, or something else was under way. */
export const LATE_MOST = 30 * 60_000;

const DAY_STEPS: Readonly<Record<Exclude<Repeat, 'once'>, number>> = { day: 1, weekdays: 1, week: 7 };
const isWeekend = (day: Date): boolean => day.getDay() === 0 || day.getDay() === 6;

/**
 * The next time after `after` of one that is sent again and again, the first time at `at`: at the same time by the
 * clock, also over a change to summer time. `clock`: that time as it was said, where `at` may have had to leave it for
 * a day that has none such. Null for one that is sent once.
 */
export function nextTime(at: number, every: Repeat, after: number, clock: string | null = null): number | null {
  if (every === 'once') return null;
  const first = new Date(at);
  const step = DAY_STEPS[every];
  const [hour, minute] = clock === null ? [first.getHours(), first.getMinutes()] : (clock.split(':').map(Number) as [number, number]);
  // Straight to the days around `after`: it may have been years.
  const from = Math.max(1, Math.floor((after - at) / 86_400_000 / step) - 1);
  for (let count = from; ; count++) {
    const day = new Date(first.getFullYear(), first.getMonth(), first.getDate() + count * step, hour, minute);
    if (day.getTime() > after && day.getTime() > at && !(every === 'weekdays' && isWeekend(day))) return day.getTime();
  }
}
/** The first time of one for the days people work, chosen for a day they do not: the next of those days. */
export function firstTime(at: number, every: Repeat): number {
  return every === 'weekdays' && isWeekend(new Date(at)) ? nextTime(at, every, at)! : at;
}
