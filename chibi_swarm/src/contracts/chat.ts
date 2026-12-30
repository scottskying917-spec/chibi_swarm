import * as z from 'zod';
import { TaskLine, TOOL_KINDS, VENDORS } from './activity.ts';
import { Applied, Better } from './better.ts';
import { EFFORTS, Proposal, SeatId } from './board.ts';
import { Laters } from './later.ts';
import { plainBlock, plainLine } from './plain-text.ts';
import { CHANGED_BY, FILES_LISTED, KEPT_ON_RECORD } from './undo.ts';

export { plainBlock, plainLine };

/**
 * What passes between the chat room on screen and the one process that runs the vendors' programs (the chat host), and
 * what of it is kept on disk. Four adapters turn what Claude Code, Codex, agy and Grok say into the events here, so the
 * screen knows one form only. Nothing here can carry a key, a token, an account or a model's thinking: there is no
 * field for them.
 */

const Time = z.iso.datetime({ offset: true });
const Id = z.string().min(1).max(300);
/**
 * The app's own id of a conversation. It names a folder, so it is small letters, digits, `_` and `-` only: on a disk
 * that takes `A` and `a` for the same letter, two ids must never name one folder.
 */
export const ChatId = z.string().regex(/^[a-z0-9_-]{1,64}$/);
/** An id that goes on a vendor's command line. */
const SafeId = z.string().regex(/^[\w.:-]{1,200}$/);
const ModelId = z.string().regex(/^[\w.:-]{1,64}$/);

const Block = (max: number) => z.string().max(max).refine((text) => plainBlock(text) === text, 'text for a card has no control or reordering characters');
const Line = (max: number) => z.string().max(max).refine((text) => plainLine(text) === text, 'a line for a card has no control or reordering characters, tabs or line ends');

/** `hint`: what is to be written after the name. */
export const Command = z.strictObject({ name: z.string().regex(/^[\p{L}\p{N}_][\p{L}\p{N}_:.-]{0,79}$/u), does: Line(120), hint: Line(60).nullable() });
export type Command = z.infer<typeof Command>;
export const COMMANDS_MOST = 300;

/**
 * Why a vendor's program cannot be used just now. Each has its own plain words and its own button on screen.
 * `session-missing`: the vendor no longer has the conversation that was to be taken up again. `own-settings`: the project
 * brings settings that act by themselves, the person has not let them be used, and this one cannot be kept from them.
 * `updating`: its program is just making way for a newer one.
 */
export const TROUBLES = ['not-installed', 'signed-out', 'no-quota', 'offline', 'version', 'folder-missing', 'session-missing', 'all-busy', 'in-use', 'own-settings', 'updating', 'no-model', 'crashed', 'unknown'] as const;
export type Trouble = (typeof TROUBLES)[number];

/**
 * How a turn ended. `stopped`: the person pressed stop. `declined`: the person refused what the model asked to do and
 * the vendor ended the turn there. `refused`: the model would not answer. `failed`: a step went wrong.
 * `interrupted`: the connection was lost; nothing says how far the turn got.
 */
export const TURN_ENDS = ['completed', 'stopped', 'declined', 'refused', 'max-tokens', 'failed', 'interrupted'] as const;
export type TurnEnd = (typeof TURN_ENDS)[number];

/**
 * What an option a vendor offers comes to. This version answers one request at a time: it sends `allow-once` and
 * `reject-once` only (`answerTo` in `domain/chat-log.ts`). The two `always` kinds are read so that a card can tell they
 * were offered; how far "always" reaches differs by vendor, and nothing here says how far, so the app does not send
 * them. An option of a kind the app does not know is `other`: it is never shown as agreeing and never sent either.
 */
export const OPTION_KINDS = ['allow-once', 'allow-always', 'reject-once', 'reject-always', 'other'] as const;

/**
 * How a card ended. `answered`: the vendor took the person's answer. `cancelled`: withdrawn, as when the turn is
 * stopped. `expired`: the connection it came on is gone, so it was never answered and nothing was done.
 * `unconfirmed`: an answer was sent and the connection went before the vendor said it had it: it may have been done.
 */
export const CARD_ENDS = ['answered', 'cancelled', 'expired', 'unconfirmed'] as const;
export type CardEnd = (typeof CARD_ENDS)[number];

/** Written from the project's folder and staying inside it: no root, no drive, no home, no step upward. */
export const inside = (path: string): boolean => !/^(?:[\\/]|~$|~[^\\/]*[\\/]|[A-Za-z]:)/.test(path) && !path.split(/[\\/]/).includes('..');
/** Whether a project's file can be told of by its path: one that cannot be shown as it is could be taken for another. */
export const canBeNamed = (path: string): boolean => path.length <= 1000 && plainLine(path) === path && inside(path);
/**
 * A file: its path from the project's folder when it is inside the project, its whole path when it is not. The chat
 * host works out which; a path said to be inside that could lead out of the project is refused here.
 */
