import { lstat, readFile } from 'node:fs/promises';
import { posix, win32 } from 'node:path';
import { realPlace } from '../storage/real-place.ts';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Programs } from '../contracts/host.ts';
import { valueOf, type Places } from './places.ts';
import { installedAt } from './setup.ts';

type Env = Readonly<Record<string, string | undefined>>;
export type Program = NonNullable<Programs[Vendor]>;

/** What each vendor's program is called. */
const NAMES = { claude: 'claude', gpt: 'codex', gemini: 'agy', grok: 'grok' } as const satisfies Record<Vendor, string>;

export type Search = {
  readonly bin: Places['bin'];
  readonly env: Env;
  readonly home: string;
  readonly platform: NodeJS.Platform;
  readonly arch: string;
  /** The program this app itself runs as, which can also run a script. */
  readonly self: string;
  /** The folder the app runs in, and the projects' folders, as chosen and where they really are: no program is ever taken from there. */
  readonly current: string;
  readonly projects: readonly string[];
};

const waysOf = (platform: NodeJS.Platform): typeof win32 => (platform === 'win32' ? win32 : posix);
/** Whether `place` is `root` or anywhere in it, by their names. */
function isInside(root: string, place: string, platform: NodeJS.Platform): boolean {
  const { relative, isAbsolute } = waysOf(platform);
  const way = relative(root, place);
  return way === '' || (way.split(/[\\/]/)[0] !== '..' && !isAbsolute(way));
}

/** Whether there is a file at `path`. A link counts: a program from the store is one, and starts though nothing can look behind it. */
const isFile = (path: string): Promise<boolean> =>
  lstat(path).then(
    (found) => found.isFile() || found.isSymbolicLink(),
    () => false,
  );

/**
 * Whether neither the name of a file nor the place it really is at is inside the current folder or a project. (One of
 * those that has the person's whole home folder in it is not gone by here: every installer puts its program in there.)
 */
async function isApart(path: string, { platform, home, current, projects }: Search): Promise<boolean> {
  const places = [path, await realPlace(path)];
  return ![current, ...projects].some((root) => !isInside(root, home, platform) && places.some((place) => isInside(root, place, platform)));
}
/** Whether there is a file at `path` that may be started. */
const mayStart = async (path: string, search: Search): Promise<boolean> => (await isFile(path)) && (await isApart(path, search));

async function firstFile(paths: readonly string[], search: Search): Promise<string | null> {
  for (const path of paths) if (await mayStart(path, search)) return path;
  return null;
}

/**
 * The folders of PATH a program may be taken from: whole paths only (Windows reads any other from the current folder),
 * and neither the current folder nor anything in a project, where anyone's download can have put a file of that name.
 */
function foldersOf({ env, platform, current, projects }: Search): string[] {
  const { join, relative, delimiter } = waysOf(platform);
  const whole = (folder: string): boolean => (platform === 'win32' ? /^(?:[A-Za-z]:[\\/]|\\\\[^\\/])/.test(folder) : folder.startsWith('/'));
  return (valueOf(env, 'PATH') ?? '')
    .split(delimiter)
    .map((folder) => folder.trim().replace(/^"(.*)"$/, '$1'))
    .filter((folder) => whole(folder) && relative(current, folder) !== '' && !projects.some((project) => isInside(project, folder, platform)))
    .map((folder) => join(folder));
}

/** The program inside Codex's package, where npm puts it: within the package, or beside it. */
function codexInside(script: string, arch: string): string[] {
  const { join, dirname } = win32;
  const [own, triple] = arch === 'arm64' ? ['codex-win32-arm64', 'aarch64-pc-windows-msvc'] : ['codex-win32-x64', 'x86_64-pc-windows-msvc'];
  const pack = dirname(dirname(script));
  return [join(pack, 'node_modules', '@openai', own), join(dirname(pack), own)].map((folder) => join(folder, 'vendor', triple, 'bin', 'codex.exe'));
}

