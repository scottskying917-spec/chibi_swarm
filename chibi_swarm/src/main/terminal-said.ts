import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import * as z from 'zod';
import { VENDORS } from '../contracts/activity.ts';
import { EFFORTS } from '../contracts/board.ts';
import type { Exchange, HostAnswers, HostAsk, HostProject } from '../contracts/host.ts';
import { exchangesOf, type SaidLine } from '../domain/said-there.ts';
import { patiently, writeSafely } from '../storage/safe-file.ts';

/**
 * Brings what is said in the terminals into the conversations they belong to: when the person turns back to the chat,
 * when the terminal is over, and, for what was cut off by the end of the app, at its next start. One in which a new
 * conversation was begun gets one of the app's own as soon as something was said there. A terminal in which nothing
 * happened since the last time is not looked into.
 */

/** The settings that Claude Code is started with in a terminal, so that what is said there is heard. */
export const settingsOf = (folder: string, terminal: string): string => join(folder, `${terminal}.settings.json`);
/** How long a terminal says nothing before its model is taken to be done, where only that tells. */
export const QUIET_MS = 1500;
/** What was left of an earlier life of the app and could not be brought in is let go of after so long. */
const LEFT_MS = 7 * 24 * 60 * 60 * 1000;
/** The same of what could not be read, or waits for the person's word: neither is a failure of what was said. */
const KEPT_MS = 30 * 24 * 60 * 60 * 1000;

const Kept = z.strictObject({
  v: z.literal(1),
  project: z.strictObject({ key: z.string().min(1), label: z.string().min(1), folder: z.string().min(1) }),
  /** The conversation it belongs to; null: there is none yet. */
  chat: z.string().min(1).nullable(),
  vendor: z.enum(VENDORS),
  session: z.string().min(1),
  model: z.string().nullable(),
  effort: z.enum(EFFORTS).nullable(),
  /** When it was opened: what was said in the chat after that was said after all that was said here. */
  since: z.number(),
  /** How much of what the hook has heard there is in the conversation, and how long the last answer of it was: the model may go on by itself. */
  taken: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
});
type Kept = z.infer<typeof Kept>;
/** What a note says; null: it is no proper one. */
function noteIn(text: string): Kept | null {
  try {
    return Kept.parse(JSON.parse(text));
  } catch {
    return null;
  }
}
export type TerminalSession = Omit<Kept, 'v' | 'taken' | 'answered' | 'since'>;

type Held = {
  kept: Kept;
  /** Something was sent off there. */
  used: boolean;
  /** Something happened there since it was last looked into. */
  dirty: boolean;
  over: boolean;
  /** All that was said there is brought in, and no more comes. */
  done: boolean;
  /** It was still at something the last time: it is looked into again once it is quiet. */
  waits: boolean;
  /** What `Taken` says of it. */
  more: boolean;
  failed: boolean;
  /** It failed because the project brings settings of its own that the person has not let be used: that is found out at once, and stays so until it can be read, whatever else fails in between. */
  shut: boolean;
  /** What the hook has heard is there, and could not be read the last time. */
  unread: boolean;
  saidAt: number;
  cancel: () => void;
  /** One look after the other. */
  taking: Promise<unknown>;
  /** What there is to know of it is on the disk. */
  isKept: boolean;
};
/** `chat`: the conversation it belongs to; null: there is none, for nothing was said there yet. `more`: the model is still at the last thing said there. `failed`: something said there could not be brought in; it is tried again. */
export type Taken = { readonly chat: string | null; readonly more: boolean; readonly failed: boolean };

