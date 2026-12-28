import { mkdir } from 'node:fs/promises';
import * as z from 'zod';
import type { Vendor } from '../contracts/activity.ts';
import { EFFORTS, type Effort } from '../contracts/board.ts';
import { plainLine } from '../contracts/plain-text.ts';
import { ModelChoice, type VendorState } from '../contracts/vendor-state.ts';
import { newestFirst } from '../domain/model-order.ts';
import type { Program } from './programs.ts';
import { Refused, runOnce, talkOnce, type RunOptions } from './run.ts';

/**
 * What each vendor's own program says of itself: which one it is, whether someone is signed in, and which models it
 * offers. No model is sent anything. Of what the programs answer only that is taken; the rest (an address, a plan, an
 * account's id) is let go where it is read.
 */

type Found = Pick<VendorState, 'signedIn' | 'models' | 'cutOff' | 'until'>;
const NOTHING: Found = { signedIn: 'unknown', models: [] };

const VERSION_MS = 15_000;
const ANSWER_MS = 30_000;

/** agy looks for a new version of itself when it is run, unless told not to: that would open a window and change the program under the person. */
export const AGY_ENV = { AGY_CLI_DISABLE_AUTO_UPDATE: 'true' } as const;
/** How the app says who it is to a program that asks. */
export const CLIENT = { name: 'chibi_swarm', title: 'chibi_swarm', version: '0' } as const;
export const ACP_HELLO = { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: CLIENT } as const;

/** Whether a program's words say that someone must sign in first. */
export const asksToSignIn = (words: string): boolean => /not (?:logged|signed) in|(?:log|sign)[ -]?in\b|\/login|unauthori[sz]ed|unauthenticated|authentication|auth required/i.test(words);
/** The same of what a talk failed with: the protocol has a number of its own for it. */
export const refusedForSignIn = (error: unknown): boolean => error instanceof Refused && (error.code === -32000 || asksToSignIn(error.words));

/**
 * Grok's program says no more than 「Internal error」 when it cannot reach its service (measured: 1.0.116 behind a dead
 * proxy). It may say so of something else as well: whoever is told of it is told that it may be the network.
 */
export const isCutOff = (error: unknown): boolean => error instanceof Refused && error.code === -32603 && !asksToSignIn(error.words);

/** The efforts among these words, least first. A word the app does not know (`ultra`) is left out. */
const effortsOf = (words: readonly unknown[]): Effort[] => EFFORTS.filter((effort) => words.includes(effort));

/** The models that can be told of, each once and the newest first: one whose id is not plain is left out. */
function modelsOf(told: readonly { id: string; label: string; efforts: Effort[] }[]): ModelChoice[] {
  const models = new Map<string, ModelChoice>();
  for (const { id, label, efforts } of told) {
    const model = ModelChoice.safeParse({ id, label: plainLine(label).trim().slice(0, 80) || id, efforts });
    if (model.success && !models.has(id)) models.set(id, model.data);
  }
  return newestFirst([...models.values()]).slice(0, 60);
}

/** Claude Code tells which models there are where a conversation begins. Nothing is said in this one, and it ends there: nothing of it is kept. */
export const CLAUDE_BEGINS = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--strict-mcp-config', '--settings', '{"disableAllHooks":true}'];
export const CLAUDE_HELLO = `${JSON.stringify({ type: 'control_request', request_id: 'models', request: { subtype: 'initialize' } })}\n`;
const ClaudeModel = z.object({ value: z.string(), resolvedModel: z.string().optional(), displayName: z.string().default(''), supportedEffortLevels: z.array(z.string()).default([]) });
const ClaudeHello = z.object({ response: z.object({ response: z.object({ models: z.array(ClaudeModel) }) }) });

/** The models in what Claude Code says at the beginning, a message a line. `default` only names whichever of the others is its own choice. Throws where there is no such message, or a line that is none. */
export function claudeModels(said: string): ModelChoice[] {
  const line = said.split('\n').find((one) => one.includes('"control_response"'));
  const { models } = ClaudeHello.parse(JSON.parse(line ?? '')).response.response;
  return modelsOf(models.filter((one) => one.value !== 'default').map((one) => ({ id: one.resolvedModel ?? one.value, label: one.displayName, efforts: effortsOf(one.supportedEffortLevels) })));
}

