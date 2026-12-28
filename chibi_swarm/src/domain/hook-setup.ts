import type { Vendor } from '../contracts/activity.ts';
import type { HookState } from '../contracts/app-api.ts';

/**
 * How the four vendors' programs are had to tell the app what they do: an entry in each one's own settings that runs a
 * little file of the app's (`SHIM`) for the things the office wants to hear of. Here is only text: what a settings file
 * holds of the app's, and what it is to hold with it and without it. All else in the file is written back as it was.
 *
 * The entry names that little file and nothing more. A program that reads another one's settings (Grok reads Claude
 * Code's) must be able to run it without harm, and a shell by itself, given what happened on its standard input, would
 * take that for commands.
 */
export const SHIM = (vendor: Vendor): string => `chibi-hook-${vendor}.cmd`;

/** What Claude Code tells of, and what only a version tells of that this was tried with: an older one may turn down a file with a name it does not know. */
const CLAUDE_EVENTS = ['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest', 'Notification', 'SubagentStart', 'SubagentStop', 'Stop'] as const;
const CLAUDE_NEWER = ['StopFailure', 'Interrupt'] as const;
const CLAUDE_NEWER_SINCE = [2, 1, 357] as const;
const CODEX_EVENTS = ['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PermissionRequest', 'SubagentStart', 'SubagentStop', 'Stop'] as const;
/** Codex runs no `Stop` for a turn the person interrupts. The name is in 0.180.0; whether an older one knows it is not known. */
const CODEX_NEWER = ['Interrupt'] as const;
const CODEX_NEWER_SINCE = [0, 180, 0] as const;
const CODEX_TOOL_EVENTS: ReadonlySet<string> = new Set(['PreToolUse', 'PostToolUse', 'PermissionRequest']);
/** agy waits for each hook, around every time it asks its model: only the ones the office has a use for. */
const AGY_EVENTS = ['PreInvocation', 'PreToolUse', 'PostToolUse', 'Stop'] as const;
const AGY_TOOL_EVENTS: ReadonlySet<string> = new Set(['PreToolUse', 'PostToolUse']);
const AGY_BLOCK = 'chibi-swarm';
const GROK_EVENTS = ['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'Notification', 'SubagentStart', 'SubagentStop', 'Stop', 'StopFailure'] as const;

/** Seconds the hook is given: it writes one line, far sooner. */
const LIMIT = 5;
/** Codex gives a hook no longer than this at the end of a session, for which it waits whatever it is told, and at an interrupted turn. */
const CODEX_END_LIMIT = 3;

/** A path that is one plain word to every shell. */
const PLAIN = /^[\p{L}\p{N}:\\/._~-]+$/u;
/** What ends PowerShell's quotes, and what `cmd` would act on: Grok reads Claude Code's settings too, and need not heed which shell they ask for. */
const NOT_IN_CLAUDES = /['\u2018-\u201b\r\n"&|<>^%()]/;
type Command = { readonly command: string; readonly shell?: 'powershell' };
/**
 * How a vendor's settings are to name the file at `shim`, or null when it has no way to that is sure. Claude Code hands
 * it to Git Bash, or to PowerShell where that is asked for or the other is not there; agy to `cmd`; of Codex and Grok
 * nothing is written of how a quoted one is read.
 */
export function commandFor(vendor: Vendor, shim: string): Command | null {
  const slashed = shim.replaceAll('\\', '/');
  if (vendor === 'gemini') return /["%\r\n]/.test(shim) ? null : { command: `"${shim}"` };
  if (PLAIN.test(shim)) return { command: vendor === 'claude' ? slashed : shim };
  return vendor === 'claude' && !NOT_IN_CLAUDES.test(shim) ? { command: `& '${slashed}'`, shell: 'powershell' } : null;
}

/** A whole path: from its drive or its server on, and with no second one in it. */
const WHOLE = /^(?:[A-Za-z]:)?[\\/][^:]*$/;
/**
 * Whether a command in this vendor's settings is the app's, wherever the app was when it wrote it: only the very one that
 * `commandFor` makes of a path to the little file, as it has since the first version with hooks (0.7.0). Should that ever
 * change, what it made before is to be known here as well, or an older entry would stay beside the new one. Whatever else
 * has the little file in it runs something of the person's.
 */
function isOurCommand(vendor: Vendor, command: string): boolean {
  const path = /^"(.*)"$/.exec(command)?.[1] ?? /^& '(.*)'$/.exec(command)?.[1] ?? command;
  return WHOLE.test(path) && path.split(/[\\/]/).at(-1) === SHIM(vendor) && commandFor(vendor, path)?.command === command;
}

const isNewer = (version: string | null, since: readonly number[]): boolean => {
  const parts = /(\d+)\.(\d+)\.(\d+)/.exec(version ?? '')?.slice(1).map(Number);
  if (parts === undefined) return false;
  const first = parts.findIndex((part, i) => part !== since[i]);
  return first < 0 || parts[first]! > since[first]!;
};

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isOurs = (vendor: Vendor, hook: unknown): boolean => isObject(hook) && typeof hook.command === 'string' && isOurCommand(vendor, hook.command);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The parts a text of JSON is made of, without the space between them: each piece of text by what it says, however that was written. */
const partsOf = (text: string): readonly string[] => (text.match(/"(?:[^"\\]|\\.)*"|[\w.+-]+|[^\s\w.+-]/g) ?? []).map((part) => (part.startsWith('"') ? JSON.stringify(JSON.parse(part)) : part));
/** Whether a text can be read and written again with nothing in it changed: a name given twice would be there once, and a very long number be another one. */
export const keepsAll = (text: string, value: unknown): boolean => partsOf(text).join('\n') === partsOf(JSON.stringify(value)).join('\n');

/** A settings file: what it holds and how it was written, which it keeps. Null: it is not one the app can read, or not one it could write again as it was. */
type Paper = { readonly value: Json; readonly indent: string; readonly line: string; readonly ends: boolean; readonly mark: string };
function readPaper(text: string | null): Paper | null {
  if (text === null || text.trim() === '') return { value: {}, indent: '  ', line: '\n', ends: true, mark: '' };
  const mark = text.startsWith('\ufeff') ? '\ufeff' : '';
  const body = text.slice(mark.length);
  try {
    const value: unknown = JSON.parse(body);
    if (!isObject(value) || !keepsAll(body, value)) return null;
    const inOne = !body.trim().includes('\n') && Object.keys(value).length > 0;
    return { value, indent: inOne ? '' : (/\n([ \t]+)\S/.exec(body)?.[1] ?? '  '), line: body.includes('\r\n') ? '\r\n' : '\n', ends: /\n\s*$/.test(body), mark };
  } catch {
    return null;
  }
}
const writePaper = ({ value, indent, line, ends, mark }: Paper): string => `${mark}${JSON.stringify(value, null, indent).replaceAll('\n', line)}${ends ? line : ''}`;

export type HookFacts = {
  /** What the settings file holds; null when there is none. */
  readonly text: string | null;
  readonly shim: string;
  /** The vendor's program's own word on which one it is. */
  readonly version: string | null;
};

/** The app's entries as `{ event: group }`, for the three whose files have that form. */
function groupsFor(vendor: Exclude<Vendor, 'gemini'>, by: Command, version: string | null): Json {
  const handler = (more: Json = {}): Json => ({ type: 'command', ...by, timeout: LIMIT, ...more });
  switch (vendor) {
    case 'claude':
      return Object.fromEntries([...CLAUDE_EVENTS, ...(isNewer(version, CLAUDE_NEWER_SINCE) ? CLAUDE_NEWER : [])].map((event) => [event, { hooks: [handler({ async: true })] }]));
    case 'gpt':
      return Object.fromEntries([
        ...CODEX_EVENTS.map((event) => [event, { ...(CODEX_TOOL_EVENTS.has(event) ? { matcher: '.*' } : {}), hooks: [event === 'SessionEnd' ? handler({ timeout: CODEX_END_LIMIT }) : handler({ async: true })] }]),
        ...(isNewer(version, CODEX_NEWER_SINCE) ? CODEX_NEWER.map((event) => [event, { hooks: [handler({ async: true, timeout: CODEX_END_LIMIT })] }]) : []),
      ]);
    case 'grok':
      return Object.fromEntries(GROK_EVENTS.map((event) => [event, { hooks: [handler()] }]));
  }
}
function blockFor(by: Command): Readonly<Record<string, readonly [Json]>> {
  const handler = { type: 'command', ...by, timeout: LIMIT };
  return Object.fromEntries(AGY_EVENTS.map((event) => [event, [AGY_TOOL_EVENTS.has(event) ? { matcher: '*', hooks: [handler] } : handler]]));
}

/** The groups of each event of a file, when they have the form the app knows; null when not. */
function eventsOf(value: Json): Json | null {
  const { hooks = {} } = value;
  return isObject(hooks) && Object.values(hooks).every(Array.isArray) ? hooks : null;
}
const holdsOurs = (vendor: Vendor, group: unknown): group is Json & { readonly hooks: readonly unknown[] } => isObject(group) && Array.isArray(group.hooks) && group.hooks.some((hook) => isOurs(vendor, hook));
/** What of one event is the app's: a group with a command of the app's in it, or, as agy has it for some events, that command by itself. */
const oursIn = (vendor: Vendor, groups: unknown): Json[] => (Array.isArray(groups) ? groups : []).filter((one): one is Json => holdsOurs(vendor, one) || isOurs(vendor, one));
/** What of one event is not the app's: of a group with both in it, the others. */
const othersIn = (vendor: Vendor, groups: readonly unknown[]): unknown[] =>
  groups.flatMap((one) => {
    if (isOurs(vendor, one)) return [];
    if (!holdsOurs(vendor, one)) return [one];
    const others = one.hooks.filter((hook) => !isOurs(vendor, hook));
    return others.length === 0 ? [] : [{ ...one, hooks: others }];
  });
/** What the app has in each event, one by one. */
const heldIn = (vendor: Vendor, events: Json): (readonly [string, Json])[] => Object.entries(events).flatMap(([event, groups]) => oursIn(vendor, groups).map((group) => [event, group] as const));
/** Whether that is all there should be: each event once, just as it is to be, and nothing more. */
const fits = (held: readonly (readonly [string, Json])[], wanted: Json): boolean =>
  held.length === Object.keys(wanted).length && Object.entries(wanted).every(([event, group]) => held.some(([at, one]) => at === event && same(one, group)));

/** The person's own things in the block under the app's name, which agy lets anyone write in: null when there are none. The switch is no such thing. */
function othersInBlock(block: unknown): Json | null {
  if (!isObject(block)) return null;
  const others = Object.entries(block).flatMap(([event, groups]) => {
    if (!Array.isArray(groups)) return event === 'enabled' ? [] : [[event, groups] as const];
    const left = othersIn('gemini', groups);
    return left.length === 0 ? [] : [[event, left] as const];
  });
  return others.length === 0 ? null : { ...(typeof block.enabled === 'boolean' && { enabled: block.enabled }), ...Object.fromEntries(others) };
}

/** agy has a second form for this file, with everything under `hooks`: there the app's block has no place. */
const isOtherForm = (value: Json): boolean => '$schema' in value || ('hooks' in value && isObject(value.hooks) && Object.values(value.hooks).some(Array.isArray));

/** How a vendor's settings stand with the app's entries. */
export function hookState(vendor: Vendor, { text, shim, version }: HookFacts): HookState {
  const paper = readPaper(text);
  if (paper === null) return 'unreadable';
  const by = commandFor(vendor, shim);
  if (vendor === 'gemini') {
    const block = paper.value[AGY_BLOCK];
    if (isOtherForm(paper.value)) return 'unreadable';
    const held = isObject(block) ? heldIn(vendor, block) : [];
    if (held.length === 0 || (isObject(block) && block.enabled === false)) return by === null ? 'unsupported' : 'off';
    const wanted = by === null ? {} : Object.fromEntries(Object.entries(blockFor(by)).map(([event, [one]]) => [event, one]));
    return by === null ? 'left' : fits(held, wanted) ? 'on' : 'old';
  }
  const events = eventsOf(paper.value);
  if (events === null) return 'unreadable';
  const held = heldIn(vendor, events);
  // Grok's file is the app's own: with something else under that name in it, it is somebody's.
  if (vendor === 'grok' && held.length === 0 && Object.keys(paper.value).length > 0) return 'unreadable';
  if (held.length === 0) return by === null ? 'unsupported' : 'off';
  if (by === null) return 'left';
  // While it is not known which version there is, either is as it should be.
  return (version === null ? [null, (vendor === 'gpt' ? CODEX_NEWER_SINCE : CLAUDE_NEWER_SINCE).join('.')] : [version]).some((each) => fits(held, groupsFor(vendor, by, each))) ? 'on' : 'old';
}

/** Whether anything of the app's is in it, at work or not. */
export function holdsHooks(vendor: Vendor, text: string): boolean {
  const value = readPaper(text)?.value ?? {};
  const events = vendor === 'gemini' ? value[AGY_BLOCK] : eventsOf(value);
  return isObject(events) && heldIn(vendor, events).length > 0;
}

/** The file without anything of the app's; what held nothing else goes with it. Null: there is no need of the file any more. */
export function withoutHooks(vendor: Vendor, text: string): string | null {
  const paper = readPaper(text);
  if (paper === null) return text;
  const value = structuredClone(paper.value);
  if (vendor === 'gemini') {
    const block = value[AGY_BLOCK];
    const others = othersInBlock(block);
    if (others === null) delete value[AGY_BLOCK];
    else if (isObject(block) && heldIn(vendor, block).length > 0) value[AGY_BLOCK] = others;
  } else {
    const events = eventsOf(value);
    if (events === null) return text;
    let took = false;
    for (const [event, groups] of Object.entries(events)) {
      if (oursIn(vendor, groups).length === 0) continue;
      took = true;
      const left = othersIn(vendor, groups as unknown[]);
      if (left.length > 0) events[event] = left;
      else delete events[event];
    }
    if (took && Object.keys(events).length === 0) delete value.hooks;
    // Grok's file was made for this.
    if (took && vendor === 'grok' && Object.keys(value).length === 0) return null;
  }
  return same(value, paper.value) ? text : writePaper({ ...paper, value });
}

/** The file with the app's entries as they are to be, after all that is there; null when they have no place in it. */
export function withHooks(vendor: Vendor, facts: HookFacts): string | null {
  const by = commandFor(vendor, facts.shim);
  if (by === null || hookState(vendor, facts) === 'unreadable') return null;
  const paper = readPaper(facts.text === null ? null : withoutHooks(vendor, facts.text))!;
  if (vendor === 'gemini') {
    // After the person's own, where they have put some into the app's block.
    const others = othersInBlock(paper.value[AGY_BLOCK]) ?? {};
    // Switched off with something of theirs in it: that would go on with the app's. And what is no list has no room for one more.
    if (others.enabled === false || AGY_EVENTS.some((event) => event in others && !Array.isArray(others[event]))) return null;
    const block = { ...others, ...Object.fromEntries(Object.entries(blockFor(by)).map(([event, own]) => [event, [...((others[event] as unknown[] | undefined) ?? []), ...own]])) };
    return writePaper({ ...paper, value: { ...paper.value, [AGY_BLOCK]: block } });
  }
  const events: Json = { ...eventsOf(paper.value)! };
  for (const [event, group] of Object.entries(groupsFor(vendor, by, facts.version))) events[event] = [...((events[event] as unknown[] | undefined) ?? []), group];
  return writePaper({ ...paper, value: { ...paper.value, hooks: events } });
}

/** A path as a file of `cmd`'s has it. */
const inCmd = (path: string): string => path.replaceAll('%', '%%');

/**
 * The little file that a vendor's program runs. `script`: from the app's folder on, when it is in there. It is not in the app's folder, so that it is there whatever becomes of
 * the app: with the app gone or moved it does nothing, and says nothing. `app` beside it leads to the folder of the
 * app's program, and is set anew each time the app starts; with it no path in here has a letter that `cmd` would read
 * wrong. What the person's project tells Node to do is for their own programs, and not for this one. Of what the app's own chat runs the app knows already, and what Grok runs out of Claude Code's settings is not
 * Claude Code's.
 */
export const shimText = (vendor: Vendor, app: InShim): string => shimWith(app, vendor === 'claude' ? ['CHIBI_SWARM_CHAT', 'GROK_HOOK_EVENT'] : ['CHIBI_SWARM_CHAT'], `${vendor} "%~dp0lines"`);
type InShim = { readonly program: string; readonly script: string; readonly inApp: boolean };
/** `not`: with one of these in the environment it does nothing. */
const shimWith = ({ program, script, inApp }: InShim, not: readonly string[], args: string): string =>
  [
    '@echo off',
    'setlocal disabledelayedexpansion',
    ...not.map((name) => `if defined ${name} exit /b 0`),
    `if not exist "%~dp0app\\${inCmd(program)}" exit /b 0`,
    ...['NODE_OPTIONS', 'NODE_PATH', 'ELECTRON_NO_ASAR'].map((name) => `set "${name}="`),
    'set ELECTRON_RUN_AS_NODE=1',
    `"%~dp0app\\${inCmd(program)}" "${inApp ? '%~dp0app\\' : ''}${inCmd(script)}" ${args} >nul 2>nul`,
    'exit /b 0',
    '',
  ].join('\r\n');

/** The same for a terminal of the app's own with Claude Code in it: named in that one start alone, and in none of the person's settings. It is given the terminal's name. */
export const SAID_SHIM = 'chibi-said.cmd';
export const saidShimText = (app: InShim): string => shimWith(app, ['CHIBI_SWARM_CHAT'], 'said "%~dp0said" %1');
/** The settings that start is given besides the person's own; null: the file at `shim` cannot be named there. */
export function saidSettings(shim: string, terminal: string): string | null {
  const by = commandFor('claude', shim);
  if (by === null) return null;
  const group = [{ hooks: [{ type: 'command', ...by, command: `${by.command} ${terminal}`, timeout: LIMIT }] }];
  return JSON.stringify({ hooks: { UserPromptSubmit: group, Stop: group } });
}
