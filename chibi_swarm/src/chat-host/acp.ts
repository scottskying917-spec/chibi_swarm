import { randomUUID } from 'node:crypto';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { plainId, plainLine } from '../contracts/plain-text.ts';
import { toolKindOfAcp } from '../domain/tool-kind.ts';
import { asText, Unusable } from './adapter.ts';
import type { Mode } from '../contracts/chat.ts';
import { asWords, commandsOf, isWithoutModel } from '../domain/commands.ts';
import type { Adapter, AdapterStart, StartAdapter } from './adapter.ts';
import { list, num, obj, str } from './json.ts';
import type { Json } from './json.ts';
import { planOf } from './plan.ts';
import { BEGINNING_MS, CLIENT, FIRST_ANSWER_MS, startRpc, troubleOfRefusal } from './rpc.ts';
import type { Outcome, Rpc } from './rpc.ts';
import { kindOf, modelOf, namesNoFile, placeOf, runsIn, sendsOf, staysIn, subjectAsked, subjectOf, toolName } from './subject.ts';
import { telling } from './telling.ts';
import type { Call, Request } from './telling.ts';

/** Another tool server's tool, as both agents call one: through a tool of their own that is given its name. */
type Through = { readonly server: string; readonly tool: string };

/** What sets the two agents apart. */
type Agent = {
  readonly vendor: 'gemini' | 'grok';
  /** What its program is started with, by what this one may do. */
  readonly args: (access: AdapterStart['access']) => readonly string[];
  /** What it has to find in its folder, by what it may do: the place in there, and what is in it. */
  readonly finds?: Readonly<Partial<Record<AdapterStart['access'], { readonly at: readonly string[]; readonly text: string }>>>;
  /** What it is told of where that is, when it finds it only so. */
  readonly finding?: (at: string, env: AdapterStart['env']) => Promise<Readonly<Record<string, string>>>;
  /** The id of the setting for how hard the model thinks. */
  readonly effort: string;
  /** The tool server's tool this call is of, from the call's own fields; null when it is a tool of the agent's own. */
  readonly through: (name: string | null, input: Json) => Through | null;
  /** Its own tools for changing one file, each with where it is told which. */
  readonly edits: ReadonlyMap<string, string>;
  /** Its own tools for making a picture, by the names it calls them; and those for making a film. */
  readonly draws: ReadonlySet<string | null>;
  readonly films: ReadonlySet<string | null>;
  /**
   * How it is given what the person says while it is at work. `interject`: by a request of its own, and what comes too
   * late for the prompt under way it answers in one it begins by itself. `prompt`: by another prompt, for which it leaves the
   * one under way as it is and goes on from there. (Both tried on 2026-12-28.)
   */
  readonly takesIn: 'interject' | 'prompt';
  /** What a turn used, from its result: all that went in, with what was remembered. */
  readonly used: (result: Json) => { readonly inputTokens: number | null; readonly outputTokens: number | null };
};

const total = (...parts: readonly unknown[]): number | null => (num(parts[0]) === null ? null : parts.reduce<number>((sum, part) => sum + (num(part) ?? 0), 0));

/**
 * Gemini reads files anywhere and searches the net without a word to the app (tried on 2026-12-27), and has no rules that
 * could be given at its start. What it takes is an agent of one's own with the tools it may have, which it finds in the
 * folder it works in: that folder is the app's own where one only sees or draws. One that draws is given its tool for
 * pictures and none that reads files: it sees what came out without one (tried on 2026-12-27). Asked
 * for a file, it had no way to it; `manage_task`, which its program adds, is for its own work.
 */
const AGY_AGENT = 'chibi-swarm';
const heldTo = (does: string, tools: readonly string[]) => ({
  at: ['.agents', 'agents', AGY_AGENT, 'agent.md'],
  text: `---\nname: ${AGY_AGENT}\ndescription: ${does}\nmainAgent: true\nsubagent: false\nexcludeDefaultComponents: true\ntools: [${tools.join(', ')}]\ncommandExecutionPolicy: "off"\ninheritMcp: false\ninheritCustomizations: false\n---\n\nYou work for an app. ${does}\n`,
});
const AGY_HELD = { see: heldTo('You answer one message of the app, in the form that is asked for there.', []), draw: heldTo('You make the picture the app asks for, and put it where it says.', ['generate_image']) };
const AGY: Agent = {
  vendor: 'gemini',
  args: (access) => ['acp', ...(access === 'see' || access === 'draw' ? ['--agent', AGY_AGENT] : [])],
  finds: AGY_HELD,
  effort: 'thought_level',
  through: (name, input) => (name === 'call_mcp_tool' ? { server: str(input.ServerName) ?? '', tool: str(input.ToolName) ?? '' } : null),
  edits: new Map(['write_file', 'edit_file', 'write_to_file', 'replace_file_content'].map((name) => [name, 'Path'])),
  draws: new Set(['generate_image']),
  films: new Set(),
  takesIn: 'prompt',
  used: ({ usage }) => {
    const { inputTokens, cachedReadTokens, cachedWriteTokens, outputTokens } = obj(usage);
    return { inputTokens: total(inputTokens, cachedReadTokens, cachedWriteTokens), outputTokens: num(outputTokens) };
  },
};
/**
 * What Grok has to be told before it starts: files anywhere, commands that only read, and the net are used by it in every
 * one of its modes without a word to the app (tried on 2026-12-26). Its rules against a tool hold whatever else is set.
 * One that sees has none of its tools. One that draws has to see what came out, which it puts in a folder of its own: it
 * may read what is named like a picture, wherever it is, and nothing else. A rule against `Edit` would take its tool for
 * pictures away too; what changes a file is asked for, and refused.
 */
