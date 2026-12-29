import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command, Mode } from '../contracts/chat.ts';
import { asWords, commandsOf } from '../domain/commands.ts';
import type { OwnLimits } from '../contracts/own-settings.ts';
import { plainBlock, plainId } from '../contracts/plain-text.ts';
import { asText, Unusable } from './adapter.ts';
import type { Adapter, AdapterStart, StartAdapter, ToolServer, Trouble } from './adapter.ts';
import { list, num, obj, str } from './json.ts';
import type { Json } from './json.ts';
import { startProgram, within } from './program.ts';
import type { Running } from './program.ts';
import { BROWSER, NOT_ON_PAGE } from './page-steps.ts';
import { cutTo, optionsOf } from './question.ts';
import { kindOf, modelOf, sendsOf, subjectAsked, subjectOf, toolName } from './subject.ts';
import { telling } from './telling.ts';
import type { Call, Question, Request } from './telling.ts';
import { troubleOf } from './trouble.ts';

const FIRST_ANSWER_MS = 30_000;

/** Every tool that writes, runs something, starts another agent or asks the person: off where only looking is wanted. */
const NOT_FOR_LOOKING = [
  'Bash', 'PowerShell', 'Monitor', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'Agent', 'Task', 'Workflow', 'Skill', 'SendMessage', 'SendToProject',
  'CronCreate', 'CronDelete', 'ScheduleWakeup', 'RemoteTrigger', 'SavePlugin', 'EnterWorktree', 'ExitWorktree', 'EnterPlanMode', 'ExitPlanMode', 'AskUserQuestion',
];

/** Its own ways to have something done at another time are over with its program, which goes to sleep when nothing is said to it: the app has its own (`LATER_TOOL`). */
const OWN_TIMES = ['CronCreate', 'CronDelete', 'CronList', 'ScheduleWakeup'];

/** How Claude names a tool of a tool server. */
const ownNames = (tools: ToolServer | null): readonly string[] => tools?.tools.map((tool) => `mcp__${tools.name}__${tool}`) ?? [];

/**
 * The app's tool server in a file that only the person can read, in a folder of its own: what it is started with is
 * secret, and any program can read another's command line.
 */
async function toolsFile({ name, command, args, env, secret }: ToolServer): Promise<{ readonly path: string; readonly clear: () => Promise<void> }> {
  const folder = await mkdtemp(join(tmpdir(), 'chibi-'));
  const clear = (): Promise<void> => rm(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => undefined);
  const path = join(folder, 'tools.json');
  try {
    await writeFile(path, JSON.stringify({ mcpServers: { [name]: { type: 'stdio', command, args, env: { ...env, ...secret } } } }), { mode: 0o600 });
  } catch (error) {
    await clear();
    throw error;
  }
  return { path, clear };
}

