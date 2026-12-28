import type { Vendor } from '../contracts/activity.ts';
import type { Exchange } from '../contracts/host.ts';
import { ACP_ARGS } from './acp.ts';
import type { AdapterStart } from './adapter.ts';
import { list, obj, str } from './json.ts';
import type { Json } from './json.ts';
import { BEGINNING_MS, CLIENT, FIRST_ANSWER_MS, startRpc } from './rpc.ts';

/**
 * Has a vendor's program tell all that was said in a conversation of its own, with no model asked anything: so the chat
 * comes to know of what was said in a terminal, also while that is still open. Claude's program has no such way: the
 * hook hears it (`src/hook/said.ts`).
 */

export type ReadStart = Pick<AdapterStart, 'program' | 'folder' | 'env' | 'signal'> & { readonly session: string };

/** The Agent Client Protocol sends the whole conversation again when it is taken up: piece by piece, and what the model did in between. */
async function readAcp(vendor: 'gemini' | 'grok', start: ReadStart): Promise<readonly Exchange[]> {
  type Open = { text: string; answer: string; last: 'person' | 'model' | 'other'; /** Several things said in a row are several: only these tell them apart. */ place: unknown };
  const all: Open[] = [];
  const take = (update: Json): void => {
    const kind = update.sessionUpdate;
    const text = str(obj(update.content).text);
    const last = all.at(-1);
    if (kind === 'user_message_chunk') {
      const place = obj(update._meta).promptIndex;
      if (last === undefined || last.last !== 'person' || last.place !== place) all.push({ text: text ?? '', answer: '', last: 'person', place });
      else if (text !== null) last.text += `\n${text}`;
    } else if (last === undefined) return;
    else if (kind === 'agent_message_chunk') {
      if (text === null) return;
      last.answer += last.last === 'model' || last.answer === '' ? text : `\n\n${text}`;
      last.last = 'model';
    } else if (kind === 'agent_thought_chunk' || kind === 'tool_call' || kind === 'tool_call_update' || kind === 'plan') last.last = 'other';
  };
  const rpc = await startRpc({
    ...start,
    args: ACP_ARGS[vendor],
    stamp: { jsonrpc: '2.0' },
    told: (method, params) => {
      if (method === 'session/update' && params.sessionId === start.session) take(obj(params.update));
    },
    asked: (id) => rpc.refuse(id),
    gone: () => undefined,
  });
  try {
    await rpc.call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: CLIENT }, FIRST_ANSWER_MS);
    await rpc.call('session/load', { cwd: start.folder, mcpServers: [], sessionId: start.session }, BEGINNING_MS);
  } finally {
    await rpc.close();
  }
  // Another word after it, or words at the end of it: else the model is still at something.
  return all.map(({ text, answer, last }, index) => ({ text, answer, over: index < all.length - 1 ? true : last === 'model' ? null : false }));
}

async function readCodex(start: ReadStart): Promise<readonly Exchange[]> {
  const rpc = await startRpc({ ...start, args: ['app-server'], stamp: {}, told: () => undefined, asked: (id) => rpc.refuse(id), gone: () => undefined });
  try {
    await rpc.call('initialize', { clientInfo: CLIENT, capabilities: { experimentalApi: true, requestAttestation: false } }, FIRST_ANSWER_MS);
    rpc.notify('initialized');
    const { thread } = await rpc.call('thread/read', { threadId: start.session, includeTurns: true }, BEGINNING_MS);
    return list(obj(thread).turns).map(obj).map((turn) => {
      const items = list(turn.items).map(obj);
      const of = (type: string, words: (item: Json) => string): string => items.filter((item) => item.type === type).map(words).filter((text) => text.trim() !== '').join('\n\n');
      return {
        text: of('userMessage', (item) => list(item.content).map((one) => str(obj(one).text) ?? '').join('\n')),
        answer: of('agentMessage', (item) => str(item.text) ?? ''),
        over: turn.status !== 'inProgress',
      };
    });
  } finally {
    await rpc.close();
  }
}

export const readThere = (vendor: Exclude<Vendor, 'claude'>, start: ReadStart): Promise<readonly Exchange[]> => (vendor === 'gpt' ? readCodex(start) : readAcp(vendor, start));
