import type { FromTerminals, TerminalStart, ToTerminals } from '../contracts/terminal.ts';

/** The terminals' process as the main process holds it. */
export type TerminalProcess = { post(message: ToTerminals): void; heard(told: (message: FromTerminals) => void): void; ended(told: () => void): void; kill(): void };

/** Whose terminal it is: a project's, and the conversation's that goes on in it, if one does. One in which something is got ready is of no project. */
export type TerminalOf = { readonly project: string | null; readonly chat: string | null };

/** One that is to end and does not is given up after this long, and its process with it when no other needs that. */
const CLOSE_MS = 2500;
/** The process stays this long after the last terminal: the end of that one's own helpers is seen to in there. */
const IDLE_MS = 3000;
/** Each is a whole program of a vendor's: more than this at once would fill an ordinary computer. */
export const TERMINALS_MOST = 8;

/**
 * The main process's side of the terminals in the window. Their process is there only while there is a terminal: it is
 * started for the first and ended a little after the last.
 */
export type TermLink = {
  /** False: there are as many as there can be. */
  open(id: string, of: TerminalOf, start: TerminalStart): boolean;
  isFull(): boolean;
  has(which: (of: TerminalOf) => boolean): boolean;
  write(id: string, text: string): void;
  size(id: string, cols: number, rows: number): void;
  /** A conversation has begun in it: it is that one's from here on. */
  give(id: string, chat: string): void;
  /** Ends the ones that `which` says, and resolves when they are over. */
  close(which: (of: TerminalOf, id: string) => boolean): Promise<void>;
};

export function createTermLink(to: {
  fork(): TerminalProcess;
  later(run: () => void, ms: number): () => void;
  said(id: string, text: string): void;
  ended(id: string, begun: boolean): void;
}): TermLink {
  let running: TerminalProcess | null = null;
  const open = new Map<string, { of: TerminalOf; readonly over: (() => void)[] }>();
  let stay: () => void = () => undefined;

  function end(id: string, begun: boolean): void {
    const one = open.get(id);
    if (one === undefined) return;
    open.delete(id);
    to.ended(id, begun);
    for (const told of one.over) told();
    const last = running;
    if (open.size > 0 || last === null) return;
    stay = to.later(() => {
      running = null;
      last.kill();
    }, IDLE_MS);
  }
  function start(): TerminalProcess {
    stay();
    if (running !== null) return running;
    const mine = to.fork();
    running = mine;
    mine.heard((message) => {
      if (running !== mine) return;
      if (message.type === 'ended') end(message.id, message.begun);
      else if (open.has(message.id)) to.said(message.id, message.text);
    });
    mine.ended(() => {
      if (running !== mine) return;
      stay();
      running = null;
      for (const id of [...open.keys()]) end(id, true);
    });
    return mine;
  }

  return {
    open(id, of, how) {
      if (open.size >= TERMINALS_MOST) return false;
      open.set(id, { of, over: [] });
      start().post({ type: 'open', id, start: how });
      return true;
    },
    isFull: () => open.size >= TERMINALS_MOST,
    has: (which) => [...open.values()].some(({ of }) => which(of)),
    write: (id, text) => void (open.has(id) && running?.post({ type: 'write', id, text })),
    size: (id, cols, rows) => void (open.has(id) && running?.post({ type: 'size', id, cols, rows })),
    give(id, chat) {
      const one = open.get(id);
      if (one !== undefined) one.of = { ...one.of, chat };
    },
    async close(which) {
      await Promise.all(
        [...open].filter(([id, { of }]) => which(of, id)).map(([id, { over }]) => new Promise<void>((done) => {
          const enough = to.later(() => end(id, true), CLOSE_MS);
          over.push(() => {
            enough();
            done();
          });
          running?.post({ type: 'close', id });
        })),
      );
    },
  };
}
