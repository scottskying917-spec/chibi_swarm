import { appendFileSync, closeSync, openSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The files the hook's lines are kept in, one for each day (by the world's clock, so that the names are in order), and
 * for no longer than a week. `HOOK_FILE` is also how the app knows them.
 */
export const HOOK_FILE = /^events-(\d{4}-\d{2}-\d{2})\.jsonl$/;
export const fileOf = (now: Date): string => `events-${now.toISOString().slice(0, 10)}.jsonl`;
const KEPT_DAYS = 7;

/** Another program looks at the file just then (a virus scanner): worth another try. */
const BUSY: ReadonlySet<string> = new Set(['EBUSY', 'EPERM', 'EACCES']);
const still = new Int32Array(new SharedArrayBuffer(4));

/** Adds one line, in one write, so that the lines of programs running at the same time do not get into each other. */
export function keepLine(folder: string, line: string, now: Date, tries = 4): void {
  const file = join(folder, fileOf(now));
  let isNew = false;
  try {
    // Of all that write at the turn of a day, one makes the file: that one also takes the old ones away.
    closeSync(openSync(file, 'ax'));
    isNew = true;
  } catch {
    // There already, or not to be made: the write itself will say.
  }
  for (let left = tries; ; left--) {
    try {
      appendFileSync(file, `${line}\n`);
      break;
    } catch (error) {
      if (left <= 1 || !BUSY.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
      Atomics.wait(still, 0, 0, 15 * (tries - left + 1));
    }
  }
  if (isNew) forget(folder, now);
}

/** Takes the old files away. */
export function forget(folder: string, now: Date): void {
  const first = fileOf(new Date(now.getTime() - KEPT_DAYS * 86_400_000));
  for (const name of readdirSync(folder)) if (HOOK_FILE.test(name) && name < first) rmSync(join(folder, name), { force: true });
}