/**
 * What a `.cmd` that npm wrote starts, so that no shell is needed: a program, or a script with the Node it runs on.
 * Null when it is not of that form, or what it names is not there.
 */
async function behind(cmd: string, vendor: Vendor, search: Search): Promise<Program | null> {
  const { join, dirname } = win32;
  const text = await readFile(cmd, 'utf8').catch(() => '');
  const named = [...text.matchAll(/"%(?:~dp0|dp0%)\\?([^"%]+\.(?:exe|[cm]?js))"/gi)].map((match) => match[1]!).findLast((name) => !/(?:^|[\\/])node\.exe$/i.test(name));
  if (named === undefined) return null;
  const file = join(dirname(cmd), named);
  if (!(await mayStart(file, search))) return null;
  if (/\.exe$/i.test(file)) return { file, before: [] };
  const real = vendor === 'gpt' ? await firstFile(codexInside(file, search.arch), search) : null;
  if (real !== null) return { file: real, before: [] };
  const node = await firstFile([dirname(cmd), ...foldersOf(search)].map((folder) => join(folder, 'node.exe')), search);
  return node === null ? null : { file: node, before: [file] };
}

async function find(vendor: Vendor, search: Search): Promise<Program | null> {
  const { env, home, platform, bin, self } = search;
  const { join } = waysOf(platform);
  const name = NAMES[vendor];
  if (bin !== null) {
    if (await isFile(join(bin, `${name}.exe`))) return { file: join(bin, `${name}.exe`), before: [] };
    const script = join(bin, `${name}.mjs`);
    return (await isFile(script)) ? { file: self, before: [script] } : null;
  }
  if (platform !== 'win32') {
    const file = await firstFile([join(home, '.local', 'bin'), join(home, '.grok', 'bin'), ...foldersOf(search)].map((folder) => join(folder, name)), search);
    return file === null ? null : { file, before: [] };
  }
  const local = valueOf(env, 'LOCALAPPDATA') || join(home, 'AppData', 'Local');
  const roaming = valueOf(env, 'APPDATA') || join(home, 'AppData', 'Roaming');
  // By their names, and not by PATH alone: what was put there while the app runs is not on the PATH it was started with.
  const own = [win32.dirname(installedAt(vendor, env, home)), join(roaming, 'npm'), join(local, 'Microsoft', 'WinGet', 'Links')];
  for (const folder of [...own, ...foldersOf(search)]) {
    if (await mayStart(join(folder, `${name}.exe`), search)) return { file: join(folder, `${name}.exe`), before: [] };
    const cmd = join(folder, `${name}.cmd`);
    const program = (await mayStart(cmd, search)) ? await behind(cmd, vendor, search) : null;
    if (program !== null) return program;
  }
  return null;
}

/**
 * Where the four vendors' programs are on this computer: first where each one's own installer puts it, then npm's
 * and winget's folders, then the folders of PATH. In an isolated run they are looked for in `bin` and nowhere else.
 */
export async function findPrograms(search: Search): Promise<Programs> {
  const found = await Promise.all(VENDORS.map(async (vendor) => [vendor, await find(vendor, search)] as const));
  return Object.fromEntries(found) as Record<Vendor, Program | null>;
}

/**
 * Of the programs found before, those that may still be started: a folder that one of them is in, or a script it runs,
 * may have become a project since. (Those of an isolated run are the run's own, wherever that is.)
 */
export async function outsideOf(found: Programs, search: Search): Promise<Programs> {
  if (search.bin !== null) return found;
  const kept = await Promise.all(VENDORS.map(async (vendor) => {
    const program = found[vendor];
    const apart = program === null || (await Promise.all([program.file, ...program.before].map((path) => isApart(path, search)))).every(Boolean);
    return [vendor, apart ? program : null] as const;
  }));
  return Object.fromEntries(kept) as Record<Vendor, Program | null>;
}

