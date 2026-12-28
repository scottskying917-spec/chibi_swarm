import type { ActivityEvent, Outcome, Vendor } from '../contracts/activity.ts';
import type { HookLine } from '../contracts/hook-line.ts';
import { CALL_TEXTS, LAST_WORD_MS, LIMIT_TEXT, MOOD_SHOWS } from './character.ts';
import { fromHook, type Read } from './from-hook.ts';
import { heardOf } from './office.ts';
import { tr } from '../words/tr.ts';

/**
 * What the tools do outside the app, as the office is to hear of it: the hook's lines as events, with four things put
 * right that no line shows by itself. Of two things a moment apart the later one's line can be there first. A program that Claude started tells of itself while Claude tells of it too: that
 * is one piece of work. A run of Claude's for a single question ends its turn and is gone the next moment, with nobody
 * to come and see: a turn's end is held back until it is known whether anything follows it. And what an event says to
 * the person is said in the app's own words, since no line has any.
 */

/** How long a turn's end of Claude's is held back. */
export const HOLD_MS = LAST_WORD_MS;

/** Work that a vendor's program does for another vendor's agent, as that one's own lines tell of it. */
type Task = { readonly actor: string; readonly parent: string; readonly vendor: Vendor; readonly project: ActivityEvent['project']; readonly job: string | null };

/** A call that began or is over or was asked leave for, or a turn that began or ended: whose, when, and the line that told of it. */
type Lately = { readonly by: string; readonly tool: string | null; readonly call: string | null; readonly at: number; readonly is: 'began' | 'over' | 'asked' | 'turned' | 'ended'; readonly line: HookLine };

export type Outside = {
  /** What was told lately of calls, and of turns. */
  readonly lately: readonly Lately[];
  /** The turns' ends held back, at most one of each agent. */
  readonly held: readonly ActivityEvent[];
  /** The sessions that are over, each with since when: a turn's end that comes after its session's is no news. */
  readonly over: readonly { readonly actor: string; readonly at: number }[];
  readonly tasks: readonly Task[];
  /** Which of those tasks each conversation of such a program is; null for one that is nobody's, and goes by itself. */
  readonly bound: readonly { readonly conversation: string; readonly task: string | null }[];
};
export const NOTHING_OUTSIDE: Outside = { lately: [], held: [], over: [], tasks: [], bound: [] };
export type Told = { readonly outside: Outside; readonly events: readonly ActivityEvent[] };

/** How many sessions, tasks and conversations are remembered, and how much of what was told lately. */
const KEPT = 64;
const LATELY_KEPT = 200;

const timeOf = (e: ActivityEvent): number => Date.parse(e.at);
const dueOf = (end: ActivityEvent): number => timeOf(end) + HOLD_MS;

/** When the next turn's end held back is to be let go, or null when none is held. */
export const outsideDue = (outside: Outside): number | null => (outside.held.length === 0 ? null : Math.min(...outside.held.map(dueOf)));

/** Lets the turns' ends go that nothing has followed by `now`. */
export function letGo(outside: Outside, now: number): Told {
  const events = outside.held.filter((end) => dueOf(end) <= now);
  return events.length === 0 ? { outside, events } : { outside: { ...outside, held: outside.held.filter((end) => dueOf(end) > now) }, events };
}

/** What an event says by what it is, or null when it is nothing to speak of. */
function wordsFor(e: ActivityEvent): string | null {
  const heard = heardOf(e);
  switch (heard?.is) {
    case 'prompt':
      return MOOD_SHOWS.think.text;
    case 'step':
      return MOOD_SHOWS[heard.mood].text;
    case 'ask':
      return CALL_TEXTS.need;
    case 'limit':
      return LIMIT_TEXT;
    case 'waiting':
      return MOOD_SHOWS.dazed.text;
    case 'done':
      return heard.failed ? MOOD_SHOWS.oops.text : heard.quiet ? tr`停下來不做了` : tr`做完了`;
    default:
      return null;
  }
}

