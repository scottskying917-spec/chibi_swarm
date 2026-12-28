import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ToolWords } from '../domain/team-tools.ts';

/**
 * The host's side of the way between a leading model and its team. The vendor's program starts a little program of the
 * app's (`tool-server.ts`), which comes back here over a pipe that only it was told the name and the pass of. The first
 * to say the pass uses it up: whoever reads it later finds a pass that is worth nothing. Each
 * message is one line of JSON: first the pass, then asks with a number and answers with the same one.
 */

/** The variables that carry the pipe's name and its pass to the little program: nothing else does. */
export const PIPE_VARIABLE = 'CHIBI_TEAM_PIPE';
export const PASS_VARIABLE = 'CHIBI_TEAM_PASS';
/** The longest line taken, in bytes: a longer one ends the connection. */
export const LINE_MOST = 1024 * 1024;
/** How long a connection may take to say the pass. */
const PASS_WITHIN = 5000;

/** What a tool call comes to. `failed`: the model is told it as a failure. */
export type Told = { readonly text: string; readonly failed: boolean };

/** `cancel`: the model waits for that call no longer. */
export type PipeAsk = { readonly pass: string } | { readonly id: number; readonly list: true } | { readonly id: number; readonly call: string; readonly args: unknown } | { readonly cancel: number };
export type PipeAnswer = { readonly id: number; readonly tools: readonly ToolWords[] } | ({ readonly id: number } & Told);

/** What the bridge asks of the conversation it was opened for. */
export type Served = {
  tools(): readonly ToolWords[];
  /** `signal`: set off when nobody waits for this call's answer any more. */
  call(name: string, args: unknown, signal: AbortSignal): Promise<Told>;
  /** The little program went away: nobody is there to hear a teammate's answer. */
  gone(): void;
};

/** `env`: what the little program must be started with to find its way back. */
export type Bridge = { readonly env: Readonly<Record<string, string>>; close(): Promise<void> };
/** `later` runs something after so many milliseconds, unless the function it gives is called first. */
export type Later = (ms: number, run: () => void) => () => void;
export type OpenBridge = (served: Served, later: Later) => Promise<Bridge>;

/** Calls `line` with each whole line that comes, and `over` once when one is longer than `LINE_MOST`; nothing is read after that. */
export function eachLine(socket: NodeJS.ReadableStream, line: (text: string) => void, over: () => void): void {
  let held: Buffer[] = [];
  let size = 0;
  let done = false;
  socket.on('data', (data: Buffer | string) => {
    let rest = typeof data === 'string' ? Buffer.from(data) : data;
    while (!done) {
      const end = rest.indexOf(0x0a);
      const part = end < 0 ? rest : rest.subarray(0, end);
      size += part.byteLength;
      if (size > LINE_MOST) {
        done = true;
        held = [];
        return over();
      }
      held.push(part);
      if (end < 0) return;
      const text = Buffer.concat(held).toString('utf8').trim();
      held = [];
      size = 0;
      rest = rest.subarray(end + 1);
      if (text !== '') line(text);
    }
  });
}

/** Whether what was said is the pass, told in the same time however much of it is right. */
function isPass(said: unknown, pass: string): boolean {
  if (typeof said !== 'string') return false;
  const [given, right] = [Buffer.from(said), Buffer.from(pass)];
  return given.byteLength === right.byteLength && timingSafeEqual(given, right);
}

/** A place for the pipe that nobody can guess: a pipe's name on Windows, elsewhere a socket in a new folder only the user can enter. */
async function newPlace(): Promise<{ path: string; clear: () => Promise<void> }> {
  const name = `chibi-${randomBytes(16).toString('hex')}`;
  if (process.platform === 'win32') return { path: `\\\\.\\pipe\\${name}`, clear: async () => undefined };
  const folder = await mkdtemp(join(tmpdir(), 'chibi-'));
  return { path: join(folder, 'team'), clear: () => rm(folder, { recursive: true, force: true }) };
}

/** Opens the pipe for one life of a conversation. One connection is served, once: every other is turned away, the pass or not, also when that one is gone. */
export const openBridge: OpenBridge = async (served, later) => {
  const { path, clear } = await newPlace();
  const pass = randomBytes(32).toString('hex');
  const sockets = new Set<Socket>();
  let used = false;
  let closed = false;

  /** What comes over a connection once it has said the pass. */
  const serve = (socket: Socket): ((ask: PipeAsk) => void) => {
    used = true;
    const calls = new Map<number, AbortController>();
    const answer = (one: PipeAnswer): void => {
      if (!socket.destroyed) socket.write(`${JSON.stringify(one)}\n`);
    };
    socket.on('close', () => {
      for (const call of calls.values()) call.abort();
      if (!closed) served.gone();
    });
    return (ask) => {
      if ('cancel' in ask) calls.get(ask.cancel)?.abort();
      else if ('list' in ask) answer({ id: ask.id, tools: served.tools() });
      else if ('call' in ask) {
        const stop = new AbortController();
        calls.set(ask.id, stop);
        void served.call(ask.call, ask.args, stop.signal).then((told) => {
          calls.delete(ask.id);
          answer({ id: ask.id, ...told });
        });
      }
    };
  };

  const server = createServer((socket) => {
    sockets.add(socket);
    const late = later(PASS_WITHIN, () => socket.destroy());
    let heard: ((ask: PipeAsk) => void) | null = null;
    socket.on('error', () => socket.destroy());
    socket.on('close', () => {
      late();
      sockets.delete(socket);
    });
    eachLine(
      socket,
      (text) => {
        if (socket.destroyed) return;
        try {
          const ask = JSON.parse(text) as PipeAsk;
          if (heard !== null) return heard(ask);
          if (used || !('pass' in ask) || !isPass(ask.pass, pass)) return void socket.destroy();
          late();
          heard = serve(socket);
        } catch {
          socket.destroy();
        }
      },
      () => socket.destroy(),
    );
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(path, resolve);
  });

  return {
    env: { [PIPE_VARIABLE]: path, [PASS_VARIABLE]: pass },
    close: async () => {
      if (closed) return;
      closed = true;
      const over = new Promise<void>((resolve) => server.close(() => resolve()));
      for (const socket of sockets) socket.destroy();
      await over;
      await clear();
    },
  };
};