const PICTURE_ENDS = ['.png', '.jpg', '.jpeg', '.webp'] as const;
/**
 * All names but those that end like that, as there is no rule that lets something through a rule against it: each letter
 * that is none of those which can stand there, before what stands after it; and what is no longer than an ending.
 */
function allButPictures(): readonly string[] {
  const after = new Map<string, Set<string>>();
  for (const end of PICTURE_ENDS) for (let at = 0; at < end.length; at++) after.set(end.slice(at + 1), (after.get(end.slice(at + 1)) ?? new Set()).add(end[at]!));
  return [...[...after].map(([rest, letters]) => `**/*[!${[...letters].join('')}]${rest}`), ...[1, 2, 3, 4].map((long) => `**/${'?'.repeat(long)}`)];
}
const NOT_FOR_DRAWING = ['Bash', 'Grep', 'WebFetch', 'WebSearch', 'MCPTool', 'Task', ...allButPictures().map((names) => `Read(${names})`)];
const heldBack = (tools: readonly string[]): readonly string[] => ['--disable-web-search', '--no-subagents', '--no-memory', ...tools.flatMap((tool) => ['--deny', tool])];
const GROK_HELD: Readonly<Partial<Record<AdapterStart['access'], readonly string[]>>> = { see: heldBack(['*']), draw: heldBack(NOT_FOR_DRAWING) };
/**
 * The rules and hooks the person wrote for it, their tool servers and all it kept of theirs are in the folder of its
 * settings, and what it borrows of theirs from other programs is told there. One that sees or draws has such a folder of
 * the app's own, that goes with its work, and signs in as the person all the same (tried on 2026-12-27).
 */
const off = (table: string, ...keys: readonly string[]): string => `[${table}]\n${keys.map((key) => `${key} = false\n`).join('')}`;
const GROK_OWN = {
  at: ['settings', 'config.toml'],
  text: [
    off('compat.claude', 'agents', 'hooks', 'mcps', 'rules', 'skills'),
    off('compat.cursor', 'agents', 'hooks', 'mcps', 'rules', 'skills'),
    off('compat.codex', 'hooks', 'skills'),
    off('managed_mcps', 'enabled', 'gateway_tools_enabled'),
    off('workflows', 'enabled'),
    off('cli', 'auto_update'),
    // The person may have said no to these in their own.
    off('features', 'telemetry'),
    off('telemetry', 'trace_upload'),
    off('diagnostics', 'error_reporting'),
  ].join('\n'),
};
type Env = Readonly<Record<string, string | undefined>>;
const grokHome = (env: Env): string => env.GROK_HOME ?? join(env.USERPROFILE ?? env.HOME ?? homedir(), '.grok');
/** Whether the person's organization has set things for their Grok: it goes by all of its own settings then, whatever it is started for. */
export const isGrokManaged = async (env: Env): Promise<boolean> =>
  (await Promise.all(['requirements.toml', 'managed_config.toml'].map((name) => stat(join(grokHome(env), name)).then(() => true, () => false)))).includes(true);
const GROK: Agent = {
  vendor: 'grok',
  args: (access) => [...(GROK_HELD[access] ?? []), 'agent', '--no-leader', 'stdio'],
  finds: { see: GROK_OWN, draw: GROK_OWN },
  finding: async (at, env) => {
    // What their organization has set for them holds for the app too: it stays with all of theirs then, and with the rules above.
    const own: Readonly<Record<string, string>> = (await isGrokManaged(env)) ? {} : { GROK_HOME: dirname(at), GROK_AUTH_PATH: env.GROK_AUTH_PATH ?? join(grokHome(env), 'auth.json') };
    return own;
  },
  effort: 'reasoning_effort',
  through: (name, input) => {
    if (name !== 'use_tool') return null;
    const [server = '', ...tool] = (str(input.tool_name) ?? '').split('__');
    return { server, tool: tool.join('__') };
  },
  edits: new Map(['write', 'search_replace'].map((name) => [name, 'file_path'])),
  // By their names, and by what they are in what they are given (tried on 2026-12-24, and as its source has them).
  draws: new Set(['image_gen', 'image_edit', 'ImageGen', 'ImageEdit']),
  films: new Set(['image_to_video', 'reference_to_video', 'ImageToVideo', 'ReferenceToVideo']),
  takesIn: 'interject',
  used: ({ _meta }) => ({ inputTokens: num(obj(_meta).inputTokens), outputTokens: num(obj(_meta).outputTokens) }),
};

