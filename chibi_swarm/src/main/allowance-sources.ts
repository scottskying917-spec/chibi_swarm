import { mkdir } from 'node:fs/promises';
import * as z from 'zod';
import type { Vendor } from '../contracts/activity.ts';
import type { Programs } from '../contracts/host.ts';
import type { AllowanceWindow } from '../contracts/vendor-state.ts';
import type { Reading, Source } from './allowances.ts';
import type { Places } from './places.ts';
import type { Program } from './programs.ts';
import { runOnce, talkOnce, type RunOptions } from './run.ts';
import { ACP_HELLO, AGY_ENV, asksToSignIn, CLIENT, isCutOff, refusedForSignIn } from './vendor-check.ts';
import { tr } from '../words/tr.ts';

/**
 * Where each vendor's allowance is learned: by asking the vendor's own program, which uses up none of the allowance. Of
 * what it says only the numbers and the times are taken.
 */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const LABELS = { '5h': tr`5 小時`, week: tr`每週`, month: tr`每月` } as const;
type Span = keyof typeof LABELS;

const timeOf = (ms: number | null): string | null => (ms === null || !Number.isFinite(ms) || Math.abs(ms) > 8.64e15 ? null : new Date(ms).toISOString());
const windowOf = (span: Span, left: number, resetsAt: number | null): AllowanceWindow => ({ id: span, label: LABELS[span], left: Math.min(100, Math.max(0, left)), resetsAt: timeOf(resetsAt) });
/** What was read, or that nothing was: a reading with no window in it is none. */
const readingOf = (windows: readonly AllowanceWindow[], at: number): Reading => (windows.length === 0 ? 'failed' : { windows, at });

/** How far the clocks of `zone` are ahead of UTC at `ms`. Throws for a zone nobody knows. */
function ahead(zone: string, ms: number): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ms);
  const part = (type: string): number => Number(parts.find((one) => one.type === type)!.value);
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute')) - Math.floor(ms / MINUTE) * MINUTE;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const RESET = /resets (?:([A-Z][a-z]{2}) (\d{1,2})(?:,| at) )?(\d{1,2})(?::(\d{2}))?(am|pm) \(([\w/+-]+)\)/;

/** The moment in `resets Dec 23, 4:50am (Asia/Taipei)`: the next one of that name from `now` on, for it says no year. Null when it is said in another way. */
export function resetIn(said: string, now: number): number | null {
  const [, month, day, hour, minute = '0', half, zone] = RESET.exec(said) ?? [];
  if (hour === undefined || zone === undefined) return null;
  try {
    const moment = (year: number, monthAt: number, date: number): number => {
      const there = Date.UTC(year, monthAt, date, (Number(hour) % 12) + (half === 'pm' ? 12 : 0), Number(minute));
      return there - ahead(zone, there - ahead(zone, there));
    };
    const today = new Date(now + ahead(zone, now));
    const [year, thisMonth, date] = [today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()];
    if (month === undefined) return [0, 1].map((later) => moment(year, thisMonth, date + later)).find((at) => at >= now) ?? null;
    // One that has only just passed is that one still, not the one of next year.
    const monthAt = MONTHS.indexOf(month.toLowerCase());
    return monthAt < 0 ? null : ([year, year + 1].map((one) => moment(one, monthAt, Number(day))).find((at) => at >= now - DAY) ?? null);
  } catch {
    return null;
  }
}

/**
 * What `/usage` answers, a line a window: `Current session: 12% used · … · resets Dec 23, 4:50am (Asia/Taipei)`. The
 * week of one model alone is left out: with it used up the others still work, so it says nothing of Claude as a whole.
 */
export function usageReading(answer: string, now: number): Reading {
  const { result } = z.object({ result: z.string() }).parse(JSON.parse(answer));
  const windows = result.split(/\r?\n/).flatMap((line) => {
    const [, name, used] = /^Current (session|week \(all models\)): (\d+(?:\.\d+)?)% used/.exec(line.trim()) ?? [];
    return name === undefined ? [] : [windowOf(name === 'session' ? '5h' : 'week', 100 - Number(used), resetIn(line, now))];
  });
  return windows.length === 0 && asksToSignIn(result) ? 'signed-out' : readingOf(windows, now);
}

const CodexWindow = z.object({ usedPercent: z.number(), windowDurationMins: z.number().nullable().default(null), resetsAt: z.number().nullable().default(null) }).nullable().default(null);
const CodexLimits = z.object({ rateLimits: z.object({ primary: CodexWindow, secondary: CodexWindow }) });

/** What Codex answers to `account/rateLimits/read`. How long a window runs is said in minutes, and depends on the plan. */
export function codexReading(answer: unknown, now: number): Reading {
  const { primary, secondary } = CodexLimits.parse(answer).rateLimits;
  const spanOf = (minutes: number): Span => (minutes <= 24 * 60 ? '5h' : minutes <= 14 * 24 * 60 ? 'week' : 'month');
  const windows = [primary && windowOf(spanOf(primary.windowDurationMins ?? 300), 100 - primary.usedPercent, primary.resetsAt && primary.resetsAt * 1000), secondary && windowOf(spanOf(secondary.windowDurationMins ?? 10_080), 100 - secondary.usedPercent, secondary.resetsAt && secondary.resetsAt * 1000)];
  return readingOf(windows.filter((one) => one !== null), now);
}

