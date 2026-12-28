import { open, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parseHookLine, type HookLine } from '../contracts/hook-line.ts';
import { HOOK_FILE } from '../hook/keep.ts';

/**
 * Follows what the app's hook writes, a line for each thing the vendors' programs did and a file for each day, and only
 * ever reads. The turn of a day is no moment: a program that began to write before it can still add to the older file
 * after the newer one is there, so the newest two are followed.
 */
export type HookReader = {
  start(): void;
  stop(): void;
  /** Looks once now. Resolves when what was found has been given. */
  look(): Promise<void>;
};

/** `replay`: written before the app was opened. `missed`: how many lines could not be read. */
export type Given = (lines: HookLine[], how: { replay: boolean; missed: number }) => void;

const LOOK_MS = 1000;
/** How far back it reads when the app opens. */
export const BACK_BYTES = 2 * 1024 * 1024;
export const BACK_LINES = 2000;
/** How much of what was added is taken at one look. What is left is for the next, which comes at once. */
export const LOOK_BYTES = 1024 * 1024;
/** No line of the hook's is anywhere near this long: one that is, is no line of its. */
const LINE_MOST = 1024 * 1024;
const PIECE = 256 * 1024;
const LINE_END = 0x0a;

/** How far one file has been read. */
type Place = {
  /** Which file it is, whatever its name. */
  readonly ino: bigint;
  offset: number;
  /** The start of a line whose end has not been written yet. */
  half: Buffer;
  /** Inside a line that is not taken: one too long, or the one the first look began in the middle of. */
  skipping: boolean;
};

export function createHookReader({ folder, given, later }: { folder: string; given: Given; later(run: () => void, ms: number): () => void }): HookReader {
  const places = new Map<string, Place>();
  let looked = false;
  let running: Promise<void> | null = null;
  let cancel: (() => void) | null = null;
  let stopped = false;
  /** The last look left something that is there to be read. */
  let more = false;
  let found: string[] = [];
  let missed = 0;

  /** Takes one piece of a file up: its whole lines, with the half line before it; the half line at its end is kept. */
  const takeUp = (at: Place, piece: Buffer): void => {
    at.offset += piece.length;
    let data = piece;
    if (at.skipping) {
      const end = data.indexOf(LINE_END);
      if (end < 0) return;
      at.skipping = false;
      data = data.subarray(end + 1);
    }
    data = Buffer.concat([at.half, data]);
    const end = data.lastIndexOf(LINE_END);
    at.half = Buffer.from(data.subarray(end + 1));
    if (at.half.length > LINE_MOST) {
      missed += 1;
      at.half = Buffer.alloc(0);
      at.skipping = true;
    }
    if (end >= 0) found.push(...data.subarray(0, end).toString('utf8').split('\n').filter((line) => line.trim() !== ''));
  };

  /** Reads what one file has more than was read of it, `most` bytes at the most, and says how many that were. At the first look it is the file's end. */
  const readOn = async (name: string, most: number, first: boolean): Promise<number> => {
    const path = join(folder, name);
    const known = places.get(name);
    // Looked at by its name first: a file that has nothing new need not be opened every second.
    const now = await stat(path, { bigint: true });
    if (known !== undefined && known.ino === now.ino && Number(now.size) === known.offset) return 0;
    const file = await open(path, 'r');
    try {
      const { ino, size: bytes } = await file.stat({ bigint: true });
      const size = Number(bytes);
      const same = known !== undefined && known.ino === ino && size >= known.offset;
      // From one byte before, so that a line that begins just there is not taken for one cut in two.
      const from = first ? Math.max(0, size - most - 1) : 0;
      const at: Place = same ? known : { ino, offset: from, half: Buffer.alloc(0), skipping: from > 0 };
      places.set(name, at);
      const began = at.offset;
      const end = first ? size : Math.min(size, at.offset + most);
      while (at.offset < end) {
        const piece = Buffer.alloc(Math.min(PIECE, end - at.offset));
        const { bytesRead } = await file.read(piece, 0, piece.length, at.offset);
        if (bytesRead === 0) break;
        takeUp(at, piece.subarray(0, bytesRead));
      }
      more ||= at.offset === end && end < size;
      return at.offset - began;
    } finally {
      await file.close();
    }
  };

  const readAll = async (): Promise<void> => {
    const names = (await readdir(folder).catch((error: NodeJS.ErrnoException) => {
      // Nothing was ever written.
      if (error.code === 'ENOENT') return [];
      throw error;
    }))
      .filter((name) => HOOK_FILE.test(name))
      .sort()
      .slice(-2);
    for (const name of [...places.keys()]) if (!names.includes(name)) places.delete(name);
    if (looked) {
      // What is left of the older day comes before anything of the newer one.
      for (const name of names) if (!more) await readOn(name, LOOK_BYTES, false);
      return;
    }
    // The newest day first, for what of the older one there is still room for; and then in the order they were written.
    let left = BACK_BYTES;
    let newest: string[] = [];
    for (const name of names.reverse()) {
      if (left <= 0) {
        // Not a word of it now, and none later.
        const { ino, size } = await stat(join(folder, name), { bigint: true });
        places.set(name, { ino, offset: Number(size), half: Buffer.alloc(0), skipping: false });
        continue;
      }
      left -= await readOn(name, left, true);
      newest = [...found, ...newest].slice(-BACK_LINES);
      found = [];
    }
    found = newest;
  };

  const lookOnce = async (): Promise<void> => {
    more = false;
    try {
      await readAll();
    } catch {
      // Held by another program for a moment: the next look goes on where this one stopped. The first begins again.
      if (!looked) {
        places.clear();
        [found, missed] = [[], 0];
        return;
      }
    }
    const first = !looked;
    looked = true;
    const lines = found.flatMap((line) => {
      try {
        return [parseHookLine(line)];
      } catch {
        missed += 1;
        return [];
      }
    });
    const not = missed;
    [found, missed] = [[], 0];
    if (!stopped && (first || lines.length > 0 || not > 0)) given(lines, { replay: first, missed: not });
  };
  const look = (): Promise<void> => (running ??= lookOnce().finally(() => (running = null)));
  const turn = (): void => {
    void look().finally(() => {
      cancel?.();
      if (!stopped) cancel = later(turn, more ? 0 : LOOK_MS);
    });
  };

  return {
    start() {
      stopped = false;
      turn();
    },
    stop() {
      stopped = true;
      cancel?.();
    },
    look,
  };
}