const FILE = { path: Line(1000).min(1), inProject: z.boolean() };
/** The names the app gives those pictures (`project-picture.ts`): no other file is ever told of as one. */
const PAGE_PICTURE = /^pictures\/gemini-web-\d{4}-\d\d-\d\d-\d{1,3}\.(?:png|jpg|webp|gif)$/;
const staysInside = (file: { path: string; inProject: boolean }): boolean => !file.inProject || inside(file.path);
const STAYS_INSIDE = 'a path inside the project starts at the project and never climbs out of it';

/**
 * What a tool call, or a request to allow one, is about, in fields: the app writes the card's words from these itself.
 * All three can be null: a vendor does not always say, and the card then says it was not told what the call is about.
 */
const Subject = z.strictObject({
  file: z.strictObject(FILE).refine(staysInside, STAYS_INSIDE).nullable(),
  /** The other files of the same call, when it is about more than one. */
  also: z.array(z.strictObject(FILE).refine(staysInside, STAYS_INSIDE)).max(500).default([]),
  /** It is about more than can be shown here (too long, too many, characters that hide): nobody can allow what they were not shown whole. */
  partly: z.boolean().default(false),
  /** The command as it will run. For the card only: not kept on disk, not logged, not sent to the room. */
  command: Block(20000).nullable(),
  /** The address it fetches. For the card only, like the command. */
  url: Line(2000).regex(/^https?:\/\//).nullable(),
  /**
   * The tool that is to be used and what it is given, as that is written: for a tool of someone else's (`from`: whose),
   * and for one of the vendor's own that the other fields say nothing of. For the card only, like the command.
   */
  uses: z.strictObject({ tool: Line(200).min(1), from: Line(200).min(1).nullable(), given: Block(20000) }).optional(),
  /** What is to be agreed to is the plan the model has just written, in its message before this: with a yes the planning ends and the doing begins. */
  plan: z.literal(true).optional(),
  /** What is to be agreed to is that a seat of the board begins with its work, where the person has that asked first (`asks` of the seat): who would do it, and what. */
  begins: z.strictObject({ seatName: Line(24).min(1), vendor: z.enum(VENDORS), model: ModelId.nullable(), task: Block(20_000), /** The pictures the person sent along go to it as well. */ pictures: z.literal(true).optional(), /** Who takes over, in this order, where that one cannot. */ then: z.array(z.enum(VENDORS)).min(1).max(4).optional() }).optional(),
});
export type Subject = z.infer<typeof Subject>;

/** What goes with a message besides its words, at the most. */
export const ATTACHED_MOST = 10;
/**
 * The most a picture may weigh once the page has drawn it anew, in bytes. As many as can go out at once (these and those
 * from before, `picturesBefore`), written out as text, stay under the 32 MB a vendor may take of one request.
 */
export const PICTURE_BYTES_MOST = 1_500_000;
const PictureId = z.string().regex(/^[a-z0-9-]{1,64}$/);
/** The two forms every one of the four takes. */
export const PICTURE_TYPES = ['png', 'jpeg'] as const;
/** The forms in which a film of a model's is played: a `mov` is an `mp4` by another name. */
export const FILM_TYPES = ['mp4', 'webm'] as const;
/** The forms in which a picture of a model's is shown, or a film. */
export const SHOWN_TYPES = [...PICTURE_TYPES, 'webp', 'gif', ...FILM_TYPES] as const;
/** Whether what is shown is a film. */
export const isFilm = (type: (typeof SHOWN_TYPES)[number]): type is (typeof FILM_TYPES)[number] => FILM_TYPES.some((film) => film === type);
/** So many pictures and films of one message are shown, and of those a turn has made. */
export const SHOWN_MOST = 12;
const PICTURE = { is: z.literal('picture'), id: PictureId, type: z.enum(PICTURE_TYPES), /** What the person calls it. */ name: Line(200).min(1) };
/**
 * What goes with a message, as it is kept: a picture is the app's own copy, in the conversation's folder under its id; a
 * file or a folder stays where it is, and only its place is told, like the place of any other file.
 */
export const Attached = z.discriminatedUnion('is', [z.strictObject(PICTURE), z.strictObject({ is: z.literal('file'), ...FILE }).refine(staysInside, STAYS_INSIDE)]);
export type Attached = z.infer<typeof Attached>;
/** The same as the page sends it: a picture with all that is in it, and a file by the name it was handed over under (`hand` of the bridge), for the page never has its place. */
const Sent = z.discriminatedUnion('is', [
  z.strictObject({
    ...PICTURE,
    bytes: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 0 && bytes.length <= PICTURE_BYTES_MOST, 'a picture that is one, and not too heavy'),
    /** The file it is of, where it was one: what is asked for may be about that file, and not only about what is to be seen in it. */
    file: Id.optional(),
  }),
  z.strictObject({ is: z.literal('file'), id: Id }),
]);
export type Sent = z.infer<typeof Sent>;
/** A message says something, or something goes with it. */
const saysSomething = ({ text, attached }: { text: string; attached?: readonly unknown[] | undefined }): boolean => text !== '' || (attached?.length ?? 0) > 0;

