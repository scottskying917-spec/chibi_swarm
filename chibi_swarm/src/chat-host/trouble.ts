import type { Trouble } from '../contracts/chat.ts';

/** Known words, for when a vendor gives no code. The first that fits counts. */
const WORDS: readonly (readonly [RegExp, Trouble])[] = [
  // Only one program at a time may write in a conversation of GPT's: another one, as its app on the desktop, has it open.
  [/\bthread \S+ already has an? (?:active|live)(?: local)? writer/i, 'in-use'],
  [/no rollout found|(?:thread|session|conversation) not found|no conversation found|invalid (?:thread|session) id/i, 'session-missing'],
  [/not logged in|not signed in|run \/login|authentication required|authentication_error|unauthorized|login (?:has )?expired|session (?:has )?expired|token (?:has )?(?:expired|been revoked)|invalid api key/i, 'signed-out'],
  // A quota alone may be the disk's, or that of some service a tool asked: only words for the person's own allowance count.
  [/usage limit|(?:individual|your(?: current| daily| weekly)?) quota|(?<!disk )quota reached|credit balance|out of credits|usage balance exhausted|spending limit/i, 'no-quota'],
  // Not every account has every model: the vendor says so only once it is asked with it.
  [/\bmodel\b[^\n]{0,120}\b(?:is not supported|not found|(?:does not|doesn't|may not) exist|do(?:es)? not have access)|\b(?:unknown|unsupported|invalid) model\b|\bmodel_not_found\b/i, 'no-model'],
  [/enotfound|eai_again|econnrefused|econnreset|enetunreach|etimedout|getaddrinfo|connectionrefused|unable to connect|dns error|fetch failed|network is unreachable|no internet|error sending request/i, 'offline'],
  [/unknown option|unexpected argument|unrecognized (?:option|argument|subcommand)|unknown command|unknown variant|unsupported protocol|(?:newer|minimum) version|update to the latest/i, 'version'],
];

/**
 * Which trouble a vendor's failure is: by the HTTP status when there is one, then by known words. A 429 alone is a
 * passing overload; only one that speaks of the allowance is a lack of it.
 */
export function troubleOf(words: string, status: number | null = null): Trouble {
  if (status === 401) return 'signed-out';
  if (status === 402) return 'no-quota';
  const known = WORDS.find(([pattern]) => pattern.test(words))?.[1] ?? 'unknown';
  // An answer from the vendor, whatever it says, came over the net.
  return status !== null && known === 'offline' ? 'unknown' : known;
}
