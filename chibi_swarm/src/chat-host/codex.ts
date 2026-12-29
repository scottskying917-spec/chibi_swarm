import { resolve } from 'node:path';
import type { ChatEventOf } from '../contracts/chat.ts';
import { plainBlock, plainId, plainLine, taskLine } from '../contracts/plain-text.ts';
import { asText, Unusable } from './adapter.ts';
import type { Mode } from '../contracts/chat.ts';
import { COMPACT, commandIn, commandsOf, isCompact } from '../domain/commands.ts';
import type { Adapter, AdapterStart, Picture, StartAdapter, ToolServer, Trouble } from './adapter.ts';
import { list, num, obj, str } from './json.ts';
import type { Json } from './json.ts';
import { planOf } from './plan.ts';
import { BEGINNING_MS, CLIENT, FIRST_ANSWER_MS, startRpc, troubleOfRefusal } from './rpc.ts';
import type { Rpc } from './rpc.ts';
import { within } from './program.ts';
import { cutTo, optionsOf } from './question.ts';
import { kindOf, modelOf, namesNoFile, placeOf, runsIn, sendsOf, subjectOf, subjectUsing, toolName } from './subject.ts';
import { telling } from './telling.ts';
import type { Call, Request } from './telling.ts';
import { troubleOf } from './trouble.ts';

/** The app's tool server, for this one conversation. Of what is secret only the names are there: Codex hands those on from its own environment. */
const serverSettings = (tools: ToolServer): Json => ({
  command: tools.command,
  args: tools.args,
  env: tools.env,
  env_vars: Object.keys(tools.secret),
  tool_timeout_sec: 3600,
  tools: Object.fromEntries(tools.tools.map((tool) => [tool, { approval_mode: 'approve' }])),
});

/**
 * One that only looks has none of the person's own tools: those are run outside the box Codex keeps its commands in, and
 * nobody is asked before one that writes. The apps and plugins of the account are left out as a whole.
 */
const NO_APPS = ['-c', 'features.apps=false', '-c', 'features.plugins=false'] as const;
/**
 * One that only sees has none of Codex's own either: not the one for commands, with which it could read any file there is,
 * nor those for pictures, for helpers and for a browser. Nor does it run what the person has it run besides, their hooks
 * and what it tells of each turn. A picture goes along with the words. One it does not know yet it passes over.
 */
const NO_TOOLS = [
  ...['shell_tool', 'unified_exec', 'view_image', 'image_generation', 'multi_agent', 'computer_use', 'browser_use', 'in_app_browser', 'goals', 'sleep_tool', 'hooks'].flatMap((tool) => ['-c', `features.${tool}=false`]),
  ...['-c', 'notify=[]'],
];
/**
 * Begun apart from the person's own: without the rules they wrote for it (`AGENTS.md`), without their tool servers, and
 * with no place to run or read anything in. It asks for words of the app's own in place of the vendor's. An older one
 * passes all but those over: one that does not say it is apart is told nothing.
 */
const APART = { isolatedDynamicTools: true, environments: [], dynamicTools: [], baseInstructions: 'You answer one message of an app, in the form that is asked for there.' } as const;
const PAGES_MOST = 50;
const SERVERS_MOST = 1000;
/** How long the whole list may take. Each server is started for it, and one that never answers holds it up for a minute. */
const LIST_MS = 10_000;
/** `plugin`: the one it came with, which has its settings; null for one of the person's own. */
type Server = { readonly name: string; readonly plugin: string | null };
/** The tool servers the person's Codex would start, plugins and all. Null when it cannot say, or takes too long: a list that is not whole and in order is as good as none. */
async function listedServers(running: Rpc): Promise<readonly Server[] | null> {
  const servers: Server[] = [];
  let late = false;
  const read = async (): Promise<boolean> => {
    const seen = new Set<unknown>();
    let cursor: unknown = null;
    do {
      const page: Json = await running.call('mcpServerStatus/list', { detail: 'toolsAndAuthOnly', ...(cursor === null ? {} : { cursor }) }, BEGINNING_MS);
      if (!Array.isArray(page.data)) return false;
      for (const server of page.data) {
        const name = str(obj(server).name);
        if (name === null) return false;
        servers.push({ name, plugin: str(obj(server).pluginId) });
      }
      seen.add(cursor);
      cursor = page.nextCursor ?? null;
      if (servers.length > SERVERS_MOST || (cursor !== null && (str(cursor) === null || seen.has(cursor) || seen.size >= PAGES_MOST))) return false;
    } while (cursor !== null && !late);
    return !late;
  };
  const whole = read().catch(() => false);
  const came = await within(whole, LIST_MS);
  late = !came;
  return came && (await whole) ? servers : null;
}

