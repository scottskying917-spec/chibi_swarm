import { spawn } from 'node:child_process';
import { win32 } from 'node:path';
import type { Program } from './programs.ts';
import { valueOf } from './places.ts';

/** `folder`: where it runs. `env`: its whole environment. `limitMs`: how long it may take in all. */
export type RunOptions = { readonly folder: string; readonly env: Readonly<Record<string, string>>; readonly limitMs: number };

/** How much a program may say in all, in bytes. */
export const SAID_MOST = 2 * 1024 * 1024;
/** The longest line of a talk, in letters. */
const LINE_MOST = 1024 * 1024;
/** How long a program that was told there is nothing more to come has to end by itself. */
const LEAVE_MS = 1500;
/** How long it may take to look for what an ended program left behind. */
const LEFT_MS = 10_000;

/** The programs that run just now, each as what ends it. */
const running = new Set<() => Promise<void>>();

/** Ends every program that was started here and still runs, with everything they started. Resolves when that is done. */
export async function endPrograms(): Promise<void> {
  while (running.size > 0) {
    await Promise.all([...running].map((end) => end()));
    // Whoever waited for one of them may have started the next by now.
    await new Promise((done) => setImmediate(done));
  }
}

/** What a program answered an ask with when it would not do it. `words` are its own: for telling reasons apart, never to be shown or kept. */
export class Refused extends Error {
  readonly code: number | null;
  readonly words: string;
  constructor(code: number | null, words: string) {
    super('the program would not do it');
    this.code = code;
    this.words = words;
  }
}

/** Runs one of Windows' own programs to its end, however it ends. */
function ofWindows(env: RunOptions['env'], path: readonly string[], args: readonly string[]): Promise<void> {
  return new Promise((done) => {
    const child = spawn(win32.join(valueOf(env, 'SYSTEMROOT') || 'C:\\Windows', 'System32', ...path), args, { windowsHide: true, stdio: 'ignore', timeout: LEFT_MS });
    child.once('error', () => done());
    child.once('close', () => done());
  });
}

/**
 * Ends a program with everything it started. `over`: it ended by itself between these two times, and something it
 * started goes on. Windows' own `taskkill` knows nothing of a program that is gone, but each one that runs still says
 * whose it is: that number, and having been started in that time, make it this one's.
 */
function endTree(pid: number, env: RunOptions['env'], over: { from: number; to: number } | null): Promise<void> {
  if (process.platform !== 'win32') {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      // Gone already.
    }
    return Promise.resolve();
  }
  if (over === null) return ofWindows(env, ['taskkill.exe'], ['/PID', String(pid), '/T', '/F']);
  const time = (ms: number): string => `[DateTimeOffset]::FromUnixTimeMilliseconds(${Math.round(ms)}).LocalDateTime`;
  const find = `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${pid}' | Where-Object { $_.CreationDate -ge ${time(over.from)} -and $_.CreationDate -le ${time(over.to)} }`;
  return ofWindows(env, ['WindowsPowerShell', 'v1.0', 'powershell.exe'], ['-NoProfile', '-NonInteractive', '-Command', `${find} | ForEach-Object { & "$env:SystemRoot\\System32\\taskkill.exe" /PID $_.ProcessId /T /F }`]);
}

/**
 * Starts a program, never through a shell. `failed` never resolves: it rejects when the program could not be started,
 * took too long or said too much. `end` must be called whatever happens: it leaves nothing of the program running.
 */
function start({ file, before }: Program, args: readonly string[], { folder, env, limitMs }: RunOptions, hear: (chunk: Buffer) => void) {
  // Not on Windows, a group of its own is what lets it be ended with all it started.
  const startedAt = Date.now();
  const child = spawn(file, [...before, ...args], { cwd: folder, env, shell: false, windowsHide: true, stdio: 'pipe', detached: process.platform !== 'win32' });
  let fail: (why: Error) => void = () => undefined;
  const failed = new Promise<never>((_, refuse) => (fail = refuse));
  failed.catch(() => undefined);
  let exitedAt: number | null = null;
  let isClosed = false;
  child.once('exit', () => (exitedAt = Date.now()));
  const closed = new Promise<number | null>((done) =>
    child.once('close', (code) => {
      isClosed = true;
      done(code);
    }),
  );
  child.once('error', () => fail(new Error('the program could not be started')));
  let size = 0;
  const complaints: Buffer[] = [];
  const count = (take: (chunk: Buffer) => void) => (chunk: Buffer) => {
    size += chunk.length;
    if (size > SAID_MOST) fail(new Error('the program said too much'));
    else take(chunk);
  };
  child.stdout.on('data', count(hear));
  child.stderr.on('data', count((chunk) => complaints.push(chunk)));
  child.stdin.on('error', () => undefined);
  const timer = setTimeout(() => fail(new Error('the program took too long')), limitMs);
  let ending: Promise<void> | null = null;
  const end = (): Promise<void> =>
    (ending ??= (async () => {
      clearTimeout(timer);
      fail(new Error('the program was ended'));
      // It is gone, but what it started holds what it wrote to open: that goes on, and is ended too.
      if (child.pid !== undefined && !isClosed) await endTree(child.pid, env, exitedAt === null ? null : { from: startedAt, to: exitedAt });
      child.stdin.destroy();
      child.stdout.destroy();
      child.stderr.destroy();
      running.delete(end);
    })());
  running.add(end);
  return { child, failed, fail, closed, complained: () => Buffer.concat(complaints).toString('utf8'), end };
}