const AgyBucket = z.object({ window: z.enum(['5h', 'weekly']), remaining_fraction: z.number().min(0).max(1), reset_time: z.iso.datetime({ offset: true }).nullish(), disabled: z.boolean().default(false) });
const AgyGroup = z.object({ name: z.string(), description: z.string().default(''), buckets: z.array(z.unknown()) });
const AgyUsage = z.object({ status: z.literal('SUCCESS'), command: z.object({ data: z.object({ groups: z.array(AgyGroup) }) }) });

/**
 * What `agy usage --json` answers: what is left, as a part of one, for each group of models. The one that counts is
 * Gemini's own; agy also offers other vendors' models, with an allowance of their own. A reset in 1970 is agy's way of
 * saying that the window has not begun: all of it is left then, and it is full again at no time.
 */
export function agyReading(answer: string, at: number): Reading {
  const { groups } = AgyUsage.parse(JSON.parse(answer)).command.data;
  const group = groups.find((one) => /gemini/i.test(`${one.name} ${one.description}`));
  const windows = (group?.buckets ?? []).flatMap((raw) => {
    const bucket = AgyBucket.safeParse(raw);
    if (!bucket.success || bucket.data.disabled) return [];
    const resets = bucket.data.reset_time ? Date.parse(bucket.data.reset_time) : null;
    const begun = resets === null || new Date(resets).getUTCFullYear() !== 1970;
    return !begun && bucket.data.remaining_fraction < 1 ? [] : [windowOf(bucket.data.window === '5h' ? '5h' : 'week', bucket.data.remaining_fraction * 100, begun ? resets : null)];
  });
  return readingOf(windows, at);
}

const GrokBilling = z.object({ config: z.object({ creditUsagePercent: z.number(), currentPeriod: z.object({ type: z.string(), end: z.string() }) }) });

/** What Grok answers to `_x.ai/billing`: percent used of the week's or the month's credit. */
export function grokReading(answer: unknown, now: number): Reading {
  const { creditUsagePercent, currentPeriod } = GrokBilling.parse(answer).config;
  const span = /WEEK/i.test(currentPeriod.type) ? 'week' : /MONTH/i.test(currentPeriod.type) ? 'month' : null;
  return readingOf(span === null ? [] : [windowOf(span, 100 - creditUsagePercent, Date.parse(currentPeriod.end))], now);
}

/** The four vendors' sources. `programs` is asked each time: a program can be put on this computer while the app runs. `env`: what each vendor's program is started with. */
export function allowanceSources({ places, programs, isUpdating, env, now }: { places: Pick<Places, 'empty'>; programs(): Programs; /** Its program is just making way for a newer one: it is not to be started, and what was known of it stays. */ isUpdating(vendor: Vendor): boolean; env: Readonly<Record<Vendor, Readonly<Record<string, string>>>>; now(): number }): Readonly<Record<Vendor, Source>> {
  const asking = (vendor: Vendor, limitMs: number, ask: (program: Program, options: RunOptions) => Promise<Reading>) => async (): Promise<Reading> => {
    if (isUpdating(vendor)) return 'failed';
    const program = programs()[vendor];
    if (program === null) return 'not-installed';
    await mkdir(places.empty, { recursive: true });
    return ask(program, { folder: places.empty, env: env[vendor], limitMs }).catch((error: unknown) => (refusedForSignIn(error) ? 'signed-out' : 'failed'));
  };
  return {
    claude: {
      every: 15 * MINUTE,
      ask: asking('claude', 45_000, async (program, options) => usageReading((await runOnce(program, ['-p', '/usage', '--output-format', 'json', '--settings', '{"disableAllHooks":true}', '--no-session-persistence', '--strict-mcp-config'], options)).said, now())),
    },
    gpt: {
      every: 15 * MINUTE,
      ask: asking('gpt', 30_000, (program, options) =>
        talkOnce(program, ['app-server'], options, async (talk) => {
          await talk.ask('initialize', { clientInfo: CLIENT, capabilities: null });
          talk.tell('initialized');
          return codexReading(await talk.ask('account/rateLimits/read', {}), now());
        }),
      ),
    },
    gemini: {
      every: 5 * MINUTE,
      ask: asking('gemini', 30_000, async (program, options) => {
        const { code, said, complained } = await runOnce(program, ['usage', '--json'], { ...options, env: { ...options.env, ...AGY_ENV } });
        return code !== 0 && asksToSignIn(`${said}\n${complained}`) ? 'signed-out' : agyReading(said, now());
      }),
    },
    grok: {
      every: 5 * MINUTE,
      ask: asking('grok', 30_000, (program, options) =>
        talkOnce(program, ['agent', '--no-leader', 'stdio'], options, async (talk) => {
          await talk.ask('initialize', ACP_HELLO);
          return talk.ask('_x.ai/billing', {}).then(
            (answer) => grokReading(answer, now()),
            (error: unknown): Reading => {
              if (isCutOff(error)) return 'cut-off';
              throw error;
            },
          );
        }),
      ),
    },
  };
}