/** What Codex calls all the apps of the account together. They have settings of their own. */
const APPS = 'codex_apps';
/** Comes with the vendor's own app and runs whatever the model writes in it. The model has commands for that, and those a card can show. */
const RUNS_ANYTHING = 'node_repl';
const OFF = { enabled: false };
const isTable = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Every place in the person's settings by which a tool would go unasked, set to `asks`. A tool they allowed for good by its name stays allowed; a whole server or app is asked for again, for what sets that is as often a program as the person. */
function asking(settings: unknown, asks: string): Json {
  const said = Object.entries(isTable(settings) ? settings : {}).flatMap(([name, value]): readonly (readonly [string, unknown])[] => {
    if (name === 'default_tools_approval_mode' || (name === 'approval_mode' && value !== 'approve')) return [[name, asks]];
    if (name === 'approvals_reviewer') return [[name, 'user']];
    const within = asking(value, asks);
    return Object.keys(within).length === 0 ? [] : [[name, within]];
  });
  return Object.fromEntries(said);
}
/** One table over the other, table by table. */
const over = (under: Json, top: Json): Json => Object.fromEntries([...Object.entries(under), ...Object.entries(top).map(([name, value]) => [name, isTable(value) && isTable(under[name]) ? over(under[name], value) : value] as const)]);

/**
 * How the tool servers go along: the app's own, `ours`, and the person's. One that only looks has none of theirs. One that
 * may change things has them, but whatever they are to do is asked first: a tool says of itself whether it only reads,
 * Codex believes it and asks nobody then, and some that say so write files (seen with 0.180.0). What the apps of the
 * account say of theirs is the vendor's word: of those the ones that change something ask. All of it is in the settings of
 * the conversation: this table stands in place of one from the command line.
 */
async function serversOf(start: AdapterStart, running: Rpc, folder: string): Promise<Json> {
  // One that is begun apart has none of them as it is.
  if (start.access === 'see') return {};
  const ours = start.tools === null ? [] : [[start.tools.name, serverSettings(start.tools)] as const];
  // With those of the project, where the person trusts it. None is started to learn the names.
  const config = obj((await running.call('config/read', { includeLayers: false, cwd: folder }, BEGINNING_MS)).config);
  // It says so when there are none. Where it says nothing, there may be some.
  if (!isTable(config.mcp_servers)) throw new Unusable('version');
  const names = Object.keys(config.mcp_servers);
  // Those of plugins and apps are off by the command line.
  if (start.access !== 'write') return { mcp_servers: Object.fromEntries([...names.map((name) => [name, OFF] as const), ...ours]) };
  const first = (name: string): Json => (name === RUNS_ANYTHING ? OFF : { default_tools_approval_mode: 'prompt' });
  const listed = await listedServers(running);
  const own = Object.fromEntries([...new Set([...names, ...(listed ?? []).filter((one) => one.plugin === null && one.name !== APPS).map((one) => one.name)])].map((name) => [name, first(name)]));
  const mcpServers = Object.fromEntries([...Object.entries(over(asking(config.mcp_servers, 'prompt'), own)), ...ours]);
  // Those of plugins are known by that list alone.
  if (listed === null) return { mcp_servers: mcpServers, features: { apps: false, plugins: false } };
  const plugins = Object.fromEntries([...new Set(listed.flatMap(({ plugin }) => plugin ?? []))].map((plugin) => [plugin, { mcp_servers: Object.fromEntries(listed.filter((one) => one.plugin === plugin).map(({ name }) => [name, first(name)])) }]));
  return {
    mcp_servers: mcpServers,
    plugins: over(asking(config.plugins, 'prompt'), plugins),
    apps: over(asking(config.apps, 'writes'), { _default: { default_tools_approval_mode: 'writes' } }),
  };
}

