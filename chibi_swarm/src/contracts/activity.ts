import * as z from 'zod';
import { hasAddress, hasWholePath, looksLikeCommand, PLAIN_ID, plainLine, TASK_MOST } from './plain-text.ts';

/**
 * One thing an AI tool did, in the one form every part of the app reads (format 3). Three sources write it: the hooks
 * of the tools' own programs, the app's chat, and the test office. A source fills in what it was told and leaves the
 * rest null: nothing here is guessed. In particular a tool that ended, or a turn that ended, has not passed anything;
 * `passed` is true only when the source said so in so many words.
 *
 * Nothing of the person's disk or accounts is in an event: a project is a key and a bare folder name, an account is a
 * key, every id is letters, digits and a few marks (a source gives a vendor's id that is anything else a stand-in,
 * `plainId`), and the one sentence shown has no whole path in it and is no command. And what a vendor only sends again
 * when a conversation is taken up again never becomes an event: its source drops it.
 */

export const VENDORS = ['claude', 'gpt', 'gemini', 'grok'] as const;
export type Vendor = (typeof VENDORS)[number];

/** What a tool call does, as far as the office tells calls apart. `verify` is a command that tests, builds or checks. */
export const TOOL_KINDS = ['read', 'search', 'web', 'edit', 'shell', 'verify', 'agent', 'ask', 'other'] as const;
export type ToolKind = (typeof TOOL_KINDS)[number];