export type TerminalSaid = {
  /** From here on this terminal is listened to. */
  begin(terminal: string, of: TerminalSession): void;
  /** The person has typed this there. */
  typed(terminal: string, text: string): void;
  /** Its program has said something. */
  spoke(terminal: string): void;
  /** Its program has ended: what it said is brought in by itself. */
  over(terminal: string): void;
  /** Brings in what was said there so far; what the model is still at follows by itself, and `taken` is told of it. */
  take(terminal: string): Promise<Taken>;
  /** Resolves when all that was said in the terminals of this conversation is in it, or could not be brought in. */
  settled(chat: string): Promise<void>;
  /** What was said in these is brought in no more, and nothing is kept of it once `closed` has seen to the end of their programs: the person has taken away what it belongs to. */
  forget(which: (of: Pick<TerminalSession, 'project' | 'chat'>) => boolean, closed: () => Promise<unknown>): Promise<void>;
  /** What these belong to is this project from here on. What could not be brought in from where it was is tried again. */
  moved(from: string, project: HostProject): Promise<void>;
  /** Finds what was left when the app was last closed: whatever comes next in those conversations waits for it from here on. It is looked into once `ready` is. */
  recall(ready: Promise<unknown>): Promise<void>;
  /** Brings that in. `stands`: whether what it belongs to is there still; `unknown`: it cannot be read just now, and is no less there for that. */
  left(stands: (of: Pick<TerminalSession, 'project' | 'chat'>) => 'there' | 'gone' | 'unknown'): Promise<void>;
};

