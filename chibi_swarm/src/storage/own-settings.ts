import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readdir, readFile, readlink, rm } from 'node:fs/promises';
import type { Stats } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import * as z from 'zod';
import { plainLine } from '../contracts/plain-text.ts';
import { OWN_VENDORS, type OwnKind, type OwnLimits, type OwnSay, type OwnSettings, type OwnThing, type OwnVendor } from '../contracts/own-settings.ts';
import { keepsAll } from '../domain/hook-setup.ts';
import { keptFile } from './kept-file.ts';
import { namedIn, type Said as SaidThere } from './named-files.ts';
import { whereReally } from './real-place.ts';
import { inTurn, pathKey } from './safe-file.ts';
import { tr } from '../words/tr.ts';

/**
 * Finds what a project brings along that acts by itself, and keeps what the person said of it. Where the vendors look
 * for such things, and which of them they use without a question, was tried with their own programs (Claude Code
 * 2.1.357 and Antigravity, 2026-12-24):
 *
 * - Claude Code takes `.claude/settings.json` and `.claude/settings.local.json` from the folder it is started in, and
 *   `.mcp.json` from there and from every folder above. Skills, commands and agents of a project are not looked at
 *   here: whatever they bring that could act by itself, Claude asks about.
 * - Antigravity takes four files and folders from `.agents`, by any of its four names, up to where the repository begins
 *   (a `.git` of any kind, also an empty one). It heeds no difference between small letters and capitals in them.
 * - In the person's own terminal both ask whether the folder is trusted before they use any of it.
 *
 * The person's yes is to what was there when it was given: a mark is made of all of it, and of the project's files its
 * commands name, and with another mark the yes is worth nothing.
 */

/** Of Claude's settings these do nothing a person has to be asked about; and of its permissions those that only take something away. */
const HARMLESS: ReadonlySet<string> = new Set(['$schema', 'language', 'spinnerTipsEnabled']);
const TAKES_AWAY: ReadonlySet<string> = new Set(['deny', 'ask']);
/** Those whose value is a command. */
const RUNS = /^(?:hooks|statusLine|subagentStatusLine|fileSuggestion|processWrapper|\w+(?:Helper|Refresh|Export))$/;
const ADDS: ReadonlySet<string> = new Set(['enabledPlugins', 'extraKnownMarketplaces', 'additionalMarketplaces']);

const AGENTS_FOLDERS = ['.agents', '.agent', '_agents', '_agent'];
const AGENTS_FILES = ['hooks.json', 'mcp_config.json', 'plugins.json'];

const LEVELS_MOST = 40;
const FILE_MOST = 1024 * 1024;
const NAMED_BYTES_MOST = 64 * 1024 * 1024;
const PLUGIN_FILES_MOST = 2000;
const PLUGIN_BYTES_MOST = 20 * 1024 * 1024;
/** All is shown that the person says yes to: with more than this there is no yes. */
const THINGS_MOST = 300;
const WORDS_MOST = 1000;
const WORD_MOST = 4000;
const PLACE_MOST = 300;

type Fields = Readonly<Record<string, unknown>>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Whether there is nothing in it, however deep. */
const isEmpty = (value: unknown): boolean => value === null || value === undefined || (Array.isArray(value) ? value.every(isEmpty) : isFields(value) && Object.values(value).every(isEmpty));
const textsOf = (value: unknown): readonly string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : []);