/** Claude Code also says until when: with another version of it that may not be there, or not read as a time. */
const ClaudeStatus = z.object({ loggedIn: z.boolean(), loginExpiresAt: z.iso.datetime({ offset: true }).optional().catch(undefined) });

async function claude(program: Program, options: RunOptions): Promise<Found> {
  const [status, models] = await Promise.all([
    runOnce(program, ['auth', 'status', '--json'], options)
      .then(({ said }): Omit<Found, 'models'> => {
        const { loggedIn, loginExpiresAt } = ClaudeStatus.parse(JSON.parse(said));
        return loggedIn ? { signedIn: 'yes', ...(loginExpiresAt !== undefined && { until: loginExpiresAt }) } : { signedIn: 'no' };
      })
      .catch((): Omit<Found, 'models'> => ({ signedIn: 'unknown' })),
    runOnce(program, CLAUDE_BEGINS, options, CLAUDE_HELLO).then(({ said }) => claudeModels(said)).catch(() => []),
  ]);
  return { ...status, models };
}

/** Of the account only what kind it is: none at all, with one needed, is signed out. */
const CodexAccount = z.object({ account: z.object({ type: z.string() }).nullable(), requiresOpenaiAuth: z.boolean().default(false) });
const CodexModels = z.object({ data: z.array(z.object({ model: z.string(), displayName: z.string().default(''), hidden: z.boolean().default(false), supportedReasoningEfforts: z.array(z.object({ reasoningEffort: z.string() })).default([]) })) });

const codex = (program: Program, options: RunOptions): Promise<Found> =>
  talkOnce(program, ['app-server'], options, async (talk) => {
    await talk.ask('initialize', { clientInfo: CLIENT, capabilities: null });
    talk.tell('initialized');
    const signedIn = await talk.ask('account/read', { refreshToken: false }).then(
      (answer): Found['signedIn'] => {
        const read = CodexAccount.safeParse(answer);
        if (!read.success) return 'unknown';
        return read.data.account !== null ? 'yes' : read.data.requiresOpenaiAuth ? 'no' : 'unknown';
      },
      (error: unknown) => (refusedForSignIn(error) ? 'no' : 'unknown'),
    );
    const listed = CodexModels.safeParse(await talk.ask('model/list', {}).catch(() => null));
    const shown = listed.success ? listed.data.data.filter((model) => !model.hidden) : [];
    return { signedIn, models: modelsOf(shown.map((model) => ({ id: model.model, label: model.displayName, efforts: effortsOf(model.supportedReasoningEfforts.map((one) => one.reasoningEffort)) }))) };
  });

const WITH_EFFORT = new RegExp(`^(.+)-(${EFFORTS.join('|')})$`);
const EFFORT_IN_NAME = new RegExp(`\\s*\\((?:${EFFORTS.join('|')})\\)$`, 'i');

/**
 * What `agy models` prints, a line `id<TAB>name` for each effort of each model, as one entry a model. The id is the
 * one without the effort (`gemini-4-neon`): that is what agy's chat side takes, with the effort as a setting of its own.
 */
export function agyModels(printed: string): ModelChoice[] {
  const models = new Map<string, { id: string; label: string; efforts: Effort[] }>();
  for (const line of printed.split(/\r?\n/)) {
    // No model's line is that long, and a very long one would keep the looking through it going.
    if (line.length > 500) continue;
    const [whole, name] = line.split('\t');
    if (whole === undefined || name === undefined) continue;
    const [, id = whole.trim(), effort] = WITH_EFFORT.exec(whole.trim()) ?? [];
    const before = models.get(id);
    models.set(id, { id, label: before?.label ?? name.trim().replace(EFFORT_IN_NAME, ''), efforts: effortsOf([...(before?.efforts ?? []), effort]) });
  }
  return modelsOf([...models.values()]);
}

