import * as z from 'zod';
import { VENDORS } from './activity.ts';
import { GivenPicture, type NotDrawn } from './drawing.ts';

/**
 * Having a model of the person's put something together out of what the app has, by what they wrote, by a picture they
 * gave, or by both: a character out of the wardrobe of the character maker (「AI 幫我搭」), or a room out of the furniture
 * (「AI 幫我排」); or having it read a skill through before that is put in. Nothing is drawn: what comes back is words, so each of the four can.
 */

export const DRESS_KINDS = ['look', 'room', 'skill'] as const;
export type DressKind = (typeof DRESS_KINDS)[number];

/** The longest words that go there, with the whole wardrobe or all the furniture in them; and the longest answer. */
export const DRESS_WORDS_MOST = 60_000;
export const DRESSED_MOST = 60_000;
/** The longest wish of the person's in them. */
export const DRESS_WISH_MOST = 600;

/** Whom to have do what, the words for it (`src/maker/ask.ts`, `src/domain/room-wish.ts`, `src/domain/skill-check.ts`), and the picture it is to be like, if there is one. */
export const ToDress = z.strictObject({ kind: z.enum(DRESS_KINDS), vendor: z.enum(VENDORS), words: z.string().trim().min(1).max(DRESS_WORDS_MOST), picture: GivenPicture.nullable() });
export type ToDress = Readonly<z.infer<typeof ToDress>>;

/** Why there is none. `no-answer`: the model came to its end and said nothing, or, once the page has read it, nothing with a character or a room in it. */
export type NotDressed = NotDrawn | 'no-answer';
export type NoneDressed = { readonly why: NotDressed };
/** The model's last words, whole and as they came: they are read where the wardrobe or the furniture is. */
export type Dressed = { readonly text: string } | NoneDressed;