/**
 * Runs a program once, with `reads` and no more for it to read, and gives what it said. Throws when it could not be started, took
 * longer than it may or said more than it may: it is ended then, with everything it started.
 */
export async function runOnce(program: Program, args: readonly string[], options: RunOptions, reads: string = ''): Promise<{ code: number | null; said: string; complained: string }> {
  const said: Buffer[] = [];
  const run = start(program, args, options, (chunk) => said.push(chunk));
  try {
    run.child.stdin.end(reads);
    const code = await Promise.race([run.closed, run.failed]);
    return { code, said: Buffer.concat(said).toString('utf8'), complained: run.complained() };
  } finally {
    await run.end();
  }
}

/** The refusal that the `error` of an answer is; undefined when it is of no form for one. */
function refusalIn(error: unknown): Refused | undefined {
  const { code, message } = Object(error) as { code?: unknown; message?: unknown };
  return typeof message === 'string' ? new Refused(typeof code === 'number' ? code : null, message) : undefined;
}

/** One side of a talk in JSON-RPC, a message a line. `ask` rejects with `Refused` when the program answers with an error. */
export type Talk = { ask(method: string, params: unknown): Promise<unknown>; tell(method: string): void };

/**
 * Runs a program once for a talk with it, and gives what the talk came to. The program is ended when the talk is
 * over: told that nothing more comes, and, when it does not go by itself, with everything it started. Throws as
 * `runOnce` does, when the program ends before it has answered, and when a line of it is no message such a talk can have.
 */
export async function talkOnce<T>(program: Program, args: readonly string[], options: RunOptions, talk: (with_: Talk) => Promise<T>): Promise<T> {
  const waiting = new Map<number, { done(value: unknown): void; refuse(why: Error): void }>();
  const reader = new TextDecoder();
  let rest = '';
  const write = (message: object): void => void run.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const broken = (): void => run.fail(new Error('the program does not keep to the talk'));
  const take = (line: string): void => {
    if (line.length > LINE_MOST) return broken();
    let message: { id?: unknown; method?: unknown; result?: unknown; error?: unknown };
    try {
      message = JSON.parse(line) as typeof message;
    } catch {
      return;
    }
    if (typeof message !== 'object' || message === null || message.id === undefined || message.id === null) return;
    const { id, error } = message;
    if (typeof id !== 'number' && typeof id !== 'string') return broken();
    // It asks something of this side, which has nothing to offer it.
    if (typeof message.method === 'string') return write({ id, error: { code: -32601, message: 'not offered' } });
    const refusal = error === undefined || error === null ? null : refusalIn(error);
    if (refusal === undefined) return broken();
    const asked = waiting.get(id as number);
    waiting.delete(id as number);
    if (refusal !== null) asked?.refuse(refusal);
    else asked?.done(message.result);
  };
  const run = start(program, args, options, (chunk) => {
    const lines = (rest + reader.decode(chunk, { stream: true })).split('\n');
    rest = lines.pop()!;
    lines.forEach(take);
    if (rest.length > LINE_MOST) broken();
  });
  let asks = 0;
  const side: Talk = {
    ask: (method, params) =>
      new Promise((done, refuse) => {
        waiting.set(++asks, { done, refuse });
        write({ id: asks, method, params });
      }),
    tell: (method) => write({ method }),
  };
  const left = run.closed.then((): never => {
    throw new Error('the program ended before it had answered');
  });
  left.catch(() => undefined);
  try {
    const came = await Promise.race([talk(side), run.failed, left]);
    run.child.stdin.end();
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([run.closed, new Promise((done) => (timer = setTimeout(done, LEAVE_MS)))]);
    clearTimeout(timer);
    return came;
  } finally {
    await run.end();
  }
}