/**
 * How much the person leaves to the models in a conversation, as Claude Code has it: `ask` before every change and
 * command; `edits` change the project's files without asking, and still ask for commands; `plan` looks and plans and
 * changes nothing; `auto` asks for nothing, and what is dangerous is stopped by the vendor's own check where it has one
 * (`HAS_CHECK` in `domain/mode.ts`). Every conversation begins with `ask`, and goes on as it was left when the app is opened again.
 */
export const MODES = ['ask', 'edits', 'plan', 'auto'] as const;
export type Mode = (typeof MODES)[number];

/** Which teammate, of those the leading model called on in this conversation, something comes from: the id of that call. Null: the leading model's own. */
const By = Id.nullable().default(null);

/** Why one who was to fill a seat did not: its vendor cannot be used just now, or it did not finish. */
export const PASSED_OVER = [...TROUBLES, 'timeout', 'failed'] as const;

/** How often each may speak while they talk something over with one another, once all have said by themselves what they think. */
export const TURNS_EACH = 2;
/** What the person may put in while they do: how often, and how much at a time. */
export const PUTS_MOST = 5;
export const PUT_MOST = 2000;
/** How much the person may say at a time to the one who leads while that is at work. */
export const PUT_IN_MOST = 20_000;

/** How long the question of a discussion may be. */
export const TOPIC_MOST = 4000;
/**
 * What a discussion came to, as the leading model put it together: what it advises, what all of them say, and, for each
 * thing they do not agree on, the ways there are, with who is for each and what speaks for and against it.
 */
export const Conclusion = z.strictObject({
  advice: Block(2000).min(1),
  agreed: z.array(Block(400).min(1)).max(8),
  differ: z
    .array(
      z.strictObject({
        about: Block(400).min(1),
        ways: z
          .array(z.strictObject({ name: Line(80).min(1), who: z.array(z.enum(VENDORS)).max(VENDORS.length), good: z.array(Block(400).min(1)).max(4), bad: z.array(Block(400).min(1)).max(4), /** The leading model would take this one. */ advised: z.boolean() }))
          .min(2)
          .max(3),
      }),
    )
    .max(4),
});
export type Conclusion = z.infer<typeof Conclusion>;
export const TALK_STATES = ['talking', 'summing', 'done', 'stopped', 'nobody'] as const;

const BASE = {
  v: z.literal(1),
  chat: ChatId,
  /** One life of the vendor's program for this conversation. A card is answered over the connection it came on, or not at all. */
  connection: Id,
  /** Its place among the events of its connection. */
  seq: z.number().int().nonnegative(),
  /** The app's own number of the turn, one more each time. Null for what belongs to no turn. */
  turn: z.number().int().positive().nullable(),
  at: Time,
  /** True for what a vendor sends again when a conversation is taken up again: not drawn, acted or told a second time. */
  replay: z.boolean(),
};
const event = <const T extends string, S extends z.ZodRawShape>(type: T, shape: S) => z.strictObject({ ...BASE, type: z.literal(type), ...shape });

