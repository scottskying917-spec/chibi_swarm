import * as z from 'zod';
import { VENDORS } from './activity.ts';
import { plainLine } from './plain-text.ts';

/**
 * The board (「分工板」): who does which part of a piece of work. It is a tree of seats: the one who leads at its root,
 * under it the parts of the work, under those the helpers they send for. Each seat says which model fills it and which
 * ones take over, in order, when that one cannot. The chat host reads it to know whom the leading model can call on.
 */

/**
 * What a seat is for. `controller` leads and is the only one the person talks to. `build` and `test` may name no model:
 * the leading one then does that part itself. `helper` is a helper that the seat it hangs under sends for. `group` is
 * no seat but a block that holds the seats under it together; it names no model and nobody calls on it. `talk` is such
 * a block for those who talk a question over together (「一起討論」), and `voice` is one of them: they are never called on
 * one by one, but all at once with the same question. `picture` and `video` make pictures and films, which not all of
 * the four can (`canFill` in `domain/board.ts`).
 */
export const SEAT_KINDS = ['controller', 'group', 'talk', 'voice', 'analysis', 'design', 'build', 'test', 'review', 'review-high', 'second-review', 'debug', 'google', 'x', 'read', 'picture', 'video', 'helper'] as const;
export type SeatKind = (typeof SEAT_KINDS)[number];

/** How hard a model is asked to think, least first. A model that has no such setting is given none. */
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type Effort = (typeof EFFORTS)[number];

/** A seat's id: letters, digits and dashes, so it can stand in a tool's list of choices. */
export const SeatId = z.string().regex(/^[a-z0-9-]{1,40}$/);
/** One model that can fill a seat. `model` null: the one its vendor uses when none is named. */
export const Pick = z.strictObject({ vendor: z.enum(VENDORS), model: z.string().regex(/^[\w.:-]{1,64}$/).nullable(), effort: z.enum(EFFORTS).nullable() });
export type Pick = z.infer<typeof Pick>;

/** When the leading model has a question talked over by itself: when there is more than one way to do a thing, before every big piece of work, or only when the person says so. */
export const TALK_WHEN = ['choices', 'big', 'asked'] as const;
/** What happens when they do not agree: it is laid before the person to choose, or they talk it over with one another first. */
export const TALK_DIFFER = ['choose', 'again'] as const;
export const TalkWays = z.strictObject({ when: z.enum(TALK_WHEN), differ: z.enum(TALK_DIFFER) });
export type TalkWays = z.infer<typeof TalkWays>;
/** So many speak in one discussion at the most, beside the one who leads. */
export const VOICES_MOST = 4;

const Line = (max: number) => z.string().min(1).max(max).refine((text) => plainLine(text) === text, 'one line with no control or reordering characters');

export const Seat = z.strictObject({
  id: SeatId,
  kind: z.enum(SEAT_KINDS),
  /** What the person calls it, and what it is called on for, in plain words. */
  name: Line(24),
  does: Line(120),
  /** The seat it hangs under; null for the one who leads. */
  under: SeatId.nullable(),
  /** The model that fills it, then the ones that take over, in order. None: the leading model does it itself. */
  picks: z.array(Pick).max(4),
  /** Where its block's top left corner is on the board, in the board's own points; null: where the tree puts it by itself. */
  at: z.strictObject({ x: z.number().int().min(-20_000).max(20_000), y: z.number().int().min(-20_000).max(20_000) }).nullable(),
  /** A seat that is switched off stays on the board and is not called on. */
  on: z.boolean(),
  /** The person is asked each time before one who fills it begins, whatever is left to the models. */
  asks: z.literal(true).optional(),
  /** How they talk a question over; on `talk` alone, and always there. */
  talk: TalkWays.optional(),
});
export type Seat = z.infer<typeof Seat>;

export const SEATS_MOST = 40;

