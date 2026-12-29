import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isNewer, Newest, NO_UPDATE, setupName, type About, type Looked, type UpdateNow, type UpdateTrouble } from '../contracts/update.ts';

/**
 * Looks on the app's own download page for a newer one, fetches it when the person says so, and makes sure that what
 * came is what the page tells of. Nothing is fetched and nothing is put in place by itself. It asks for two files and
 * sends nothing along. That page is all that vouches for them: the programs are not signed.
 */

/** Where the newest one is told of, where the program that installs a version is, and the page a person can see. */
export type UpdateSource = { readonly newest: string; program(version: string): string; readonly page: string };

/** The releases of a project on GitHub, or whatever answers as those do. */
export const sourceAt = (home: string): UpdateSource => ({
  newest: `${home}/latest/download/latest.json`,
  program: (version) => `${home}/download/chibi-swarm-v${version}/${setupName(version)}`,
  page: `${home}/latest`,
});
export const GITHUB = sourceAt('https://github.com/scottskying917-spec/chibi_swarm/releases');

export type UpdateWays = {
  /** Null: there is nowhere to look. */
  readonly source: UpdateSource | null;
  /** Whether this one was put here by the program that installs it: only then can that program put another in its place. */
  readonly installed: boolean;
  fetch(url: string, how: { readonly signal: AbortSignal }): Promise<Response>;
  /** How many bytes there is room for where it is put and where it is unpacked, going by the one with less. */
  room(): Promise<number>;
};
export type UpdatesDeps = UpdateWays & {
  /** The folder what is fetched is put in. */
  readonly folder: string;
  readonly version: string;
  later(run: () => void, ms: number): () => void;
  tell(update: UpdateNow): void;
};
export type Updates = {
  now(): UpdateNow;
  /** Looks now and then by itself, or not any more. */
  byItself(on: boolean): void;
  look(): Promise<Looked>;
  /** Fetches the one there is. False: there is none to fetch just now. It is told of how that goes. */
  take(): boolean;
  /**
   * The program that puts it in place, looked at once more, or null when it cannot be started. To be asked for before
   * the app ends, so that the person can be told, and again just before it is started. From then on the app expects to
   * be the newer one with its next start, and says so when it is not.
   */
  program(): Promise<string | null>;
  stop(): void;
};

/** The first look by itself is a little after the start, which has enough to do. */
export const FIRST_LOOK = 15_000;
export const LOOK_EVERY = 6 * 60 * 60_000;
/** After a look that got nowhere, as before the network is there, it looks again sooner, and waits twice as long each time. */
export const LOOK_AGAIN = 5 * 60_000;
/** So long nothing at all may come before it is given up. */
export const SILENT_MOST = 60_000;
/**
 * The program that puts the newer one in place takes the older one away first: were there no room for the newer one
 * then, there would be neither. It needs 0.9 GB for a while, besides what was fetched.
 */
export const ROOM_NEEDED = 1.5 * 1024 ** 3;
/** Which version the app was closed for. */
const GOING = 'going.txt';
/** The little file is not longer than this, in characters. */
const TOLD_MOST = 20_000;

const aboutOf = ({ version, news, elsewhere }: Newest): About => ({ version, news, ...(elsewhere !== undefined && { elsewhere }) });

class Trouble extends Error {
  readonly why: UpdateTrouble;
  constructor(why: UpdateTrouble) {
    super(why);
    this.why = why;
  }
}
const at = async <T>(why: UpdateTrouble, work: Promise<T>): Promise<T> => work.catch((error: unknown) => Promise.reject(error instanceof Trouble ? error : new Trouble(why)));

