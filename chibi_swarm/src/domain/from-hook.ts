import type { ActivityEvent, Outcome, Vendor } from '../contracts/activity.ts';
import type { HookLine } from '../contracts/hook-line.ts';
import { markOf, plainId, plainLine } from '../contracts/plain-text.ts';
import { taskWords } from './task-words.ts';
import { toolKindOf } from './tool-kind.ts';

/** The app's own hook's lines as events: what the vendors' programs do in the person's terminals. */

/** A folder as the key its room goes by: the same for the same folder however it is written, and not the path. */
export function projectKey(folder: string, platform: NodeJS.Platform): string {
  // Enough to tell one person's projects apart.
  return `p-${markOf(plainFolder(folder, platform))}`;
}
/** A folder as text that is the same however it is written. */
function plainFolder(folder: string, platform: NodeJS.Platform): string {
  const slashed = platform === 'win32' ? folder.replaceAll('\\', '/').toLowerCase() : folder;
  return slashed.length > 1 ? slashed.replace(/\/+$/, '') : slashed;
}

/** Whose character a model is, by its name; null when the name does not say. */
export function vendorOfModel(model: string | null): Vendor | null {
  if (model === null) return null;
  if (/^claude|^(opus|sonnet|haiku|fable)\b/i.test(model)) return 'claude';
  if (/^gemini/i.test(model)) return 'gemini';
  if (/^grok/i.test(model)) return 'grok';
  if (/^(gpt|codex|o\d)/i.test(model)) return 'gpt';
  return null;
}

export type Place = NonNullable<ActivityEvent['project']>;
/** The project that work in `folder` belongs to: the innermost of `mine` that it is in, or else the folder itself. Null for a folder with no name to call it by. */
export function placeOf(folder: string, mine: readonly { readonly key: string; readonly label: string; readonly folder: string }[], platform: NodeJS.Platform): Place | null {
  const here = plainFolder(folder, platform);
  let nearest: { place: Place; length: number } | null = null;
  for (const { key, label, folder: root } of mine) {
    const there = plainFolder(root, platform);
    if ((here === there || here.startsWith(there.endsWith('/') ? there : `${there}/`)) && there.length > (nearest?.length ?? -1)) nearest = { place: { key, label }, length: there.length };
  }
  if (nearest !== null) return nearest.place;
  const label = plainLine(folder).split(/[\\/]/).filter((part) => part.trim() !== '').at(-1)?.trim().slice(0, 120);
  return label === undefined || label === '' ? null : { key: projectKey(folder, platform), label };
}

const plainName = (name: string | null): string | null => (name !== null && /^[\w.:-]{1,120}$/.test(name) ? name : null);
/** An id put together from a vendor's ids, kept within what an id may be: one that got too long is stood in for like any other. */
const joined = (id: string): string => (id.length <= 300 ? id : `#${markOf(id)}`);
/** A value as text that is the same however its fields are ordered. */
const canonical = (value: unknown): string => JSON.stringify(value, (_, held: unknown) => (held !== null && typeof held === 'object' && !Array.isArray(held) ? Object.fromEntries(Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1))) : held));
/** The background work a line lists as still running. Null when it lists none at all, and when it lists more than an event can carry: a list cut short would say the rest is over. */
const stillRunning = (ids: readonly string[] | null): string[] | null => (ids === null || ids.length > 200 ? null : ids.flatMap((id) => plainId(id) ?? []));

/** The agent that a conversation of a vendor's program is. */
export const agentOf = (from: Vendor, session: string | null): string => `${from}:${plainId(session) ?? '-'}`;

export type Read = {
  /** The line's place among all that were read, and when it was. */
  readonly seq: number;
  readonly receivedAt: string;
  /** The project a folder is in (`placeOf`). */
  place(folder: string): Place | null;
};

/**
 * One line as the events it stands for: one, or more (a command that has another vendor's program do something is its
 * caller's tool call and that vendor's work; a call that started a helper also says which model the helper runs, and what it is to do).
 * They say nothing in words but what a helper is there for: the rest is for who hears them (`outside-work.ts`).
 */