const Events = z.discriminatedUnion('type', [
  /** `asleep`: the program was closed after a while with nothing to do, and starts again with the next message. */
  event('connection', { state: z.enum(['starting', 'ready', 'asleep', 'closed', 'unavailable']), trouble: z.enum(TROUBLES).nullable() }),
  event('session', {
    vendorSession: SafeId.nullable(),
    model: ModelId.nullable(),
    models: z.array(z.strictObject({ id: ModelId, label: Line(80) })).max(100),
    /** The vendor's own record has turns the app never saw: the conversation went on somewhere else. */
    changedOutside: z.boolean(),
  }),
  /**
   * `prompt`: the id of the person's message this turn answers. `inTerminal`: it was said in the vendor's own program, in
   * a terminal, and is here as what was said and answered: what was done in it is not told. `late`: that came here only
   * after more had been said in the chat; `known`: in the vendor's conversation that it goes on with; `apart`: in
   * another one, so that it knows nothing of it. `heard`: in which terminal of the app's it was heard, and the how many-th
   * thing said there it is, where that is how it came here: so the record itself tells how far it has it.
   */
  event('turn-started', { prompt: Id, inTerminal: z.literal(true).optional(), late: z.enum(['known', 'apart']).optional(), heard: z.strictObject({ terminal: Id, place: z.number().int().positive() }).optional() }),
  /** Stop was pressed and the vendor has not said it stopped yet. What still comes for this turn is dropped. */
  event('turn-stopping', {}),
  /** A turn's end is also the end of its messages: one still being written when its turn ends is whole as it stands. */
  event('turn-ended', { reason: z.enum(TURN_ENDS), trouble: z.enum(TROUBLES).nullable() }),
  event('message-started', { message: Id }),
  event('text', { message: Id, text: z.string().min(1).max(200_000) }),
  /** The model is thinking. What it thinks is never passed on. */
  event('thinking', {}),
  /** Before the person's words go out the app looks at the project's files, to be able to put them back (`contracts/undo.ts`), and that takes a moment. `over`: it has. */
  event('remembering', { over: z.boolean() }),
  /** `outputs`: pictures and files the answer made. A place kept for them; nothing fills it yet. */
  event('message-completed', { message: Id, outputs: z.array(z.strictObject({ ...FILE, kind: z.enum(['image', 'file']) }).refine(staysInside, STAYS_INSIDE)).max(100) }),
  /**
   * Pictures and films of the models' that are shown in the chat, each the app's own copy, kept with the conversation
   * like a picture of the person's. `message`: the one whose words show them (`written`: the place as it stands there); null: the turn
   * made them in the project, and nothing said showed them. `more`: so many besides those.
   */
  event('pictures', {
    message: Id.nullable(),
    pictures: z.array(z.strictObject({ id: PictureId, type: z.enum(SHOWN_TYPES), name: Line(200).min(1), written: Line(1000).min(1).nullable() })).min(1).max(SHOWN_MOST),
    more: z.number().int().nonnegative(),
    /** Some of them were made in this turn, and are in the person's documents as well (`storage/works.ts`). */
    works: z.literal(true).optional(),
  }),
  /**
   * A tool call as it now is, whole each time: the first event for a `call` shows it and later ones take its place, so
   * an adapter whose vendor sends only what changed fills in the rest from what it sent before. `done` is "it ended",
   * `failed` "it ended and the vendor said in error". Neither says a check passed: `passed` is true only when the
   * vendor said so in so many words, and a check that ended with no word on its result has passed nothing.
   */
  event('tool', { call: Id, name: z.string().regex(/^[\w.:-]{1,120}$/).nullable(), kind: z.enum(TOOL_KINDS), status: z.enum(['running', 'done', 'failed', 'cancelled']), passed: z.boolean(), subject: Subject, /** What the helper that the call sends out is to do, in the model's own few words: for the room, and not kept on disk. */ sends: TaskLine.optional(), by: By }),
  event('permission', {
    request: Id,
    call: Id.nullable(),
    kind: z.enum(TOOL_KINDS),
    subject: Subject,
    options: z
      .array(z.strictObject({ id: Id, kind: z.enum(OPTION_KINDS), /** The vendor's words, for `other` only: the app has its own for the rest. */ label: Line(80).nullable() }))
      .min(1)
      .max(12),
    by: By,
  }),
  event('permission-resolved', { request: Id, end: z.enum(CARD_ENDS), option: Id.nullable() }),
  /** The model asks the person something: not a request to allow anything. */
  event('question', {
    request: Id,
    items: z
      .array(z.strictObject({ id: Id, text: Block(4000).min(1), options: z.array(z.strictObject({ id: Id, label: Line(200).min(1) })).max(12), many: z.boolean() }))
      .min(1)
      .max(8),
    by: By,
  }),
  event('question-resolved', { request: Id, end: z.enum(CARD_ENDS) }),
  event('files-changed', { files: z.array(z.strictObject({ ...FILE, change: z.enum(['added', 'modified', 'deleted']) }).refine(staysInside, STAYS_INSIDE)).max(2000) }),
  /**
   * The project's files that are other than before the turn, now it is over, whoever changed them: found by looking, not
   * by what a vendor said. `more`: so many besides those named, all of them where none can be. `kept`: whether what they were is kept, and if not, why;
   * then it is only known which files calls were said to have changed, and not how (`change`: null), or merely that
   * something was done that may have changed some.
   */
  event('turn-files', {
    files: z
      .array(z.strictObject({ path: FILE.path, change: z.enum(['added', 'modified', 'deleted']).nullable(), by: z.enum(CHANGED_BY) }).refine(({ path }) => inside(path), STAYS_INSIDE))
      .max(FILES_LISTED),
    more: z.number().int().nonnegative(),
    kept: z.enum(KEPT_ON_RECORD),
  }),
  /**
   * A teammate the leading model called on, as it now is, whole each time: which seat of the board, who fills it, and
   * how far it is. `waiting`: as many as can work at once are at work. `passedOver`: who was to fill the seat before
   * this one and could not. `task` and `answer` are what was asked and what came back, for the person to read.
   */
  event('teammate', {
    ask: Id,
    seat: SeatId,
    seatName: Line(24).min(1),
    vendor: z.enum(VENDORS),
    model: ModelId.nullable(),
    effort: z.enum(EFFORTS).nullable(),
    state: z.enum(['waiting', 'working', 'done', 'failed', 'stopped']),
    passedOver: z.array(z.strictObject({ vendor: z.enum(VENDORS), model: ModelId.nullable(), why: z.enum(PASSED_OVER) })).max(8),
    task: Block(20_000),
    answer: Block(200_000).nullable(),
  }),
  /**
   * A question talked over by several at once (「一起討論」), as it now is, whole each time. Each who speaks in it is told of by
   * the `teammate` events of the call that `voices` names, which come after this one: what they are asked, whether they
   * are ready, and what they say. `meeting`: the person called it together (「開會」); otherwise the leading model did, in
   * the middle of its work. `talking`: each thinks for itself, `summing`: the leading one puts it together. `nobody`: not
   * one of them could say anything. `voices` are in the order they spoke. `round` 1: each by itself; from 2 on they have
   * heard each other. `mutual`: they answer one another, one at a time, and `puts` is what the person put in, each after
   * the call it came after. (Where that is not said, those of the second round spoke at once: until 0.43.0.)
   */
  event('discussion', {
    talk: Id,
    meeting: z.boolean(),
    topic: Block(TOPIC_MOST).min(1),
    state: z.enum(TALK_STATES),
    voices: z.array(z.strictObject({ ask: Id, round: z.number().int().min(1).max(9) })).max(40),
    mutual: z.literal(true).optional(),
    puts: z.array(z.strictObject({ after: Id, text: Block(PUT_MOST).min(1) })).max(PUTS_MOST).optional(),
    /** With `done`; null there too when the leading one put it in its own words in place of this form. */
    conclusion: Conclusion.nullable(),
  }),
  /** The leading model worked out another division of the work for the person to look at (「提議」): nothing goes by it until they keep it; null: a meeting was to come to one, and came to none. */
  event('board-proposed', { proposal: Proposal.nullable() }),
  /** A few changes to the board in use, for the person to tick; null: a meeting was to come to some, and nobody said any. */
  event('changes-proposed', { better: Better.nullable() }),
  /** What the person wants said at another time, as they told the one who leads: arranged once they press the button for it. One put right in the same turn takes the place of the one before. */
  event('later-proposed', { laters: Laters }),
  /**
   * What the person says to the one who leads while that is at work, as it now is, whole each time. `waiting`: it is taken
   * up once the step under way is over; a turn that ends before that has not heard it. `moved`: it came too late for this
   * turn, or could not be put in, and goes out some other way: here it is as if it had not been said.
   */
  event('put-in', { word: Id, text: Block(PUT_IN_MOST).min(1), state: z.enum(['waiting', 'heard', 'moved']) }),
  /** Another of the app's conversations has changed files that this one has looked at or changed itself: what is known here of them is out of date. */
  event('clash', { other: ChatId, files: z.array(z.strictObject(FILE).refine(staysInside, STAYS_INSIDE)).min(1).max(50) }),
  /** The model's plan, when its vendor sends one: the whole list each time. */
  event('plan', { steps: z.array(z.strictObject({ text: Line(400).min(1), status: z.enum(['pending', 'doing', 'done']) })).max(100) }),
  event('usage', { inputTokens: z.number().int().nonnegative().nullable(), outputTokens: z.number().int().nonnegative().nullable() }),
  /** The mode was changed by the vendor's program: it does not have the one that was wanted (`refused`), the plan was agreed to (`planned`), or it has begun to plan by itself. Or by the app: `auto` was chosen with a lead whose own check looked at each step, and the new one has none (`new-lead`). */
  event('mode', { mode: z.enum(MODES), why: z.enum(['refused', 'planned', 'planning', 'new-lead', 'moved']) }),
  /** What the person may say next, as the vendor's program guesses it once a turn is over: for the empty field alone. */
  event('next', { text: Line(200).min(1) }),
  /** What the program of the one who leads can be told to do with a slash and a name, as it says itself: its skills, and what it does by itself. All of them each time. */
  event('commands', { vendor: z.enum(VENDORS), commands: z.array(Command).max(COMMANDS_MOST) }),
  /** How much of each allowance is used, and when it was learned: one that is old is shown as not known. */
  event('quota', { windows: z.array(z.strictObject({ id: z.string().regex(/^[\w.:-]{1,64}$/), usedPct: z.number().min(0).max(100), resetsAt: Time.nullable() })).max(8), fetchedAt: Time }),
]);