export function createUpdates({ source, folder, version: mine, installed, fetch, room, later, tell }: UpdatesDeps): Updates {
  let update: UpdateNow = NO_UPDATE;
  let newest: Newest | null = null;
  let looking: Promise<Looked> | null = null;
  let cancel: (() => void) | null = null;
  let begun = false;
  /** The app was closed for a newer one, and is still the one it was. */
  let isStillThis = false;
  /** What was written down of the one that was to come is still there: it is taken away with the first look that gets anywhere. */
  let isWritten = false;
  let stopped = false;
  const ending = new AbortController();

  const become = (next: UpdateNow): void => {
    if (stopped) return;
    update = next;
    tell(update);
  };

  /** Asks for a file, and gives up when for a while nothing comes. `heard`: something did. */
  async function reach(url: string): Promise<{ reply: Response; heard: () => void; done: () => void }> {
    const giveUp = new AbortController();
    let silent = later(() => giveUp.abort(), SILENT_MOST);
    /** It is over, whether all of it came or not: nothing more is waited for, or kept open. */
    const done = (): void => {
      silent();
      giveUp.abort();
    };
    const heard = (): void => {
      silent();
      silent = later(() => giveUp.abort(), SILENT_MOST);
    };
    try {
      const reply = await fetch(url, { signal: AbortSignal.any([giveUp.signal, ending.signal]) });
      if (!reply.ok || reply.body === null) throw new Trouble('net');
      heard();
      return { reply, heard, done };
    } catch {
      done();
      throw new Trouble('net');
    }
  }

  async function lookNow(from: UpdateSource): Promise<Looked> {
    const { reply, heard, done } = await reach(from.newest);
    const words = new TextDecoder();
    let text = '';
    try {
      for (const pieces = reply.body!.getReader(); ; ) {
        const { done: over, value } = await pieces.read();
        if (over) break;
        heard();
        text += words.decode(value, { stream: true });
        // Whatever this is, it is not the little file: no more of it is taken in.
        if (text.length > TOLD_MOST) return 'unknown';
      }
    } finally {
      done();
    }
    const told = Newest.safeParse(JSON.parse(text));
    if (!told.success) return 'unknown';
    const isAny = isNewer(told.data.version, mine);
    if (isWritten) {
      isWritten = false;
      await rm(join(folder, GOING), { force: true }).catch(() => undefined);
    }
    // One that is being fetched, or is here, is not dropped for a still newer one: that is found after the next start.
    // But one that the page has taken back is, unless it is on its way, or has put another in the place of by the same
    // number: it may have been a bad one.
    const isOther = newest?.version === told.data.version && newest.sha512 !== told.data.sha512;
    if (update.is === 'taking' || (update.is === 'ready' && !isOther && !isNewer(newest!.version, told.data.version))) return isAny ? 'newer' : 'newest';
    if (!isAny) {
      if (update.is !== 'none') become(NO_UPDATE);
      return 'newest';
    }
    const isKnown = newest?.version === told.data.version && newest.sha512 === told.data.sha512;
    newest = told.data;
    const about = aboutOf(newest);
    if (update.is === 'none' && isStillThis && installed) become({ is: 'failed', ...about, why: 'start' });
    else if (!isKnown || update.is === 'none') become({ is: 'there', ...about, byItself: installed });
    return 'newer';
  }

  /** Whether the file is the one that was told of. */
  async function isIt(path: string, { size, sha512 }: Newest): Promise<boolean> {
    try {
      const there = await stat(path);
      if (!there.isFile() || there.size !== size) return false;
      const hash = createHash('sha512');
      for await (const piece of createReadStream(path)) hash.update(piece as Uint8Array);
      return hash.digest('hex') === sha512;
    } catch {
      return false;
    }
  }

  /** Where that cannot be told, it is not held against it. */
  const isRoom = async (): Promise<boolean> => (await room().catch(() => Infinity)) >= ROOM_NEEDED;

  async function fetched(from: UpdateSource, one: Newest): Promise<void> {
    const about = aboutOf(one);
    const path = join(folder, setupName(one.version));
    if (await isIt(path, one)) return;
    // First the folder: how much room there is can only be told of one that is there.
    await at('disk', mkdir(folder, { recursive: true }));
    if (!(await isRoom())) throw new Trouble('disk');
    const { reply, heard, done } = await reach(from.program(one.version));
    const part = `${path}.part`;
    try {
      const file = await at('disk', open(part, 'w'));
      try {
        const hash = createHash('sha512');
        let [size, percent] = [0, 0];
        const pieces = reply.body!.getReader();
        for (;;) {
          const { done: over, value } = await at('net', pieces.read());
          if (over) break;
          heard();
          size += value.byteLength;
          if (size > one.size) throw new Trouble('file');
          hash.update(value);
          await at('disk', file.writeFile(value));
          const now = Math.floor((size / one.size) * 100);
          if (now > percent) become({ is: 'taking', ...about, percent: (percent = now) });
        }
        // Cut off half way, or something else altogether, as the page of a network that wants a sign-in.
        if (size < one.size) throw new Trouble('net');
        if (hash.digest('hex') !== one.sha512) throw new Trouble('file');
        await at('disk', file.sync());
      } finally {
        await file.close();
      }
      await at('disk', rename(part, path));
    } finally {
      done();
      await rm(part, { force: true }).catch(() => undefined);
    }
  }

  /** Takes away what was fetched before and is of no more use: each is 150 MB. */
  async function tidy(isOfUse: (version: string) => boolean): Promise<void> {
    const names = await readdir(folder).catch(() => []);
    const isOver = (name: string): boolean => {
      const [, version, part] = /^Chibi-Swarm-Setup-([\d.]+)\.exe(\.part)?$/.exec(name) ?? [];
      return version !== undefined && (part !== undefined || !isOfUse(version));
    };
    await Promise.all(names.filter(isOver).map((name) => rm(join(folder, name), { force: true }).catch(() => undefined)));
  }

  /** With the first start after the app was closed for a newer one: it is that one by now, or that has not worked. */
  async function arrived(): Promise<void> {
    const path = join(folder, GOING);
    const version = await readFile(path, 'utf8').catch(() => null);
    if (version === null) return;
    isStillThis = isNewer(version, mine);
    // Where the page cannot be reached just now, what was to come cannot be told of: it is with a later look then.
    isWritten = isStillThis;
    if (isStillThis) await look();
    else await rm(path, { force: true }).catch(() => undefined);
  }

  const look = (): Promise<Looked> => {
    if (source === null || stopped) return Promise.resolve('unknown');
    looking ??= lookNow(source)
      .catch((): Looked => 'unknown')
      .finally(() => (looking = null));
    return looking;
  };
  const again = (ms: number, soon = LOOK_AGAIN): void => {
    const own = later(() => {
      void look().then((came) => {
        // It was told not to look any more, or to begin anew, while it looked.
        if (cancel !== own) return;
        if (came === 'unknown') again(soon, Math.min(2 * soon, LOOK_EVERY));
        else again(LOOK_EVERY);
      });
    }, ms);
    cancel = own;
  };

  return {
    now: () => update,
    byItself(on) {
      if (!begun) {
        begun = true;
        // The program that has just put this one here may still be about to end.
        later(() => void (update.is === 'taking' || tidy((version) => isNewer(version, mine))), FIRST_LOOK);
        void arrived();
      }
      if (!on || source === null || stopped) {
        cancel?.();
        cancel = null;
      } else if (cancel === null) again(FIRST_LOOK);
    },
    look,
    take() {
      const one = newest;
      if (source === null || one === null || stopped || !installed || (update.is !== 'there' && update.is !== 'failed')) return false;
      const about = aboutOf(one);
      become({ is: 'taking', ...about, percent: 0 });
      void tidy((version) => version === one.version)
        .then(() => fetched(source, one))
        .then(
          () => become({ is: 'ready', ...about }),
          (error: unknown) => become({ is: 'failed', ...about, why: error instanceof Trouble ? error.why : 'disk' }),
        );
      return true;
    },
    async program() {
      if (update.is !== 'ready' || newest === null) return null;
      const { version } = newest;
      const path = join(folder, setupName(version));
      const why = !(await isIt(path, newest)) ? 'file' : !(await isRoom()) ? 'disk' : null;
      if (why === null) {
        isWritten = false;
        await writeFile(join(folder, GOING), version).catch(() => undefined);
        return path;
      }
      if (why === 'file') await rm(path, { force: true }).catch(() => undefined);
      become({ is: 'failed', ...aboutOf(newest), why });
      return null;
    },
    stop() {
      stopped = true;
      cancel?.();
      cancel = null;
      ending.abort();
    },
  };
}