async function agy(program: Program, options: RunOptions): Promise<Found> {
  const { code, said, complained } = await runOnce(program, ['models'], { ...options, env: { ...options.env, ...AGY_ENV } });
  const models = agyModels(said);
  // It asks its own service for the list, which only answers someone who is signed in. One that gave up may have shown a list it had kept.
  return { signedIn: code === 0 && models.length > 0 ? 'yes' : asksToSignIn(`${said}\n${complained}`) ? 'no' : 'unknown', models };
}

const GrokModels = z.object({ availableModels: z.array(z.object({ modelId: z.string(), name: z.string().default(''), _meta: z.object({ reasoningEfforts: z.array(z.object({ value: z.string() })).default([]) }).optional() })) });
const GrokHello = z.object({ authMethods: z.array(z.object({ id: z.string() })).default([]), _meta: z.object({ modelState: GrokModels }).optional() });

const grok = (program: Program, options: RunOptions, quota: boolean): Promise<Found> =>
  talkOnce(program, ['agent', '--no-leader', 'stdio'], options, async (talk) => {
    const hello = GrokHello.safeParse(await talk.ask('initialize', ACP_HELLO));
    const choices = (listed: z.infer<typeof GrokModels>): ModelChoice[] => modelsOf(listed.availableModels.map((model) => ({ id: model.modelId, label: model.name, efforts: effortsOf((model._meta?.reasoningEfforts ?? []).map((one) => one.value)) })));
    const models = hello.success && hello.data._meta !== undefined ? choices(hello.data._meta.modelState) : [];
    // It keeps what it was signed in with under this name. Someone with a key of their own has none.
    const kept = hello.success && hello.data.authMethods.some((way) => way.id === 'cached_token');
    const key = Object.keys(options.env).some((name) => /^(?:XAI|GROK)_API_KEY$/i.test(name));
    if (hello.success && !kept) return { signedIn: key ? 'unknown' : 'no', models };
    if (!quota) return { signedIn: 'unknown', models };
    try {
      // Only answered to one who is signed in. A conversation would tell the same, and leave an empty one in the person's list each time.
      await talk.ask('_x.ai/billing', {});
      return { signedIn: 'yes', models };
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      return { signedIn: refusedForSignIn(error) ? 'no' : 'unknown', models, ...(isCutOff(error) ? { cutOff: true as const } : {}) };
    }
  });

const LOOK = { claude, gpt: codex, gemini: agy, grok } as const satisfies Record<Vendor, (program: Program, options: RunOptions, quota: boolean) => Promise<Found>>;

/** The version in what a program answers to `--version`: the first thing near its beginning that looks like one. */
export const versionIn = (said: string): string | null => /(?<!\d)\d{1,6}(?:\.\d{1,6})+[\w.-]*/.exec(said.slice(0, 2000))?.[0].slice(0, 40) ?? null;

/**
 * Looks at one vendor's program: `program` is where it is, null when it is not on this computer. `folder` is an empty
 * one to run it in, made when it is not there. `quota`: a vendor may be asked what is left of the allowance, where that
 * is what tells whether the person is signed in. Whatever does not work is `unknown`, or not in the list: it never throws.
 */
export async function checkVendor(vendor: Vendor, { program, env, folder, now, quota = true }: { program: Program | null; env: Readonly<Record<string, string>>; folder: string; now(): number; quota?: boolean }): Promise<VendorState> {
  const looked = (rest: Pick<VendorState, 'installed' | 'version'> & Found): VendorState => ({ vendor, ...rest, checkedAt: new Date(now()).toISOString() });
  if (program === null) return looked({ installed: false, version: null, ...NOTHING });
  await mkdir(folder, { recursive: true }).catch(() => undefined);
  const [version, found] = await Promise.all([
    runOnce(program, ['--version'], { folder, env: vendor === 'gemini' ? { ...env, ...AGY_ENV } : env, limitMs: VERSION_MS }).then(
      ({ said }) => versionIn(said),
      () => null,
    ),
    LOOK[vendor](program, { folder, env, limitMs: ANSWER_MS }, quota).catch(() => NOTHING),
  ]);
  return looked({ installed: true, version, ...found });
}
