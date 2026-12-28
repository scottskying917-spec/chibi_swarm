import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Allowance, AllowanceWindow } from '../contracts/vendor-state.ts';

/** What came of looking at an allowance: its windows and when they were so, or why there are none. */
export type Reading = { readonly at: number; readonly windows: readonly AllowanceWindow[] } | 'signed-out' | 'not-installed' | 'cut-off' | 'failed';

/** How one vendor's allowance is learned: from its program, by itself never more often than every `every` milliseconds. */
export type Source = { readonly every: number; ask(): Promise<Reading> };

export type AllowanceKeeper = {
  /** From now on it looks by itself. */
  start(): void;
  /**
   * From now on it looks only when the person asks, and what was asked before is not taken any more. What is known, and
   * what is still heard in passing, counts until its time is up: a window begins anew, and a number grows old.
   */
  rest(): void;
  /** Nothing more is done, and what was asked before is not taken any more. */
  stop(): void;
  /** Looks at one vendor's now, also when it was asked not long ago. Resolves when that is done. */
  refresh(vendor: Vendor): Promise<void>;
  /** Resolves when no look at this vendor's is under way any more. */
  settled(vendor: Vendor): Promise<void>;
  /** Takes what a vendor said of its allowance in passing, in the chat. */
  heard(allowance: Allowance): void;
  /** It turned something down for want of allowance: it has none left, whatever was read before, until a later look says otherwise. With none to come, that is believed for as long as a number is. */
  ranOut(vendor: Vendor): void;
};

/** How often it is looked whether anything is due. */
const LOOK_MS = 60_000;
/** The longest a timer is set for: a month's window ends later than one can hold. */
const LATER_MOST = 24 * 60 * 60_000;
/** A number older than this that could not be learned anew is an old one. */
export const STALE_AFTER = 60 * 60_000;

/** One window as it was at a moment: the chat can tell of one of them alone, so each has its own. */
type Held = { readonly window: AllowanceWindow; readonly at: number };
type One = { held: readonly Held[]; without: 'signed-out' | 'not-installed' | null; looked: boolean; failed: boolean; cutOff: boolean; askedAt: number | null; wanted: boolean; running: Promise<void> | null; /** When it said that nothing was left. */ out: number | null };

const ORDER: readonly AllowanceWindow['id'][] = ['5h', 'week', 'month', 'other'];
const same = (a: AllowanceWindow, b: AllowanceWindow): boolean => a.id === b.id && (a.id !== 'other' || a.label === b.label);

/** The windows that have not begun anew since they were looked at: of one that has nothing is known any more, least of all that it is used up. */
const stillSo = (one: One, now: number): Held[] => one.held.filter(({ window }) => window.resetsAt === null || Date.parse(window.resetsAt) > now);

/** What is read this soon after it turned something down says nothing against that: the window it is about may be one that is not told of. */
const OUT_SURE = 10 * 60_000;
/** It said that nothing was left, and nothing newer is known: neither a later number, nor that a window of its began anew since. Said at a time that is still to come: the clock was set back, and it says nothing. */
const isOut = ({ out, held }: One, now: number): boolean => out !== null && now - out <= STALE_AFTER && out - now <= OUT_SURE && !held.some(({ window, at }) => at > out + OUT_SURE || (window.resetsAt !== null && Date.parse(window.resetsAt) > out && Date.parse(window.resetsAt) <= now));

/** What is known at `now`. `asking`: it is looked at by itself, so a number that is not renewed is one that could not be. */
function allowanceOf(vendor: Vendor, one: One, asking: boolean, now: number): Allowance {
  const none = (state: Allowance['state']): Allowance => ({ vendor, state, left: null, windows: [], at: null });
  if (one.without !== null) return none(one.without);
  const held = stillSo(one, now);
  if (isOut(one, now)) return { vendor, state: 'known', left: 0, windows: held.map(({ window }) => window), at: new Date(one.out!).toISOString() };
  if (held.length === 0) return none(one.cutOff ? 'cut-off' : one.looked || !asking ? 'unknown' : 'checking');
  const least = held.reduce((a, b) => (b.window.left < a.window.left ? b : a));
  return { vendor, state: (one.failed || !asking) && now - least.at > STALE_AFTER ? 'stale' : 'known', left: least.window.left, windows: held.map(({ window }) => window), at: new Date(least.at).toISOString() };
}

