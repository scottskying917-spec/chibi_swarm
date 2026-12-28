import type { Vendor } from '../contracts/activity.ts';
import type { HookLine } from '../contracts/hook-line.ts';
import { taskKindOf } from '../domain/task-kind.ts';
import { toolKindOf } from '../domain/tool-kind.ts';
import { checkIn, handsTo, saysLimit } from './command.ts';

/**
 * What of a vendor's hook is written down: each field is taken by its name, and everything else a program hands its
 * hooks (questions, answers, commands, files, what tools gave back) is left where it is. A command and what it gave
 * back, and what a helper is to do, are looked at for what the office wants to know of them, and no word of theirs is kept.
 *
 * Claude Code and Codex write their fields as `tool_name` and Grok as `toolName`: one reader takes both. agy's are of
 * their own form.
 */
type Fields = Readonly<Record<string, unknown>>;
type Env = Readonly<Record<string, string | undefined>>;
type Picked = Partial<Omit<HookLine, 'v' | 'at' | 'from' | 'event'>> & Pick<HookLine, 'event'>;

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const fieldsOf = (value: unknown): Fields => (isFields(value) ? value : {});
const textOf = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value.slice(0, 4096) : null);
const modelOf = (value: unknown): string | null => (typeof value === 'string' && /^[\w.:-]{1,64}$/.test(value) ? value : null);
/** A field by its name in small letters with lines between, or as Grok writes it. */
const field = (from: Fields, name: string): unknown => from[name] ?? from[name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())];

const EVENTS: ReadonlyMap<string, HookLine['event']> = new Map([
  ['sessionstart', 'session.start'],
  ['sessionend', 'session.end'],
  ['userpromptsubmit', 'prompt'],
  ['pretooluse', 'tool.start'],
  ['posttooluse', 'tool.end'],
  ['posttoolusefailure', 'tool.failed'],
  ['permissionrequest', 'ask'],
  ['notification', 'notice'],
  ['subagentstart', 'helper.start'],
  ['subagentstop', 'helper.end'],
  ['stop', 'stop'],
  ['stopfailure', 'stop.failed'],
  ['interrupt', 'interrupt'],
]);
const NOTICES: Readonly<Record<string, HookLine['notice']>> = { permission_prompt: 'approval', elicitation_dialog: 'question' };

/** What a tool gave back, as one text to look for a word in. */
const saidBack = (back: unknown): string => (typeof back === 'string' ? back : isFields(back) ? [back.stdout, back.stderr, back.output].filter((one) => typeof one === 'string').join('\n') : '');

/** Of a command: what it is for, and whose program it runs. */
function ofCommand(command: unknown, from: Vendor): Pick<HookLine, 'verifies' | 'hands'> & { proves: boolean } {
  if (typeof command !== 'string') return { verifies: false, proves: false, hands: null };
  // Only what Claude starts can tell who started it (`CLAUDECODE`): anyone else's shows itself, and would be there twice.
  return { ...checkIn(command), hands: from === 'claude' ? handsTo(command, from) : null };
}

