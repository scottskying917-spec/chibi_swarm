import { connect } from 'node:net';
import { eachLine, LINE_MOST, PASS_VARIABLE, PIPE_VARIABLE, type PipeAnswer, type PipeAsk } from './bridge.ts';

/**
 * The little program a leading model's own program starts to reach its team: a tool server of the Model Context
 * Protocol over standard input and output, one JSON message a line. It knows nothing of the team itself. What tools
 * there are and what a call comes to it asks of the chat host, over the pipe its environment names. It lives as long as
 * its input does.
 */

type Rpc = { id?: string | number; method?: string; params?: { protocolVersion?: string; name?: string; arguments?: unknown; requestId?: string | number; _meta?: { progressToken?: string | number } } };

/** A program that waits for a tool gives up on it when it hears nothing for long. */
const PROGRESS_EVERY = Number(process.env.CHIBI_TEAM_PROGRESS_MS ?? 5000);
const NO_TEAM = { text: 'The team cannot be reached now. Do this part yourself.', failed: true };
const NO_SUCH_METHOD = -32601;

const say = (message: object): void => void process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

const pipe = connect(process.env[PIPE_VARIABLE] ?? '');
let reachable = true;
let asked = 0;
/** What is done with each answer still to come from the host. Null: the host is gone. */
const waiting = new Map<number, (answer: PipeAnswer | null) => void>();
const tell = (ask: PipeAsk): boolean => {
  const line = JSON.stringify(ask);
  if (!reachable || Buffer.byteLength(line) > LINE_MOST) return false;
  pipe.write(`${line}\n`);
  return true;
};
/** Asks the host, and gives the number it asked under. */
function ask(what: { list: true } | { call: string; args: unknown }, then: (answer: PipeAnswer | null) => void): number {
  const id = ++asked;
  waiting.set(id, then);
  if (!tell({ id, ...what })) {
    waiting.delete(id);
    then(null);
  }
  return id;
}
pipe.on('error', () => pipe.destroy());
pipe.on('close', () => {
  reachable = false;
  for (const then of [...waiting.values()]) then(null);
  waiting.clear();
});
eachLine(
  pipe,
  (text) => {
    const answer = JSON.parse(text) as PipeAnswer;
    const then = waiting.get(answer.id);
    waiting.delete(answer.id);
    then?.(answer);
  },
  () => pipe.destroy(),
);
tell({ pass: process.env[PASS_VARIABLE] ?? '' });

/** The calls under way, by the number the model's program gave each: how to be done with one nobody waits for any more. */
const calls = new Map<string | number, () => void>();

function call(id: string | number, params: NonNullable<Rpc['params']>): void {
  const token = params._meta?.progressToken;
  let progress = 0;
  const ticking = token === undefined ? undefined : setInterval(() => say({ method: 'notifications/progress', params: { progressToken: token, progress: ++progress } }), PROGRESS_EVERY);
  const done = (): void => {
    clearInterval(ticking);
    calls.delete(id);
  };
  let left = false;
  const number = ask({ call: params.name ?? '', args: params.arguments ?? {} }, (answer) => {
    if (left) return;
    done();
    const { text, failed } = answer !== null && 'text' in answer ? answer : NO_TEAM;
    say({ id, result: { content: [{ type: 'text', text }], isError: failed } });
  });
  // The host may have been gone already, and the call answered.
  if (!waiting.has(number)) return;
  calls.set(id, () => {
    left = true;
    done();
    tell({ cancel: number });
  });
}

function heard({ id, method, params = {} }: Rpc): void {
  if (method === 'notifications/cancelled' && params.requestId !== undefined) return calls.get(params.requestId)?.();
  if (id === undefined || method === undefined) return;
  switch (method) {
    case 'initialize':
      return say({ id, result: { protocolVersion: params.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'team', version: '1' } } });
    case 'ping':
      return say({ id, result: {} });
    case 'tools/list':
      return void ask({ list: true }, (answer) => say({ id, result: { tools: answer !== null && 'tools' in answer ? answer.tools : [] } }));
    case 'tools/call':
      return call(id, params);
    default:
      return say({ id, error: { code: NO_SUCH_METHOD, message: 'no such method' } });
  }
}

eachLine(
  process.stdin,
  (text) => {
    let message: Rpc;
    try {
      message = JSON.parse(text) as Rpc;
    } catch {
      return;
    }
    heard(message);
  },
  () => process.exit(1),
);
process.stdin.on('end', () => process.exit(0));