/** What a command line of Windows' has room for, with all else that is on it. */
const LIMITS_MOST = 16_000;
/** The rules of a project whose settings are not used otherwise. Handed over like this, a path that begins at the project (`/x`) would begin somewhere else. */
function limitsOf({ deny, ask }: OwnLimits): readonly string[] {
  if (deny.length + ask.length === 0) return [];
  const [never, asked] = [deny, ask].map((rules) => rules.map((rule) => rule.replace(/^(Read|Edit|Write|NotebookEdit|Glob|Grep)\(\/(?!\/)/, '$1(./')));
  const said = JSON.stringify({ permissions: { deny: never, ask: asked } });
  // Without them it would do what the project says it may not.
  if (said.length > LIMITS_MOST) throw new Unusable('own-settings');
  return ['--settings', said];
}
/** All it does in the browser is asked for, one by one: the person may have allowed some of it for good, and that holds for what they do themselves. Being asked goes before being allowed. */
const ASKED_THERE: OwnLimits = { deny: [], ask: [BROWSER.replace(/__$/, '')] };

function argumentsOf(start: AdapterStart, session: string, toolsAt: string | null): readonly string[] {
  const { tools, shut } = start;
  const inBrowser = start.access === 'page';
  const limits = [...(shut === null ? [] : [shut]), ...(inBrowser ? [ASKED_THERE] : [])];
  return [
    ...['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-prompt-tool', 'stdio'],
    // Said outright: the person's own settings may let it go on without asking.
    ...['--permission-mode', 'default'],
    // Neither the project's settings, with their hooks and rules, nor its tool servers: the person's own alone, and what the project says it may not do.
    ...(shut === null ? [] : ['--setting-sources', 'user']),
    ...limitsOf({ deny: limits.flatMap(({ deny }) => deny), ask: limits.flatMap(({ ask }) => ask) }),
    ...(start.vendorSession === null ? ['--session-id', session] : ['--resume', session]),
    ...(start.once ? ['--no-session-persistence'] : []),
    // One that only sees is without the person's own rules, memory, hooks and tool servers: what goes on in it is no work of
    // theirs. Told here and not by its environment: an older one that cannot do it says so and ends.
    ...(start.access === 'see' ? ['--safe-mode'] : []),
    ...(start.model === null ? [] : ['--model', start.model]),
    ...(start.effort === null ? [] : ['--effort', start.effort]),
    ...(start.told === null ? [] : ['--append-system-prompt', start.told]),
    ...(toolsAt === null ? [] : ['--mcp-config', toolsAt, '--allowedTools', ownNames(tools).join(',')]),
    ...(start.access === 'write' ? ['--disallowedTools', OWN_TIMES.join(',')] : ['--strict-mcp-config', '--disallowedTools', [...NOT_FOR_LOOKING, ...(inBrowser ? NOT_ON_PAGE : [])].join(',')]),
    // With none of the person's own settings, which may let it read all there is without asking; and it reads in its own folder only,
    // whatever is allowed. An older one that cannot do it says so and ends.
    ...(inBrowser ? ['--chrome', '--restricted'] : []),
    // The browser, or nothing at all: none of its own tools. A picture is in the message itself. But its browser gives a page only what
    // it may read itself (since 2.1.35x; measured 2026-12-27), so for that it can.
    ...(inBrowser || start.access === 'see' ? ['--tools', inBrowser && start.gives === true ? 'Read' : ''] : []),
  ];
}

/** Its names for the modes: files changed without asking are the app's own answer, so that each is still told of. */
type ModeName = 'default' | 'plan' | 'auto';
const MODE_NAMES: Readonly<Record<Mode, ModeName>> = { ask: 'default', edits: 'default', plan: 'plan', auto: 'auto' };
/** How much each leaves to it. */
const LEAVES = { plan: 0, default: 1, auto: 2 } as const;
/** How long it has to say that it is in a mode that leaves it less. */
const MODE_ANSWER_MS = 10_000;
/** How long it has, when a turn is done, to begin with what was put in too late for it: it does so at once (seen on 2026-12-28). */
const GOES_ON_WITHIN = 5000;
/** What the requests are called that ask for something put in to be given back, by its number. */
const BACK = /^back-(.+)$/;
/** Its own steps of planning: the plan itself is what the person sees of them. */
const PLANNING: ReadonlySet<string> = new Set(['EnterPlanMode', 'ExitPlanMode']);
const isPlanFile = (path: string | null): boolean => path !== null && /[\\/]\.claude[\\/]plans[\\/][^\\/]+$/.test(path);

const callOf = (folder: string, id: string, name: string | null, input: Json): Call => ({
  call: id,
  name: toolName(name),
  kind: kindOf(name),
  subject: subjectOf(folder, { paths: [str(input.file_path), str(input.notebook_path), str(input.path)], command: str(input.command), url: str(input.url) }),
  ...sendsOf(name, str(input.description)),
});

/** A share of an allowance in percent. It comes as a fraction, a little over 1 when the allowance is overrun; a larger number is percent already. */
const percentOf = (used: number): number => Math.min(100, Math.max(0, used <= 2 ? used * 100 : used));
const WINDOWS: ReadonlyMap<string, string> = new Map([
  ['five_hour', '5h'],
  ['seven_day', 'week'],
]);

/** The allowances in a `rate_limit_event`: each window when it lists them, else the one it is about. */
function windowsOf(info: Json) {
  const listed = Object.entries(obj(info.unifiedWindows));
  const about = str(info.rateLimitType);
  const all: readonly (readonly [string, Json])[] = listed.length > 0 ? listed.map(([id, window]) => [id, obj(window)]) : about === null ? [] : [[about, info]];
  return all
    .flatMap(([id, window]) => {
      const used = num(window.utilization);
      const resets = num(window.resetsAt);
      return used === null || !/^[\w.:-]{1,64}$/.test(id) ? [] : [{ id: WINDOWS.get(id) ?? id, usedPct: percentOf(used), resetsAt: resets === null ? null : new Date(resets * 1000).toISOString() }];
    })
    .slice(0, 8);
}

/** The sites a step in the browser is about: its program names them in why it asks, or in what it offers to allow from then on. Of what else stands there nothing is a site, and nothing is let go for it. */
const sitesOf = (asked: Json): readonly string[] => {
  const why = /^Claude in Chrome action on (.+)$/s.exec(str(asked.decision_reason) ?? '');
  const offered = list(asked.permission_suggestions)
    .flatMap((one) => list(obj(one).rules).map(obj))
    .flatMap((rule) => (rule.toolName === 'ClaudeInChromeDomain' ? [str(rule.ruleContent) ?? ''] : []));
  return [...(why === null ? [] : [why[1]!]), ...offered];
};

/** What Claude asks the person, and the answer in its own form: the same input with, under each question's own words, the labels picked and what was written. */
function questionOf(vendorId: string, input: Json, allow: (input: Json) => void, cancel: () => void): Question {
  const asked = list(input.questions)
    .map(obj)
    .map((question, at) => ({ id: `q${at + 1}`, words: str(question.question) ?? '', many: question.multiSelect === true, options: optionsOf(question.options) }));
  const items = asked.map(({ id, words, many, options }) => ({ id, text: cutTo(plainBlock(words), 4000), options: options.map(({ id: option, label }) => ({ id: option, label })), many }));
  return {
    vendorId,
    items,
    cancel,
    send: (answers) => {
      const given = asked.flatMap(({ id, words, options }) => {
        const answer = answers.find((one) => one.item === id);
        const said = [...options.filter((option) => answer?.picked.includes(option.id)).map((option) => option.words), ...(answer?.text ? [answer.text] : [])];
        return said.length === 0 ? [] : [[words, said.join(', ')] as const];
      });
      allow({ ...input, answers: Object.fromEntries(given) });
    },
  };
}

/** Claude Code (`claude -p`), spoken to in its stream of JSON lines. */
export const startClaude: StartAdapter = async (start: AdapterStart): Promise<Adapter> => {
  const own: ReadonlySet<string> = new Set(ownNames(start.tools));
  let running: Running | null = null;
  const tell = telling(start, async () => running?.kill());
  /** It guesses what the person says next, as in a terminal: of use only where they go on talking to it. */
  const guesses = start.access === 'write' && !start.once;
  let session = start.vendorSession ?? randomUUID();
  let model: string | null = null;
  /** Something was said in this turn. */
  let hasSaid = false;
  let models: readonly { readonly id: string; readonly label: string }[] = [];
  let ready: (() => void) | null = null;
  let unusable: ((why: Trouble) => void) | null = null;
  /** The answer being written: its id, and the message each of its text blocks is said as. */
  let answer = { id: '', blocks: [] as string[], wholes: 0 };
  let block: string | null = null;
  /** Whether the vendor last said the allowance is used up, and what it last said went wrong. */
  let usedUp = false;
  let failure: Json | null = null;
  let stops = 0;
  /** The mode its program was last told to be in, how often it was told one, and whether it is about to begin or end planning by itself. */
  let mode: ModeName = 'default';
  let told = 0;
  let turning: 'in' | 'out' | null = null;
  /** The mode it was last told, whatever it did since; and the one that leaves it most of those it may still be in. */
  let wanted: ModeName = 'default';
  let most: ModeName = 'default';
  /** Less is left to it, and it has not said yet that it goes by that: until then nothing more goes out. */
  let settling: { readonly over: Promise<void>; readonly done: () => void; cancel: () => void } | null = null;
  /** It was ended because it did not take up what leaves it less: whatever it still says of its mode is heeded no more. */
  let refused = false;

  /** What it can be told to do by name. */
  let commands: Command[] = [];
  const sayIdentity = (): void => tell.session(session, model, [...models]);
  const respond = (id: unknown, response: Json): void => running?.send({ type: 'control_response', response: { subtype: 'success', request_id: id, response } });

  function turnTo(next: ModeName): void {
    if (refused || next === mode) return;
    mode = wanted = next;
    turning = null;
    settling?.cancel();
    if (LEAVES[next] < LEAVES[most]) {
      const timer = setTimeout(notTaken, MODE_ANSWER_MS);
      let done!: () => void;
      const over = settling?.over ?? new Promise<void>((resolve) => (done = resolve));
      settling = { over, done: settling?.done ?? done, cancel: () => clearTimeout(timer) };
    } else {
      most = next;
      settled();
    }
    running?.send({ type: 'control_request', request_id: `mode-${++told}`, request: { subtype: 'set_permission_mode', mode } });
  }
  /** Nothing is waited for any more. */
  function settled(): void {
    settling?.cancel();
    settling?.done();
    settling = null;
  }
  /** It would go on under what was left to it before. It ends here, and the next message starts another one, in the mode there is then. */
  function notTaken(): void {
    refused = true;
    tell.gone('crashed');
    settled();
    void running?.kill();
  }
  /** Its program does not have that mode here (the account, the model or the person's own settings are against it): then everything is asked about, unless it was to leave it less. */
  function modeAnswered(response: Json): void {
    if (refused || response.request_id !== `mode-${told}`) return;
    if (response.subtype === 'success' && (str(obj(response.response).mode) ?? wanted) === wanted) {
      most = wanted;
      return settled();
    }
    if (settling !== null || wanted === 'default') return notTaken();
    turnTo('default');
    start.say({ type: 'mode', mode: 'ask', why: 'refused' });
  }
  /** The mode its program says it is in: heeded only where a step of its own planning changes it. */
  function modeSaid(now: string | null): void {
    if (refused || now === null || turning === null || (now === 'plan') !== (turning === 'in')) return;
    const why = turning === 'in' ? 'planning' : 'planned';
    turning = null;
    mode = now === 'plan' || now === 'auto' ? now : 'default';
    if (settling === null || LEAVES[mode] > LEAVES[most]) most = mode;
    start.say({ type: 'mode', mode: mode === 'default' ? 'ask' : mode, why });
  }

  function troubleIn(result: Json): Trouble {
    const words = [str(result.result), str(result.api_error), ...list(result.errors).map(str), str(failure?.error), str(failure?.api_error)].filter((word) => word !== null).join('\n');
    const code = str(failure?.error);
    if (code === 'authentication_failed' || str(result.api_error) === 'no_credential') return 'signed-out';
    if (code === 'billing_error') return 'no-quota';
    const status = num(result.api_error_status);
    if (usedUp && (status === 429 || code === 'rate_limit')) return 'no-quota';
    return troubleOf(words, status);
  }

  /** What the person put in that the model has not taken up yet, by the number it went out under. */
  const puts = new Map<string, () => void>();
  /** What it could not give back any more: the model has it if it goes on after the end, and else nobody has. */
  let taken: (() => void)[] = [];
  /** Its program says what becomes of each message. One that does not is given none in the middle of a turn: nobody could say which end is whose. */
  let follows = false;
  /** How the turn ends, unless its program goes on with what was put in and came too late for it. */
  let ending: (() => void) | null = null;
  let endsWithin: NodeJS.Timeout | undefined;

  const takeAllBack = (): void => {
    for (const put of puts.keys()) running?.send({ type: 'control_request', request_id: `back-${put}`, request: { subtype: 'cancel_async_message', message_uuid: put } });
  };
  function endNow(): void {
    clearTimeout(endsWithin);
    const end = ending;
    ending = null;
    taken = [];
    end?.();
  }
  /** It goes on after its end: what comes of that has an end of its own. */
  function goesOn(): void {
    clearTimeout(endsWithin);
    ending = null;
    for (const heard of taken.splice(0)) heard();
  }
  /** The turn ends like this, unless its program goes on: whatever it says of that or does not, nobody waits for it for ever. */
  function endsUnless(end: () => void, isWrong: boolean): void {
    ending = end;
    clearTimeout(endsWithin);
    if (isWrong) takeAllBack();
    endsWithin = setTimeout(() => (isWrong ? endNow() : endsUnless(end, true)), GOES_ON_WITHIN);
  }
  /** Its word on a message: only what was put in is looked for. `taken`: it is too late to have that back. */
  function putSaid(put: string | null, state: unknown): void {
    follows = true;
    const heard = put === null ? undefined : puts.get(put);
    if (heard === undefined || !['started', 'completed', 'cancelled', 'taken'].includes(String(state))) return;
    puts.delete(put!);
    if (state === 'taken') return void taken.push(heard);
    if (state !== 'cancelled') heard();
    if (state === 'started') goesOn();
    // Nothing more comes once none of them is left.
    else if (puts.size === 0 && taken.length === 0) endNow();
  }

  function takeResult(result: Json): void {
    // The end of a turn it began by itself, after something it had left running was over: not of the person's.
    if (obj(result.origin).kind === 'task-notification') {
      failure = null;
      return;
    }
    // Before the conversation has begun, a result is the reason it cannot begin.
    if (unusable !== null) return unusable(str(result.startup_failure_reason) === 'resume_target_not_found' ? 'session-missing' : troubleIn(result));
    const usage = obj(result.usage);
    const input = [usage.input_tokens, usage.cache_creation_input_tokens, usage.cache_read_input_tokens].map(num);
    if (input[0] !== null) tell.passing({ type: 'usage', inputTokens: input.reduce<number>((sum, part) => sum + (part ?? 0), 0), outputTokens: num(usage.output_tokens) });
    const isWrong = result.is_error === true || (str(result.subtype) ?? 'success') !== 'success';
    // One that ends like this at once, after the end of the one before, has not come to what that one could not give back.
    if (isWrong) taken = [];
    goesOn();
    // It ended before it had all that was put in.
    const isPutIn = puts.size > 0 && tell.goesOn();
    if (isWrong) {
      // A step limit, or a turn cut short, comes with no word of any trouble.
      const said = failure !== null || str(result.api_error) !== null || num(result.api_error_status) !== null || list(result.errors).length > 0;
      const why = said ? troubleIn(result) : null;
      const end = (): void => tell.endTurn('failed', why);
      failure = null;
      if (!isPutIn) return end();
      // Its program would go on with what was put in by itself: it is not to, unless it has begun with that already.
      return endsUnless(end, true);
    }
    failure = null;
    // What its program did by itself, without the model, may be told of here alone: as that there was nothing to put in short.
    const alone = str(result.result)?.trim() ?? '';
    if (!hasSaid && alone !== '') tell.whole(randomUUID(), plainBlock(alone));
    const reason = result.stop_reason === 'refusal' ? 'refused' : result.stop_reason === 'max_tokens' ? 'max-tokens' : 'completed';
    // Its program goes on with that at once and by itself: for the person it is one and the same turn.
    if (!isPutIn) return tell.endTurn(reason);
    endsUnless(() => tell.endTurn(reason), false);
  }

  function takePiece(event: Json): void {
    switch (event.type) {
      case 'message_start':
        goesOn();
        answer = { id: str(obj(event.message).id) ?? randomUUID(), blocks: [], wholes: 0 };
        block = null;
        break;
      case 'content_block_start': {
        const type = obj(event.content_block).type;
        if (type === 'thinking') tell.thinking();
        block = type === 'text' ? `${answer.id}:${answer.blocks.length}` : null;
        if (block !== null) answer.blocks.push(block);
        break;
      }
      case 'content_block_delta': {
        const more = obj(event.delta);
        if (more.type === 'thinking_delta') tell.thinking();
        if (more.type === 'text_delta' && block !== null) tell.text(block, str(more.text) ?? '');
        break;
      }
      case 'content_block_stop':
        if (block !== null) tell.completeMessage(block);
        block = null;
        break;
    }
  }

  /** A block of the answer, whole: a tool call is told by it; a text has been said already, but for what its pieces did not hold. */
  function takeWhole(message: Json): void {
    if (str(message.error) !== null) {
      // The vendor's own words for what went wrong: the turn's end says it in the app's.
      failure = message;
      return;
    }
    const inner = obj(message.message);
    const id = str(inner.id) ?? randomUUID();
    if (id !== answer.id) answer = { id, blocks: [], wholes: 0 };
    for (const part of list(inner.content).map(obj)) {
      if (part.type === 'text') {
        const at = answer.wholes++;
        hasSaid = true;
        tell.whole(answer.blocks[at] ?? `${id}:${at}`, str(part.text) ?? '');
      }
      const call = plainId(str(part.id));
      const name = str(part.name);
      if (part.type === 'tool_use' && name === 'EnterPlanMode') turning = 'in';
      const input = obj(part.input);
      const quiet = name !== null && (own.has(name) || PLANNING.has(name) || (kindOf(name) === 'edit' && isPlanFile(str(input.file_path))));
      if (part.type === 'tool_use' && call !== null && !quiet) tell.callStarted(callOf(start.folder, call, name, input));
    }
  }

  function takeRequest(message: Json): void {
    const id = message.request_id;
    const vendorId = String(id);
    const asked = obj(message.request);
    if (asked.subtype !== 'can_use_tool') {
      running?.send({ type: 'control_response', response: { subtype: 'error', request_id: id, error: 'not supported' } });
      return;
    }
    const name = str(asked.tool_name);
    const input = obj(asked.input);
    const allow = (more: Json = {}): void => respond(id, { behavior: 'allow', updatedInput: input, ...more });
    const refuse = (): void => respond(id, { behavior: 'deny', message: 'The person using this app said no.' });
    const cancel = (): void => respond(id, { behavior: 'deny', message: 'Nobody is there to answer.' });
    if (name !== null && own.has(name)) return allow();
    if (name !== null && start.access === 'page' && start.steps !== undefined) {
      const step = start.steps(name, input, sitesOf(asked));
      return 'goes' in step ? allow({ updatedInput: step.goes }) : respond(id, { behavior: 'deny', message: step.not });
    }
    if (name === 'AskUserQuestion') {
      return tell.question(questionOf(vendorId, input, (answered) => allow({ updatedInput: answered }), cancel));
    }
    if (name === 'ExitPlanMode' && start.access === 'write') {
      const plan = plainBlock(str(input.plan) ?? '').trim();
      if (plan !== '') tell.whole(`plan-${vendorId}`, plan);
      const agree = (): void => {
        turning = 'out';
        allow();
      };
      const goOn = (): void => respond(id, { behavior: 'deny', message: 'The person has not agreed to this plan. Ask them in your answer what should be different; do not start on it.' });
      return tell.request({
        vendorId,
        call: null,
        kind: 'other',
        subject: { file: null, also: [], partly: false, command: null, url: null, plan: true },
        untold: false,
        edits: false,
        options: [
          { id: 'allow', kind: 'allow-once', label: null, send: agree },
          { id: 'deny', kind: 'reject-once', label: null, send: goOn },
        ],
        allow: agree,
        refuse: goOn,
        cancel,
      });
    }
    const always = list(asked.permission_suggestions);
    const { kind, subject } = callOf(start.folder, '', name, input);
    // Of a tool server's tool the server is named too; it is part of the name Claude gives the tool.
    const [, from = null, ...rest] = name?.startsWith('mcp__') === true ? name.split('__') : [];
    const request: Request = {
      vendorId,
      call: plainId(str(asked.tool_use_id)),
      kind,
      subject: subjectAsked(subject, { tool: from === null ? name : rest.join('__'), from, given: asked.input }),
      untold: name === null || name.startsWith('mcp__'),
      edits: from === null && kind === 'edit',
      options: [
        { id: 'allow', kind: 'allow-once', label: null, send: () => allow() },
        ...(always.length === 0 ? [] : [{ id: 'allow-always', kind: 'allow-always' as const, label: null, send: () => allow({ updatedPermissions: always }) }]),
        { id: 'deny', kind: 'reject-once', label: null, send: refuse },
      ],
      allow: () => allow(),
      refuse: () => respond(id, { behavior: 'deny', message: start.access === 'write' ? 'The app did not allow this.' : 'Only looking is allowed here.' }),
      cancel,
    };
    tell.request(request);
  }

  function take(message: Json): void {
    // What a helper the model sent for says and does is that helper's: the call that sent it is what is told.
    const helpers = str(message.parent_tool_use_id) !== null;
    switch (message.type) {
      case 'system': {
        modeSaid(str(message.permissionMode));
        if (message.subtype !== 'init') break;
        session = str(message.session_id) ?? session;
        model = modelOf(str(message.model), null)[0]?.id ?? model;
        sayIdentity();
        break;
      }
      case 'stream_event':
        if (!helpers) takePiece(obj(message.event));
        break;
      case 'assistant':
        if (!helpers) takeWhole(message);
        break;
      case 'user':
        for (const part of helpers ? [] : list(obj(message.message).content).map(obj)) {
          const call = plainId(str(part.tool_use_id));
          if (part.type === 'tool_result' && call !== null) tell.callEnded(call, part.is_error === true ? 'failed' : 'done');
        }
        break;
      case 'control_request':
        takeRequest(message);
        break;
      case 'control_cancel_request':
        tell.withdrawn(String(message.request_id));
        break;
      case 'command_lifecycle':
        putSaid(str(message.command_uuid), message.state);
        break;
      case 'control_response': {
        modeAnswered(obj(message.response));
        // Not there to be taken back any more: the model has it.
        const [, back] = BACK.exec(str(obj(message.response).request_id) ?? '') ?? [];
        const { cancelled } = obj(obj(message.response).response);
        if (back !== undefined && typeof cancelled === 'boolean') putSaid(back, cancelled ? 'cancelled' : 'taken');
        const offered = list(obj(obj(message.response).response).models).map(obj);
        if (obj(message.response).request_id !== 'start') break;
        // `default` names whichever of the others is the vendor's own choice.
        const all = offered.filter((one) => one.value !== 'default').flatMap((one) => modelOf(str(one.resolvedModel) ?? str(one.value), str(one.displayName)));
        models = [...new Map(all.map((one) => [one.id, one])).values()].slice(0, 100);
        commands = commandsOf(list(obj(obj(message.response).response).commands).map(obj).map((one) => ({ name: str(one.name), does: str(one.menuDescription) ?? str(one.description), hint: str(one.argumentHint), builtIn: one.builtin === true })));
        const wanted = offered.find((one) => one.value === start.model);
        model = modelOf(str(wanted?.resolvedModel) ?? start.model, null)[0]?.id ?? null;
        ready?.();
        break;
      }
      case 'rate_limit_event': {
        const info = obj(message.rate_limit_info);
        usedUp = info.status === 'rejected' && info.isUsingOverage !== true;
        tell.quota(windowsOf(info));
        break;
      }
      case 'result':
        takeResult(message);
        break;
      case 'prompt_suggestion':
        if (guesses) tell.next(str(message.suggestion) ?? '');
        break;
    }
  }

  const troubleAtEnd = (): Trouble => {
    const told = troubleOf(running?.errors() ?? '');
    return told === 'unknown' ? 'crashed' : told;
  };
  const begun = new Promise<void>((resolve, reject) => {
    ready = resolve;
    unusable = (why) => reject(new Unusable(why));
  });
  // Looked at below; a failure before that is not one nobody heard of.
  begun.catch(() => undefined);
  const file = start.tools === null ? null : await toolsFile(start.tools);
  let program: Running;
  try {
    running = program = await startProgram({
      program: start.program,
      folder: start.folder,
      // Nothing is left running when its turn ends: what it would say of that later is part of no turn, and nobody would hear it.
      env: { ...start.env, CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' },
      signal: start.signal,
      args: argumentsOf(start, session, file?.path ?? null),
      take,
      ended: () => {
        unusable?.(troubleAtEnd());
        tell.gone(troubleAtEnd());
        settled();
      },
    });
    program.send({ type: 'control_request', request_id: 'start', request: { subtype: 'initialize', ...(guesses && { promptSuggestions: true }) } });
    if (!(await within(begun, FIRST_ANSWER_MS))) throw new Unusable('crashed');
  } catch (error) {
    tell.silence();
    await running?.kill();
    throw error;
  } finally {
    // Read by now, or never to be.
    await file?.clear();
  }
  unusable = null;
  sayIdentity();
  if (!start.once) tell.commands('claude', commands);
  if (start.access === 'write') turnTo(MODE_NAMES[start.mode]);
  return {
    send: (text, pictures = [], isCommand = false) => {
      if (!tell.begin()) return;
      failure = null;
      hasSaid = false;
      puts.clear();
      taken = [];
      ending = null;
      const shown = pictures.map((one) => ({ type: 'image', source: { type: 'base64', media_type: `image/${one.type}`, data: asText(one) } }));
      program.send({ type: 'user', uuid: randomUUID(), message: { role: 'user', content: [...shown, { type: 'text', text: isCommand ? text : asWords(text) }] }, parent_tool_use_id: null });
    },
    putIn: async (text, heard) => {
      if (!follows || !tell.goesOn() || ending !== null) return false;
      const put = randomUUID();
      puts.set(put, heard);
      // `next`: with the results of the calls under way, or after the words it is writing.
      program.send({ type: 'user', uuid: put, message: { role: 'user', content: [{ type: 'text', text }] }, parent_tool_use_id: null, priority: 'next' });
      return true;
    },
    stop: () =>
      tell.stop(() => {
        // Else its program would begin with that as soon as it has stopped. Where it was over but for that, it ends with the answer to this.
        takeAllBack();
        program.send({ type: 'control_request', request_id: `stop-${++stops}`, request: { subtype: 'interrupt' } });
      }),
    answer: tell.answer,
    answerQuestion: tell.answerQuestion,
    setMode: (next) => {
      if (start.access === 'write') turnTo(MODE_NAMES[next]);
    },
    settled: () => settling?.over ?? null,
    refuse: tell.refuse,
    close: () => {
      clearTimeout(endsWithin);
      tell.silence();
      settled();
      return program.close();
    },
  };
};