const OUTSIDE_A_TURN: ReadonlySet<string> = new Set(['connection', 'session', 'quota', 'mode', 'next', 'commands']);

export const ChatEvent = Events.superRefine((e, ctx) => {
  const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (e.turn === null && !e.replay && !OUTSIDE_A_TURN.has(e.type)) wrong(`\`${e.type}\` belongs to a turn`);
  if (e.type === 'connection' && (e.state === 'unavailable') !== (e.trouble !== null)) wrong('`trouble` says why a connection is unavailable, and only then');
  if (e.type === 'turn-ended' && e.trouble !== null && e.reason !== 'failed') wrong('`trouble` on a turn\'s end says why it failed');
  if (e.type === 'permission') {
    if (e.options.some((option) => (option.kind === 'other') !== (option.label !== null))) wrong('an option has the vendor\'s words only when the app has none of its own');
    if (new Set(e.options.map((option) => option.id)).size !== e.options.length) wrong('each option has its own id');
  }
  if (e.type === 'question') {
    // An answer names what it answers and what it picks by these ids: two alike could not be told apart.
    if (new Set(e.items.map((item) => item.id)).size !== e.items.length) wrong('each thing asked has its own id');
    if (e.items.some((item) => new Set(item.options.map((option) => option.id)).size !== item.options.length)) wrong('each option of a thing asked has its own id');
  }
  if (e.type === 'turn-files' && e.files.some((file) => (file.change === null) !== (e.kept !== 'yes' && e.kept !== 'original'))) wrong('what was done to a file is known when what it was is kept, and only then');
  if (e.type === 'pictures' && e.pictures.some((one) => (one.written === null) !== (e.message === null))) wrong('a picture has its place in the words of a message, or in none');
  if (e.type === 'turn-files' && e.kept === 'yes' && e.files.length + e.more === 0) wrong('where nothing is different there is nothing to tell');
  if (e.type === 'discussion' && e.conclusion !== null && e.state !== 'done') wrong('what a discussion came to is known at its end');
  if (e.type === 'permission-resolved' && e.option !== null && e.end !== 'answered' && e.end !== 'unconfirmed') wrong('only an answer names an option');
  if (e.type === 'tool' && e.passed && !(e.kind === 'verify' && e.status === 'done')) wrong('`passed` is only for a check that ended and was said to have passed');
});
export type ChatEvent = z.infer<typeof ChatEvent>;
export type ChatEventOf<T extends ChatEvent['type']> = Extract<ChatEvent, { type: T }>;