/** What put a program on this computer, which is also what puts a newer one in its place: npm, by its own path and with the package and the folder it has put it in, winget, or else the program itself. */
export type BroughtBy = { readonly by: 'npm'; readonly npm: string; readonly prefix: string; readonly pack: string } | { readonly by: 'winget' } | { readonly by: 'itself' };
/** The packages of npm's that a program can be out of. */
const PACKAGES: Readonly<Partial<Record<Vendor, string>>> = { claude: '@anthropic-ai/claude-code', gpt: '@openai/codex' };
/** What the shell that npm's own `.cmd` runs in would read as its own. */
const FOR_SHELL = /[&|<>^%]/;
/**
 * Codex as npm put it here is started as the program inside its package, and does not know then that it is npm's. (The
 * same form of folders is also made by others: only where npm's own `.cmd` for it is beside them is it npm's.)
 */
export async function broughtBy(vendor: Vendor, program: Program, search: Search): Promise<BroughtBy> {
  const own = PACKAGES[vendor];
  if (search.platform !== 'win32' || search.bin !== null || own === undefined) return { by: 'itself' };
  const { join } = win32;
  const place = [program.file, ...program.before].at(-1)!;
  if (/[\\/]Microsoft[\\/]WinGet[\\/]/i.test(place)) return { by: 'winget' };
  const at = place.toLowerCase().replaceAll('/', '\\').indexOf(`\\node_modules\\${own.replace('/', '\\')}\\`);
  if (at === -1) return { by: 'itself' };
  const prefix = place.slice(0, at);
  if (!(await mayStart(join(prefix, `${NAMES[vendor]}.cmd`), search))) return { by: 'itself' };
  const npm = await firstFile([prefix, ...foldersOf(search)].map((folder) => join(folder, 'npm.cmd')), search);
  return npm === null || FOR_SHELL.test(npm) || FOR_SHELL.test(prefix) ? { by: 'itself' } : { by: 'npm', npm, prefix, pack: own };
}

/** What this app puts there for itself, or is started with. */
const OF_THIS_APP = /^(?:CHIBI_\w*|ELECTRON_RUN_AS_NODE)$/i;
/** What a session of Claude Code puts in the environment of what it starts. Its own settings (`CLAUDE_CODE_GIT_BASH_PATH` and the like) are the person's and stay. */
const OF_A_SESSION = /^(?:CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_CODE_(?:ENTRYPOINT|EXECPATH|SSE_PORT|CHILD_\w+|SESSION_\w+|BRIDGE_SESSION_ID|MESSAGING_\w+|STARTER_\w+))$/i;

/** The keys and settings each vendor's program can be signed in or sent elsewhere by: no other vendor's program is given them. */
const OWN_KEYS: Readonly<Record<Vendor, RegExp>> = {
  claude: /^(?:ANTHROPIC_\w*|CLAUDE_CODE_OAUTH_TOKEN)$/i,
  gpt: /^(?:OPENAI_\w*|CODEX_API_KEY|CODEX_ACCESS_TOKEN)$/i,
  gemini: /^(?:GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_APPLICATION_CREDENTIALS|GOOGLE_GENAI_\w*|ANTIGRAVITY_\w*)$/i,
  grok: /^(?:XAI_API_KEY|GROK_\w*)$/i,
};

/**
 * The environment `vendor`'s program is started with: the app's own, without the other three's keys, and without what
 * this app, or a Claude Code session it was started from, left in it. `vendor` null: a terminal, which is the person's
 * and has all their keys. In an isolated run the programs are scripts, which this app's own program runs as Node.
 */
export function programEnv(env: Env, bin: Places['bin'], vendor: Vendor | null): Record<string, string> {
  const others = vendor === null ? [] : VENDORS.filter((other) => other !== vendor).map((other) => OWN_KEYS[other]);
  const kept = Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined && ![OF_A_SESSION, OF_THIS_APP, ...others].some((left) => left.test(entry[0])));
  return { ...Object.fromEntries(kept), ...(bin === null ? {} : { ELECTRON_RUN_AS_NODE: '1' }) };
}