/** The same of a tool called by the name such tools go by, with no tool of the agent's in between. */
function throughName(name: string | null): Through | null {
  if (name?.startsWith('mcp__') !== true) return null;
  const [, server = '', ...tool] = name.split('__');
  return { server, tool: tool.join('__') };
}

/** What an agent is told that stopped at the app's own no, and how often in one turn. */
const GO_ON = '[From the app, not from the person.] What you just asked for is not allowed here, and nobody can allow it: do not ask for it again. Go on with your task without it, and end with your whole answer in one message.';
const GOES_ON_MOST = 3;

/** A call put together from all that was sent of it: an update carries only what changed. */
type Merged = { readonly call: Call; readonly fields: Json; readonly through: Through | null; readonly settled: boolean; /** It is one of the agent's own tools for changing a file, and says which. */ readonly edits: boolean; /** One of its own for making a picture. */ readonly draws: boolean; /** The same, or one for making a film. */ readonly makes: boolean };

function mergedCall(agent: Agent, folder: string, id: string, before: Merged | undefined, update: Json): Merged {
  const fields: Json = { ...before?.fields, ...Object.fromEntries(Object.entries(update).filter(([, value]) => value !== null && value !== undefined)) };
  const input = obj(fields.rawInput);
  // A search that Grok's own servers do has no name in either place: what it is stands in what it is given.
  const own = str(fields.name) ?? str(obj(obj(fields._meta)['x.ai/tool']).name) ?? (input.backend === true ? str(input.variant) : null);
  const through = agent.through(own, input) ?? throughName(own);
  const name = through === null ? own : `mcp__${through.server}__${through.tool}`;
  const kinds = [kindOf(name), ...(through === null ? [toolKindOfAcp(str(fields.kind))] : [])];
  // Where the name and the kind do not agree, it is what the worse of the two says.
  const kind = (['shell', 'edit'] as const).find((bad) => kinds.includes(bad)) ?? kinds.find((one) => one !== 'other') ?? 'other';
  const named = [...list(fields.locations).map((place) => str(obj(place).path)), ...list(fields.content).map(obj).filter((part) => part.type === 'diff').map((part) => str(part.path))];
  const paths = [...named, ...[input.Path, input.file_path, input.path].map(str)];
  // A file is moved from one place to another: with one of them only, the other was not said.
  const more = kind === 'edit' && (namesNoFile(folder, named) || (fields.kind === 'move' && new Set(named.map((path) => placeOf(folder, path!)!.path)).size < 2));
  const where = runsIn(folder, str(input.Cwd) ?? str(input.cwd));
  const about = through === null ? { paths: [...where.first, ...paths, ...where.last], more, command: str(input.CommandLine) ?? str(input.command), url: str(input.Url) ?? str(input.url) } : {};
  const edits = through === null && own !== null && kind === 'edit' && str(input[agent.edits.get(own) ?? '']) !== null;
  const isOneOf = (tools: ReadonlySet<string | null>): boolean => through === null && (tools.has(own) || (own === null && tools.has(str(input.variant))));
  const draws = isOneOf(agent.draws);
  // Of a helper Grok says what it is to do, agy only what it is.
  const sends = sendsOf(name, str(input.description) ?? str(input.Role));
  return { call: { call: id, name: toolName(name), kind, subject: subjectOf(folder, about), ...sends }, fields, through, settled: str(fields.kind) !== null, edits, draws, makes: draws || isOneOf(agent.films) };
}

/** Where a tool says it has put a picture or a film: by itself, or as a field of what it answers. */
function putAt(fields: Json): string | null {
  for (const text of list(fields.content).map((part) => str(obj(obj(part).content).text))) {
    if (text === null) continue;
    try {
      const path = str(obj(JSON.parse(text)).path);
      if (path !== null) return path;
    } catch {
      // Plain words, or none that say where.
    }
  }
  return null;
}

/** The settings an agent offers for the conversation, each with what it can be set to. */
const offeredIn = (options: unknown, id: string) => {
  const option = list(options).map(obj).find((one) => one.id === id);
  // What can be chosen comes in one list, or in groups of them.
  const choices = list(option?.options).map(obj).flatMap((one) => ('options' in one ? list(one.options).map(obj) : [one]));
  return { current: str(option?.currentValue), choices: choices.map((one) => ({ value: str(one.value), name: str(one.name) })) };
};