/** The commands in a piece of settings, wherever they stand in it: each with its arguments. `more`: what is under these names besides. */
function commandsIn(value: unknown, more: readonly string[] = []): readonly string[] {
  if (Array.isArray(value)) return value.flatMap((one) => commandsIn(one, more));
  if (!isFields(value)) return [];
  const entries = Object.entries(value).map(([name, one]) => [name.toLowerCase(), one] as const);
  const under = (...names: readonly string[]): readonly unknown[] => entries.filter(([name]) => names.includes(name)).map(([, one]) => one);
  const args = under('args').flatMap(textsOf);
  const whole = under('command').map((command) => (typeof command === 'string' ? [command] : textsOf(command))).filter((command) => command.length > 0).map((command) => [...command, ...args].join(' '));
  return [...whole, ...under('headershelper', ...more).filter((one) => typeof one === 'string'), ...entries.flatMap(([, one]) => commandsIn(one, more))];
}
/** What the person reads of a piece: its commands, where it connects to, and what a model is told to do of itself. */
const shownIn = (value: unknown): readonly string[] => commandsIn(value, ['url', 'serverurl', 'httpurl', 'prompt']);
/** Said to a person or a model: a file that is named there is not run. */
const PROSE: ReadonlySet<string> = new Set(['prompt', 'statusmessage', 'description']);
/** Every other text in a piece of settings. */
const textsIn = (value: unknown): readonly string[] =>
  typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(textsIn) : isFields(value) ? Object.entries(value).flatMap(([name, one]) => (PROSE.has(name.toLowerCase()) ? [] : textsIn(one))) : [];

/** One thing found: what is shown of it, and all of it, for the mark. */
type Piece = { readonly kind: OwnKind; readonly words: readonly string[]; readonly whole: string; /** Where it could be naming files. */ readonly said: SaidThere };
const NAMES: ReadonlySet<OwnKind> = new Set<OwnKind>(['runs', 'starts', 'env', 'other']);
const piece = (kind: OwnKind, words: readonly string[], whole: unknown, commands: readonly string[] = commandsIn(whole)): Piece => ({ kind, words, whole: JSON.stringify(whole), said: NAMES.has(kind) ? { commands, texts: textsIn(whole) } : { commands: [], texts: [] } });

/** What in Claude's settings acts by itself, one thing for each entry. An entry that is not known counts. */
export function claudePieces(settings: Fields): readonly Piece[] {
  return Object.entries(settings).flatMap(([key, value]): readonly Piece[] => {
    if (HARMLESS.has(key) || isEmpty(value)) return [];
    if (key === 'permissions' && isFields(value)) {
      return Object.entries(value).flatMap(([rule, said]): readonly Piece[] => {
        if (TAKES_AWAY.has(rule) || isEmpty(said)) return [];
        if (rule === 'allow') return [piece('allows', textsOf(said), [rule, said])];
        if (rule === 'additionalDirectories') return [piece('reaches', textsOf(said), [rule, said])];
        return [piece('other', [`permissions.${rule}`], [rule, said])];
      });
    }
    if (RUNS.test(key)) {
      const alone = typeof value === 'string' ? [value] : textsOf(value).length > 0 ? [textsOf(value).join(' ')] : [];
      const shown = [...alone, ...shownIn(value)];
      return [piece('runs', shown.length === 0 ? [key] : shown, [key, value], [...alone, ...commandsIn(value)])];
    }
    if (key === 'env' && isFields(value)) return [piece('env', Object.keys(value), [key, value])];
    if (ADDS.has(key) && isFields(value)) return [piece('adds', Object.keys(value), [key, value])];
    return [piece('other', [key], [key, value])];
  });
}

/** The programs and services in a file that names such servers, one thing for each. */
export function serverPieces(file: Fields): readonly Piece[] {
  const isServers = (name: string): boolean => name.toLowerCase() === 'mcpservers';
  const rest = Object.fromEntries(Object.entries(file).filter(([name]) => !isServers(name)));
  const servers = Object.entries(file).filter(([name]) => isServers(name)).flatMap(([name, all]) => (isFields(all) ? Object.entries(all) : isEmpty(all) ? [] : [[name, all] as const]));
  const named = servers.flatMap(([name, server]) => {
    const env = isFields(server) ? Object.entries(server).flatMap(([key, value]) => (key.toLowerCase() === 'env' && isFields(value) ? Object.keys(value) : [])) : [];
    return [piece('starts', [[name, ...shownIn(server)].join(tr`：`)], [name, server]), ...(env.length === 0 ? [] : [piece('env', env.map((one) => tr`${name}：${one}`), env)])];
  });
  return [...named, ...(isEmpty(rest) ? [] : [piece('other', Object.keys(rest), rest)])];
}