export function createTerminalSaid(to: {
  readonly folder: string;
  ask<K extends 'create' | 'terminal-read' | 'terminal-said'>(ask: Extract<HostAsk, { type: K }>): Promise<{ readonly ok: true; readonly value: HostAnswers[K] } | { readonly ok: false; readonly why: string }>;
  now(): number;
  later(run: () => void, ms: number): () => void;
  newId(): string;
  taken(terminal: string, what: Taken): void;
  /** Something was said there that is in the conversation now. */
  said(chat: string): void;
  /** This conversation has begun in that terminal. */
  begun(terminal: string, chat: string): void;
}): TerminalSaid {
  const all = new Map<string, Held>();
  /** Of these, what an earlier life of the app has left, and how long ago. */
  const lefts = new Map<string, number>();
  const noteOf = (terminal: string): string => join(to.folder, `${terminal}.json`);
  const linesOf = (terminal: string): string => join(to.folder, `${terminal}.jsonl`);
  /** There while it waits for the person's word (`shut`): beside the note, for that is to stay as old as it is. */
  const waitsOf = (terminal: string): string => join(to.folder, `${terminal}.waits`);
  const drop = (terminal: string): Promise<unknown> => Promise.all([noteOf(terminal), linesOf(terminal), settingsOf(to.folder, terminal), waitsOf(terminal)].map((file) => rm(file, { force: true }).catch(() => undefined)));
  const hold = (kept: Kept, more: Partial<Held> = {}): Held => ({ kept, used: false, dirty: false, over: false, done: false, waits: false, more: false, failed: false, shut: false, unread: false, saidAt: to.now(), cancel: () => undefined, taking: Promise.resolve(), isKept: false, ...more });

  /** Has it on the disk what is to be looked into: the app can end before it is, and while this is written. */
  const keep = async (terminal: string, held: Held): Promise<void> => {
    held.isKept = true;
    await writeSafely(noteOf(terminal), JSON.stringify(held.kept), () => false).catch(() => void (held.isKept = false));
  };
  /** Whether it waits for the person's word: for the next start of the app too, which may find something else wrong first. */
  const waits = async (terminal: string, held: Held, now: boolean): Promise<void> => {
    if (held.shut === now) return;
    held.shut = now;
    await (now ? writeFile(waitsOf(terminal), '') : rm(waitsOf(terminal), { force: true })).catch(() => undefined);
  };

  /** What the hook has heard there; nothing where it has written nothing yet. Throws where that cannot be read just now: it is no less said for that. */
  async function heard(terminal: string, { session }: Kept): Promise<readonly Exchange[]> {
    const text = await patiently(() => readFile(linesOf(terminal), 'utf8')).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
      throw error;
    });
    const lines = text.split('\n').flatMap((line): SaidLine[] => {
      try {
        const one = JSON.parse(line) as { session: string } & SaidLine;
        // Another conversation was turned to in there: that one is not this.
        return one.session === session ? [{ by: one.by, text: one.text }] : [];
      } catch {
        return [];
      }
    });
    return exchangesOf(lines);
  }

  /** False: it could not be brought in. */
  async function look(terminal: string, held: Held): Promise<boolean> {
    const { vendor, session, project, model, effort } = held.kept;
    held.dirty = false;
    held.waits = false;
    held.unread = false;
    let said: readonly Exchange[];
    let all: readonly Exchange[] = [];
    let more: Exchange | null = null;
    if (vendor === 'claude') {
      const { taken, answered } = held.kept;
      try {
        all = await heard(terminal, held.kept);
      } catch {
        held.unread = true;
        return false;
      }
      said = all.slice(taken);
      const before = all[taken - 1];
      // Something it had left running has ended, say, and it went on with nothing new from the person.
      if (before !== undefined && before.answer.length > answered) more = { ...before, answer: before.answer.slice(answered) };
    } else {
      const read = await to.ask({ type: 'terminal-read', vendor, folder: project.folder, session });
      if (!read.ok && read.why === 'own-settings') await waits(terminal, held, true);
      if (!read.ok && read.why !== 'session-missing') return false;
      await waits(terminal, held, false);
      // Begun, and nothing said in it that its vendor has kept.
      if (!read.ok) return true;
      said = read.value;
    }
    // It was taken away meanwhile.
    if (held.done) return true;
    const last = said.at(-1);
    const isLively = !held.over && to.now() - held.saidAt < QUIET_MS;
    held.more = !held.over && last !== undefined && (last.over === false || (isLively && vendor !== 'claude'));
    if (held.more || isLively) {
      held.dirty = true;
      held.waits = true;
      // Else nothing happens there: the person is asked for something, or has stopped it.
      if (isLively) lookAgain(terminal, held);
    }
    if (said.length === 0 && more === null) return true;
    if (held.more) said = said.slice(0, -1);
    let { chat } = held.kept;
    if (chat === null) {
      chat = to.newId();
      if (!(await to.ask({ type: 'create', chat, project: project satisfies HostProject, vendor, model, effort })).ok) return false;
      held.kept = { ...held.kept, chat };
      to.begun(terminal, chat);
      await keep(terminal, held);
    }
    if (said.length === 0 && more === null) return true;
    const brought = await to.ask({ type: 'terminal-said', chat, vendor, session, said, whole: vendor !== 'claude', since: held.kept.since, more, ...(vendor === 'claude' && { heard: { terminal, taken: held.kept.taken, answered: held.kept.answered } }) });
    if (!brought.ok) return false;
    const taken = vendor === 'claude' ? held.kept.taken + said.length : 0;
    held.kept = { ...held.kept, taken, answered: all[taken - 1]?.answer.length ?? 0 };
    // All of a conversation is read again and again: only what was not there before was said now.
    if (brought.value > 0) to.said(chat);
    return true;
  }
  const lookAgain = (terminal: string, held: Held): void => {
    held.cancel();
    held.cancel = to.later(() => void take(terminal), QUIET_MS);
  };

  function take(terminal: string): Promise<Taken> {
    const held = all.get(terminal);
    if (held === undefined) return Promise.resolve({ chat: null, more: false, failed: false });
    const done = held.taking.then(async () => {
      if (!held.done) await bring(terminal, held);
      const taken: Taken = { chat: held.kept.chat, more: held.more, failed: held.failed };
      to.taken(terminal, taken);
      return taken;
    });
    held.taking = done.catch(() => undefined);
    return done;
  }
  async function bring(terminal: string, held: Held): Promise<void> {
    const wasOver = held.over;
    const came = !held.dirty || (await look(terminal, held).catch(() => false));
    held.failed = !came;
    if (wasOver) {
      // What could not be brought in is tried again at the next start of the app: each message would wait for it else. Not so where only the person's word is missing: that takes no time to see, and with it the next message brings it in.
      held.done = !held.shut;
      held.dirty = held.shut;
      held.more = false;
      if (came) await drop(terminal);
    } else if (!came) held.dirty = true;
    else if (held.dirty) await keep(terminal, held);
    else if (held.isKept) {
      // Nothing is left to bring in, and how much was taken is known as long as the app runs.
      held.isKept = false;
      await rm(noteOf(terminal), { force: true }).catch(() => undefined);
    }
  }
  /** Something happened there that may have to be brought in: so the next start of the app knows of it, too. */
  const stirred = (terminal: string, held: Held): void => {
    held.saidAt = to.now();
    if (held.dirty || !held.used) return;
    held.dirty = true;
    // In its turn: what is being brought in just now takes that away at its end.
    if (!held.isKept) held.taking = held.taking.then(() => (held.done || held.isKept ? undefined : keep(terminal, held)));
  };

  return {
    begin: (terminal, of) => void all.set(terminal, hold({ v: 1, ...of, since: to.now(), taken: 0, answered: 0 })),
    typed(terminal, text) {
      const held = all.get(terminal);
      if (held === undefined || held.over || !text.includes('\r')) return;
      held.used = true;
      stirred(terminal, held);
    },
    spoke(terminal) {
      const held = all.get(terminal);
      if (held === undefined || held.over) return;
      stirred(terminal, held);
      if (held.waits) lookAgain(terminal, held);
    },
    over(terminal) {
      const held = all.get(terminal);
      if (held === undefined || held.over) return;
      held.over = true;
      held.cancel();
      void take(terminal).catch(() => undefined);
    },
    take,
    async settled(chat) {
      await Promise.all([...all].flatMap(([terminal, held]) => (held.kept.chat === chat && !held.done ? [take(terminal)] : [])));
    },
    async forget(which, closed) {
      const those = [...all].filter(([, held]) => which(held.kept));
      for (const [, held] of those) {
        held.over = held.done = true;
        held.cancel();
      }
      await closed();
      await Promise.all(those.map(async ([terminal, held]) => {
        await held.taking;
        all.delete(terminal);
        await drop(terminal);
      }));
    },
    async moved(from, project) {
      await Promise.all([...all].filter(([, held]) => held.kept.project.key === from).map(async ([terminal, held]) => {
        await held.taking;
        held.kept = { ...held.kept, project };
        if (!held.failed) return;
        held.done = false;
        held.dirty = true;
        // First on the disk: should this fail as well, the next start of the app looks for it there.
        await keep(terminal, held);
        await take(terminal);
      }));
    },
    async recall(ready) {
      const names = await readdir(to.folder).catch((): string[] => []);
      const notes = new Set(names.flatMap((name) => /^([\w-]+)\.json$/.exec(name)?.[1] ?? []));
      const nameOf = (file: string): string => file.slice(0, file.indexOf('.'));
      // Heard in a terminal in which nothing was sent off that is not brought in: only the note says whose it is.
      for (const name of names) if (!notes.has(nameOf(name))) await rm(join(to.folder, name), { force: true }).catch(() => undefined);
      for (const terminal of notes) {
        const age = await stat(noteOf(terminal)).then(({ mtimeMs }) => to.now() - mtimeMs, () => 0);
        const text = await patiently(() => readFile(noteOf(terminal), 'utf8')).catch(() => null);
        const kept = text === null ? null : noteIn(text);
        if (kept !== null) {
          lefts.set(terminal, age);
          all.set(terminal, hold(kept, { used: true, dirty: true, over: true, isKept: true, shut: names.includes(basename(waitsOf(terminal))), taking: ready.catch(() => undefined) }));
          // Held by another program, say: whose it is can be read at the next start.
        } else if (text !== null || age > KEPT_MS) await drop(terminal);
      }
    },
    async left(stands) {
      for (const [terminal, age] of lefts) {
        const held = all.get(terminal);
        if (held === undefined) continue;
        const now = stands(held.kept);
        if (now === 'gone') held.done = true;
        await take(terminal).catch(() => undefined);
        if (now !== 'gone' && stands(held.kept) !== 'gone' && age <= (now === 'unknown' || held.shut || held.unread ? KEPT_MS : LEFT_MS)) continue;
        held.done = true;
        await drop(terminal);
      }
      lefts.clear();
    },
  };
}
