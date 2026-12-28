import * as z from 'zod';
import { VENDORS } from './activity.ts';
import { ATTACHED_MOST, ChatId, PICTURE_BYTES_MOST, PICTURE_TYPES, plainLine } from './chat.ts';
import { Later, LATERS_MOST, REPEATS } from './later.ts';

/** What the person has said for later: sentences that go out by themselves once a conversation is free, at a time, or when there is allowance again. */

const Time = z.iso.datetime();
/** `next`: as soon as those before it are done. `at`: at that time, by this computer's clock. */
export const QueueWhen = z.discriminatedUnion('is', [z.strictObject({ is: z.literal('next') }), z.strictObject({ is: z.literal('at'), at: Time, every: z.enum(REPEATS) })]);
export type QueueWhen = z.infer<typeof QueueWhen>;

/** So many wait in one conversation, and so long is one of them at the most. */
export const QUEUE_MOST = 20;
/** Each of them can be one that comes again and again, and have one more in the list whose time has come. */
const KEPT_MOST = 2 * QUEUE_MOST;
export const QUEUED_WORDS_MOST = 400_000;

const Name = z.string().min(1).max(200).refine((text) => plainLine(text) === text, 'one plain line');
const Id = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
/** What goes with one: a picture with all that is in it, and a file by the name it was handed over under. Kept only while the app is open. */
export const QueuedWith = z.discriminatedUnion('is', [
  z.strictObject({ is: z.literal('picture'), id: z.string().regex(/^[a-z0-9-]{1,64}$/), type: z.enum(PICTURE_TYPES), name: Name, bytes: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 0 && bytes.length <= PICTURE_BYTES_MOST, 'a picture that is one, and not too heavy'), file: Id.optional() }),
  z.strictObject({ is: z.literal('file'), id: Id, name: Name, folder: z.boolean() }),
]);
export type QueuedWith = z.infer<typeof QueuedWith>;

/**
 * Why nothing goes out of a list by itself until the person says so. The ends of a turn that did not come to what was
 * asked; `restart`: the app was closed meanwhile; `missed`: its time went by while the app was closed or the computer
 * slept; `terminal`: a terminal goes on with the conversation; `files`: what was to go with the next one is not at hand
 * any more; `not-sent`: it was tried and not taken; `spent`: the allowance ran out again and again; `paused`: they said so.
 */
export const HELD = ['paused', 'stopped', 'declined', 'refused', 'max-tokens', 'failed', 'interrupted', 'restart', 'missed', 'terminal', 'files', 'not-sent', 'spent'] as const;
export type Held = (typeof HELD)[number];
/** With these everything waits, also what is said to those at work: the person wants it so, or the last of it may not have got there. The others are from before what is under way by then. */
export const HOLDS_ALL: ReadonlySet<Held> = new Set(['paused', 'not-sent']);

/**
 * One of them as it is kept. `had`: so many things were to go with it. `missed`: the last time it was to go out and
 * could not. `clock`: the time of the day of one that comes again and again, as the person said it: on the day the
 * clocks go forward there may be no such time. `of`: the one that comes again and again this is a turn of. `out`: it was
 * on its way out when this was written; nobody knows whether it got there where nothing else is written after it.
 */
const Item = z.strictObject({ id: Id, text: z.string().max(QUEUED_WORDS_MOST), had: z.number().int().min(0).max(ATTACHED_MOST), when: QueueWhen, missed: Time.nullable(), clock: z.string().regex(/^\d\d:\d\d$/).nullable(), of: Id.nullable(), out: z.boolean() });
export type QueueItem = z.infer<typeof Item>;
/** That a conversation goes on by itself once `from`, whose allowance ran out in it, or another who may lead has some again. `tries`: how often that was done in a row without coming to an end. `asked`: the person said so there, whatever the setting says. `out`: as with a sentence. */
const GoesOn = z.strictObject({ from: z.enum(VENDORS), since: Time, tries: z.number().int().min(0).max(99), asked: z.boolean(), out: z.boolean() });
export type GoesOn = z.infer<typeof GoesOn>;
const List = z.strictObject({ chat: ChatId, held: z.enum(HELD).nullable(), items: z.array(Item).max(KEPT_MOST), goesOn: GoesOn.nullable() });
export type QueueList = z.infer<typeof List>;
export const QueueFile = z.strictObject({ v: z.literal(1), lists: z.array(List) });
export type QueueFile = z.infer<typeof QueueFile>;

/** The same as the page knows it: of a long one only the beginning. */
export type QueueRow = { readonly id: string; readonly text: string; readonly with: readonly string[]; readonly lost: boolean; /** It may have gone out already: the app was closed, or lost its helper, just then. */ readonly unsure: boolean; /** It was said to those at work there and goes to them in a moment, without waiting for the end of that. */ readonly soon: boolean; readonly when: QueueWhen; readonly missed: string | null };
/** `behind`: what is said to those at work there now comes after one that waits for the end of that, and waits for it too. */
export type QueueNews = { readonly held: Held | null; readonly items: readonly QueueRow[]; readonly goesOn: GoesOn | null; readonly behind?: true };

const CHAT = { chat: ChatId };
/** What the page asks of the lists. */
export const QUEUE_ASKS = [
  /** `id`: what it is to be called. One that waits there by that name already is not put there again. */
  z.strictObject({ type: z.literal('queue-add'), ...CHAT, text: z.string().max(QUEUED_WORDS_MOST), with: z.array(QueuedWith).max(ATTACHED_MOST), when: QueueWhen, id: Id.optional() }),
  /** Those of a card of the leading model, all of it or nothing: these are put there for their times, by their ids, and those are not to go out any more. */
  z.strictObject({ type: z.literal('queue-arrange'), ...CHAT, puts: z.array(Later).max(LATERS_MOST), takes: z.array(Id).max(LATERS_MOST) }),
  /** Takes one out of the list, back to where the person writes: answers it whole. */
  z.strictObject({ type: z.literal('queue-take'), ...CHAT, id: Id }),
  z.strictObject({ type: z.literal('queue-remove'), ...CHAT, id: Id }),
  /** Puts it before the one before it, or after the one after it. */
  z.strictObject({ type: z.literal('queue-move'), ...CHAT, id: Id, by: z.union([z.literal(-1), z.literal(1)]) }),
  /** What is under way is stopped, and this one is said in its place. */
  z.strictObject({ type: z.literal('queue-now'), ...CHAT, id: Id }),
  /** What follows goes out by itself, or is held until the person says so. */
  z.strictObject({ type: z.literal('queue-go'), ...CHAT, on: z.boolean() }),
  /** Whether the conversation goes on by itself once there is allowance again. */
  z.strictObject({ type: z.literal('queue-goes-on'), ...CHAT, on: z.boolean() }),
] as const;
export type QueueAsk = z.infer<(typeof QUEUE_ASKS)[number]>;
/** `full`: as many wait as can. `past`: that time is over. `not-kept`: it could not be written down, and would be lost with the app closed. */
export type QueueWhy = 'gone' | 'full' | 'past' | 'not-kept' | 'refused';
