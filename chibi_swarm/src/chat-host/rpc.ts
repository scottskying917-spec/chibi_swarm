import { Unusable } from './adapter.ts';
import type { AdapterStart, Trouble } from './adapter.ts';
import { num, obj, str } from './json.ts';
import type { Json } from './json.ts';
import { startProgram, within } from './program.ts';
import { troubleOf } from './trouble.ts';

/** A vendor's refusal of something it was asked, as JSON-RPC words it. */
export type Refusal = { readonly code: number | null; readonly message: string; readonly data: unknown };
export type Outcome = { readonly result: Json } | { readonly refusal: Refusal };

/** Which trouble a refusal is: by its code, then by its words. */
export function troubleOfRefusal({ code, message, data }: Refusal): Trouble {
  // The Agent Client Protocol's own code for "sign in first", and JSON-RPC's for a method that is not there.
  if (code === -32000 && /auth/i.test(message)) return 'signed-out';
  if (code === -32601) return 'version';
  const details = obj(data);
  return troubleOf(`${message}\n${typeof data === 'string' ? data : JSON.stringify(details)}`, num(details.httpStatusCode) ?? num(details.status));
}

/** What the app calls itself to a vendor. */
export const CLIENT = { name: 'chibi_swarm', title: 'Chibi Swarm', version: '0.0.1' } as const;
/** How long a vendor has for its first answer, and for each further one that begins a conversation: it starts the person's own tool servers in that time. */
export const FIRST_ANSWER_MS = 30_000;
export const BEGINNING_MS = 90_000;

type Start = Pick<AdapterStart, 'program' | 'folder' | 'env' | 'signal'> & {
  readonly args: readonly string[];
  /** What every message carries besides its own fields. */
  readonly stamp: Json;
  readonly told: (method: string, params: Json) => void;
  /** A request the vendor makes of the app; it is answered with `reply` or refused with `refuse`. */
  readonly asked: (id: string | number, method: string, params: Json) => void;
  readonly gone: (why: Trouble) => void;
};

/** A vendor's program spoken to in JSON-RPC, one message a line. */
export type Rpc = Awaited<ReturnType<typeof startRpc>>;

export async function startRpc(start: Start) {
  const waiting = new Map<number, (outcome: Outcome) => void>();
  let calls = 0;
  let over = false;
  let onGone: (why: Trouble) => void = () => undefined;
  const ended = new Promise<never>((_, reject) => {
    onGone = (why) => reject(new Unusable(why));
  });
  // Raced against below; an end after that is told through `gone`.
  ended.catch(() => undefined);

  function take(message: Json): void {
    const { id } = message;
    const method = str(message.method);
    if (method !== null) {
      if (typeof id === 'string' || typeof id === 'number') start.asked(id, method, obj(message.params));
      else start.told(method, obj(message.params));
      return;
    }
    const done = typeof id === 'number' ? waiting.get(id) : undefined;
    if (done === undefined) return;
    waiting.delete(id as number);
    const error = obj(message.error);
    done(message.error === undefined || message.error === null ? { result: obj(message.result) } : { refusal: { code: num(error.code), message: str(error.message) ?? '', data: error.data } });
  }

  const program = await startProgram({
    program: start.program,
    folder: start.folder,
    env: start.env,
    signal: start.signal,
    args: start.args,
    take,
    ended: () => {
      over = true;
      const told = troubleOf(program.errors());
      const why = told === 'unknown' ? 'crashed' : told;
      onGone(why);
      start.gone(why);
    },
  });

  /** Asks the vendor something; `done` is called at once when its answer is read, before anything that came after it. */
  function ask(method: string, params: Json, done: (outcome: Outcome) => void): void {
    if (over) return;
    const id = ++calls;
    waiting.set(id, done);
    program.send({ ...start.stamp, id, method, params });
  }

  return {
    ask,
    /** The same for the beginning of a conversation: rejects with an `Unusable` when it is refused, not answered in `ms`, or the program ends. */
    async call(method: string, params: Json, ms: number, refused: (refusal: Refusal) => Trouble = troubleOfRefusal): Promise<Json> {
      let result: Json = {};
      const answered = new Promise<void>((resolve, reject) => {
        ask(method, params, (outcome) => {
          if ('refusal' in outcome) return reject(new Unusable(refused(outcome.refusal)));
          result = outcome.result;
          resolve();
        });
      });
      if (!(await within(Promise.race([answered, ended]), ms))) throw new Unusable('crashed');
      return result;
    },
    notify: (method: string, params?: Json): void => program.send({ ...start.stamp, method, ...(params === undefined ? {} : { params }) }),
    reply: (id: string | number, result: Json): void => program.send({ ...start.stamp, id, result }),
    refuse: (id: string | number): void => program.send({ ...start.stamp, id, error: { code: -32601, message: 'not supported' } }),
    close: program.close,
    kill: program.kill,
  };
}