/** For one that has no planning of its own. */
const PLAN_ONLY = 'For this message only: plan it, do not do it. Look at the project as much as you need; change nothing and run nothing. End with the plan: what you would change, file by file, and how you would check it. The person reads it and decides.';
const PUT_IN = 'The person said this while you were at work. Take it up, and go on with what you were doing from where you were: do not begin anew. All that was asked of you before is still to be done to its end.';
/** What the names of the prompts begin with that Grok begins by itself, for what came too late for the one it was put into. */
const BY_ITSELF = 'interject-fallback-';
/** After the end of a prompt Grok was given something in, so long it has to begin such a one. */
const BY_ITSELF_WITHIN = 400;
/** So long the end of a prompt waits for Grok to say whether it has taken what it was given: it does so at once. */
const TAKEN_WITHIN = 2000;
/** `agy` ends at a no at once, but not a prompt that was put into another and that it had not come to: of that it says no more. So long after the no it is taken for ended. */
const SILENT_AFTER_NO = 2000;
/** Its answers by which it has not taken what it was given. */
const NOT_TAKEN: ReadonlySet<string | null> = new Set(['not_queued', 'unsupported', 'dropped']);
/** What it sends while the model speaks. */
const SAYS: ReadonlySet<string | null> = new Set(['agent_message_chunk', 'agent_thought_chunk']);
/** What the person said while the agent was at work, and who is to know when it has it. */
type Put = { readonly text: string; readonly heard: () => void };
/** Whether a call is over, by what was sent of it. */
const isOver = ({ status }: Json): boolean => status === 'completed' || status === 'failed';
/** A piece of what is said to an agent. */
type Block = { readonly type: 'text'; readonly text: string } | { readonly type: 'image'; readonly mimeType: string; readonly data: string };
const inWords = (text: string): Block => ({ type: 'text', text });
/** What the model is told before the person's first words, by an agent that has no place of its own for it. */
const setApart = (told: string): string => `[Instructions from the app the person is using. The person did not write them.]\n${told}\n[End of the instructions. What follows is from the person.]\n\n`;

const OPTION_KINDS: ReadonlyMap<unknown, Request['options'][number]['kind']> = new Map([
  ['allow_once', 'allow-once'],
  ['allow_always', 'allow-always'],
  ['reject_once', 'reject-once'],
  ['reject_always', 'reject-always'],
]);

/** The ways of working in which nothing is changed or run without a word from here. */
const ASKS_FIRST: ReadonlySet<string | null> = new Set(['default', 'plan']);

/** Whether a setting is among those offered. */
const isOffered = (options: unknown, id: string): boolean => list(options).some((one) => obj(one).id === id);