/** The tasks after an event of the one they are done for, or of the command that runs them. */
function tasksAfter(tasks: readonly Task[], e: ActivityEvent): readonly Task[] {
  if (e.role === 'delegate' && e.parent !== null) {
    if (e.kind === 'agent.start') return [...tasks.filter((task) => task.actor !== e.actor), { actor: e.actor, parent: e.parent, vendor: e.vendor, project: e.project, job: null }].slice(-KEPT);
    if (e.kind === 'agent.end') return tasks.filter((task) => task.actor !== e.actor);
    return e.job === null ? tasks : tasks.map((task) => (task.actor === e.actor ? { ...task, job: e.job } : task));
  }
  if (e.kind === 'session.end') return tasks.filter((task) => task.parent !== e.actor && !task.parent.startsWith(`${e.actor}>`));
  // The end of a turn, or of a helper, that lists what still runs: what went on in the background and is not listed is over.
  if (e.pending !== null) return tasks.filter((task) => task.parent !== e.actor || task.job === null || e.pending!.includes(task.job));
  return tasks;
}

/**
 * Whether a task is one that never told of its end: a command is over with the turn, or the helper, that ran it, unless
 * it went on in the background. One the person did not allow is told of as it is about to run, and then no more.
 */
const isCutShort = (task: Task, e: ActivityEvent): boolean =>
  task.job === null && task.parent === e.actor && (e.role === 'subagent' ? e.kind === 'agent.end' : e.kind === 'turn.start' || e.kind === 'turn.end');
const neverRan = (task: Task, e: ActivityEvent, n: number): ActivityEvent => ({
  ...e,
  id: `${e.id}.${n}`,
  kind: 'agent.end',
  role: 'delegate',
  vendor: task.vendor,
  owner: programOf(e.actor) as Vendor,
  model: null,
  actor: task.actor,
  parent: task.parent,
  project: task.project,
  outcome: 'cancelled',
  pending: null,
  summary: null,
});

/** Whose program an actor is of, whatever model it runs: its id begins with that. */
const programOf = (actor: string): string => actor.slice(0, actor.indexOf(':'));

/**
 * Which task a conversation of a program that Claude started is. Nothing on its lines says whose call started it: a
 * conversation not heard of before is the task of that program longest without one, in the same project if there is one
 * there, and only then one that had another conversation before (a command that runs agy twice). One heard of before
 * stays what it was; once that is over, only a turn it starts is news again: it was taken up again. One in the
 * background ends by the conversation's own word, so it is only ever taken for one in its own project: another's could
 * be anybody's. Null: nobody's. Undefined: late, and no news.
 */
function taskFor(outside: Outside, e: ActivityEvent): string | null | undefined {
  const before = outside.bound.find((one) => one.conversation === e.actor);
  if (before !== undefined && before.task !== null && outside.tasks.some((task) => task.actor === before.task)) return before.task;
  // The task it was is over: what it still says of itself is late.
  if (before !== undefined && e.kind !== 'turn.start') return before.task === null ? null : undefined;
  const here = (task: Task): boolean => task.project?.key === e.project?.key;
  const fits = outside.tasks.filter((task) => programOf(task.actor) === programOf(e.actor) && (task.job === null || task.project === null || e.project === null || here(task)));
  const free = fits.filter((task) => !outside.bound.some((one) => one.task === task.actor));
  return (free.find(here) ?? free[0] ?? (before === undefined ? fits.findLast(here) : undefined))?.actor ?? null;
}