/** Keeps what is left of each vendor's allowance, and tells all four whenever anything of it changed. */
export function createAllowanceKeeper(to: {
  sources: Readonly<Record<Vendor, Source>>;
  now(): number;
  later(run: () => void, ms: number): () => void;
  told(allowances: readonly Allowance[]): void;
}): AllowanceKeeper {
  const all = Object.fromEntries(VENDORS.map((vendor): [Vendor, One] => [vendor, { held: [], without: null, looked: false, failed: false, cutOff: false, askedAt: null, wanted: false, running: null, out: null }])) as Record<Vendor, One>;
  let cancel: (() => void) | null = null;
  /** Counts the starts and stops: what was asked under an earlier one is not taken. */
  let round = 0;
  let said = '';
  let is: 'asking' | 'resting' | 'stopped' = 'asking';

  const tell = (): void => {
    const now = to.now();
    if (is === 'resting') wakeForTime(now);
    const list = VENDORS.map((vendor) => allowanceOf(vendor, all[vendor], is !== 'resting', now));
    const saying = JSON.stringify(list);
    if (saying === said) return;
    said = saying;
    to.told(list);
  };
  /** With no look every minute, time has its own say: it is told again when the next window begins anew or the next number has grown old. */
  const wakeForTime = (now: number): void => {
    cancel?.();
    const times = VENDORS.flatMap((vendor) => [...(all[vendor].out === null ? [] : [all[vendor].out + STALE_AFTER + 1]), ...stillSo(all[vendor], now).flatMap(({ window, at }) => [at + STALE_AFTER + 1, ...(window.resetsAt === null ? [] : [Date.parse(window.resetsAt)])])]).filter((time) => time > now);
    cancel = times.length === 0 ? null : to.later(tell, Math.min(LATER_MOST, Math.min(...times) - now));
  };
  const halt = (): void => {
    round += 1;
    cancel?.();
    cancel = null;
  };

  /** `whole`: these are all its windows. Otherwise the ones not told of stay. Nothing older takes the place of what is newer. */
  const take = (one: One, windows: readonly AllowanceWindow[], at: number, whole: boolean): void => {
    // The window that had nothing left has begun anew: once another stands in its place, nobody could tell any more.
    if (!isOut(one, to.now())) one.out = null;
    const stays = one.held.filter((held) => held.at > at || (!whole && !windows.some((window) => same(window, held.window))));
    const comes = windows.filter((window) => !stays.some((held) => same(window, held.window))).map((window) => ({ window, at }));
    one.held = [...stays, ...comes].sort((a, b) => ORDER.indexOf(a.window.id) - ORDER.indexOf(b.window.id));
    one.without = null;
  };

  const lookOnce = async (vendor: Vendor): Promise<void> => {
    const [one, source, mine] = [all[vendor], to.sources[vendor], round];
    // A window that has begun anew since it was asked leaves no number for it: that is not waited out.
    const { askedAt } = one;
    const anew = askedAt !== null && one.held.some(({ window }) => window.resetsAt !== null && Date.parse(window.resetsAt) > askedAt && Date.parse(window.resetsAt) <= to.now());
    if (!one.wanted && !anew && askedAt !== null && to.now() - askedAt < source.every) return;
    one.askedAt = to.now();
    const reading = await source.ask().catch((): Reading => 'failed');
    one.wanted = false;
    if (mine !== round) {
      one.askedAt = null;
      return;
    }
    one.looked = true;
    one.cutOff = reading === 'cut-off';
    one.failed = reading === 'failed' || reading === 'cut-off';
    if (typeof reading === 'object') take(one, reading.windows, reading.at, true);
    else if (reading !== 'failed' && reading !== 'cut-off') [one.held, one.without] = [[], reading];
    tell();
  };
  /** One look at a time for each vendor: whoever wants one meanwhile gets the one under way. */
  const look = (vendor: Vendor): Promise<void> => {
    const one = all[vendor];
    one.running ??= lookOnce(vendor).finally(() => (one.running = null));
    return one.running;
  };

  const turn = (): void => {
    for (const vendor of VENDORS) void look(vendor);
    // Time alone changes it too: a window begins anew, a number grows old.
    tell();
    cancel = to.later(turn, LOOK_MS);
  };

  return {
    start() {
      if (is === 'asking' && cancel !== null) return;
      if (is !== 'asking') halt();
      is = 'asking';
      turn();
    },
    rest() {
      halt();
      is = 'resting';
      tell();
    },
    stop() {
      halt();
      is = 'stopped';
    },
    settled: (vendor) => all[vendor].running ?? Promise.resolve(),
    refresh(vendor) {
      const one = all[vendor];
      one.wanted = true;
      // The look that is under way was begun before it said that nothing is left: that tells of the time before, so it is looked at once more.
      if (one.running !== null && one.out !== null && one.askedAt !== null && one.askedAt <= one.out) {
        return one.running.then(() => {
          one.wanted = true;
          return look(vendor);
        });
      }
      return look(vendor);
    },
    ranOut(vendor) {
      all[vendor].out = to.now();
      tell();
    },
    heard({ vendor, state, windows, at }) {
      const one = all[vendor];
      if (state === 'signed-out' || state === 'not-installed') [one.held, one.without] = [[], state];
      else if (at !== null && windows.length > 0) take(one, windows, Date.parse(at), false);
      else return;
      tell();
    },
  };
}
