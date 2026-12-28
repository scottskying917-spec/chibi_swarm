import * as z from 'zod';
import { VENDORS } from './activity.ts';
import { Pick, Seat, SeatId, SEATS_MOST } from './board.ts';
import { plainLine } from './plain-text.ts';

/**
 * Changes to the board in use, none of which is made until the person has ticked it: what a meeting over how the work
 * could go better came to (「怎麼讓大家更有效率」), with the counts the app itself laid beside them, or what the person asked
 * for in the chat in their own words.
 */

const Line = (max: number) => z.string().min(1).max(max).refine((text) => plainLine(text) === text, 'one line with no control or reordering characters');

export const CHANGES_MOST = 3;
/**
 * `stand-in`: one more takes over. `first`: another fills the seat, who did so far takes over. `does`: it is called on
 * for something else. `ask`, `no-ask`: the person is asked before it begins, or not any more. `off`: it is switched off.
 */
export const CHANGE_KINDS = ['stand-in', 'first', 'does', 'ask', 'no-ask', 'off'] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

/** So many at once where the person asks for them, and so many seats that one of them puts on the board. */
export const ASKED_MOST = 8;
export const ADDED_MOST = 10;
/**
 * What the person can ask for: all they could do on the board by hand, but for who leads, how a question is talked over,
 * and where things lie. `add`: seats that were not there; `seat` is what they hang under. `remove`: one of the person's own is
 * taken off. `who`: who fills it and who takes over, the whole row. `name`: one of their own is called something else.
 */
export const ASKED_KINDS = ['add', 'remove', 'who', 'does', 'name', 'ask', 'no-ask', 'on', 'off'] as const;
export type AskedKind = (typeof ASKED_KINDS)[number];

const change = <K extends ChangeKind | AskedKind, F extends z.ZodRawShape>(is: K, fields: F) =>
  z.strictObject({
    is: z.literal(is),
    seat: SeatId,
    /** What the seat was called then. */
    name: Line(24),
    /** Null where the person asked for it themselves, and nobody had more to say of it. */
    why: Line(200).nullable(),
    /** One of those at the meeting who is against it. */
    against: z.strictObject({ who: z.enum(VENDORS), words: Line(200) }).nullable(),
    ...fields,
  });
export const BoardChange = z.discriminatedUnion('is', [
  change('stand-in', { pick: Pick }),
  change('first', { pick: Pick }),
  change('does', { does: Line(120) }),
  change('ask', {}),
  change('no-ask', {}),
  change('off', {}),
  change('on', {}),
  /** `turns`: they change files, so they are at work one after the other. */
  change('add', { seats: z.array(Seat).min(1).max(ADDED_MOST), turns: z.literal(true).optional() }),
  change('remove', {}),
  /** `unasks`: the person was asked before this seat began, and is not when the lead does it itself. */
  change('who', { picks: Seat.shape.picks, unasks: z.literal(true).optional() }),
  change('name', { to: Seat.shape.name }),
]);
export type BoardChange = z.infer<typeof BoardChange>;

/** How often something happened, and what: the app's own words. */
export const Count = z.strictObject({ times: z.number().int().nonnegative().max(1_000_000), words: Line(80) });
export type Count = z.infer<typeof Count>;

/** `few`: there was little to go by. No changes at all is an answer too. `asked`: the person asked for them in the chat, and nothing was counted. `of`: the board of theirs they are for. */
export const Better = z
  .strictObject({ changes: z.array(BoardChange).max(ASKED_MOST), counts: z.array(Count).max(CHANGES_MOST), few: z.boolean(), asked: z.literal(true).optional(), of: SeatId.optional() })
  .refine(({ changes, asked }) => asked === true || changes.length <= CHANGES_MOST, 'a meeting comes to a few changes only');
export type Better = z.infer<typeof Better>;

/**
 * Which of the changes a turn came to the person has made (by their place in it), on which of their boards, and what
 * became of each seat by it: `was` is null for one that was put on the board, `now` for one that was taken off. None:
 * they took it back. `copied`: that was in the conversation this one was branched from, and is only taken back there.
 */
export const Applied = z.strictObject({
  turn: z.number().int().positive(),
  board: SeatId,
  which: z.array(z.number().int().min(0).max(ASKED_MOST - 1)).max(ASKED_MOST),
  seats: z.array(z.strictObject({ was: Seat.nullable(), now: Seat.nullable() }).refine(({ was, now }) => (was ?? now) !== null, 'a seat that was there, or is')).max(SEATS_MOST),
  copied: z.literal(true).optional(),
});
export type Applied = z.infer<typeof Applied>;