export function fromHook(line: HookLine, read: Read): ActivityEvent[] {
  const session = plainId(line.session);
  // A program runs other vendors' models too: the character is the model's, when its name says whose it is.
  const vendor = vendorOfModel(line.model) ?? line.from;
  const main = agentOf(line.from, line.session);
  const helper = line.helper === null ? null : (plainId(line.helper) ?? '-');

  const base = {
    v: 3 as const,
    source: 'hook' as const,
    origin: 'external' as const,
    at: line.at,
    receivedAt: read.receivedAt,
    seq: read.seq,
    project: line.folder === null ? null : read.place(line.folder),
    account: null,
    vendor,
    owner: line.by,
    model: line.model,
    appSession: null,
    vendorSession: session,
    actor: helper !== null ? joined(`${main}>${helper}`) : main,
    parent: helper !== null ? main : null,
    role: helper !== null ? ('subagent' as const) : line.by !== null ? ('delegate' as const) : ('controller' as const),
    seat: null,
    turn: null,
    tool: null,
    ask: null,
    outcome: null,
    passed: false,
    pending: null,
    job: null,
    summary: null,
  };
  // The same for the same line however often it is read, and different for two lines that differ in anything at all:
  // two ends of a turn in the same instant, one listing background work and one listing none, are two happenings.
  const stem = `hook:${line.event}:${markOf(canonical(line))}`;
  const event = (n: number, more: Partial<ActivityEvent> & Pick<ActivityEvent, 'kind'>): ActivityEvent => ({ ...base, id: `${stem}#${n}`, ...more });

  const call = plainId(line.call);
  const name = plainName(line.tool);
  const kind = toolKindOf(line.tool, line.verifies);
  const job = plainId(line.job);
  // What is asked is its asker's, who asks one thing at a time. It goes by who asks and not by its call: that leave is
  // asked for the very same question names no call.
  const question = (closed: 'answered' | 'cancelled' | null) => ({ id: joined(`ask:${base.actor}`), kind: 'question' as const, call, tool: name, closed, notice: false });

  // A command that has another vendor's program do something: that vendor's character does the work, for as long as the
  // command runs. It is the work of the one whose command it is (a session's main agent, or one of its helpers), and of
  // that call: the same call id in another session is other work. Its id begins with the program it runs, then the
  // call, then `>`, then the caller: no vendor's id has a `>` in it, so two works never come to one id.
  const { hands } = line;
  const delegated = (n: number, more: Pick<ActivityEvent, 'kind' | 'outcome'> & Partial<Pick<ActivityEvent, 'job'>>): ActivityEvent[] =>
    hands === null ? [] : [event(n, { ...more, vendor: vendorOfModel(hands.model) ?? hands.vendor, owner: line.from, model: hands.model, actor: joined(`${hands.vendor}:for:${call ?? ''}>${base.actor}`), parent: base.actor, role: 'delegate' })];
  const calls = { call, name, kind: hands !== null ? ('agent' as const) : kind, background: job, blocked: false };
  /** How a call that ended ended. Codex and Grok tell of one that failed in the same words as of one that did not. */
  const ended: Outcome = line.limited ? 'rate-limited' : line.event === 'tool.failed' ? 'failed' : line.passed || line.from === 'claude' || line.from === 'gemini' ? 'ok' : 'unknown';

  switch (line.event) {
    case 'session.start':
    case 'session.end':
      return [event(0, { kind: line.event })];
    case 'prompt':
      return [event(0, { kind: 'turn.start' })];
    case 'tool.start':
      if (kind === 'ask') return [event(0, { kind: 'ask.open', ask: question(null) })];
      return [event(0, { kind: 'tool.start', tool: calls }), ...delegated(1, { kind: 'agent.start', outcome: null })];
    case 'tool.end':
    case 'tool.failed': {
      // A question that could not be put is no longer asked.
      if (kind === 'ask') return [event(0, { kind: 'ask.close', ask: question(line.event === 'tool.end' ? 'answered' : 'cancelled') })];
      const end = event(0, { kind: 'tool.end', tool: calls, outcome: ended, passed: line.passed && calls.kind === 'verify' && ended === 'ok' });
      // The call that started a helper says which model that helper runs, and what it is to do.
      const launched = plainId(line.launched?.helper ?? null);
      const [runs, task] = [line.launched?.model ?? null, line.launched?.task];
      if (launched !== null && (runs !== null || task !== undefined)) return [end, event(9, { kind: 'alive', vendor: vendorOfModel(runs) ?? vendor, model: runs, actor: joined(`${main}>${launched}`), parent: main, role: 'subagent', ...(task !== undefined && { does: taskWords(task) }) })];
      // Started in the background: the command is back at once, and the other vendor's work goes on as the job it names.
      return [end, ...(job !== null ? delegated(1, { kind: 'alive', outcome: null, job }) : delegated(1, { kind: 'agent.end', outcome: ended }))];
    }
    case 'ask':
      // To allow a question to be put is the question itself: the person sees one thing to answer.
      if (kind === 'ask') return [event(0, { kind: 'ask.open', ask: question(null) })];
      // A request that names no call is told from the next one by the line it came on: two of them are two requests.
      return [event(0, { kind: 'ask.open', ask: { id: call === null ? `ask:${stem}` : joined(`ask:${call}`), kind: 'approval', call, tool: name, closed: null, notice: false } })];
    case 'notice': {
      // The notice that something waits names no tool: it stands for the request, when that was not heard itself.
      const what = line.notice ?? 'approval';
      return [event(0, { kind: 'ask.open', ask: { id: joined(`ask:${main}:${what === 'approval' ? 'notice' : 'question'}`), kind: what, call: null, tool: null, closed: null, notice: true } })];
    }
    case 'helper.start':
      return helper === null ? [] : [event(0, { kind: 'agent.start' })];
    case 'helper.end':
      // A helper's end lists the background work that helper started and left running.
      return helper === null ? [] : [event(0, { kind: 'agent.end', outcome: 'unknown', pending: stillRunning(line.running) })];
    case 'stop':
    case 'stop.failed':
    case 'interrupt':
      return [event(0, { kind: 'turn.end', outcome: line.limited ? 'rate-limited' : line.event === 'stop' ? 'ok' : line.event === 'interrupt' ? 'interrupted' : 'failed', pending: helper !== null ? null : stillRunning(line.running) })];
  }
}