/** What the conversation is begun or taken up again with. */
function threadSettings(start: AdapterStart, servers: Json): Json {
  return {
    cwd: start.folder,
    ...(start.access === 'write' ? { sandbox: 'workspace-write', approvalPolicy: 'untrusted' } : { sandbox: 'read-only', approvalPolicy: 'never' }),
    // Said outright: else a model of the vendor's may answer in the person's place.
    approvalsReviewer: 'user',
    ...(start.once ? { ephemeral: true } : {}),
    ...(start.model === null ? {} : { model: start.model }),
    ...(start.access === 'see' ? { ...APART, developerInstructions: start.told ?? APART.baseInstructions } : start.told === null ? {} : { developerInstructions: start.told }),
    config: {
      ...(start.effort === null ? {} : { model_reasoning_effort: start.effort }),
      ...(start.access === 'search' ? { web_search: 'live' } : start.access === 'see' ? { web_search: 'disabled' } : {}),
      ...servers,
    },
  };
}

/**
 * What a turn is begun with once the person has left more or less to it than at the start; it stays for the turns after.
 * In `auto` a model of the vendor's looks at each step in the person's place. In `plan` whatever is more than looking is still
 * asked for, and refused by the app: with nothing asked at all, the person's own tools could change things, for they run outside the box. `begun`: the guard the conversation began with.
 */
const modeSettings = (mode: Mode, begun: Json): Json =>
  mode === 'plan'
    ? { approvalPolicy: 'on-request', approvalsReviewer: 'user', sandboxPolicy: { type: 'readOnly' } }
    : { approvalPolicy: mode === 'auto' ? 'on-request' : 'untrusted', approvalsReviewer: mode === 'auto' ? 'auto_review' : 'user', sandboxPolicy: begun.type === 'workspaceWrite' ? begun : { type: 'workspaceWrite' } };
/** Files changed without asking are the app's own answer: to Codex it is the same as asking. */
const asCodex = (mode: Mode): Mode => (mode === 'edits' ? 'ask' : mode);

/** One with nothing in it cannot be taken up again (tried with 0.179.0): this is in it until the person says something. */
const BEGUN_FOR_TERMINAL = 'The person goes on with you in a terminal of the app they use.';

/** Codex reads and searches with commands, and says which ones do no more than that. */
function commandKind(actions: readonly Json[]): Call['kind'] {
  if (actions.length === 0 || !actions.every((action) => action.type === 'read' || action.type === 'listFiles' || action.type === 'search')) return 'shell';
  return actions.every((action) => action.type === 'read') ? 'read' : 'search';
}

const changedPaths = (item: Json): readonly (string | null)[] =>
  list(item.changes).map(obj).flatMap((change) => [str(change.path), ...('move_path' in obj(change.kind) && obj(change.kind).move_path !== null ? [str(obj(change.kind).move_path)] : [])]);
/** What a change of files is about. `more`: it asks for something besides. */
const changeOf = (folder: string, item: Json, more: boolean = false): Call['subject'] => subjectOf(folder, { paths: changedPaths(item), more: more || namesNoFile(folder, changedPaths(item)) });

/** A step of the turn as a tool call; null for one that is none (a message, a thought). */
function callOf(folder: string, item: Json): Call | null {
  const call = plainId(str(item.id));
  if (call === null) return null;
  switch (item.type) {
    case 'commandExecution': {
      const actions = list(item.commandActions).map(obj);
      const from = str(item.cwd) ?? folder;
      const files = actions.map((action) => str(action.path)).map((path) => (path === null ? null : resolve(from, path)));
      const where = runsIn(folder, from);
      return { call, name: null, kind: commandKind(actions), subject: subjectOf(folder, { paths: [...where.first, ...files, ...where.last], command: str(item.command) }) };
    }
    case 'fileChange':
      return { call, name: 'apply_patch', kind: 'edit', subject: changeOf(folder, item) };
    case 'mcpToolCall': {
      const name = `mcp__${str(item.server) ?? ''}__${str(item.tool) ?? ''}`;
      return { call, name: toolName(name), kind: kindOf(name), subject: subjectOf(folder, {}) };
    }
    case 'webSearch':
      return { call, name: 'web_search', kind: 'web', subject: subjectOf(folder, { url: str(obj(item.action).url) }) };
    case 'imageView':
      return { call, name: 'view_image', kind: 'read', subject: subjectOf(folder, { paths: [str(item.path)] }) };
    case 'imageGeneration':
      return { call, name: 'image_gen', kind: 'other', subject: subjectOf(folder, {}) };
    case 'collabAgentToolCall':
      return { call, name: toolName(str(item.tool)), kind: 'agent', subject: subjectOf(folder, {}) };
    default:
      return null;
  }
}