/** What a program says of itself while it works for Claude, as news of the task it is: at the desk where that is at work, whatever model it turns out to run. */
function ofTask(task: Task, e: ActivityEvent): ActivityEvent[] {
  const own = { ...e, vendor: task.vendor, model: task.vendor === e.vendor ? e.model : null, actor: task.actor, parent: task.parent, project: task.project, job: task.job };
  if (e.kind === 'turn.start') return [{ ...own, kind: 'agent.start' }];
  if (e.kind !== 'turn.end') return [own];
  // The command that runs it tells its end. One in the background is only told of at its caller's next pause: there the program's own word is the first.
  return task.job === null ? [] : [{ ...own, kind: 'agent.end', outcome: e.outcome satisfies Outcome | null, pending: null }];
}

/** How far apart two things can be at the most of which the hook has the wrong one first. */
const MOMENT_MS = 1000;
/** No answer is given sooner than this. */
const SOONEST_MS = 300;
const TELLS: Partial<Readonly<Record<HookLine['event'], Lately['is']>>> = { 'tool.start': 'began', 'tool.end': 'over', 'tool.failed': 'over', ask: 'asked', prompt: 'turned', stop: 'ended', 'stop.failed': 'ended', interrupt: 'ended' };

/**
 * The hook is run anew for each thing that happens, and Claude Code waits for none of them: of a call that is over at
 * once, or that the person is asked about at once, the beginning can be written last or bear the later time. Taken as
 * they come, the call would go on for ever, or answer what was only just asked. So a call began before it was over and
 * before leave was asked for it, does not end before it began, and is over before the turn it was in. An answer that
 * comes with the next question, or before it, is to the one before: no news any more (null). `late`: the end of the
 * call that only now is known to have begun, which was told of already.
 */
function inOrder({ lately }: Outside, line: HookLine): { readonly lately: readonly Lately[]; readonly line: HookLine | null; readonly late: HookLine | null } {
  const by = JSON.stringify([line.from, line.session, line.helper]);
  const mine = lately.filter((one) => one.by === by);
  if (line.from === 'grok' && line.event === 'notice' && line.notice === 'approval') {
    // The one word Grok has for a request does not say of what: it is of what began last and is not over, whose end is then the answer.
    const waits = mine.findLast((one) => one.is === 'began' && one.call !== null && !mine.some((other) => other.is === 'over' && other.call === one.call));
    return { lately, line: waits === undefined ? line : { ...line, event: 'ask', notice: null, tool: waits.tool, call: waits.call }, late: null };
  }
  const is = TELLS[line.event];
  if (is === undefined) return { lately, line, late: null };
  const { tool, call } = line;
  /** Whether it can be of this call: Claude Code asks leave without saying for which. */
  const isOf = (one: Lately): boolean => one.call === null || call === null || one.call === call;
  const sameCall = (which: Lately['is']) => (call === null ? undefined : mine.find((one) => one.is === which && one.call === call));
  let at = Date.parse(line.at);
  let late: HookLine | null = null;
  if (line.event === 'stop' && mine.some((one) => one.is === 'turned' && at - one.at < SOONEST_MS)) return { lately, line: null, late };
  if (is === 'began') {
    const over = sameCall('over');
    if (over !== undefined) [at, late] = [Math.min(at, over.at - 1), over.line];
    const asked = mine.filter((one) => one.is === 'asked' && one.tool === tool && isOf(one) && one.at <= at && at - one.at <= MOMENT_MS).map((one) => one.at);
    if (asked.length > 0) at = Math.min(...asked) - 1;
  }
  if (is === 'over') {
    const began = sameCall('began')?.at ?? 0;
    const ended = mine.findLast((one) => one.is === 'ended' && one.at <= at && at - one.at <= MOMENT_MS && one.at > began);
    at = ended === undefined ? Math.max(at, began) : ended.at - 1;
  }
  if (is === 'asked') at = Math.max(at, ...mine.filter((one) => one.is === 'began' && one.tool === tool && isOf(one) && one.at - at <= MOMENT_MS).map((one) => one.at));
  const told = at === Date.parse(line.at) ? line : { ...line, at: new Date(at).toISOString() };
  return { lately: [...lately, { by, tool, call, at, is, line: told }].slice(-LATELY_KEPT), line: told, late };
}

