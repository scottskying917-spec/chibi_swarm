import { access, constants, copyFile, lstat, mkdir, readFile, readlink, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { HookFile, HookState } from '../contracts/app-api.ts';
import { forget } from '../hook/keep.ts';
import { holdsHooks, hookState, SAID_SHIM, saidSettings, saidShimText, SHIM, shimText, withHooks, withoutHooks } from '../domain/hook-setup.ts';
import { inTurn, isBusy, patiently, writeSafely } from '../storage/safe-file.ts';
import { valueOf, type Places } from './places.ts';
import { settingsOf } from './terminal-said.ts';

/**
 * Puts the app's entries into the four vendors' own settings, and takes them out again, each only when the person asks
 * for it. The files are the person's: what was there is copied beside it first, the new text takes the file's place in
 * one step, and a file somebody else is just writing is read again rather than written over.
 */
export type HookSetup = {
  /** How each of them stands. */
  look(versions: Readonly<Partial<Record<Vendor, string | null>>>): Promise<Readonly<Record<Vendor, HookFile>>>;
  /** Whether that was done. */
  set(vendor: Vendor, on: boolean, version: string | null): Promise<boolean>;
  /** Has the little files lead to where the app is now. Nothing when none of them was ever made. */
  lead(): Promise<void>;
  /** Has what is said in a terminal of the app's own written down, for the one start of Claude Code that is given the settings in this file; null where that cannot be. */
  said(terminal: string): Promise<string | null>;
  /** Takes away what was heard longer ago than is kept: with the entries taken out, no hook is run that would. */
  forget(): void;
};

export type HookSetupDeps = {
  readonly places: Pick<Places, 'home' | 'hook' | 'said' | 'bin'>;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** The program the app runs as, and the hook's script. */
  readonly self: string;
  readonly script: string;
};

const codeOf = (error: unknown): string | undefined => (error as NodeJS.ErrnoException).code;
/** What the copy of a file as it was is called. Not `.json`: a program that reads every such file in a folder is to leave it alone. */
export const BEFORE = '.before-chibi-swarm';
const FRESH = '.chibi-swarm-new';
const TRIES = 6;

export function createHookSetup({ places, env, self, script }: HookSetupDeps): HookSetup {
  /** A folder the person has a vendor's settings in instead of the usual one; in an isolated run nobody has. */
  const elsewhere = (name: string): string | null => (places.bin === null && valueOf(env, name)) || null;
  const fileOf: Readonly<Record<Vendor, string>> = {
    claude: join(elsewhere('CLAUDE_CONFIG_DIR') ?? join(places.home, '.claude'), 'settings.json'),
    gpt: join(elsewhere('CODEX_HOME') ?? join(places.home, '.codex'), 'hooks.json'),
    gemini: join(places.home, '.gemini', 'config', 'hooks.json'),
    grok: join(places.home, '.grok', 'hooks', 'chibi-swarm.json'),
  };
  const shimOf = (vendor: Vendor): string => join(places.hook, SHIM(vendor));
  const app = join(places.hook, 'app');
  const program = basename(self);

  /** The file as the person has it, which can be a link to where it really is. */
  const really = (file: string): Promise<string> =>
    realpath(file).catch(async (error: unknown) => {
      // A link to nothing is no place to write.
      if (codeOf(error) === 'ENOENT' && (await lstat(file).catch(() => null)) === null) return file;
      throw error;
    });
  const textOf = (file: string): Promise<string | null> =>
    patiently(() => readFile(file, 'utf8')).catch((error: unknown) => {
      if (codeOf(error) === 'ENOENT') return null;
      throw error;
    });

  const lookAt = async (vendor: Vendor, version: string | null): Promise<HookState> => {
    try {
      const file = await really(fileOf[vendor]);
      const text = await textOf(file);
      const state = hookState(vendor, { text, shim: shimOf(vendor), version });
      // The entry leads nowhere without the little file, nor that one without the app's program where it looks for it.
      const leads = await Promise.all([shimOf(vendor), join(app, program)].map((each) => stat(each).then(() => true, () => false)));
      if (state === 'on' && leads.includes(false)) return 'old';
      const isLocked = text !== null && (await access(file, constants.W_OK).then(() => false, () => true));
      return isLocked && (state === 'off' || state === 'old') ? 'locked' : state;
    } catch {
      return 'locked';
    }
  };

  const lead = async (): Promise<void> => {
    const root = dirname(self);
    const held = await readlink(app).catch(() => null);
    // A junction gives its place back with a slash at its end, or without.
    if (held?.replace(/[\\/]+$/, '').toLowerCase() === root.toLowerCase()) return;
    if (held !== null) await rm(app, { force: true });
    await symlink(root, app, 'junction');
  };
  /** Puts one of the little files there, with the folder what it hears goes to. */
  const makeFile = async (file: string, to: string, text: (app: Parameters<typeof saidShimText>[0]) => string): Promise<void> => {
    await mkdir(join(places.hook, to), { recursive: true });
    await inTurn('hook-app', lead);
    // Beside the app's program, in the packed app; in a run from the sources it is wherever those are.
    const from = relative(dirname(self), script);
    const inApp = !from.startsWith('..') && from !== script;
    await writeSafely(file, text({ program, script: inApp ? from : script, inApp }), () => false);
  };
  const makeShim = (vendor: Vendor): Promise<void> => makeFile(shimOf(vendor), 'lines', (app) => shimText(vendor, app));

  const write = async (vendor: Vendor, on: boolean, version: string | null): Promise<boolean> => {
    const file = await really(fileOf[vendor]);
    for (let left = TRIES; left > 0; left--) {
      const text = await textOf(file);
      const facts = { text, shim: shimOf(vendor), version };
      const state = hookState(vendor, facts);
      if (state === 'unreadable' || (on && (state === 'unsupported' || state === 'left'))) return false;
      const next = on ? withHooks(vendor, facts) : text === null ? null : withoutHooks(vendor, text);
      if (on && next === null) return false;
      if (text !== null && next !== text) await access(file, constants.W_OK);
      if (on) await makeShim(vendor);
      if (next === text) return true;
      // As it was before the app had anything in it: a later change of the app's own must not take its place.
      if (text !== null && state === 'off' && !holdsHooks(vendor, text)) await patiently(() => copyFile(file, `${file}${BEFORE}`));
      if (next !== null) {
        await mkdir(dirname(file), { recursive: true });
        await patiently(() => writeFile(`${file}${FRESH}`, next, { encoding: 'utf8', flush: true }));
      }
      if ((await textOf(file)) !== text) continue;
      // Held by another program, which may be writing it: what that wrote is read before this is tried again.
      const done = await (next === null ? rm(file, { force: true }) : rename(`${file}${FRESH}`, file)).then(
        () => true,
        (error: unknown) => {
          if (!isBusy(error)) throw error;
          return false;
        },
      );
      if (done) return true;
      await wait(20 * (TRIES - left + 1));
    }
    return false;
  };

  return {
    async look(versions) {
      const states = await Promise.all(VENDORS.map(async (vendor) => [vendor, { state: await lookAt(vendor, versions[vendor] ?? null), file: shown(fileOf[vendor], places.home) }] as const));
      return Object.fromEntries(states) as Record<Vendor, HookFile>;
    },
    set: (vendor, on, version) =>
      inTurn(`hook-setup:${vendor}`, () =>
        write(vendor, on, version)
          .catch(() => false)
          .finally(async () => rm(`${await really(fileOf[vendor]).catch(() => fileOf[vendor])}${FRESH}`, { force: true }).catch(() => undefined)),
      ),
    async lead() {
      const made = (await Promise.all(VENDORS.map(async (vendor) => ((await lstat(shimOf(vendor)).catch(() => null)) === null ? [] : [vendor])))).flat();
      for (const vendor of made) await makeShim(vendor);
    },
    async said(terminal) {
      const shim = join(places.hook, SAID_SHIM);
      const settings = saidSettings(shim, terminal);
      if (settings === null) return null;
      const file = settingsOf(places.said, terminal);
      try {
        await makeFile(shim, 'said', saidShimText);
        await writeFile(file, settings);
        return file;
      } catch {
        return null;
      }
    },
    forget() {
      try {
        forget(join(places.hook, 'lines'), new Date());
      } catch {
        // There is none, or it is held just then: the next time.
      }
    },
  };
}

/** A file as the person is told of it: from their own folder on, or else only its name and the folder it is in. */
function shown(file: string, home: string): string {
  const from = relative(home, file);
  const parts = file.split(/[\\/]/);
  return from.startsWith('..') || from === file ? `…\\${parts.slice(-2).join('\\')}` : `~\\${from.replaceAll('/', '\\')}`;
}
