import { Unusable, type AdapterStart, type Picture, type Said, type StartAdapter } from './adapter.ts';
import type { Vendor } from '../contracts/activity.ts';
import type { Later } from './bridge.ts';

/** One who has not taken it in by then will not. */
export const HAND_OVER_MS = 90_000;

/** How it is let into the project for this. Claude can be kept to looking for the one turn; what the others are begun with stays with their conversation, and is as it is in the chat. */
export const accessFor = (vendor: Vendor): 'read' | 'write' => (vendor === 'claude' ? 'read' : 'write');

/** What is told of it: `own`: the vendor's name for the conversation, as soon as there is one. */
export type HandOverParts = { readonly adapter: StartAdapter; readonly later: Later; own(session: string): void; quota(said: Extract<Said, { type: 'quota' }>): void };

/**
 * Begins a vendor's own conversation, or takes one up again, for a terminal that goes on with it, and gives its name.
 * `words`: what was said before, which this one was not there for: `asked` is said to it in a turn of its own, in which it
 * is allowed nothing, and which ends with the first thing it does; `told` is put into the conversation without one, where the vendor has a way for that. Null:
 * there is nothing to tell. Rejects with an `Unusable`: it has not taken it in.
 */
export async function handOver(parts: HandOverParts, start: Omit<AdapterStart, 'say' | 'made' | 'withdrawn' | 'gone' | 'signal' | 'once' | 'mode' | 'told' | 'tools'>, words: { readonly asked: string; readonly told: string } | null, pictures: readonly Picture[]): Promise<string> {
  const unwanted = new AbortController();
  let session = start.vendorSession;
  let end!: (trouble: Unusable | null) => void;
  const ended = new Promise<Unusable | null>((resolve) => (end = resolve));
  const enough = parts.later(HAND_OVER_MS, () => {
    unwanted.abort();
    end(new Unusable('unknown'));
  });
  /** What it asked for before it could be answered. */
  let refuse = (_: string): void => undefined;
  let stop = (): void => undefined;
  try {
    const adapter = await parts.adapter({
      ...start,
      once: false,
      mode: 'ask',
      told: null,
      tools: null,
      say: (said) => {
        if (said.type === 'session' && said.vendorSession !== null) parts.own((session = said.vendorSession));
        else if (said.type === 'permission' || said.type === 'question') refuse(said.request);
        // Its own settings let it do some things unasked. It has heard what was said by then.
        else if (said.type === 'tool') stop();
        else if (said.type === 'quota') parts.quota(said);
        else if (said.type === 'turn-ended') end(said.reason === 'failed' || said.reason === 'refused' ? new Unusable(said.trouble ?? 'unknown') : null);
      },
      withdrawn: () => undefined,
      gone: (why) => end(new Unusable(why)),
      signal: unwanted.signal,
    });
    refuse = (request) => void adapter.refuse(request);
    stop = () => adapter.stop();
    try {
      const isIn = adapter.takeIn !== undefined && (await adapter.takeIn(words?.told ?? null, pictures));
      // One that is empty cannot be taken up again there.
      if (words === null && adapter.takeIn !== undefined && !isIn) throw new Unusable('unknown');
      if (words !== null && !isIn) {
        adapter.send(words.asked, pictures);
        const trouble = await ended;
        if (trouble !== null) throw trouble;
      }
    } finally {
      await adapter.close();
    }
  } finally {
    enough();
  }
  if (session === null) throw new Unusable('unknown');
  return session;
}