/** Throws when `raw` is not a chat event. */
export const parseChatEvent = (raw: unknown): ChatEvent => ChatEvent.parse(raw);

/** What the person answered to a question: for each thing asked, the options picked and what they wrote. */
const Answers = z
  .array(z.strictObject({ item: Id, picked: z.array(Id).max(12), text: z.string().max(20_000).nullable() }))
  .max(8)
  // One answer to each thing asked: two answers to one that takes a single pick would be two picks.
  .refine((answers) => new Set(answers.map((given) => given.item)).size === answers.length, 'each thing asked is answered once');

/** What a meeting can be to come to besides what they think. */
export const MEETS_ABOUT = ['board', 'better'] as const;
export type MeetsAbout = (typeof MEETS_ABOUT)[number];

/**
 * What the screen asks of the chat host. An answer names the connection and the turn its card came on: the host takes
 * it once, and only while both are still the ones in being.
 */
export const ChatCommand = z.discriminatedUnion('type', [
  /**
   * Start the vendor's program for a conversation, or take the conversation up again when `vendorSession` is given.
   * `turns`: how many turns the conversation has had. The host keeps nothing between two lives of the app, and the next
   * turn must be one more than the last on record.
   */
  z.strictObject({ type: z.literal('open'), chat: ChatId, vendor: z.enum(VENDORS), folder: z.string().min(1).max(1000), vendorSession: SafeId.nullable(), model: ModelId.nullable(), effort: z.enum(EFFORTS).nullable().default(null), turns: z.number().int().nonnegative() }),
  /** `mode`: as in `set-mode`, the way the screen showed it when the message was sent; it holds from this message on. Left out: as it was.
   * `modeFor`: who was to lead then, as far as the screen knew: chosen for that one, `auto` holds though nobody checks its steps.
   * `lead`: the person has this one answer it, whoever the board has lead. `meeting`: the person calls these together to
   * talk it over before the leading one puts together what they say (「開會」); the leading one may be one of them, and then says what it thinks like the others first.
   * `mutual`: they answer one another until they agree; otherwise each says once what it thinks.
   * `about`: what a meeting is to come to besides what they think: a proposed board, or a few changes to the one in use.
   * `instead`: the person's last message, which this one takes the place of; what went with that goes with this one as well, unless it is said what does (`attached`).
   * `anew`: that message failed for something else has this vendor's own conversation open. It is let go of: the vendor begins another, and is told all that was said. */
  z.strictObject({ type: z.literal('send'), chat: ChatId, message: Id, text: z.string().max(400_000), attached: z.array(Sent).max(ATTACHED_MOST).optional(), mode: z.enum(MODES).optional(), modeFor: z.enum(VENDORS).optional(), lead: z.enum(VENDORS).optional(), meeting: z.array(z.enum(VENDORS)).min(1).max(VENDORS.length).optional(), mutual: z.literal(true).optional(), about: z.enum(MEETS_ABOUT).optional(), instead: Id.optional(), anew: z.enum(VENDORS).optional() })
    // One said once more has with it what went with it then.
    .refine((one) => saysSomething(one) || one.anew !== undefined, 'a message says something')
    .refine(({ instead, anew }) => anew === undefined || instead !== undefined, 'only a message that failed is said to a new conversation')
    .refine(({ meeting, about, mutual }) => (about === undefined && mutual === undefined) || meeting !== undefined, 'only a meeting is to come to something, or is held one way or another')
    .refine(({ instead, meeting }) => instead === undefined || meeting === undefined, 'a changed message calls no meeting'),
  z.strictObject({ type: z.literal('stop'), chat: ChatId, turn: z.number().int().positive() }),
  /** The person waits no longer for those who still think in the discussion under way: it is put together with what there is. */
  z.strictObject({ type: z.literal('enough'), chat: ChatId, turn: z.number().int().positive() }),
  /** The person puts in a word. `talk`: while the others talk it over, whoever speaks next hears it; `lead`: while the one who leads is at work, with its next step. */
  z.strictObject({ type: z.literal('put-in'), chat: ChatId, turn: z.number().int().positive(), to: z.enum(['talk', 'lead']), text: Block(PUT_IN_MOST).refine((text) => text.trim() !== '', 'it says something') }),
  z.strictObject({ type: z.literal('answer-permission'), chat: ChatId, connection: Id, turn: z.number().int().positive(), request: Id, option: Id }),
  z.strictObject({
    type: z.literal('answer-question'),
    chat: ChatId,
    connection: Id,
    turn: z.number().int().positive(),
    request: Id,
    answers: Answers,
  }),
  z.strictObject({ type: z.literal('set-model'), chat: ChatId, model: ModelId }),
  /** The person has made changes to their board that a turn of it came to, or taken them back: only that it is so is kept here. */
  z.strictObject({ type: z.literal('changes-applied'), chat: ChatId, applied: Applied }),
  /** For the conversation and the teammates called on in it, from now on. `for`: who was to lead next as far as the screen knew, whoever has led so far: chosen for that one, `auto` is not left to another whose steps nobody checks. */
  z.strictObject({ type: z.literal('set-mode'), chat: ChatId, mode: z.enum(MODES), for: z.enum(VENDORS).optional() }),
  z.strictObject({ type: z.literal('close'), chat: ChatId }),
]);
export type ChatCommand = z.infer<typeof ChatCommand>;
export const parseChatCommand = (raw: unknown): ChatCommand => ChatCommand.parse(raw);

