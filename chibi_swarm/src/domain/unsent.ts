import * as z from 'zod';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { MODES, type Mode } from '../contracts/chat.ts';

/**
 * What the person has written and not sent, by where it was written, and how much is left to the models in the
 * conversations that are not begun yet: the page remembers both between starts. (Of a conversation there is, the app
 * itself keeps the second.) What was to go with the words is not in it: a file is handed over anew.
 */
export type Unsent = { readonly drafts: ReadonlyMap<string, string>; readonly modes: ReadonlyMap<string, Mode>; /** Who was to lead there when that much was left to them. */ readonly leftTo: ReadonlyMap<string, Vendor> };
export const NOTHING_UNSENT: Unsent = { drafts: new Map(), modes: new Map(), leftTo: new Map() };

const PLACES_MOST = 50;
/** Longer than anybody writes by hand: what was pasted is not kept beyond this start. */
const DRAFT_MOST = 50_000;
/** How the place of a project's new conversation begins (`placeKey`). */
const NEW = 'new:';

const Place = z.string().min(1).max(200);
const KEPT = z.object({
  drafts: z.array(z.tuple([Place, z.string().min(1).max(DRAFT_MOST)])).max(PLACES_MOST).catch([]),
  modes: z.array(z.tuple([Place, z.enum(MODES), z.enum(VENDORS)])).max(PLACES_MOST).catch([]),
});

/** What was stored, or null; what is wrong in it is as if it had not been. Never throws. */
export function parseUnsent(text: string | null): Unsent {
  try {
    const { drafts, modes } = KEPT.parse(JSON.parse(text ?? ''));
    const begun = modes.filter(([place]) => place.startsWith(NEW));
    return { drafts: new Map(drafts), modes: new Map(begun.map(([place, mode]) => [place, mode])), leftTo: new Map(begun.map(([place, , vendor]) => [place, vendor])) };
  } catch {
    return NOTHING_UNSENT;
  }
}
export const printUnsent = ({ drafts, modes, leftTo }: Unsent): string =>
  JSON.stringify({
    drafts: [...drafts].filter(([, words]) => words.trim() !== '' && words.length <= DRAFT_MOST).slice(-PLACES_MOST),
    modes: [...modes].flatMap(([place, mode]) => (place.startsWith(NEW) && leftTo.has(place) ? [[place, mode, leftTo.get(place)]] : [])).slice(-PLACES_MOST),
  });