/** A list of plugins: one that is only named, with nothing said of it, is there all the same. */
const listPieces = (file: unknown): readonly Piece[] => (file === null || (typeof file === 'object' && Object.keys(file).length === 0) ? [] : [piece('adds', isFields(file) ? Object.keys(file) : textsOf(file), file)]);

const hookPieces = (file: unknown): readonly Piece[] => {
  if (isEmpty(file)) return [];
  const shown = shownIn(file);
  return [piece('runs', shown.length === 0 ? (isFields(file) ? Object.keys(file) : []) : shown, file)];
};

/** What is at a path, and not behind a link on the way to it from `base`. */
type At = { readonly is: 'nothing' } | { readonly is: 'link'; readonly to: string } | { readonly is: 'closed' } | { readonly is: 'there'; readonly stats: Stats };
async function at(base: string, ...names: readonly string[]): Promise<At> {
  let path = base;
  let stats: Stats | null = null;
  for (const name of names) {
    path = join(path, name);
    try {
      stats = await lstat(path);
    } catch (error) {
      return { is: ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '') ? 'nothing' : 'closed' };
    }
    if (stats.isSymbolicLink()) return { is: 'link', to: await readlink(path).catch(() => '') };
  }
  return stats === null ? { is: 'nothing' } : { is: 'there', stats };
}