/** All the seats of one board, as a tree under the one who leads. */
const Seats = z
  .array(Seat)
  .min(1)
  .max(SEATS_MOST)
  .superRefine((seats, ctx) => {
    const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
    const byId = new Map(seats.map((seat) => [seat.id, seat]));
    if (byId.size !== seats.length) wrong('each seat has its own id');
    const leads = seats.filter((seat) => seat.kind === 'controller');
    if (leads.length !== 1) wrong('one seat leads');
    if (seats.filter((seat) => seat.kind === 'talk').length > 1) wrong('one block for discussions');
    if (seats.filter((seat) => seat.kind === 'voice').length > VOICES_MOST) wrong('not so many speak in one discussion');
    for (const seat of seats) {
      if ((seat.kind === 'controller') !== (seat.under === null)) wrong('every seat but the one who leads hangs under another');
      if ((seat.kind === 'group' || seat.kind === 'talk') && seat.picks.length > 0) wrong('a group names no model');
      if ((seat.kind === 'talk') !== (seat.talk !== undefined)) wrong('how a question is talked over is said on that block alone');
      if ((seat.kind === 'voice') !== (seat.under !== null && byId.get(seat.under)?.kind === 'talk')) wrong('those who talk a question over are in that block, and nobody else is');
      if (seat.kind === 'voice' && (seat.picks.length === 0 || seat.asks === true)) wrong('one who speaks in a discussion has a model, and is not asked for one by one');
      if (seat.kind === 'controller' && (seat.picks.length === 0 || !seat.on)) wrong('the one who leads has a model and is on');
      // Up from the seat to the one who leads: a missing seat or a ring never gets there.
      const seen = new Set<string>();
      let at: Seat | undefined = seat;
      while (at !== undefined && at.under !== null && !seen.has(at.id)) {
        seen.add(at.id);
        at = byId.get(at.under);
      }
      if (at === undefined || at.under !== null) wrong('every seat leads up to the one who leads');
    }
  });

export const Board = z.strictObject({
  v: z.literal(1),
  seats: Seats,
  /** Whether the person has pressed 「儲存，開始聊天」 once. Until then the chat waits. */
  confirmed: z.boolean(),
});
export type Board = z.infer<typeof Board>;

/** What a board is mostly for: each has a ready one (`domain/ready-boards.ts`). */
export const PURPOSES = ['code', 'art', 'motion', 'ui', 'writing', 'research'] as const;
export type Purpose = (typeof PURPOSES)[number];

/**
 * A board nobody has taken yet: a ready one, or one the leading model worked out. `why`: what speaks for a seat of it, in
 * plain words, where that was said. `of`: the purpose it was made for, where it is one of those with a ready board.
 */
export const Proposal = z.strictObject({ name: Line(24), of: z.enum(PURPOSES).nullable(), seats: Seats, why: z.array(z.strictObject({ seat: SeatId, words: Line(200) })).max(SEATS_MOST) });
export type Proposal = z.infer<typeof Proposal>;

/** The id of the board that is always there (「預設分工」): it keeps its name and cannot be taken away. */
export const DEFAULT_BOARD = 'default';
export const BOARDS_MOST = 20;
/** One of the person's boards (「範本」), by the name they gave it. */
export const NamedBoard = z.strictObject({ id: SeatId, name: Line(24), seats: Seats, /** What it was made for: the ready board of that is what it goes back to. */ of: z.enum(PURPOSES).optional() });
export type NamedBoard = z.infer<typeof NamedBoard>;

/** All the person's boards, and which of them the work goes by. An earlier version of the app takes a file for broken that has anything more in it than it knows: what is new here is kept in a file of its own (`main/boards.ts`). */
export const BoardSet = z
  .strictObject({
    v: z.literal(1),
    used: SeatId,
    confirmed: z.boolean(),
    boards: z.array(NamedBoard).min(1).max(BOARDS_MOST),
    /** Each board that was there before there were discussions has been given its block for them: one the person takes away after that stays away. */
    talks: z.literal(true).optional(),
    /** Each board from the time when every seat was asked to think hard has had its small work set to less where the app itself had set it: what the person sets after that stays. */
    eased: z.literal(true).optional(),
    /** One of the person's boards was changed by that, and they have not said yet that they know of it. */
    untold: z.literal(true).optional(),
    /** Who does what on the one that is always there, as the app itself last made it out for those who are connected (`madeOf`): while it is still so, the app makes it anew when others are. */
    made: z.string().max(20_000).optional(),
  })
  .superRefine(({ used, boards }, ctx) => {
    const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
    const ids = new Set(boards.map((board) => board.id));
    if (ids.size !== boards.length) wrong('each board has its own id');
    if (boards[0]!.id !== DEFAULT_BOARD) wrong('the first board is the one that is always there');
    if (!ids.has(used)) wrong('the board in use is one of them');
  });
export type BoardSet = z.infer<typeof BoardSet>;

/** Throws when `raw` is not a board. */
export const parseBoard = (raw: unknown): Board => Board.parse(raw);

/**
 * What whoever fills a seat may do. `write`: change files and run commands, each time as the person allows.
 * `read`: look at the project and nothing else. `search`: look things up outside, not touch the project.
 */
export type Access = 'write' | 'read' | 'search';
const WRITES: ReadonlySet<SeatKind> = new Set<SeatKind>(['controller', 'build', 'test', 'picture', 'video', 'helper']);
export const accessOf = (kind: SeatKind): Access => (WRITES.has(kind) ? 'write' : kind === 'google' || kind === 'x' ? 'search' : 'read');