/** A line of Claude Code's, Codex's or Grok's. */
function pickOf(from: Exclude<Vendor, 'gemini'>, raw: Fields, env: Env): Picked | null {
  const event = EVENTS.get(String(field(raw, 'hook_event_name') ?? '').replace(/_/g, '').toLowerCase());
  if (event === undefined) return null;
  const notice = event === 'notice' ? (NOTICES[String(field(raw, 'notification_type'))] ?? null) : null;
  if (event === 'notice' && notice === null) return null;

  const running = field(raw, 'background_tasks');
  const helper = textOf(field(raw, 'agent_id'));
  const base: Picked = {
    event,
    session: textOf(field(raw, 'session_id')),
    // Claude Code's own word for the project: where it is working at the moment changes with every `cd`.
    folder: (from === 'claude' ? textOf(env.CLAUDE_PROJECT_DIR) : null) ?? textOf(field(raw, 'workspace_root')) ?? textOf(raw.cwd),
    model: modelOf(raw.model),
    helper,
    notice,
    // A helper's end names the helper itself among what still runs.
    running: Array.isArray(running) ? running.flatMap((one) => (isFields(one) && textOf(one.id) !== null && one.id !== helper ? [textOf(one.id)!] : [])) : null,
    limited: event === 'stop.failed' && saysLimit([raw.error, field(raw, 'error_details')].map((one) => (typeof one === 'string' ? one : '')).join('\n')),
  };
  const tool = textOf(field(raw, 'tool_name'));
  if (tool === null) return base;

  const given = fieldsOf(field(raw, 'tool_input'));
  const back = field(raw, 'tool_response') ?? field(raw, 'tool_result');
  const got = event === 'tool.end' ? fieldsOf(back) : {};
  const shell = toolKindOf(tool) === 'shell';
  const { verifies, proves, hands } = ofCommand(shell ? given.command : null, from);
  const job = shell ? textOf(got.backgroundTaskId) : null;
  const helperStarted = toolKindOf(tool) === 'agent' ? textOf(got.agentId) : null;
  const task = helperStarted === null ? null : taskKindOf(textOf(given.description));
  // Claude Code tells of a command that failed by another event than of one that ended well; Codex says how it ended.
  const well = from === 'claude' ? got.interrupted !== true : got.exit_code === 0;
  return {
    ...base,
    tool,
    call: textOf(field(raw, 'tool_use_id')),
    job,
    launched: helperStarted === null ? null : { helper: helperStarted, model: modelOf(got.resolvedModel), ...(task !== null && { task }) },
    hands,
    verifies: verifies || (tool === 'Skill' && /verif/i.test(String(given.skill ?? ''))),
    passed: event === 'tool.end' && proves && well && job === null,
    limited: hands !== null && event !== 'tool.start' && saysLimit(saidBack(back) + String(raw.error ?? '')),
  };
}

/**
 * A line of agy's. It calls its hooks around every time it asks its model: only the first of a turn begins one, and a
 * turn is over when nothing goes on. A helper of its has a conversation of its own, which names the one it is of.
 */
function pickOfAgy(raw: Fields): Picked | null {
  const own = textOf(raw.conversationId);
  if (own === null) return null;
  const session = textOf(raw.rootConversationId) ?? own;
  const helper = own === session ? null : own;
  const folders = Array.isArray(raw.workspacePaths) ? raw.workspacePaths : [];
  const base = { session, helper, folder: textOf(folders[0]) ?? textOf(raw.cwd), model: modelOf(raw.modelName) };
  switch (raw.hookEventName) {
    case 'PreInvocation':
      return raw.invocationNum === 0 ? { ...base, event: helper === null ? 'prompt' : 'helper.start' } : null;
    case 'Stop': {
      if (raw.fullyIdle !== true || raw.continuationActive === true) return null;
      if (helper !== null) return { ...base, event: 'helper.end' };
      const limited = saysLimit(String(raw.error ?? ''));
      return { ...base, event: limited || raw.terminationReason === 'ERROR' ? 'stop.failed' : raw.terminationReason === 'USER_CANCELED' ? 'interrupt' : 'stop', limited };
    }
    case 'PreToolUse':
    case 'PostToolUse': {
      const call = fieldsOf(raw.toolCall);
      const tool = textOf(call.name);
      if (tool === null) return null;
      const failed = textOf(raw.error) !== null;
      const { verifies, proves } = ofCommand(tool === 'run_command' ? fieldsOf(call.args).CommandLine : null, 'gemini');
      const event = raw.hookEventName === 'PreToolUse' ? 'tool.start' : failed ? 'tool.failed' : 'tool.end';
      return { ...base, event, tool, call: textOf(call.id), verifies, passed: event === 'tool.end' && proves };
    }
    default:
      return null;
  }
}

/** The line for what `from`'s program handed its hook, or null when it is nothing the office wants to know of. */
export function pick(from: Vendor, raw: unknown, { env, now }: { env: Env; now: Date }): HookLine | null {
  if (!isFields(raw)) return null;
  const picked = from === 'gemini' ? pickOfAgy(raw) : pickOf(from, raw, env);
  if (picked === null) return null;
  const nothing = { session: null, folder: null, model: null, helper: null, tool: null, call: null, job: null, launched: null, hands: null, verifies: false, passed: false, limited: false, running: null, notice: null };
  const terminal = /^[\w-]{1,64}$/.exec(env.CHIBI_SWARM_TERMINAL ?? '')?.[0];
  return { v: 1, at: now.toISOString(), from, ...nothing, ...picked, by: from !== 'claude' && env.CLAUDECODE === '1' ? 'claude' : null, ...(terminal !== undefined && { terminal }) };
}
