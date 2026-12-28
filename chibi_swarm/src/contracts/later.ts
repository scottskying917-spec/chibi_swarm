import * as z from 'zod';
import { plainBlock } from './plain-text.ts';

/** What the person wants said at another time, as they told the leading model in the chat (「每天早上九點整理一次」): none of it is arranged until they press the button on its card. */

/** How often one for a time is sent: that once, or again and again at that time of the day. */
export const REPEATS = ['once', 'day', 'weekdays', 'week'] as const;
export type Repeat = (typeof REPEATS)[number];

/** So many at once on one card, and so long is one of them. */
export const LATERS_MOST = 5;
export const LATER_WORDS_MOST = 4000;
/** `id`: what it is called in the list of those that wait there, once it is in it: so one is never arranged twice, and the card can tell that it is. `at`: the first time. */
export const Later = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/),
  text: z.string().min(1).max(LATER_WORDS_MOST).refine((text) => plainBlock(text) === text, 'text for a card has no control or reordering characters'),
  at: z.iso.datetime(),
  every: z.enum(REPEATS),
});
export type Later = z.infer<typeof Later>;
/** `puts`: those to be arranged. `takes`: those that wait there and are not to go out any more, as they were when this was said. */
export const Laters = z.strictObject({ puts: z.array(Later).max(LATERS_MOST), takes: z.array(Later).max(LATERS_MOST) }).refine(({ puts, takes }) => puts.length + takes.length > 0, 'something is to be arranged, or to be taken away');
export type Laters = z.infer<typeof Laters>;