/** The longest name of a conversation. */
export const TITLE_MOST = 120;
/** Every line says whose it is: a line that got into another conversation's record is told apart by it. */
const KEPT = { v: z.literal(1), at: Time, chat: ChatId };
const Project = z.strictObject({ key: Id, label: z.string().min(1).max(120) });

/** For the screen of the moment, and in no record: a model's thinking, figures that are asked for afresh, and how much is left to the models. */
export const NEVER_KEPT: ReadonlySet<ChatEvent['type']> = new Set(['thinking', 'remembering', 'usage', 'quota', 'mode', 'next', 'commands']);

/**
 * An event as a conversation's record holds it (`kept` in `domain/chat-log.ts` makes one). The record refuses anything
 * else: what the vendor only sent again, a model's thinking, figures that are asked for afresh, and any command or
 * address, which are for the card on screen alone.
 */
export const KeptEvent = ChatEvent.superRefine((e, ctx) => {
  const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (e.replay) wrong('what a vendor sent again is not kept');
  if (NEVER_KEPT.has(e.type)) wrong(`\`${e.type}\` is not kept`);
  if ((e.type === 'tool' || e.type === 'permission') && (e.subject.command !== null || e.subject.url !== null)) wrong('a command or an address is not kept');
  if (e.type === 'tool' && e.sends !== undefined) wrong('what a helper is to do is not kept');
});

/** Which card an answer is to: a card is its connection, its turn and its request together. Each connection numbers its requests afresh. */
const CARD = { connection: Id, turn: z.number().int().positive(), request: Id };

/**
 * One line of a conversation's record on disk, which is only ever added to. What the person does is written before it
 * is sent (`prompt`, the two answers), so after a crash the record says what may have gone out.
 */
