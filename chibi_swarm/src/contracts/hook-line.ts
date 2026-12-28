import * as z from 'zod';
import { TASK_KINDS, VENDORS } from './activity.ts';

/**
 * One line of what the app's own hook writes down: one thing a vendor's program did in a terminal of the person's, in
 * so few words that nothing private is in it: no command, no question or answer, no text a model wrote. The one path
 * in it is the folder the program works in, and it goes no further than the app's main process. `src/hook/pick.ts`
 * makes these and `fromHook` turns each into events.
 */
export const HOOK_EVENTS = ['session.start', 'session.end', 'prompt', 'tool.start', 'tool.end', 'tool.failed', 'ask', 'notice', 'helper.start', 'helper.end', 'stop', 'stop.failed', 'interrupt'] as const;

const text = z.string().min(1).max(4096).nullable();
const Model = z.string().regex(/^[\w.:-]{1,64}$/).nullable();

export const HookLine = z.strictObject({
  v: z.literal(1),
  at: z.iso.datetime({ offset: true }),
  /** Whose program ran the hook. */
  from: z.enum(VENDORS),
  event: z.enum(HOOK_EVENTS),
  session: text,
  /** The folder it works in, as a whole path. */
  folder: text,
  model: Model,
  /** The helper (a subagent) that did it, or that came or went. Null for the session's main agent. */
  helper: text,
  tool: text,
  call: text,
  /** The background work the call started. */
  job: text,
  /** On the call that started a helper: that helper, the model it runs, and the sort of work it is for, where that can be told. */
  launched: z.strictObject({ helper: z.string().min(1).max(4096), model: Model, task: z.enum(TASK_KINDS).optional() }).nullable(),
  /** The other vendor's program that the command runs to have it do something. */
  hands: z.strictObject({ vendor: z.enum(VENDORS), model: Model }).nullable(),
  /** The call tests, builds or checks; and it is sure to have passed. */
  verifies: z.boolean(),
  passed: z.boolean(),
  /** What came back says that an allowance is used up. */
  limited: z.boolean(),
  /** The background work still running when a turn or a helper ended. Null when nothing was said of it. */
  running: z.array(z.string().min(1).max(4096)).nullable(),
  notice: z.enum(['approval', 'question']).nullable(),
  /** Started by a command of this vendor's. */
  by: z.enum(VENDORS).nullable(),
  /** The terminal in the app's own window that it runs in. Not there for one in a window of the person's. */
  terminal: z.string().regex(/^[\w-]{1,64}$/).optional(),
});
export type HookLine = z.infer<typeof HookLine>;

/** Throws when `line` is none of the hook's. */
export const parseHookLine = (line: string): HookLine => HookLine.parse(JSON.parse(line));