const starting = (agent: Agent): StartAdapter => async (start: AdapterStart): Promise<Adapter> => {
  const { folder, tools } = start;
  let rpc: Rpc | null = null;
  let mode: Mode = start.mode;
  const tell = telling({ ...start, looks: () => mode === 'plan' }, async () => rpc?.kill());
  let session = start.vendorSession ?? '';
  let options: unknown = [];
  /** The conversation is there, and what is sent of its settings is how they are now. */
  let opened = false;
  /** What the agent sends while a conversation is taken up again is what was said before: none of it is told. */
  let begun = false;
  const calls = new Map<string, Merged>();
  /** The message being written: the agents give theirs no sure number, so each has the app's own. */
  let message: { readonly id: string; readonly vendorId: string | null } | null = null;
  let messages = 0;
  const life = Date.now().toString(36);

  /** What the person put in that has not gone to the agent yet. */
  let puts: Put[] = [];
  /** The prompts sent, one number more each time; the one the turn ends with (0: none is out); and those that have not ended. */
  let [prompts, last] = [0, 0];
  const out = new Set<number>();
  /** The agent has begun with the one the turn ends with. */
  let hasBegun = false;
  /** What the agent was given and has not been seen to come to. `isNext`: whatever it says from now on, it says with that before it. */
  let handed: { readonly put: Put; isNext: boolean }[] = [];
  /** An answer of the model's is under way that began before anything it is given now. */
  let answers = false;
  /** What it was given in this turn by its own request for that, each until it has answered. */
  let given: Promise<void>[] = [];
  /** It has no way to be given anything while a prompt is under way: that waits for its end. */
  let onlyAfter = false;
  /** The prompt it has begun by itself, as it calls it. */
  let byItself: string | null = null;
  /** It dropped what it was at for the app's own no, and is still to be told to go on with that. */
  let isOwed = false;
  /** The prompt the turn ends with was put into another. */
  let isPutInto = false;
  let silent: ReturnType<typeof setTimeout> | undefined;
  /** How often it may still be told in this turn to go on. */
  let more = GOES_ON_MOST;

  const isOwn = ({ through }: Merged): boolean => tools !== null && through?.server === tools.name && tools.tools.includes(through.tool);

  function sayIdentity(): void {
    const { current, choices } = offeredIn(options, 'model');
    tell.session(session, modelOf(current, null)[0]?.id ?? null, choices.flatMap((one) => modelOf(one.value, one.name)).slice(0, 100));
  }

  function endMessage(): void {
    if (message !== null) tell.completeMessage(message.id);
    message = null;
  }
  function takeText(update: Json): void {
    const vendorId = str(update.messageId);
    const more = str(obj(update.content).text);
    if (more === null) return;
    if (message !== null && message.vendorId !== vendorId) endMessage();
    message ??= { id: `${life}-m${++messages}`, vendorId };
    tell.text(message.id, more);
  }

  /** Puts what was sent of a call to what is known of it, and says it when it starts and when it ends. `known`: all there is to know of it has been sent. */
  function takeCall(update: Json, known: boolean = false): Merged | null {
    const id = plainId(str(update.toolCallId));
    if (id === null) return null;
    const merged = mergedCall(agent, folder, id, calls.get(id), update);
    calls.set(id, merged);
    if (isOwn(merged)) return merged;
    const { status } = merged.fields;
    const ended = isOver(merged.fields);
    // Grok names a call before it says what the call does: it is told once that is known.
    if (merged.settled || ended || known) {
      endMessage();
      tell.callStarted(merged.call, false);
    }
    const at = status === 'completed' && merged.makes ? putAt(merged.fields) : null;
    if (at !== null) start.made?.(at);
    if (ended) tell.callEnded(id, status === 'failed' ? 'failed' : 'done', merged.call);
    return merged;
  }

  function takeSettings(offered: unknown): void {
    options = offered;
    // Before that they are looked at once all of them are set.
    if (!begun) return;
    // It may go from planning to asking first by itself, for then it asks; never on to not asking.
    if (isOffered(options, 'mode') && !ASKS_FIRST.has(offeredIn(options, 'mode').current)) {
      tell.gone('version');
      return void rpc?.kill();
    }
    sayIdentity();
  }

  /** What it can be told to do by name, as it said last, by the conversation: that can come before the app has heard what this one is called. */
  const able = new Map<unknown, unknown>();
  function sayCommands(): void {
    if (!begun || start.once || !able.has(session)) return;
    tell.commands(agent.vendor, commandsOf(list(able.get(session)).map(obj).map((one) => ({ name: str(one.name), does: str(one.description), hint: str(obj(one.input).hint) }))));
  }

  function told(method: string, params: Json): void {
    if (method === 'session/update' && obj(params.update).sessionUpdate === 'available_commands_update') {
      able.set(params.sessionId, obj(params.update).availableCommands);
      return sayCommands();
    }
    if (params.sessionId !== session) return;
    const its = method === '_x.ai/queue/changed' ? str(params.runningPromptId) : null;
    if (its !== null && its !== byItself && its.startsWith(BY_ITSELF) && given.length > 0) {
      // Nobody waits for that any more: it is not to go on out of any turn, nor after a stop.
      if (!tell.goesOn()) return rpc?.notify('session/cancel', { sessionId: session });
      // The turn ends with that one now.
      byItself = its;
      last = ++prompts;
      hearAll();
      // It has dropped what it was at before, where that ended at a no.
      isOwed = tell.barred();
      if (tell.declined()) tell.goOn();
      return;
    }
    const update = obj(params.update);
    // Of the end of such a one it says no more than this.
    if (update.sessionUpdate === 'turn_completed' && byItself !== null && update.prompt_id === byItself) {
      byItself = null;
      return over(last, { result: { stopReason: update.stop_reason } });
    }
    if (method === '_x.ai/session_notification' && begun) {
      if (update.sessionUpdate === 'tool_call_delta_chunk') saysMore();
      if (update.sessionUpdate === 'response_completed') answered();
    }
    if (method !== 'session/update') return;
    if (update.sessionUpdate === 'config_option_update') return opened ? takeSettings(update.configOptions) : undefined;
    if (!begun) return;
    // The call itself is told only after the answer that has it is over; `agy` can begin with one.
    if (SAYS.has(str(update.sessionUpdate)) || (agent.takesIn === 'prompt' && update.sessionUpdate === 'tool_call')) saysMore();
    takeUpdate(update);
    hasBegun ||= last > 0;
    // `agy` is given it between two steps: put into an answer that asks for something and is told no, it would come to nothing.
    if (agent.takesIn === 'interject' || (update.sessionUpdate === 'tool_call_update' && isOver(update))) deliver();
    watch();
  }
  /** Waits for what may never come, anew with all that is said and with every no. */
  function watch(): void {
    clearTimeout(silent);
    if (isPutInto && tell.isRefused()) silent = setTimeout(endsSilently, SILENT_AFTER_NO, last);
  }
  function endsSilently(mine: number): void {
    if (mine !== last || !tell.goesOn() || !tell.isRefused()) return;
    // Whatever it still says of the prompts it was silent about is of no turn any more.
    out.clear();
    ended({ result: { stopReason: 'cancelled' } });
  }
  /** The model says something: with all before it that was there when it began. */
  function saysMore(): void {
    answers = true;
    if (!tell.goesOn()) return;
    const those = handed.filter(({ isNext }) => isNext);
    handed = handed.filter(({ isNext }) => !isNext);
    for (const { put } of those) put.heard();
  }
  function answered(): void {
    answers = false;
    for (const one of handed) one.isNext = true;
  }
  function hearAll(): void {
    for (const { put } of handed.splice(0)) put.heard();
  }
  function takeUpdate(update: Json): void {
    switch (update.sessionUpdate) {
      case 'agent_message_chunk':
        takeText(update);
        break;
      case 'agent_thought_chunk':
        tell.thinking();
        break;
      case 'tool_call':
      case 'tool_call_update':
        if (tell.inTurn()) takeCall(update);
        break;
      case 'plan':
        tell.passing(planOf(list(update.entries).map(obj).map((step) => [str(step.content), step.status] as const)));
        break;
    }
  }

  function asked(id: string | number, method: string, params: Json): void {
    // Reading, writing and running through the app were never offered: whatever else is asked is refused too.
    if (method !== 'session/request_permission') return rpc?.refuse(id);
    const cancel = (): void => rpc?.reply(id, { outcome: { outcome: 'cancelled' } });
    const choose = (optionId: unknown): void => (optionId === undefined ? cancel() : rpc?.reply(id, { outcome: { outcome: 'selected', optionId } }));
    if (params.sessionId !== session) return cancel();
    const offered = list(params.options).map(obj);
    /** The one option of a kind, when its id is no other's too. */
    const only = (kind: string): unknown => {
      const id = offered.find((option) => option.kind === kind)?.optionId;
      return offered.filter((option) => option.optionId === id).length === 1 ? id : undefined;
    };
    const merged = tell.inTurn() ? takeCall(obj(params.toolCall), true) : null;
    if (merged === null) return cancel();
    if (isOwn(merged)) return choose(only('allow_once'));
    const request: Request = {
      vendorId: String(id),
      call: merged.call.call,
      kind: merged.call.kind,
      subject: subjectAsked(merged.call.subject, merged.through === null ? { tool: merged.call.name, from: null, given: merged.fields.rawInput } : { tool: merged.through.tool, from: merged.through.server, given: merged.fields.rawInput }),
      untold: merged.through !== null,
      edits: merged.edits,
      // Not told what it is given, nobody can say which files go along.
      draws: merged.draws && typeof merged.fields.rawInput === 'object' && merged.fields.rawInput !== null && staysIn(folder, merged.fields.rawInput),
      options: offered.map((option) => {
        const kind = OPTION_KINDS.get(option.kind) ?? 'other';
        return { id: str(option.optionId) ?? '', kind, label: kind === 'other' ? plainLine(str(option.name) ?? '').slice(0, 80) : null, send: () => choose(option.optionId) };
      }),
      allow: () => choose(only('allow_once')),
      refuse: () => choose(only('reject_once')),
      cancel,
    };
    tell.request(request);
    watch();
  }

  const finds = agent.finds?.[start.access];
  let env = start.env;
  if (finds !== undefined) {
    const at = join(folder, ...finds.at);
    await mkdir(dirname(at), { recursive: true });
    await writeFile(at, finds.text);
    env = { ...env, ...(await agent.finding?.(at, env)) };
  }
  const running = await startRpc({ program: start.program, folder, env, signal: start.signal, args: agent.args(start.access), stamp: { jsonrpc: '2.0' }, told, asked, gone: tell.gone });
  rpc = running;

  /** Sets one of the conversation's settings, when what is wanted is offered and not so already. */
  async function set(id: string, value: string | null): Promise<void> {
    const { current, choices } = offeredIn(options, id);
    if (value === null || value === current || !choices.some((one) => one.value === value)) return;
    const answer = await running.call('session/set_config_option', { sessionId: session, configId: id, value }, BEGINNING_MS);
    if (Array.isArray(answer.configOptions)) options = answer.configOptions;
  }

  /** The agent's own mode for this one: one with none is told in words, and held to it here. In planning none makes a picture. */
  const modeName = (): string => (start.access === 'draw' || (start.access === 'write' && mode !== 'plan') ? 'default' : 'plan');
  let turned: Promise<unknown> = Promise.resolve();
  /** How many changes of it are not answered yet; and the person's words that are held until they are. */
  let turning = 0;
  let held: readonly Block[] | null = null;
  let hasModes = false;
  let seesPictures = false;

  /** What still has to go before the person's first words. */
  let toldFirst: string | null = null;
  try {
    const capabilities = { fs: { readTextFile: false, writeTextFile: false }, terminal: false };
    const hello = await running.call('initialize', { protocolVersion: 1, clientCapabilities: capabilities, clientInfo: CLIENT }, FIRST_ANSWER_MS);
    seesPictures = obj(obj(hello.agentCapabilities).promptCapabilities).image === true;
    const appends = obj(obj(obj(obj(hello.agentCapabilities)._meta).antigravity).systemPrompt).append === true;
    const conversation: Json = {
      cwd: folder,
      mcpServers: tools === null ? [] : [{ name: tools.name, command: tools.command, args: tools.args, env: Object.entries({ ...tools.env, ...tools.secret }).map(([name, value]) => ({ name, value })) }],
      ...(start.told !== null && appends ? { _meta: { antigravity: { systemPrompt: { append: start.told } } } } : {}),
    };
    if (start.vendorSession === null) {
      const fresh = await running.call('session/new', conversation, BEGINNING_MS);
      session = str(fresh.sessionId) ?? '';
      options = fresh.configOptions;
      // Without its number nothing more could be said in it.
      if (session === '') throw new Unusable('version');
    } else {
      const taken = await running.call('session/load', { ...conversation, sessionId: session }, BEGINNING_MS, (refusal) =>
        // The protocol's code for something that is not there; Grok's for the file it keeps the conversation in.
        refusal.code === -32002 || obj(refusal.data).code === 'FS_NOT_FOUND' ? 'session-missing' : troubleOfRefusal(refusal),
      );
      options = taken.configOptions;
    }
    if (!appends && (start.vendorSession === null || start.untold === true)) toldFirst = start.told;
    opened = true;
    // Said outright either way: the person's own setting may be to change files without asking.
    const named = modeName();
    hasModes = isOffered(options, 'mode');
    await set('mode', named);
    await set('model', start.model);
    await set(agent.effort, start.effort);
    // One that has modes, from the start or with this model, and is not in this one may do what it was not to.
    hasModes ||= isOffered(options, 'mode');
    if (hasModes && offeredIn(options, 'mode').current !== named) throw new Unusable('version');
  } catch (error) {
    tell.silence();
    await running.kill();
    throw error;
  }
  begun = true;
  sayIdentity();
  sayCommands();

  /** Says this to the agent and waits for its end. `withThese`: what the person put in that it brings, while another prompt is under way. */
  function prompt(words: readonly Block[], withThese: readonly Put[] = []): void {
    const mine = (last = ++prompts);
    const before = [...out];
    isPutInto = before.length > 0;
    out.add(mine);
    hasBegun = false;
    // One that is under way ends with that, whatever it was just saying.
    handed.push(...withThese.map((put) => ({ put, isNext: before.length === 0 })));
    running.ask('session/prompt', { sessionId: session, prompt: words }, (outcome) => {
      if (!out.delete(mine)) return;
      // One like that is not taken in the middle of another: the turn ends with that one still, and this goes after it.
      if (!('result' in outcome) && mine === last && before.some((one) => out.has(one))) {
        onlyAfter = true;
        last = before.findLast((one) => out.has(one))!;
        isPutInto = false;
        handed = handed.filter(({ put }) => !withThese.includes(put));
        puts.unshift(...withThese);
        return;
      }
      if ('result' in outcome) {
        const used = agent.used(outcome.result);
        if (used.inputTokens !== null || used.outputTokens !== null) tell.passing({ type: 'usage', ...used });
      }
      if (out.size <= 1) answered();
      over(mine, outcome);
    });
  }
  /** One of the prompts is over. The turn ends with the last of them. */
  function over(mine: number, outcome: Outcome): void {
    if (mine !== last) return;
    if (given.length === 0 || !tell.goesOn()) return ended(outcome);
    // What it was given last can have come just too late: then it begins with that by itself, and says so in a moment.
    void Promise.race([Promise.all(given), new Promise((later) => setTimeout(later, TAKEN_WITHIN))])
      .then(() => new Promise((later) => setTimeout(later, BY_ITSELF_WITHIN)))
      .then(() => {
        if (mine === last) ended(outcome);
      });
  }
  /** The last of the turn's prompts is over: so is the turn, unless there is something to go on with. */
  function ended(outcome: Outcome): void {
    last = 0;
    if (!('result' in outcome)) return tell.endTurn('failed', troubleOfRefusal(outcome.refusal));
    const { stopReason } = outcome.result;
    if (stopReason === 'refusal') return tell.endTurn('refused');
    // Both agents drop everything at any no, `agy` even as if it had finished. Where it was the app's own, it is told to go on.
    const wasBarred = stopReason !== 'max_tokens' && tell.barred();
    const isBarred = wasBarred || (isOwed && stopReason !== 'max_tokens');
    isOwed = false;
    // It has come to all it was given where it ended by itself. What it dropped with the rest is said to it again.
    if (stopReason === 'end_turn' && !wasBarred && !tell.declined() && tell.goesOn()) hearAll();
    puts.unshift(...handed.splice(0).map(({ put }) => put));
    if (isBarred && more === 0) return tell.endTurn('failed');
    if (isBarred) more -= 1;
    // After the person's own no it goes on as well, where they had said something besides.
    if (puts.length > 0 && tell.goesOn()) {
      const these = puts.splice(0);
      tell.goOn();
      calls.clear();
      return prompt([...(isBarred ? [inWords(GO_ON)] : []), ...putWords(these)], these);
    }
    calls.clear();
    if (isBarred) return prompt([inWords(GO_ON)]);
    if (stopReason === 'max_tokens') return tell.endTurn('max-tokens');
    if (tell.declined()) return tell.endTurn('declined');
    // Without the person's stop or refusal, a turn cut off is one that went wrong.
    tell.endTurn(stopReason === 'end_turn' ? 'completed' : 'failed');
  }

  /** What has to be said anew with each message of the person's: one with no planning of its own is told that this is only to be planned. */
  const planOnly = (): readonly Block[] => (mode === 'plan' && !hasModes ? [inWords(setApart(PLAN_ONLY))] : []);
  const putWords = (these: readonly Put[]): readonly Block[] => [...planOnly(), inWords(setApart(PUT_IN)), ...these.map(({ text }) => inWords(text))];

  /** Gives the agent what the person put in, when it can take it: not while they are still to answer something, for a no of theirs would end the prompt with it. */
  function deliver(): void {
    if (puts.length === 0 || last === 0 || !hasBegun || onlyAfter || !tell.goesOn() || tell.asks()) return;
    // It is only seen whether it goes on by itself: this is said after that.
    if (out.size === 0 && byItself === null) return;
    if (agent.takesIn === 'interject') {
      const now = given;
      for (const put of puts.splice(0)) {
        const words = [...planOnly().map((block) => (block.type === 'text' ? block.text : '')), put.text].join('');
        given.push(
          new Promise((answered) => {
            running.ask('_x.ai/interject', { sessionId: session, text: words, interjectionId: randomUUID() }, (outcome) => {
              // That turn is over.
              if (now !== given) return;
              if ('result' in outcome && !NOT_TAKEN.has(str(obj(outcome.result.result).status))) handed.push({ put, isNext: !answers });
              else {
                onlyAfter = true;
                puts.push(put);
              }
              answered();
            });
          }),
        );
      }
      return;
    }
    // It would leave a call that is under way, and one that took the place of another is still to be begun with.
    if (out.size > 1 || [...calls.values()].some(({ fields }) => !isOver(fields))) return;
    const these = puts.splice(0);
    prompt(putWords(these), these);
  }

  return {
    send: (text, pictures = [], isCommand = false) => {
      if (!tell.begin()) return;
      // It was asked for what is in the picture: its answer without that would be of something else.
      if (start.access === 'see' && pictures.length > 0 && !seesPictures) return tell.endTurn('failed', 'version');
      calls.clear();
      message = null;
      [puts, handed, given, byItself, more, last, answers, onlyAfter, isOwed] = [[], [], [], null, GOES_ON_MOST, 0, false, false, false];
      out.clear();
      const shown = seesPictures ? pictures.map((one): Block => ({ type: 'image', mimeType: `image/${one.type}`, data: asText(one) })) : [];
      const unseen = seesPictures || pictures.length === 0 ? [] : [setApart(`${pictures.length} picture(s) went with this message, and you cannot be shown pictures. Tell the person so.`)];
      const besides = [...[...(toldFirst === null ? [] : [setApart(toldFirst)]), ...unseen].map(inWords), ...planOnly(), ...shown];
      // It takes a command for one only where that is the first thing it reads.
      const isLone = isCommand && isWithoutModel(text);
      const words = !isCommand ? [...besides, inWords(asWords(text))] : isLone ? [inWords(text)] : [inWords(text), ...besides];
      // The model hears nothing of one its program does by itself: what it is to know first goes with the next.
      if (!isLone) toldFirst = null;
      if (turning === 0) return prompt(words);
      held = words;
      void turned.then(() => {
        if (held !== words) return;
        held = null;
        prompt(words);
      });
    },
    putIn: async (text, heard) => {
      if (!tell.goesOn()) return false;
      puts.push({ text, heard });
      if (agent.takesIn === 'interject') deliver();
      return true;
    },
    stop: () =>
      tell.stop(() => {
        puts = [];
        // What was never handed over has nobody to stop it.
        if (held !== null) tell.endTurn('stopped');
        else running.notify('session/cancel', { sessionId: session });
        held = null;
      }),
    answer: (request, option, kind) => {
      const isAnswered = tell.answer(request, option, kind);
      watch();
      return isAnswered;
    },
    answerQuestion: tell.answerQuestion,
    setMode: (next) => {
      mode = next;
      // One after the other: what it is in is known only once it has answered. Not taken, it is still held to the planning here.
      turning += 1;
      turned = turned
        .then(() => set('mode', modeName()))
        .catch(() => undefined)
        .then(() => {
          turning -= 1;
        });
    },
    refuse: (request) => {
      const isRefused = tell.refuse(request);
      watch();
      return isRefused;
    },
    close: () => {
      held = null;
      clearTimeout(silent);
      tell.silence();
      return running.close();
    },
  };
};

/** With what each of the two is started. */
export const ACP_ARGS = { gemini: AGY.args('read'), grok: GROK.args('read') } as const;
/** Gemini, through Google's `agy acp`. */
export const startGemini: StartAdapter = starting(AGY);
/** Grok, through `grok agent stdio`. */
export const startGrok: StartAdapter = starting(GROK);