/** What Codex offers as an answer, in the app's kinds. An answer that changes a rule for later comes as an object with that answer's name. */
function optionKind(decision: unknown): ChatEventOf<'permission'>['options'][number]['kind'] {
  if (decision === 'accept') return 'allow-once';
  if (decision === 'decline' || decision === 'cancel') return 'reject-once';
  if (decision === 'acceptForSession' || 'acceptWithExecpolicyAmendment' in obj(decision)) return 'allow-always';
  const network = obj(obj(obj(decision).applyNetworkPolicyAmendment).network_policy_amendment);
  return network.action === 'allow' ? 'allow-always' : network.action === 'deny' ? 'reject-always' : 'other';
}
const decisionName = (decision: unknown): string => (typeof decision === 'string' ? decision : (Object.keys(obj(decision))[0] ?? 'other'));

const USED_UP: ReadonlySet<string> = new Set(['usageLimitExceeded', 'sessionBudgetExceeded', 'apiKeySpendLimitExceeded', 'projectSpendLimitExceeded', 'organizationSpendLimitExceeded', 'gatewaySpendLimitExceeded']);
const AGAINST_POLICY: ReadonlySet<string> = new Set(['cyberPolicy', 'bioPolicy', 'misalignmentPolicyViolation']);
const LOST: ReadonlySet<string> = new Set(['httpConnectionFailed', 'responseStreamConnectionFailed', 'responseStreamDisconnected']);

/** Which trouble a turn's error is, by Codex's own code for it. */
function troubleOfTurn(error: Json): Trouble {
  const code = decisionName(error.codexErrorInfo);
  const status = num(obj(obj(error.codexErrorInfo)[code]).httpStatusCode);
  if (USED_UP.has(code)) return 'no-quota';
  if (code === 'unauthorized') return 'signed-out';
  const told = troubleOf(`${str(error.message) ?? ''}\n${str(error.additionalDetails) ?? ''}`, status);
  return told === 'unknown' && status === null && LOST.has(code) ? 'offline' : told;
}

const NAMED_WINDOWS: ReadonlyMap<number, string> = new Map([
  [300, '5h'],
  [10_080, 'week'],
]);
function windowId(minutes: number): string {
  // A month is told by its length, which is not the same every month.
  return NAMED_WINDOWS.get(minutes) ?? (minutes >= 28 * 1440 && minutes <= 31 * 1440 ? 'month' : `${minutes}m`);
}
function windowsOf(limits: Json) {
  return [limits.primary, limits.secondary].map(obj).flatMap((window) => {
    const used = num(window.usedPercent);
    const minutes = num(window.windowDurationMins);
    const resets = num(window.resetsAt);
    return used === null || minutes === null ? [] : [{ id: windowId(minutes), usedPct: Math.min(100, Math.max(0, used)), resetsAt: resets === null ? null : new Date(resets * 1000).toISOString() }];
  });
}

const CHANGES = { add: 'added', delete: 'deleted', update: 'modified' } as const;

