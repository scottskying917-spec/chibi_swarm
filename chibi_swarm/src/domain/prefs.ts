import * as z from 'zod';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { VERSION } from '../contracts/update.ts';
import { tr } from '../words/tr.ts';

/**
 * What the frame remembers between starts: which project was shown (its key), which of the two looks it wears, whether the chat is dark, whether it is on the left, how large its words are, whether they know who listens when they speak instead of writing, where the divider is,
 * whether the try-out is open while there is no project yet, whether the allowances over the room have shown once by
 * themselves that they open, of which version of each vendor's own program the person was told that it is there, which conversations the person pinned, whether the person has been through the page that gets the four ready, of which version of the app they saw what is new, and
 * where they were when they closed the app: the conversation open in each project (null: a new one), which of the four
 * was picked, and how near the room was (`zoom`). Read back field by field, so one wrong field costs only itself.
 *
 * A start always shows the chat, beside the office of the project that was shown last: whether the chat was folded away
 * (`chatFolded`) and which page lay over them is not kept, and the try-out does not take the chat's place there.
 */

export type Theme = 'v1' | 'v2';
/** The name each look goes by. */
export const THEME_NAMES: Readonly<Record<Theme, string>> = { v1: tr`掌機小社長`, v2: tr`奶油工作日誌` };
/** How large the words of the conversation and of what the person writes are; nothing else of the window goes by it. */
export const TALK_SIZES = ['small', 'middle', 'large'] as const;
export type TalkSize = (typeof TALK_SIZES)[number];
export const TALK_SIZE_NAMES: Readonly<Record<TalkSize, string>> = { small: tr`小`, middle: tr`中`, large: tr`大` };
/** `split`: the room side's share once the person has moved the divider; null until then, so the start follows the window's width. */
export type Prefs = { readonly project: string | null; readonly theme: Theme; readonly chatDark: boolean; readonly chatLeft: boolean; readonly talkSize: TalkSize; readonly voiceKnown: boolean; readonly split: number | null; readonly chatFolded: boolean; readonly tryoutOpen: boolean; readonly quotaTaught: boolean; readonly welcomed: boolean; readonly newsSeen: string | null; readonly newerPut: Readonly<Partial<Record<Vendor, string>>>; readonly pinned: readonly string[]; readonly open: OpenIn; readonly who: Vendor; readonly zoom: number };
export type OpenIn = Readonly<Record<string, string | null>>;
/** So many conversations can be pinned: the one pinned longest ago makes way. */
const PINNED_MOST = 200;
/** The pinned ones after this one was pinned, or was not to be any more. */
export const pinnedAfter = (pinned: readonly string[], chat: string, on: boolean): readonly string[] => [...pinned.filter((one) => one !== chat), ...(on ? [chat] : [])].slice(-PINNED_MOST);
/** What the frame has at the first start. */
export const DEFAULT_PREFS: Prefs = { project: null, theme: 'v1', chatDark: false, chatLeft: false, talkSize: 'middle', voiceKnown: false, split: null, chatFolded: false, tryoutOpen: true, quotaTaught: false, welcomed: false, newsSeen: null, newerPut: {}, pinned: [], open: {}, who: 'claude', zoom: 1 };

/** Each field, or its default when it is missing or wrong. Fields it does not name are dropped. */
const PREFS = z.object({
  project: z.string().max(80).nullable().catch(DEFAULT_PREFS.project),
  theme: z.enum(['v1', 'v2']).catch(DEFAULT_PREFS.theme),
  chatDark: z.boolean().catch(DEFAULT_PREFS.chatDark),
  chatLeft: z.boolean().catch(DEFAULT_PREFS.chatLeft),
  talkSize: z.enum(TALK_SIZES).catch(DEFAULT_PREFS.talkSize),
  voiceKnown: z.boolean().catch(DEFAULT_PREFS.voiceKnown),
  split: z.number().min(0).max(1).nullable().catch(DEFAULT_PREFS.split),
  tryoutOpen: z.boolean().catch(DEFAULT_PREFS.tryoutOpen),
  quotaTaught: z.boolean().catch(DEFAULT_PREFS.quotaTaught),
  welcomed: z.boolean().catch(DEFAULT_PREFS.welcomed),
  newsSeen: z.string().regex(VERSION).nullable().catch(DEFAULT_PREFS.newsSeen),
  newerPut: z.partialRecord(z.enum(VENDORS), z.string().max(40)).readonly().catch(DEFAULT_PREFS.newerPut),
  pinned: z.array(z.string().max(80)).max(PINNED_MOST).readonly().catch(DEFAULT_PREFS.pinned),
  open: z.record(z.string().max(80), z.string().max(80).nullable()).readonly().catch(DEFAULT_PREFS.open),
  who: z.enum(VENDORS).catch(DEFAULT_PREFS.who),
  zoom: z.number().min(1).max(4).catch(DEFAULT_PREFS.zoom),
});

/** The preferences in `text` (what was stored, or null); whatever is missing or wrong in it is the default, field by field. Never throws. */
export function parsePrefs(text: string | null): Prefs {
  if (text === null) return DEFAULT_PREFS;
  let stored: unknown;
  try {
    stored = JSON.parse(text);
  } catch {
    return DEFAULT_PREFS;
  }
  const read = PREFS.safeParse(stored);
  if (!read.success) return DEFAULT_PREFS;
  return { ...read.data, chatFolded: false, tryoutOpen: read.data.project === null && read.data.tryoutOpen };
}

/** The preferences as they are stored. */
export function printPrefs(prefs: Prefs): string {
  return JSON.stringify({ ...prefs, chatFolded: undefined });
}
