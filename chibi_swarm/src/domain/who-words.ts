import type { Vendor } from '../contracts/activity.ts';
import type { Pick } from '../contracts/board.ts';
import type { ChatEventOf } from '../contracts/chat.ts';

/** Who did something, or could not, as the models are told of it. */

export type PassedOver = ChatEventOf<'teammate'>['passedOver'][number];

export const VENDOR_NAMES: Readonly<Record<Vendor, string>> = { claude: 'Claude', gpt: 'GPT', gemini: 'Gemini', grok: 'Grok' };

/** One who fills a seat, by name: `GPT (gpt-6.3-astra, high)`. */
export function nameOf(pick: Pick): string {
  const more = [pick.model, pick.effort].filter((part) => part !== null);
  return more.length === 0 ? VENDOR_NAMES[pick.vendor] : `${VENDOR_NAMES[pick.vendor]} (${more.join(', ')})`;
}

export const WHY: Readonly<Record<PassedOver['why'], string>> = {
  'not-installed': 'not installed',
  'signed-out': 'not signed in',
  'no-quota': 'its allowance is used up',
  offline: 'no connection',
  version: 'its version does not fit',
  updating: 'its program is just being updated',
  'no-model': 'its account does not have this model',
  'folder-missing': 'the folder is gone',
  'session-missing': 'the conversation is gone',
  'all-busy': 'too many at work',
  'in-use': 'in use elsewhere',
  'own-settings': 'the project brings settings that act by themselves, the person has not let them be used, and this one cannot be started without them',
  crashed: 'its program ended unexpectedly',
  unknown: 'something went wrong',
  timeout: 'it took too long',
  failed: 'it did not finish',
};
export type Why = PassedOver['why'];

/** Who was to fill the seat and did not, with why; empty when nobody was passed over. */
export const passed = (over: readonly PassedOver[]): string => (over.length === 0 ? '' : ` Passed over: ${over.map((one) => `${nameOf({ ...one, effort: null })}: ${WHY[one.why]}`).join('; ')}.`);