/** Codex (`codex app-server`), spoken to in JSON-RPC. */
export const startCodex: StartAdapter = async (start: AdapterStart): Promise<Adapter> => {
  const { folder, tools } = start;
  let rpc: Rpc | null = null;
  let mode: Mode = start.mode;
  /** The mode the conversation's turns are begun in by now, and the guard it began with. */
  let settled: Mode = 'ask';
  let guard: Json = {};
  const tell = telling({ ...start, looks: () => settled === 'plan' }, async () => rpc?.kill());
  let thread = '';
  let turn: string | null = null;
  /** Stop was pressed before the turn's number was known: it is sent as soon as it is. */
  let stopWanted = false;
  let used = { inputTokens: 0, outputTokens: 0, any: false };
  const changed = new Map<string, ChatEventOf<'files-changed'>['files'][number]>();
  /** The steps under way as they were last described: a request to allow one names it by its id. */
  const items = new Map<string, Json>();

  const isOwn = (server: unknown, tool: unknown): boolean => tools !== null && server === tools.name && typeof tool === 'string' && tools.tools.includes(tool);

  /** What the person put in before the program had said which turn this is. */
  let early: { readonly go: () => void; readonly drop: () => void }[] = [];
  /** What it has taken and not come to yet: it is among what is said once that goes to the model. */
  let steered: { readonly text: string; readonly heard: () => void }[] = [];

  function interrupt(): void {
    if (turn === null) stopWanted = true;
    else rpc?.ask('turn/interrupt', { threadId: thread, turnId: turn }, () => undefined);
  }
  function turnIs(id: string | null): void {
    if (turn !== null || id === null || !tell.inTurn()) return;
    turn = id;
    if (stopWanted) {
      interrupt();
      for (const { drop } of early.splice(0)) drop();
    }
    stopWanted = false;
    for (const { go } of early.splice(0)) go();
  }

  function noteChanges(item: Json): void {
    for (const change of list(item.changes).map(obj)) {
      const kind = obj(change.kind);
      const what = CHANGES[kind.type as keyof typeof CHANGES] as (typeof CHANGES)[keyof typeof CHANGES] | undefined;
      const moved = str(kind.move_path);
      const place = placeOf(folder, str(change.path) ?? '');
      const target = moved === null ? null : placeOf(folder, moved);
      if (place === null || what === undefined) continue;
      changed.set(place.path, { ...place, change: target === null ? what : 'deleted' });
      if (target !== null) changed.set(target.path, { ...target, change: 'added' });
    }
  }

  /** A helper the model sent for, from its coming to its going: the call that sends it is over at once, and one that waits for them is another. */
  function helperSaid(item: Json): void {
    const call = plainId(str(item.agentThreadId));
    if (call === null) return;
    // All it says of it is the name the model gave it, at the end of where it stands among the others: `/root/weather_check`.
    // What is no word in it is looked for before its words are set apart: a key would not be known by them.
    const named = taskLine(str(item.agentPath)?.split('/').at(-1) ?? null)?.replaceAll(/[_-]+/g, ' ') ?? null;
    if (item.kind === 'started') tell.callStarted({ call, name: 'spawn_agent', kind: 'agent', subject: subjectOf(folder, {}), ...sendsOf('spawn_agent', named) });
    if (item.kind === 'completed' || item.kind === 'interrupted') tell.callEnded(call, item.kind === 'completed' ? 'done' : 'failed');
  }
  function itemStarted(item: Json): void {
    if (item.type === 'subAgentActivity') return helperSaid(item);
    if (item.type === 'userMessage' && steered.length > 0) {
      const said = list(item.content).map((part) => str(obj(part).text) ?? '').join('');
      const at = steered.findIndex((one) => one.text === said);
      if (at >= 0) steered.splice(at, 1)[0]!.heard();
      return;
    }
    const id = str(item.id);
    if (id !== null) items.set(id, item);
    if (item.type === 'reasoning') tell.thinking();
    if (item.type === 'mcpToolCall' && isOwn(item.server, item.tool)) return;
    const call = callOf(folder, item);
    if (call !== null) tell.callStarted(call);
  }
  function itemCompleted(item: Json): void {
    const id = str(item.id);
    if (id === null) return;
    items.delete(id);
    if (item.type === 'agentMessage') return tell.whole(id, str(item.text) ?? '');
    if (item.type === 'imageGeneration' && str(item.savedPath) !== null) start.made?.(str(item.savedPath)!);
    const call = callOf(folder, item);
    if (call === null || (item.type === 'mcpToolCall' && isOwn(item.server, item.tool))) return;
    if (item.type === 'fileChange' && item.status === 'completed') noteChanges(item);
    // One that was over at once comes with no beginning of its own.
    tell.callStarted(call);
    tell.callEnded(call.call, item.status === 'failed' || item.status === 'declined' ? 'failed' : 'done', call);
  }

  function turnCompleted(end: Json): void {
    // What was still under way is over with the turn: nothing that is asked later is about it.
    items.clear();
    if (used.any) tell.passing({ type: 'usage', inputTokens: used.inputTokens, outputTokens: used.outputTokens });
    if (changed.size > 0) tell.passing({ type: 'files-changed', files: [...changed.values()].slice(0, 2000) });
    const error = obj(end.error);
    if (end.status === 'completed') tell.endTurn('completed');
    else if (end.status === 'interrupted') tell.endTurn(tell.declined() ? 'declined' : 'failed');
    else if (AGAINST_POLICY.has(decisionName(error.codexErrorInfo))) tell.endTurn('refused');
    else tell.endTurn('failed', end.error === null || end.error === undefined ? null : troubleOfTurn(error));
  }

  function told(method: string, params: Json): void {
    if (method === 'account/rateLimits/updated') {
      const limits = obj(params.rateLimits);
      // Some models have an allowance of their own beside the one all of them share.
      if ((str(limits.limitId) ?? 'codex') === 'codex') tell.quota(windowsOf(limits));
      return;
    }
    if (method === 'serverRequest/resolved') return params.threadId === undefined || params.threadId === thread ? tell.withdrawn(String(params.requestId)) : undefined;
    // A helper the model sent for has a thread of its own, and a turn that is over can still have things to say.
    const of = str(params.turnId) ?? str(obj(params.turn).id);
    if (params.threadId !== thread || (of !== null && turn !== null && of !== turn)) return;
    switch (method) {
      case 'turn/started':
        turnIs(of);
        break;
      case 'item/started':
        itemStarted(obj(params.item));
        break;
      case 'item/completed':
        itemCompleted(obj(params.item));
        break;
      case 'item/agentMessage/delta': {
        const message = str(params.itemId);
        if (message !== null) tell.text(message, str(params.delta) ?? '');
        break;
      }
      case 'item/reasoning/summaryTextDelta':
      case 'item/reasoning/textDelta':
        tell.thinking();
        break;
      case 'item/fileChange/patchUpdated': {
        const id = str(params.itemId);
        const item = id === null ? undefined : items.get(id);
        if (id !== null && item !== undefined) items.set(id, { ...item, changes: params.changes });
        break;
      }
      case 'turn/plan/updated':
        tell.passing(planOf(list(params.plan).map(obj).map((step) => [str(step.step), step.status] as const)));
        break;
      case 'thread/tokenUsage/updated': {
        const last = obj(obj(params.tokenUsage).last);
        used = { inputTokens: used.inputTokens + (num(last.inputTokens) ?? 0), outputTokens: used.outputTokens + (num(last.outputTokens) ?? 0), any: true };
        break;
      }
      case 'turn/completed':
        // It ends well only once it has come to all of it.
        if (obj(params.turn).status === 'completed') for (const one of steered.splice(0)) one.heard();
        turnCompleted(obj(params.turn));
        break;
    }
  }

  function askedToAllow(id: string | number, params: Json, subject: Pick<Call, 'kind' | 'subject'>, offered: readonly unknown[]): void {
    const decide = (decision: unknown): void => rpc?.reply(id, { decision });
    const request: Request = {
      ...subject,
      vendorId: String(id),
      call: plainId(str(params.itemId)),
      untold: false,
      edits: subject.kind === 'edit',
      options: offered.map((decision, at) => {
        const kind = optionKind(decision);
        const name = decisionName(decision);
        // Two of one name (allow a site, refuse it) are told apart by their place.
        const alone = offered.filter((other) => decisionName(other) === name).length === 1;
        return { id: alone ? name : `${name}-${at}`, kind, label: kind === 'other' ? plainLine(name).slice(0, 80) : null, send: () => decide(decision) };
      }),
      allow: () => decide('accept'),
      refuse: () => decide('decline'),
      cancel: () => decide('cancel'),
    };
    tell.request(request);
  }

  /**
   * A tool server wants a word from the person. Only "may this tool run" can be asked here. It names no call: it is told
   * from the one that waits for it, and with several under way nobody can say which it is.
   */
  function askedByServer(id: string | number, params: Json): void {
    const act = (action: string): void => rpc?.reply(id, { action, content: action === 'accept' ? {} : null, _meta: null });
    const waiting = [...items.values()].filter((item) => item.type === 'mcpToolCall' && item.server === params.serverName);
    const [item] = waiting;
    if (obj(params._meta).codex_approval_kind !== 'mcp_tool_call' || item === undefined) return act('decline');
    if (waiting.every((one) => isOwn(one.server, one.tool))) return act('accept');
    const call = callOf(folder, item);
    if (call === null) return act('decline');
    tell.request({
      vendorId: String(id),
      ...(waiting.length === 1
        ? { call: call.call, kind: call.kind, subject: subjectUsing({ tool: str(item.tool), from: str(item.server), given: item.arguments }) }
        : { call: null, kind: 'other', subject: subjectOf(folder, { more: true }) }),
      untold: true,
      edits: false,
      options: [
        { id: 'accept', kind: 'allow-once', label: null, send: () => act('accept') },
        { id: 'decline', kind: 'reject-once', label: null, send: () => act('decline') },
      ],
      allow: () => act('accept'),
      refuse: () => act('decline'),
      cancel: () => act('cancel'),
    });
  }

  function askedQuestion(id: string | number, params: Json): void {
    const asked = list(params.questions)
      .map(obj)
      .map((question) => ({ id: str(question.id) ?? '', text: cutTo(plainBlock(str(question.question) ?? ''), 4000), options: optionsOf(question.options) }));
    tell.question({
      vendorId: String(id),
      items: asked.map(({ options, ...item }) => ({ ...item, options: options.map(({ id: option, label }) => ({ id: option, label })), many: false })),
      cancel: () => rpc?.reply(id, { answers: {} }),
      send: (answers) => {
        const given = answers.map(({ item, picked, text }) => {
          const options = asked.find((one) => one.id === item)?.options ?? [];
          return [item, { answers: [...options.filter((option) => picked.includes(option.id)).map((option) => option.words), ...(text ? [text] : [])] }] as const;
        });
        rpc?.reply(id, { answers: Object.fromEntries(given) });
      },
    });
  }

  /** Says no to a request without looking at what it asks, in the form its kind has for that. */
  function refuse(id: string | number, method: string): void {
    if (method.endsWith('/requestApproval')) rpc?.reply(id, { decision: 'decline' });
    else if (method === 'mcpServer/elicitation/request') rpc?.reply(id, { action: 'decline', content: null, _meta: null });
    else if (method === 'item/tool/requestUserInput') rpc?.reply(id, { answers: {} });
    else rpc?.refuse(id);
  }

  function asked(id: string | number, method: string, params: Json): void {
    // A tool server's request belongs to no turn of its own accord, and then says none.
    const ofTurn = params.turnId === turn || (method === 'mcpServer/elicitation/request' && (params.turnId === null || params.turnId === undefined));
    if (params.threadId !== thread || turn === null || !ofTurn) return refuse(id, method);
    const item = items.get(str(params.itemId) ?? '') ?? {};
    switch (method) {
      case 'item/commandExecution/requestApproval': {
        const network = obj(params.networkApprovalContext);
        const url = str(network.host) === null ? null : `${str(network.protocol) ?? 'https'}://${str(network.host)}`;
        const more = params.additionalPermissions !== null && params.additionalPermissions !== undefined;
        const where = runsIn(folder, str(params.cwd) ?? str(item.cwd));
        const subject = subjectOf(folder, { paths: [...where.first, ...where.last], command: str(params.command) ?? str(item.command), url, more });
        const offered = list(params.availableDecisions);
        return askedToAllow(id, params, { kind: 'shell', subject }, offered.length > 0 ? offered : ['accept', 'decline']);
      }
      case 'item/fileChange/requestApproval': {
        // `grantRoot`: that everything in a folder may be changed from now on, which is not this change.
        const subject = changeOf(folder, item, params.grantRoot !== null && params.grantRoot !== undefined);
        return askedToAllow(id, params, { kind: 'edit', subject }, ['accept', 'acceptForSession', 'decline', 'cancel']);
      }
      case 'mcpServer/elicitation/request':
        return askedByServer(id, params);
      case 'item/tool/requestUserInput':
        return askedQuestion(id, params);
      default:
        refuse(id, method);
    }
  }

  const running = await startRpc({
    program: start.program,
    folder,
    env: { ...start.env, ...tools?.secret },
    signal: start.signal,
    args: ['app-server', ...(start.access === 'write' ? [] : NO_APPS), ...(start.access === 'see' ? NO_TOOLS : [])],
    stamp: {},
    told,
    asked,
    gone: tell.gone,
  });
  rpc = running;
  let model: string | null = null;
  try {
    await running.call('initialize', { clientInfo: CLIENT, capabilities: { experimentalApi: true, requestAttestation: false } }, FIRST_ANSWER_MS);
    running.notify('initialized');
    const settings = threadSettings(start, await serversOf(start, running, folder));
    const begun =
      start.vendorSession === null
        ? await running.call('thread/start', settings, BEGINNING_MS)
        : // What was said before is on the app's own record; without it the answer stays short however long the conversation is.
          await running.call('thread/resume', { ...settings, threadId: start.vendorSession, excludeTurns: true }, BEGINNING_MS);
    thread = str(obj(begun.thread).id) ?? '';
    // Without its number nothing more could be said in it.
    if (thread === '' || (start.access === 'see' && begun.isolatedDynamicTools !== true)) throw new Unusable('version');
    model = modelOf(str(begun.model), null)[0]?.id ?? null;
    guard = obj(begun.sandbox);
  } catch (error) {
    tell.silence();
    await running.kill();
    throw error;
  }
  tell.session(thread, model, []);
  running.ask('model/list', {}, (outcome) => {
    if (!('result' in outcome)) return;
    const models = list(outcome.result.data).map(obj).filter((one) => one.hidden !== true).flatMap((one) => modelOf(str(one.model) ?? str(one.id), str(one.displayName)));
    tell.session(thread, model, models.slice(0, 100));
  });
  /** Its skills by their names, and where each lies. The model knows of all of them anyway, those a project brings along too: to be named here gives none of them more than it has. */
  let skills: ReadonlyMap<string, string> = new Map();
  if (!start.once) {
    running.ask('skills/list', { cwds: [folder] }, (outcome) => {
      const all = 'result' in outcome ? list(outcome.result.data).flatMap((one) => list(obj(one).skills)).map(obj) : [];
      const own = all.filter((one) => one.enabled === true && str(one.path) !== null);
      const found = new Map<string, string>();
      // Of two with one name the first, as they are named to the person.
      for (const one of own) if (!found.has(str(one.name) ?? '')) found.set(str(one.name) ?? '', str(one.path)!);
      skills = found;
      tell.commands('gpt', commandsOf([{ name: COMPACT, does: null, builtIn: true }, ...own.map((one) => ({ name: str(one.name), does: str(obj(one.interface).shortDescription) ?? str(one.shortDescription) ?? str(one.description) }))]));
    });
  }
  /** What the person says, as it takes it: one of its skills goes by where it lies, and is named in the words. */
  function inputOf(text: string, pictures: readonly Picture[], isCommand: boolean): Json[] {
    const command = isCommand ? commandIn(text) : null;
    const path = command === null ? undefined : skills.get(command.name);
    const said = path === undefined ? text : `$${text.slice(1)}`;
    return [...pictures.map((one) => ({ type: 'localImage', path: one.path })), ...(path === undefined ? [] : [{ type: 'skill', name: command!.name, path }]), { type: 'text', text: said, text_elements: [] }];
  }
  /** What the turn was asked for with was not taken: it is over. */
  function notBegun(refusal: Parameters<typeof troubleOfRefusal>[0]): void {
    for (const { drop } of early.splice(0)) drop();
    tell.endTurn('failed', troubleOfRefusal(refusal));
  }
  return {
    send: (text, pictures = [], isCommand = false) => {
      if (!tell.begin()) return;
      turn = null;
      stopWanted = false;
      for (const { drop } of early.splice(0)) drop();
      steered = [];
      used = { inputTokens: 0, outputTokens: 0, any: false };
      changed.clear();
      items.clear();
      // It says which turn that is once it has begun with it.
      if (isCommand && isCompact(text)) return running.ask('thread/compact/start', { threadId: thread }, (outcome) => ('result' in outcome ? undefined : notBegun(outcome.refusal)));
      const wanted = start.access === 'write' ? asCodex(mode) : settled;
      const [was, more] = [settled, wanted === settled ? {} : modeSettings(wanted, guard)];
      settled = wanted;
      running.ask('turn/start', { threadId: thread, input: inputOf(text, pictures, isCommand), ...more }, (outcome) => {
        if ('result' in outcome) return turnIs(str(obj(outcome.result.turn).id));
        // Not begun, it has not taken up the mode either.
        settled = was;
        notBegun(outcome.refusal);
      });
    },
    putIn: (text, heard) =>
      new Promise((done) => {
        if (!tell.goesOn()) return done(false);
        // Taken only by the turn it names, while that goes on: it is in its very next step then. It says so before anything comes of it.
        const go = (): void =>
          running.ask('turn/steer', { threadId: thread, expectedTurnId: turn, input: [{ type: 'text', text, text_elements: [] }] }, (outcome) => {
            if ('result' in outcome) steered.push({ text, heard });
            done('result' in outcome);
          });
        if (turn === null) early.push({ go, drop: () => done(false) });
        else go();
      }),
    stop: () => tell.stop(interrupt),
    answer: tell.answer,
    answerQuestion: tell.answerQuestion,
    // With the next message: a turn under way goes on as it was begun.
    setMode: (next) => {
      mode = next;
    },
    refuse: tell.refuse,
    takeIn: async (told, pictures) => {
      const content = told === null ? [{ type: 'input_text', text: BEGUN_FOR_TERMINAL }] : [...pictures.map((one) => ({ type: 'input_image', image_url: `data:image/${one.type};base64,${asText(one)}` })), { type: 'input_text', text: told }];
      return running.call('thread/inject_items', { threadId: thread, items: [{ type: 'message', role: told === null ? 'developer' : 'user', content }] }, BEGINNING_MS).then(
        () => true,
        // An older one does not have it.
        () => false,
      );
    },
    close: () => {
      for (const { drop } of early.splice(0)) drop();
      tell.silence();
      return running.close();
    },
  };
};