/** One more line of the hook's, in the order they were written: what it comes to, after what was held back and is due by then. */
export function hearOutside(outside: Outside, written: HookLine, read: Read): Told {
  const first = letGo(outside, Date.parse(written.at));
  const { lately, line, late } = inOrder(first.outside, written);
  let now: Outside = { ...first.outside, lately };
  const events = [...first.events];
  if (line === null) return { outside: now, events };
  const claudes = line.from === 'claude';

  for (const wordless of fromHook(line, read)) {
    const e = { ...wordless, summary: wordsFor(wordless) };
    // A helper of a program that works for Claude is a helper of that work, and is gone with it.
    const bound = e.role === 'subagent' ? now.bound.find((one) => one.conversation === e.parent && one.task !== null) : undefined;
    if (bound !== undefined) {
      const task = now.tasks.find((one) => one.actor === bound.task);
      if (task !== undefined) events.push({ ...e, parent: task.actor, project: task.project });
      continue;
    }
    // The program's own word on work that Claude had it do.
    if (e.role === 'delegate' && e.parent === null) {
      const is = taskFor(now, e);
      if (is === undefined) continue;
      now = { ...now, bound: [...now.bound.filter((one) => one.conversation !== e.actor), { conversation: e.actor, task: is }].slice(-KEPT) };
      const task = now.tasks.find((one) => one.actor === is);
      const told = task === undefined ? [e] : ofTask(task, e);
      events.push(...told);
      now = { ...now, tasks: told.reduce((tasks, one) => (one.kind === 'agent.end' ? tasksAfter(tasks, one) : tasks), now.tasks) };
      continue;
    }
    // Right after its end only a session begun again, or asked something new, goes on: all else is late. But one that was
    // at work in several projects is over in each of them.
    const isAnew = (since: number): boolean => timeOf(e) >= since && (e.kind === 'session.start' || e.kind === 'turn.start' || e.kind === 'session.end' || timeOf(e) - since > MOMENT_MS);
    const ended = e.role === 'controller' ? now.over.find((one) => one.actor === e.actor) : undefined;
    if (ended !== undefined && !isAnew(ended.at)) continue;
    const unfinished = now.tasks.filter((task) => isCutShort(task, e));
    events.push(...unfinished.map((task, n) => neverRan(task, e, n)));
    now = { ...now, tasks: tasksAfter(now.tasks.filter((task) => !unfinished.includes(task)), e) };
    // Only a session of Claude's has its ends held, and only the session itself says whether it went on.
    if (!claudes || e.role !== 'controller' || e.vendorSession === null) {
      events.push(e);
      continue;
    }
    const at = timeOf(e);
    now = { ...now, over: now.over.filter((one) => one.actor !== e.actor) };
    if (e.kind === 'turn.end') {
      now = { ...now, held: [...now.held.filter((end) => end.actor !== e.actor), e] };
      continue;
    }
    // The end of a call, whose line can be written after the turn's own end, says nothing of the session's going on.
    if (e.kind === 'tool.end' || e.kind === 'ask.close') {
      events.push(e);
      continue;
    }
    // The hook's lines can land a little out of order: what happened before the turn's end does not follow it. Nor does a bare notice.
    const follows = (end: ActivityEvent): boolean => end.actor === e.actor && (e.kind === 'session.end' || (e.ask?.notice !== true && at >= timeOf(end)));
    now = {
      ...now,
      held: now.held.filter((end) => !follows(end)),
      over: e.kind === 'session.end' ? [...now.over, { actor: e.actor, at }].slice(-KEPT) : now.over,
    };
    events.push(e);
  }
  // The end told of before its beginning: only now is there a task that it ends, or that goes on in the background.
  if (late !== null) now = { ...now, tasks: fromHook(late, read).reduce(tasksAfter, now.tasks) };
  return { outside: now, events };
}
