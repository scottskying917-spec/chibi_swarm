import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Unusable } from './adapter.ts';
import type { AdapterStart } from './adapter.ts';
import { objectIn } from './json.ts';
import type { Json } from './json.ts';

/** A longer line than this is dropped: holding it would fill the memory. What is that long is what a tool gave back, which the app has no use for. */
const LONGEST_LINE = 8 * 1024 * 1024;
/** How much of the beginning of a line that is dropped is looked at. */
const BEGINNING = 500;
const ERRORS_KEPT = 4096;
/** How long a program whose input was closed has to end by itself. */
const GENTLE_MS = 2000;
/** How long what a program wrote last may take to arrive once it has ended. */
const LAST_WORDS_MS = 500;
const WINDOWS = process.platform === 'win32';

/** A vendor's program that is running: one JSON object a line, in and out. */
export type Running = {
  send(message: Json): void;
  /** The last it wrote to its error output, for telling troubles apart. Never shown, never kept. */
  errors(): string;
  /** Closes its input, gives it a moment to end, then ends it with all it started. Resolves when it has ended. */
  close(): Promise<void>;
  /** The same without the moment. */
  kill(): Promise<void>;
};

type Start = Pick<AdapterStart, 'program' | 'folder' | 'env' | 'signal'> & {
  readonly args: readonly string[];
  /** Called with each JSON object it writes. */
  readonly take: (message: Json) => void;
  /** Called once when it has ended, by itself or not, after the last of what it wrote. */
  readonly ended: () => void;
};

/**
 * Whether a message that was dropped is one that cannot be done without, by how it began: a request waits for an answer
 * for ever, and a turn whose end is not heard never ends. What only tells of something is no loss.
 */
export function isMissed(begins: string): boolean {
  if (/^\{"type":"(?:control_request|result)"/.test(begins)) return true;
  // In JSON-RPC what has a number is a request, or the answer to one; it stands before what the message carries.
  const [head = ''] = begins.split(/"(?:params|result|error)":/);
  return /^\{"(?:jsonrpc|id|method)":/.test(begins) && /"id":|"method":"turn\/completed"/.test(head);
}

/** Cuts what comes in into lines. A line that grows too long is let go of as it comes, and the next one is read as ever; `lost` hears at once how it began. */
export function lineReader(line: (text: string) => void, longest: number = LONGEST_LINE, lost: (begins: string) => void = () => undefined): (chunk: Buffer) => void {
  let parts: Buffer[] = [];
  let size = 0;
  const add = (part: Buffer): void => {
    const fitted = size <= longest;
    size += part.length;
    if (size <= longest) return void parts.push(part);
    if (fitted) lost(Buffer.concat([...parts, part.subarray(0, BEGINNING)]).subarray(0, BEGINNING).toString('utf8'));
    parts = [];
  };
  return (chunk) => {
    let from = 0;
    for (let at = chunk.indexOf(10); at >= 0; at = chunk.indexOf(10, from)) {
      add(chunk.subarray(from, at));
      // Decoded whole: a letter of several bytes can come in two pieces.
      if (size <= longest) line(Buffer.concat(parts).toString('utf8'));
      parts = [];
      size = 0;
      from = at + 1;
    }
    add(chunk.subarray(from));
  };
}

/** Ends a program and everything it started, by its number and never by a name. */
function endTree(pid: number): Promise<void> {
  if (!WINDOWS) {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      // It ended in the meantime.
    }
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const taskkill = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
    const ending = spawn(taskkill, ['/PID', String(pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore' });
    ending.once('error', () => resolve());
    ending.once('exit', () => resolve());
  });
}

/** Whether `done` comes within `ms`. */
export async function within(done: Promise<unknown>, ms: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  const came = await Promise.race([done.then(() => true), late]);
  clearTimeout(timer);
  return came;
}

/** Starts a vendor's program in the project's folder. Rejects with an `Unusable` when there is nothing to start or nowhere to start it. */
export async function startProgram(start: Start): Promise<Running> {
  // Looked at first: a folder that is gone would else read as a program that is.
  const folder = await stat(start.folder).catch(() => null);
  if (folder === null || !folder.isDirectory()) throw new Unusable('folder-missing');
  if (start.signal.aborted) throw new Unusable('crashed');
  const child = spawn(start.program.file, [...start.program.before, ...start.args], {
    shell: false,
    windowsHide: true,
    cwd: start.folder,
    env: { ...start.env },
    stdio: ['pipe', 'pipe', 'pipe'],
    // Elsewhere than on Windows a group of its own is what lets all it started be ended with it.
    detached: !WINDOWS,
  });
  let errors = '';
  child.stdout.on(
    'data',
    lineReader(
      (line) => {
        const message = objectIn(line);
        if (message !== null) start.take(message);
      },
      LONGEST_LINE,
      (begins) => {
        if (isMissed(begins)) void kill();
      },
    ),
  );
  child.stderr.on('data', (chunk: Buffer) => {
    errors = (errors + chunk.toString('utf8')).slice(-ERRORS_KEPT);
  });
  // Writing to a program that has just ended is no failure of the app's.
  child.stdin.on('error', () => undefined);
  const drained = new Promise<void>((resolve) => child.once('close', () => resolve()));
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  await new Promise<void>((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', (error: NodeJS.ErrnoException) => reject(new Unusable(error.code === 'ENOENT' ? 'not-installed' : 'crashed')));
  });
  // Any later error is of a signal that could not be sent; the exit itself is what counts.
  child.on('error', () => undefined);
  // What it wrote last can arrive after its end; something it left running can hold its output open for good.
  void exited.then(() => within(drained, LAST_WORDS_MS)).then(start.ended);

  let killing: Promise<void> | null = null;
  const kill = (): Promise<void> =>
    (killing ??= (async () => {
      if (child.exitCode === null && child.signalCode === null && child.pid !== undefined) {
        await endTree(child.pid);
        // For when the system's own way failed.
        child.kill('SIGKILL');
      }
      await exited;
    })());
  start.signal.addEventListener('abort', () => void kill(), { once: true });
  if (start.signal.aborted) void kill();
  let closing: Promise<void> | null = null;
  const close = (): Promise<void> =>
    (closing ??= (async () => {
      child.stdin.end();
      if (!(await within(exited, GENTLE_MS))) await kill();
    })());
  return {
    send: (message) => void child.stdin.write(`${JSON.stringify(message)}\n`),
    errors: () => errors,
    close,
    kill,
  };
}