async function hashOf(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/** What Claude's settings say is not to be done, or not without asking. */
const limitsIn = (settings: unknown): OwnLimits => {
  const rules = isFields(settings) && isFields(settings.permissions) ? settings.permissions : {};
  return { deny: textsOf(rules.deny), ask: textsOf(rules.ask) };
};

/** Everything found, as it is gathered. */
type Found = { readonly things: OwnThing[]; readonly marks: unknown[]; isWhole: boolean; readonly limits: OwnLimits[] };
/** `limits`: what the project says Claude is not to do. It takes nothing but freedom away, and holds whatever the person says. */
export type OwnLook = Omit<OwnSettings, 'state'> & { readonly limits: OwnLimits };
const NO_LIMITS: OwnLimits = { deny: [], ask: [] };

/** What a project brings along that acts by itself, and the mark of all of it. Nothing at all where there is no such folder: nothing can be started there either. `home`: the person's own folder, by each name it goes by. */
export async function lookAtOwn(folder: string, home: readonly string[]): Promise<OwnLook> {
  const found: Found = { things: [], marks: [], isWhole: true, limits: [] };
  let root: string;
  try {
    root = await whereReally(folder);
  } catch (error) {
    // Not there, or there and not to be looked into: a program may be able to begin in it all the same.
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return { things: [], more: 0, mark: null, limits: NO_LIMITS };
    return { things: OWN_VENDORS.map((vendor) => ({ vendor, kind: 'unread', words: [], file: plainLine(basename(folder)) })), more: 0, mark: null, limits: NO_LIMITS };
  }
  const homes = new Set((await Promise.all(home.map(async (one) => [one, await whereReally(one).catch(() => one)]))).flat().map(pathKey));

  /** From the project's folder; of a place on another drive only its last part, for whole paths are not told. */
  const nameOf = (path: string): string => {
    const way = relative(root, path);
    return isAbsolute(way) ? `../${basename(path)}` : way.replaceAll('\\', '/');
  };
  const put = (vendor: OwnVendor, path: string, { kind, words, whole }: Piece): void => {
    // A long gap would push what comes after it out of sight.
    const shown = words.map((word) => plainLine(word).replace(/\s{2,}/g, ' ').trim()).filter((word) => word !== '');
    const file = plainLine(nameOf(path)).slice(0, PLACE_MOST);
    found.things.push({ vendor, kind, words: shown.slice(0, WORDS_MOST).map((word) => (word.length > WORD_MOST ? `${word.slice(0, WORD_MOST)}…` : word)), file });
    found.marks.push([vendor, relative(root, path), kind, whole]);
    if (shown.length > WORDS_MOST || shown.some((word) => word.length > WORD_MOST)) shut(vendor, path, 'much');
  };
  /** Something that cannot be looked at, or not all of it: it is told of, and nothing here can be let in while it is there. */
  function shut(vendor: OwnVendor, path: string, kind: 'link' | 'unread' | 'much', to = ''): void {
    found.isWhole = false;
    const where = to === '' ? [] : [nameOf(resolve(dirname(path), to))];
    if (!found.things.some((one) => one.vendor === vendor && one.kind === kind && one.file === plainLine(nameOf(path)).slice(0, PLACE_MOST))) put(vendor, path, piece(kind, where, to));
  }

  /** The files in the project that a file of settings names; `where`: that file. */
  const hashes = new Map<string, string | null>();
  let bytes = 0;
  async function named(vendor: OwnVendor, where: string, said: SaidThere, bases: readonly string[]): Promise<void> {
    if (said.commands.length + said.texts.length === 0) return;
    const { files, scripts, not } = await namedIn(root, said, bases);
    for (const { is, path, to } of not) shut(vendor, path ?? where, is, to);
    for (const one of scripts) found.marks.push(['scripts', ...one]);
    for (const { way, path, size } of files) {
      if (!hashes.has(way)) {
        bytes += size;
        if (bytes > NAMED_BYTES_MOST) return shut(vendor, path, 'much');
        hashes.set(way, await hashOf(path).catch(() => null));
      }
      const hash = hashes.get(way)!;
      if (hash === null) shut(vendor, path, 'unread');
      else found.marks.push(['names', way, hash]);
    }
  }

  /** One file of settings: what is in it, by `read`, or that it cannot be made out. */
  async function file(vendor: OwnVendor, base: string, names: readonly string[], read: (value: unknown) => readonly Piece[], bases: readonly string[]): Promise<void> {
    const path = join(base, ...names);
    const there = await at(base, ...names);
    if (there.is === 'nothing') return;
    if (there.is === 'link') return shut(vendor, path, 'link', there.to);
    if (there.is === 'closed') return shut(vendor, path, 'unread');
    if (!there.stats.isFile()) return;
    if (there.stats.size > FILE_MOST) return shut(vendor, path, 'much');
    const bytes = await readFile(path).catch(() => null);
    if (bytes === null) return shut(vendor, path, 'unread');
    const text = bytes.toString('utf8').replace(/^\ufeff/, '');
    // The mark is of the file as it is written, for the vendor may well make something of it that is not made out here.
    const unread = (): Piece => piece('unread', [], createHash('sha256').update(bytes).digest('hex'));
    let pieces: readonly Piece[];
    try {
      const value: unknown = JSON.parse(text);
      // Of a name that is there twice only the last is seen here, and another reader may take both.
      pieces = keepsAll(text, value) ? read(value) : [...read(value), unread()];
      if (names[0] === '.claude') found.limits.push(limitsIn(value));
    } catch {
      // A remark between two lines is enough.
      if (text.trim() === '') return;
      pieces = [unread()];
    }
    for (const one of pieces) put(vendor, path, one);
    await named(vendor, path, { commands: pieces.flatMap((one) => one.said.commands), texts: pieces.flatMap((one) => one.said.texts) }, bases);
  }
  const inFields = (read: (value: Fields) => readonly Piece[]) => (value: unknown): readonly Piece[] => (isFields(value) ? read(value) : isEmpty(value) ? [] : [piece('unread', [], value)]);

  /** The folders with plugins: all that is in them counts, whatever it is. */
  async function plugins(base: string, agents: string): Promise<void> {
    const path = join(base, agents, 'plugins');
    const there = await at(base, agents, 'plugins');
    if (there.is === 'link') return shut('gemini', path, 'link', there.to);
    if (there.is === 'closed') return shut('gemini', path, 'unread');
    if (there.is === 'nothing' || !there.stats.isDirectory()) return;
    const [names, files]: [Set<string>, string[]] = [new Set(), []];
    let bytes = 0;
    const waiting: string[] = [''];
    while (waiting.length > 0) {
      const way = waiting.pop()!;
      const entries = await readdir(join(path, way), { withFileTypes: true }).catch(() => null);
      if (entries === null) return shut('gemini', join(path, way), 'unread');
      for (const entry of entries) {
        const inside = way === '' ? entry.name : join(way, entry.name);
        const stats = await lstat(join(path, inside)).catch(() => null);
        if (stats === null) return shut('gemini', join(path, inside), 'unread');
        if (stats.isSymbolicLink()) return shut('gemini', join(path, inside), 'link', await readlink(join(path, inside)).catch(() => ''));
        if (stats.isDirectory()) waiting.push(inside);
        else files.push(inside);
        bytes += stats.isFile() ? stats.size : 0;
        names.add(inside.split(/[\\/]/)[0]!);
        if (files.length + waiting.length > PLUGIN_FILES_MOST || bytes > PLUGIN_BYTES_MOST) return shut('gemini', path, 'much');
      }
    }
    if (files.length === 0) return;
    const hashes: (readonly [string, string])[] = [];
    for (const one of files.sort()) {
      const hash = await hashOf(join(path, one)).catch(() => null);
      if (hash === null) return shut('gemini', join(path, one), 'unread');
      hashes.push([one, hash]);
    }
    put('gemini', path, piece('adds', [...names].sort(), hashes));
    // What they run is said in plain sight, not only that they are there.
    for (const one of files) {
      const last = one.split(/[\\/]/).at(-1)!.toLowerCase();
      if (last === 'hooks.json') await file('gemini', path, one.split(/[\\/]/), hookPieces, [root, dirname(join(path, one))]);
      if (last === 'mcp_config.json') await file('gemini', path, one.split(/[\\/]/), inFields(serverPieces), [root, dirname(join(path, one))]);
    }
  }

  // Its folder can be reached by two names, and the vendors go up from the one or the other: what is above either counts.
  const above = (from: string): readonly string[] => {
    const folders = [from];
    for (let up = dirname(from); up !== folders.at(-1) && folders.length < LEVELS_MOST; up = dirname(up)) folders.push(up);
    return folders;
  };
  /** Of a folder and those above it, the ones below the person's own: from there on up it is nobody else's to put something in. */
  const belowHome = (chain: readonly string[]): readonly string[] => {
    const end = chain.findIndex((one, at) => at > 0 && homes.has(pathKey(one)));
    return end === -1 ? chain : chain.slice(0, end);
  };
  /** Each once, whatever name it goes by. */
  async function eachOnce(folders: readonly string[]): Promise<readonly string[]> {
    const places = await Promise.all(folders.map(async (one) => pathKey(await whereReally(one).catch(() => one))));
    return folders.filter((_, n) => places.indexOf(places[n]!) === n);
  }

  // At home these are the person's own settings, for all their projects.
  if (!homes.has(pathKey(root))) for (const name of ['settings.json', 'settings.local.json']) await file('claude', root, ['.claude', name], inFields(claudePieces), [root]);
  const chains = [above(root), above(resolve(folder))];
  for (const at of await eachOnce(chains.flatMap(belowHome))) await file('claude', at, ['.mcp.json'], inFields(serverPieces), [root, at]);

  const repositories: string[] = [];
  for (const chain of chains) {
    const begins = await Promise.all(chain.map((one) => lstat(join(one, '.git')).then(() => true, () => false)));
    repositories.push(...belowHome(chain.slice(0, Math.max(1, begins.indexOf(true) + 1))));
  }
  for (const base of await eachOnce(repositories)) {
    for (const agents of AGENTS_FOLDERS) {
      const there = await at(base, agents);
      if (there.is === 'link') shut('gemini', join(base, agents), 'link', there.to);
      if (there.is === 'closed') shut('gemini', join(base, agents), 'unread');
      if (there.is !== 'there' || !there.stats.isDirectory()) continue;
      for (const name of AGENTS_FILES) await file('gemini', base, [agents, name], name === 'mcp_config.json' ? inFields(serverPieces) : name === 'hooks.json' ? hookPieces : listPieces, [root, base, join(base, agents)]);
      await plugins(base, agents);
    }
  }
  const { things, marks, isWhole } = found;
  const more = Math.max(0, things.length - THINGS_MOST);
  // Whom it is about is told even where not all is: the first thing of each is there.
  const shown = [...new Set([...OWN_VENDORS.flatMap((vendor) => things.find((one) => one.vendor === vendor) ?? []), ...things])].slice(0, THINGS_MOST);
  const limits = { deny: [...new Set(found.limits.flatMap(({ deny }) => deny))], ask: [...new Set(found.limits.flatMap(({ ask }) => ask))] };
  return { things: things.filter((one) => shown.includes(one)), more, mark: isWhole && more === 0 ? createHash('sha256').update(JSON.stringify(marks)).digest('hex') : null, limits };
}

const Said = z.strictObject({
  v: z.literal(1),
  /** By the folder's real place, as a hash of it: where the person's projects are is not told here. */
  projects: z.array(z.strictObject({ id: z.string().regex(/^[0-9a-f]{64}$/), say: z.enum(['use', 'leave']), mark: z.string().max(100).nullable(), at: z.string() })).max(5000),
});
const NOTHING_SAID: z.infer<typeof Said> = { v: 1, projects: [] };

export type OwnSettingsStore = {
  now(folder: string): Promise<OwnSettings>;
  /** The person's word on what they were shown, by its mark. Nothing comes of a yes when it is not that any more. How it is afterwards. */
  say(folder: string, say: OwnSay, mark: string | null): Promise<OwnSettings>;
  /** Null: this vendor may use what the project brings along. Else it is to be kept from it, but for these limits. */
  shutBut(folder: string, vendor: OwnVendor): Promise<OwnLimits | null>;
  /** The project is taken out of the app: what was said of it is forgotten. */
  forget(folder: string): Promise<void>;
};

export function createOwnSettings(parts: { readonly file: () => string; readonly home: () => readonly string[]; readonly now: () => number }): OwnSettingsStore {
  const kept = () => keptFile(parts.file(), Said, NOTHING_SAID);
  const idOf = async (folder: string): Promise<string> => createHash('sha256').update(pathKey(await whereReally(folder).catch(() => folder))).digest('hex');

  async function look(folder: string): Promise<{ readonly own: OwnSettings; readonly limits: OwnLimits }> {
    const [{ limits, ...found }, id, { projects }] = await Promise.all([lookAtOwn(folder, parts.home()), idOf(folder), kept().read()]);
    const said = projects.find((one) => one.id === id);
    const state = found.things.length === 0 ? 'none' : said === undefined ? 'asks' : said.say === 'leave' ? 'left' : found.mark !== null && said.mark === found.mark ? 'used' : 'changed';
    return { own: { ...found, state }, limits };
  }
  const now = async (folder: string): Promise<OwnSettings> => (await look(folder)).own;
  const change = (folder: string, to: { say: OwnSay; mark: string | null } | null): Promise<void> =>
    // Under a name of its own: the writing itself takes a turn under the file's.
    inTurn(`own-settings ${parts.file()}`, async () => {
      const id = await idOf(folder);
      const { projects } = await kept().read();
      const others = projects.filter((one) => one.id !== id);
      if (to === null && others.length === projects.length) return;
      await kept().write({ v: 1, projects: [...others, ...(to === null ? [] : [{ id, ...to, at: new Date(parts.now()).toISOString() }])] });
      // The spare copy still has the yes that is taken back here. Without one there is at worst another question.
      await rm(`${parts.file()}.bak`, { force: true });
    });
  return {
    now,
    async say(folder, say, mark) {
      const found = await now(folder);
      if (found.state === 'none' || (say === 'use' && (mark === null || mark !== found.mark))) return found;
      await change(folder, { say, mark: say === 'use' ? mark : null });
      return now(folder);
    },
    async shutBut(folder, vendor) {
      const { own, limits } = await look(folder);
      return own.state !== 'none' && own.state !== 'used' && own.things.some((one) => one.vendor === vendor) ? limits : null;
    },
    forget: (folder) => change(folder, null),
  };
}