const Records = z.discriminatedUnion('type', [
  z.strictObject({ ...KEPT, type: z.literal('created'), vendor: z.enum(VENDORS), project: Project.nullable(), folder: z.string().min(1).max(1000) }),
  z.strictObject({ ...KEPT, type: z.literal('renamed'), title: Line(TITLE_MOST).min(1) }),
  /** All that stands before this was said in another conversation, called `title` then, and is here as a copy (「從這裡另開對話」). In a branch of a branch the last one counts. */
  z.strictObject({ ...KEPT, type: z.literal('branched'), title: Line(TITLE_MOST).min(1) }),
  /** From here on this one leads the conversation: what the vendor names it is another name, or none yet. */
  z.strictObject({ ...KEPT, type: z.literal('led'), vendor: z.enum(VENDORS) }),
  /** All that was said so far went to this one outside of a turn: before a terminal was opened with its program. */
  z.strictObject({ ...KEPT, type: z.literal('handed'), vendor: z.enum(VENDORS) }),
  /** `instead`: the message of the person's that this one takes the place of: they changed it. `meeting`: it calls one, whatever came of it, or has another one lead one to its end; `called`: whom, `about`: over what, where that is the division of the work, and `mutual`: they are to answer one another. */
  z.strictObject({ ...KEPT, type: z.literal('prompt'), message: Id, text: z.string().max(400_000), attached: z.array(Attached).max(ATTACHED_MOST).optional(), instead: Id.optional(), meeting: z.literal(true).optional(), called: z.array(z.enum(VENDORS)).min(1).max(VENDORS.length).optional(), about: z.enum(MEETS_ABOUT).optional(), mutual: z.literal(true).optional(), /** From here on this vendor has another conversation of its own than before. */ anew: z.enum(VENDORS).optional() }).refine(saysSomething, 'a message says something'),
  /**
   * A message that started no turn. `failed`: the host said it could not take it. `unsure`: the app went down before
   * the host said anything, so it may or may not have gone out; it is never sent again by itself.
   */
  z.strictObject({ ...KEPT, type: z.literal('prompt-state'), message: Id, state: z.enum(['failed', 'unsure']) }),
  /** `byItself`: the app's own answer, given because the person has files in the project changed without asking. */
  z.strictObject({ ...KEPT, type: z.literal('answer-permission'), ...CARD, option: Id, byItself: z.literal(true).optional() }),
  z.strictObject({ ...KEPT, type: z.literal('answer-question'), ...CARD, answers: Answers }),
  /** What a turn came to for the board was made to it by the person, or taken back: the last one of a turn is how it is. */
  z.strictObject({ ...KEPT, type: z.literal('changes-applied'), applied: Applied }),
  /** The person has put these files back to how they were before a turn (`back`), or to how it left them (`forth`): the model is told with their next message. */
  z.strictObject({ ...KEPT, type: z.literal('files-put'), way: z.enum(['back', 'forth']), files: z.array(FILE.path.refine(inside, STAYS_INSIDE)).min(1).max(FILES_LISTED) }),
  /** The person had this picture made on Gemini's page on the web, where a turn could not make one (`turn`). `file`: where it was put in the project's folder; null: it could not be put there, and is with the conversation alone. The model is told with their next message. */
  z.strictObject({ ...KEPT, type: z.literal('page-picture'), turn: z.number().int().positive(), picture: z.strictObject({ id: PictureId, type: z.enum(SHOWN_TYPES).exclude(FILM_TYPES), name: Line(200).min(1) }), file: z.string().regex(PAGE_PICTURE).nullable(), /** It is in the person's documents as well. */ works: z.literal(true).optional() }),
  /** The model was told of all of those, files and pictures: the message that says so went out. Where it came to nothing before the model did anything, it is told anew (`sinceTold`). */
  z.strictObject({ ...KEPT, type: z.literal('files-told') }),
  z.strictObject({ ...KEPT, type: z.literal('event'), event: KeptEvent }),
]);
export const ChatRecord = Records.superRefine((record, ctx) => {
  if (record.type === 'event' && record.event.chat !== record.chat) ctx.addIssue({ code: 'custom', message: 'an event is kept in its own conversation\'s record' });
});
export type ChatRecord = z.infer<typeof ChatRecord>;
export const parseChatRecord = (raw: unknown): ChatRecord => ChatRecord.parse(raw);

/** What the list of conversations shows of one, kept beside its record so the list needs no record read. */
export const ChatSummary = z.strictObject({
  v: z.literal(1),
  chat: ChatId,
  /** The one who leads it now; and `vendorSession`, `model`: what that one calls it, and is. */
  vendor: z.enum(VENDORS),
  project: Project.nullable(),
  folder: z.string().min(1).max(1000),
  /** The name the person gave it, else the start of their first message, else null. */
  title: Line(TITLE_MOST).min(1).nullable(),
  createdAt: Time,
  lastAt: Time,
  vendorSession: SafeId.nullable(),
  model: ModelId.nullable(),
  /** The number of the last turn, 0 before the first; and how that turn ended, null while there is none or it has no end on record. */
  turns: z.number().int().nonnegative(),
  ended: z.enum(TURN_ENDS).nullable(),
  /** How much of the record this was made from, in lines and in bytes. The record only grows: a summary of fewer bytes than the record has is out of date. */
  records: z.number().int().positive(),
  bytes: z.number().int().positive(),
});
export type ChatSummary = z.infer<typeof ChatSummary>;
export const parseChatSummary = (raw: unknown): ChatSummary => ChatSummary.parse(raw);