/** What a helper is sent out for, as far as that is told apart (`taskKindOf`). `mend` is to find or put right what is wrong, `text` to write, sum up or translate one. */
export const TASK_KINDS = ['review', 'test', 'mend', 'plan', 'picture', 'text', 'make', 'find'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

/**
 * `ask.open`: the person must allow something or answer a question; `ask.close`: that is over.
 * `agent.start` and `agent.end`: a helper (a subagent, or another vendor's tool this one started) came and went.
 * `alive`: still at it, nothing new to show. `unknown`: the source lost track (after sleep, or a line it could not read).
 */
export const ACTIVITY_KINDS = ['session.start', 'session.end', 'turn.start', 'turn.end', 'tool.start', 'tool.update', 'tool.end', 'ask.open', 'ask.close', 'agent.start', 'agent.end', 'alive', 'unknown'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** How something ended. `ok` is "ended in the ordinary way", never "the work is right". */
export const OUTCOMES = ['ok', 'failed', 'interrupted', 'cancelled', 'rate-limited', 'unknown'] as const;
export type Outcome = (typeof OUTCOMES)[number];

const ENDS: ReadonlySet<ActivityKind> = new Set(['turn.end', 'tool.end', 'agent.end']);

/** An id: the app's own, or a vendor's when it is plain. No path, no address and no sentence fits in one. */
const Id = z.string().regex(PLAIN_ID);
const Time = z.iso.datetime({ offset: true });
/** A key the app makes itself: letters, digits and a few marks, so nothing of a path, a name or an address fits in it. */
const Key = z.string().regex(/^[\w.:-]{1,80}$/);
/** A folder's bare name: on one line, and no part of a path. */
const FolderName = z
  .string()
  .min(1)
  .max(120)
  .refine((name) => plainLine(name) === name && !/[\\/]/.test(name), 'a folder goes by its bare name');
/** A model's own id, when it is a plain one: anything else is left out, not shown. */
const ModelId = z.string().regex(/^[\w.:-]{1,64}$/);

/** One plain sentence with nothing private in it. */
const Sentence = (most: number) =>
  z
    .string()
    .min(1)
    .max(most)
    .refine((text) => text.length <= most && plainLine(text) === text && !hasWholePath(text) && !hasAddress(text) && !looksLikeCommand(text), 'the sentence is one line with no whole path and no mail address in it, and is not a command');
/** What a helper is to do, in the few words of the model that sent it (`taskLine` makes them), or in the app's own (`taskWords`). */
export const TaskLine = Sentence(TASK_MOST);

const Tool = z.strictObject({
  /** The vendor's own id of the call: what ties its start, its end and a request to allow it together. */
  call: Id.nullable(),
  /** The tool's name as the vendor gave it. Used to match events of one tool when there is no `call`; never shown. */
  name: z.string().regex(/^[\w.:-]{1,120}$/).nullable(),
  kind: z.enum(TOOL_KINDS),
  /** The id of the background work the call started, when it started one. */
  background: Id.nullable(),
  /** True only when the source itself says a hook stopped the call before it ran. */
  blocked: z.boolean(),
});

const Ask = z.strictObject({
  id: Id,
  /** `approval`: may I do this; `question`: the model asks the person something. */
  kind: z.enum(['approval', 'question']),
  /** The call it is about, when there is one, and that call's tool name. */
  call: Id.nullable(),
  tool: z.string().regex(/^[\w.:-]{1,120}$/).nullable(),
  /** On `ask.close`, how it ended: the person answered (either way), or it was withdrawn. Null on `ask.open`. */
  closed: z.enum(['answered', 'cancelled']).nullable(),
  /**
   * True for a bare notice that something waits for the person, which says nothing of what. It stands for the request
   * it came with, and is no second request: heard beside one, it is that one said again.
   */
  notice: z.boolean(),
});

export const ActivityEvent = z
  .strictObject({
    v: z.literal(3),
    /** The same for the same happening however often it is read: what a replay or a second reader is recognised by. */
    id: Id,
    /** Who told the app. */
    source: z.enum(['hook', 'chat', 'test-office']),
    /** Where the work runs: a tool the person started outside the app, the app's terminal, or the app's chat. */
    origin: z.enum(['external', 'terminal', 'chat']),
    /** When it happened, by the source's clock; when the app read it; and its place in its source's own stream. */
    at: Time,
    receivedAt: Time,
    seq: z.number().int().nonnegative(),

    /** The project's folder as an opaque key and its bare folder name. The path itself is never in an event. */
    project: z.strictObject({ key: Key, label: FolderName }).nullable(),
    /** Which of the person's accounts, as a key the app makes for it. Never the account's own name or address. */
    account: Key.nullable(),
    /** Whose character does the work. */
    vendor: z.enum(VENDORS),
    /** The vendor whose chat or terminal this work was started from, when it was started from one. */
    owner: z.enum(VENDORS).nullable(),
    model: ModelId.nullable(),
    appSession: Id.nullable(),
    vendorSession: Id.nullable(),
    /** The app's own key for the one doing it: a session's main agent, one subagent, or one tool started for another. */
    actor: Id,
    parent: Id.nullable(),
    role: z.enum(['controller', 'delegate', 'subagent']),
    /** The seat on the workflow board this work fills, when that is known. */
    seat: Id.nullable(),

    kind: z.enum(ACTIVITY_KINDS),
    /**
     * Which turn of its session this is of, when its source says. A source that counts its turns writes the count, in
     * digits and nothing else (`7`): such turns are in order, and news of one lower than the highest heard of is taken
     * for late, however long ago that turn was. Any other id only tells one turn from another.
     */
    turn: Id.nullable(),
    tool: Tool.nullable(),
    ask: Ask.nullable(),
    outcome: z.enum(OUTCOMES).nullable(),
    passed: z.boolean(),
    /**
     * On a turn's end: the background work still running that the turn's result waits on, none being an empty list.
     * On a helper's end: the background work it started that is still running. Null when the source did not say (what
     * was known to be running is then taken to be running still), and on everything else.
     */
    pending: z.array(Id).max(200).nullable(),
    /** For work one vendor does for another: the background work it runs as, once that is known. */
    job: Id.nullable(),
    /** One plain sentence with nothing private in it, or null. */
    summary: Sentence(200).nullable(),
    /** On a subagent's coming, or on word that it is there: what it is to do. Not there when nobody said. */
    does: TaskLine.optional(),
  })
  .superRefine((e, ctx) => {
    const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (e.kind.startsWith('tool.') !== (e.tool !== null)) wrong('`tool` goes with the tool kinds, and only with them');
    if (e.kind.startsWith('ask.') !== (e.ask !== null)) wrong('`ask` goes with the ask kinds, and only with them');
    if (e.ask !== null && (e.kind === 'ask.close') !== (e.ask.closed !== null)) wrong('`ask.closed` is set on `ask.close`, and only there');
    if (ENDS.has(e.kind) !== (e.outcome !== null)) wrong('`outcome` is set when a turn, a tool or a helper ends, and only then');
    if (e.passed && !(e.kind === 'tool.end' && e.tool?.kind === 'verify' && e.outcome === 'ok')) wrong('`passed` is only for a check that ended and said it passed');
    if (e.role === 'subagent' && e.parent === null) wrong('a subagent has a parent');
    if (e.ask?.notice === true && (e.ask.call !== null || e.ask.tool !== null)) wrong('a notice names no call and no tool');
    if (e.pending !== null && e.kind !== 'turn.end' && e.kind !== 'agent.end') wrong('`pending` is said when a turn or a helper ends, and only then');
    if (e.does !== undefined && (e.role !== 'subagent' || (e.kind !== 'agent.start' && e.kind !== 'alive'))) wrong('`does` is said of a subagent as it comes or is there');
    if (e.job !== null && e.role !== 'delegate') wrong('`job` is for work done for another vendor');
    if (e.source === 'chat' && (e.origin !== 'chat' || e.appSession === null)) wrong('an event from the chat belongs to one of the app\'s conversations');
  });

export type ActivityEvent = z.infer<typeof ActivityEvent>;

/** Throws when `raw` is not an event of this format. */
export function parseActivityEvent(raw: unknown): ActivityEvent {
  return ActivityEvent.parse(raw);
}
