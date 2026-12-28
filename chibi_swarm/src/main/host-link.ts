import type { FromHost, HostAnswers, HostAsk, HostFacts, HostRefusal, ToHost } from '../contracts/host.ts';

/** The chat host's process as the main process holds it: what it is told, what it says, and its end. */
export type HostProcess = { post(message: ToHost): void; heard(told: (message: FromHost) => void): void; ended(told: () => void): void; kill(): void };

export type HostReply<T extends HostAsk['type']> = { readonly ok: true; readonly value: HostAnswers[T] } | { readonly ok: false; readonly why: HostRefusal };

/**
 * The main process's side of the chat host: asks with their answers, the facts whenever they change, and a new process
 * when the one there was ended by itself. What was asked of one that ended is answered as gone wrong, and never asked
 * of the next one again: the person asks again. Whether there is a new process is decided here alone: one that keeps
 * ending is left alone, and nothing the app asks by itself starts it again.
 */
export type HostLink = {
  facts(facts: HostFacts): void;
  ask<A extends HostAsk>(ask: A): Promise<HostReply<A['type']>>;
  /** Everything the host started is ended, gently at first. Resolves when that is done, or when it has taken too long. */
  close(): Promise<void>;
};

/** One that ends this often within this time is left alone until the person begins or says something in a conversation. */
const RESTARTS_MOST = 3;
const RESTARTS_WITHIN = 60_000;
const CLOSE_MS = 6000;
const isPersons = (ask: HostAsk): boolean => ask.type === 'create' || ask.type === 'branch' || ask.type === 'draw' || ask.type === 'draw-on-page' || ask.type === 'dress' || (ask.type === 'command' && ask.command.type === 'send');

export function createHostLink(to: {
  fork(): HostProcess;
  now(): number;
  later(run: () => void, ms: number): () => void;
  hear(message: Exclude<FromHost, { type: 'answer' | 'closed' }>): void;
  /** It ended by itself. */
  ended(): void;
  /** Another one is there in its place, and has the facts. */
  begun(): void;
}): HostLink {
  let running: HostProcess | null = null;
  let facts: HostFacts | null = null;
  let closing: (() => void) | null = null;
  let over = false;
  /** One was started before. */
  let again = false;
  let count = 0;
  const starts: number[] = [];
  const waiting = new Map<number, (reply: HostReply<HostAsk['type']>) => void>();

  const start = (): HostProcess | null => {
    if (running !== null || facts === null || over) return running;
    const mine = to.fork();
    running = mine;
    starts.push(to.now());
    mine.heard((message) => {
      if (running !== mine) return;
      if (message.type === 'answer') {
        const answer = waiting.get(message.id);
        waiting.delete(message.id);
        answer?.(message as HostReply<HostAsk['type']>);
      } else if (message.type === 'closed') closing?.();
      else to.hear(message);
    });
    mine.ended(() => {
      if (running !== mine) return;
      running = null;
      for (const answer of waiting.values()) answer({ ok: false, why: 'crashed' });
      waiting.clear();
      closing?.();
      if (over) return;
      to.ended();
      if (starts.filter((at) => to.now() - at < RESTARTS_WITHIN).length < RESTARTS_MOST) start();
    });
    mine.post({ type: 'facts', facts });
    if (again) to.begun();
    again = true;
    return mine;
  };

  return {
    facts(next) {
      facts = next;
      if (running !== null) running.post({ type: 'facts', facts });
      else if (!again) start();
    },
    ask(ask) {
      const process = running ?? (isPersons(ask) ? start() : null);
      if (process === null) return Promise.resolve({ ok: false, why: 'crashed' });
      const id = ++count;
      return new Promise((answer) => {
        waiting.set(id, answer as (reply: HostReply<HostAsk['type']>) => void);
        process.post({ type: 'ask', id, ask });
      });
    },
    async close() {
      over = true;
      const process = running;
      if (process === null) return;
      await new Promise<void>((done) => {
        const cancel = to.later(done, CLOSE_MS);
        closing = () => {
          cancel();
          done();
        };
        process.post({ type: 'close' });
      });
      process.kill();
    },
  };
}
