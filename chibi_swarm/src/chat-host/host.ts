import { realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Vendor } from '../contracts/activity.ts';
import type { ChatRecord, ChatSummary, Mode } from '../contracts/chat.ts';
import type { Begun, FromHost, HostAnswers, HostAsk, HostFacts, HostProject, HostRefusal, Search, ToHost } from '../contracts/host.ts';
import { latest, takenIn, type Counted } from '../domain/better.ts';
import { ownRecords } from '../domain/chat-branch.ts';
import { recover, summaryOf } from '../domain/chat-log.ts';
import { notedSince } from '../domain/changed-files.ts';
import { untoldOf } from '../domain/page-picture.ts';
import { tellsOfFile } from '../domain/told-files.ts';
import { beginTelling, fromChat } from '../domain/from-chat.ts';
import { neverHeard } from '../domain/handover.ts';
import { HAS_CHECK, isMore } from '../domain/mode.ts';
import { happened, isFew, tallyOf } from '../domain/tally.ts';
import { appendChat, branchChat, listChats, moveChat, readChat, readPicture, removeChat, searchChat, summarize, tidyChats } from '../storage/chat-store.ts';
import { createKeptModes } from '../storage/kept-modes.ts';
import { pathKey } from '../storage/safe-file.ts';
import { placeIn } from '../storage/place-in.ts';
import { createOwnSettings } from '../storage/own-settings.ts';
import { createUndoStore } from '../storage/undo-store.ts';
import { speak } from '../words/tr.ts';
import { Unusable, type StartAdapter } from './adapter.ts';
import type { Later, OpenBridge } from './bridge.ts';
import { createDrawing } from './drawing.ts';
import { filmNow } from './film.ts';
import { accessFor, handOver } from './hand-over.ts';
import { readThere } from './said-there.ts';
import { createSession, sayAllowance, type Session, type SessionParts } from './session.ts';
import { shutFor } from './own.ts';
import { placeOf, type FilePlace } from './subject.ts';
import { createTeam, whyNone, type TeamParts } from './team.ts';
import { createTouched } from './touched.ts';

/**
 * The chat host: every conversation, and what is over all of them (how many programs run at once, who has which of a
 * vendor's conversations open, what was left hanging when the app last went down). Its clock, its timers, its ids, the
 * vendors and the pipe are given to it.
 */

/** The most leading programs at once. */
export const LEADS_MOST = 4;
/** A meeting over how the work could go better is told of so many days. */
const COUNTED_MS = 30 * 24 * 60 * 60 * 1000;
/** So often what is kept of the projects' files is looked through for what is too old. */
const TIDY_MS = 24 * 60 * 60 * 1000;
/** The longest a program may take to tell what was said in a conversation of its own. */
const READ_MS = 45_000;
/** The longest closing everything may take. */
export const CLOSE_WITHIN = 5000;
/** How long one call for a teammate waits before it gives a ticket. Tried on 12/23: Gemini's program gives a call up after 180 s, the other three were still waiting after 420. */
export const SLICES: Readonly<Record<Vendor, number>> = { claude: 290_000, gpt: 290_000, gemini: 120_000, grok: 290_000 };

export type HostParts = {
  readonly adapters: Readonly<Record<Vendor, StartAdapter>>;
  readonly openBridge: OpenBridge;
  readonly say: (message: FromHost) => void;
  readonly now: () => number;
  readonly later: Later;
  readonly newId: () => string;
  readonly slices?: Readonly<Record<Vendor, number>>;
};
export type Host = { tell(message: ToHost): void };

/** Why an ask is not done, thrown to where asks are answered. */
class Refused extends Error {
  readonly why: HostRefusal;
  constructor(why: HostRefusal) {
    super(why);
    this.why = why;
  }
}
const unless = (why: HostRefusal | null): null => {
  if (why !== null) throw new Refused(why);
  return null;
};
const orGone = <T>(value: T | null): T => {
  if (value === null) throw new Refused('gone');
  return value;
};

export function createHost(parts: HostParts): Host {
  const { say, now, later } = parts;
  let facts: HostFacts | null = null;
  let closing = false;
  let placed = 0;
  const sessions = new Map<string, Session>();
  /** The conversations with a card that waits for the person. */
  const waiting = new Set<string>();
  /** Which of them know which files of their projects. */
  const touched = createTouched(now);
  /** How often something was looked for in the conversations. */
  let searches = 0;
  const sayWaiting = (): void => say({ type: 'waiting', chats: [...waiting] });
  /** The conversations whose program runs, or is about to. */
  const holding = new Set<Session>();
  let holder: Promise<unknown> = Promise.resolve();
  let factsCame!: () => void;
  const first = new Promise<void>((settle) => (factsCame = settle));

  const known = (): HostFacts => facts!;
  /** What was in the projects' files before a turn, and the putting back that is under way. */
  const undo = createUndoStore({ root: () => known().undo, now });
  /** What the projects bring along that acts by itself, and what the person said of it. Asked anew at each start: the page's word is not taken for it. */
  const ownSettings = createOwnSettings({ file: () => known().ownSettings.file, home: () => [known().ownSettings.home, homedir()], now });
  /** How much is left to the models in each conversation, beside the folder of the conversations. */
  const modes = createKeptModes(() => resolve(known().chats, '..', 'modes.json'));
  /** How many asks have come so far, and for each conversation the last that said how much is left to the models: what was asked before and is not over leaves them no more than that. */
  let asks = 0;
  const lowered = new Map<string, { readonly ask: number; readonly mode: Mode }>();
  let untidied = (): void => undefined;
  /** What was in the projects' files goes when it is too old: as the app begins, and once a day for as long as it is open. */
  const tidyDaily = async (): Promise<void> => {
    await undo.tidy();
    if (!closing) untidied = later(TIDY_MS, () => void (going = Promise.all([going, tidyDaily()])));
  };
  let going: Promise<unknown> = first.then(() => Promise.allSettled([tidyDaily(), drawing.tidy()]));
  const slices = parts.slices ?? SLICES;
  /** What the programs that are started for one piece of work alone use and tell of. */
  const forOne: Omit<TeamParts, 'slices'> = { facts: known, ownSettings, adapters: parts.adapters, now, later, newId: parts.newId, own: (vendorSession) => say({ type: 'own-session', vendorSession }), allowance: (vendor, said) => sayAllowance({ say }, vendor, said) };
  const team = createTeam({ ...forOne, slices });
  const drawing = createDrawing(forOne);

  /** Makes room for one more leading program, by putting the one longest idle to sleep when there are enough. */
  async function makeRoom(session: Session): Promise<boolean> {
    if (closing) return false;
    if (holding.size >= LEADS_MOST) {
      const [idlest] = [...holding].filter((other) => other.idleSince() !== null).sort((a, b) => a.idleSince()! - b.idleSince()!);
      if (idlest === undefined) return false;
      await idlest.ask(() => idlest.rest('asleep'));
    }
    if (closing || holding.size >= LEADS_MOST) return false;
    holding.add(session);
    return true;
  }

  /** Those that were told of a place and have not taken it yet: nobody else is told of the same one. */
  const coming = new Set<Session>();
  /** Whether room can be made for this one just now: it is its own then, until it has taken it or its message has come to an end. */
  function hasRoom(session: Session): boolean {
    const others = [...coming].filter((one) => one !== session && !holding.has(one)).length;
    if (closing || [...holding].filter((one) => one.idleSince() === null).length + others >= LEADS_MOST) return false;
    coming.add(session);
    return true;
  }

  /** How often things happened in the conversations of the last days, beside the board there is now, and since the person last made changes to it out of a meeting. */
  async function counted(root: string): Promise<Counted> {
    const since = now() - COUNTED_MS;
    const { chats } = await listChats(root);
    const { board, used } = known();
    const [all, taken]: [ReturnType<typeof happened>, NonNullable<ReturnType<typeof takenIn>>[]] = [[], []];
    // One after the other: only the counts of each are held on to.
    for (const { chat, lastAt } of chats) {
      if (Date.parse(lastAt) < since) continue;
      const records = (await readChat(root, chat).catch(() => null))?.records ?? [];
      all.push(...happened(ownRecords(records)));
      taken.push(...[takenIn(records) ?? []].flat());
    }
    const last = latest(taken.filter((one) => one.at >= since && one.board === used));
    return { tally: tallyOf(all, board, since), last: last === null ? null : { ...last, tally: tallyOf(all, board, last.at) } };
  }

  /** The conversations that knew this file as it was before `chat` changed it, each with where the file is from its own folder: one project can lie in another. */
  const knewIt = (chat: string, folder: string, file: string): readonly { readonly other: string; readonly session: Session; readonly place: FilePlace }[] =>
    touched.changed(chat, folder, file).flatMap((other) => {
      const session = sessions.get(other);
      const place = session === undefined ? null : placeOf(session.folder, join(folder, file));
      return session === undefined || place === null ? [] : [{ other, session, place }];
    });

  const sessionParts = (root: string): SessionParts => ({
    root,
    adapters: parts.adapters,
    openBridge: parts.openBridge,
    team,
    slices,
    facts: known,
    keepMode: modes.keep,
    say,
    now,
    later,
    counted: () => counted(root),
    newId: parts.newId,
    place: () => placed++,
    realRoot: realpath,
    realPlace: placeIn,
    touched: (chat, folder, file, how) => {
      if (how === 'looked') return touched.looked(chat, folder, file);
      for (const { session, place } of knewIt(chat, folder, file)) session.outdated(chat, place);
    },
    byAnother: touched.byAnother,
    undo,
    ownSettings,
    waits: (chat, now) => {
      if (now) waiting.add(chat);
      else waiting.delete(chat);
      sayWaiting();
    },
    // One at a time: two that look for room together would both take the same place.
    hold: (session) => {
      const held = holder.then(() => makeRoom(session));
      holder = held;
      return held;
    },
    hasRoom,
    release: (session) => void holding.delete(session),
    unwritten: (chat) => void mending.then((mended) => mended.set(chat, Promise.resolve(false))),
    inUse: (session) => [...holding].some((other) => other !== session && other.vendor() === session.vendor() && other.vendorSession() !== null && other.vendorSession() === session.vendorSession()),
  });

  /** Closes what the last life of the app left open in a conversation's record, and has the room put it away too. False: the record is still as it was left. */
  async function mend(root: string, chat: string): Promise<boolean> {
    const read = await readChat(root, chat);
    if (read === null) return true;
    const added = recover(read.records, new Date(now()).toISOString());
    if (added.length === 0) return true;
    if (!(await appendChat(root, chat, added, true))) return false;
    const summary = (await summarize(root, chat)).summary;
    if (summary === null) return true;
    let telling = beginTelling(summary);
    for (const record of added) {
      if (record.type !== 'event') continue;
      const heard = fromChat(telling, record.event, placed++);
      telling = heard.telling;
      // It was over before the app was opened, or was said to be when the program went: nobody is called for it now.
      for (const event of heard.events) say({ type: 'activity', event: event.outcome === 'unknown' ? { ...event, outcome: 'interrupted' } : event });
    }
    return true;
  }
  /** Whether each conversation's record is mended: nothing is answered for one before that was tried. */
  const mending: Promise<Map<string, Promise<boolean>>> = first.then(async () => {
    const root = known().chats;
    await tidyChats(root).catch(() => undefined);
    const { chats } = await listChats(root).catch(() => ({ chats: [] }));
    return new Map(chats.map(({ chat }) => [chat, mend(root, chat).catch(() => false)]));
  });
  /**
   * The same, tried again when it has not worked so far, or when something said since could not be written down: a turn
   * that begins in a record with one still open would be lost with it.
   */
  async function isMended(root: string, chat: string): Promise<boolean> {
    const mended = await mending;
    const was = mended.get(chat);
    if (was !== undefined && (await was)) return true;
    // Whoever else waited for that may have begun again by now: twice at once would write it twice.
    if (mended.get(chat) !== was) return mended.get(chat)!;
    const again = (async () => {
      // What was said by the program that runs is on the record as over then: the next turn is another one's.
      const session = sessions.get(chat);
      await session?.rest('closed');
      await session?.written();
      return mend(root, chat);
    })().catch(() => false);
    mended.set(chat, again);
    return again;
  }

  /** A conversation's session, made from its record when there is none yet; refused when there is no such conversation. */
  async function sessionOf(chat: string): Promise<Session> {
    const root = known().chats;
    const held = sessions.get(chat);
    if (held !== undefined) return held;
    const read = await readChat(root, chat);
    const summary = orGone(read === null ? null : summaryOf(read.records, read.bytes));
    // How hard the model is asked to think is not in a record: the board has it, when it names this model to lead.
    const lead = known().board.seats.find((seat) => seat.kind === 'controller');
    const effort = lead?.picks.find((pick) => pick.vendor === summary.vendor && pick.model === summary.model)?.effort ?? null;
    const betters = read!.records.some((record) => record.type === 'event' && record.event.type === 'changes-proposed' && record.event.better?.asked !== true);
    const mode = await modeOf(chat, summary.vendor);
    return sessions.get(chat) ?? addSession(root, { ...summary, effort, betters, put: notedSince(read!.records), fromPage: untoldOf(read!.records), unheard: neverHeard(read!.records), mode });
  }
  /**
   * How much is left to `vendor`, who leads a conversation that nothing is under way in. What was left to the check of
   * another one is not left to this one: the app can have ended right after this one came to lead, before the person was told that they are asked again.
   */
  async function modeOf(chat: string, vendor: Vendor): Promise<Mode> {
    const [mode, by] = [await modes.of(chat), await modes.by(chat)];
    // From before that was kept nobody knows whose check it was left to: it holds only where there is one.
    if (mode !== 'auto' || (by === null ? HAS_CHECK.has(vendor) : by === vendor)) return mode;
    await modes.keep(chat, 'ask');
    // Where it is not known that another one led, nothing is said of that.
    if (by !== null) sayAsks(chat, 'new-lead');
    return 'ask';
  }
  /** Tells the page that the person is asked first again in a conversation whose program is not there. */
  const sayAsks = (chat: string, why: 'new-lead' | 'moved'): void => say({ type: 'passing', event: { v: 1, chat, connection: parts.newId(), seq: 0, turn: null, at: new Date(now()).toISOString(), replay: false, type: 'mode', mode: 'ask', why } });
  function addSession(root: string, of: Parameters<typeof createSession>[1]): Session {
    const session = createSession(sessionParts(root), of);
    sessions.set(of.chat, session);
    return session;
  }

  /**
   * Has a conversation be of another project. What was open of it is closed: with the next message it begins in the
   * other folder. What was left to the models was left to them in the one before: here the person is asked first
   * again. Null: it is where it was.
   */
  async function moved(root: string, chat: string, { folder, ...project }: HostProject): Promise<ChatSummary | null> {
    const session = sessions.get(chat);
    await session?.rest('closed');
    const move = async (): Promise<ChatSummary | null> => {
      await session?.rest('closed');
      await session?.written();
      if ((session?.mode() ?? (await modes.of(chat))) !== 'ask') {
        void modes.keep(chat, 'ask');
        sayAsks(chat, 'moved');
      }
      const summary = await moveChat(root, chat, { project: { key: project.key, label: project.label }, folder }).catch(() => null);
      if (summary === null) return null;
      sessions.get(chat)?.forget();
      sessions.delete(chat);
      touched.forget(chat);
      return summary;
    };
    return session === undefined ? move() : session.ask(move);
  }

  /** What runs a vendor's program for a moment only, beside the conversations: it is waited for where nothing of that one is to run any more. */
  const brief = new Map<Promise<unknown>, Vendor>();
  function briefly<T>(vendor: Vendor, work: Promise<T>): Promise<T> {
    const over = work.catch(() => undefined).finally(() => brief.delete(over));
    brief.set(over, vendor);
    return work;
  }
  /** Has a vendor's own conversation begun, for a terminal. */
  async function begin({ vendor, folder, model, effort }: Extract<HostAsk, { type: 'terminal-begin' }>): Promise<Begun> {
    // Claude's program is told by which name to begin it.
    if (vendor === 'claude') return { session: parts.newId(), fresh: true, goesOn: false };
    const program = known().programs[vendor];
    if (program === null) return null;
    try {
      const shut = await shutFor(ownSettings, vendor, folder);
      const session = await handOver({ adapter: parts.adapters[vendor], later, own: (own) => say({ type: 'own-session', vendorSession: own }), quota: (said) => sayAllowance({ say }, vendor, said) }, { program, folder, env: known().env[vendor], vendorSession: null, model, effort, shut, access: accessFor(vendor) }, null, []);
      return { session, fresh: false, goesOn: false };
    } catch {
      return null;
    }
  }

  async function answer(ask: HostAsk): Promise<HostAnswers[keyof HostAnswers]> {
    const place = ++asks;
    const root = known().chats;
    const mended = await mending;
    if (ask.type === 'list') {
      await Promise.all(mended.values());
      return (await listChats(root)).chats;
    }
    if (ask.type === 'create') {
      const { chat, vendor, model, effort } = ask;
      const { folder, ...project } = ask.project;
      const created: ChatRecord = { v: 1, at: new Date(now()).toISOString(), chat, type: 'created', vendor, project: { key: project.key, label: project.label }, folder };
      if (sessions.has(chat) || !(await appendChat(root, chat, [created], true))) throw new Refused('unknown');
      mended.set(chat, Promise.resolve(true));
      say({ type: 'record', record: created });
      const session = addSession(root, { chat, vendor, project: created.project, folder, vendorSession: null, model, effort, turns: 0, betters: false, put: new Map(), fromPage: [], unheard: new Map(), mode: 'ask' });
      return session.ask(async () => {
        if (model !== null) session.sayModel();
        return orGone(await session.summary());
      });
    }
    if (ask.type === 'branch') {
      const { chat, turn, to } = ask;
      await mended.get(chat);
      return orGone(await branchChat(root, chat, turn, { chat: to, at: new Date(now()).toISOString() }));
    }
    if (ask.type === 'picture') return orGone(await readPicture(root, ask.chat, ask.id));
    if (ask.type === 'film') return orGone(await filmNow(root, ask.chat, ask.place, (await sessionOf(ask.chat)).folder, known().env.grok));
    if (ask.type === 'tells-of-file') return tellsOfFile(orGone(await readChat(root, ask.chat)).records, ask.place);
    if (ask.type === 'search') {
      const search = ++searches;
      const found: Search[] = [];
      for (const chat of ask.chats) {
        if (found.length === ask.most) break;
        // While one is read from the disk, whatever else came meanwhile has its turn.
        const its = await searchChat(root, chat, ask.words).catch(() => null);
        // The person has written on, and something else is looked for by now.
        if (search !== searches) return null;
        if (its !== null && its.count > 0) found.push({ chat, ...its });
      }
      return found;
    }
    if (ask.type === 'tally') {
      const { tally } = await counted(root);
      return { chats: tally.chats, calls: tally.calls, few: isFew(tally) };
    }
    if (ask.type === 'files' || ask.type === 'files-go') {
      const { folder } = await sessionOf(ask.chat);
      if (ask.type === 'files') return orGone(await undo.now(folder, ask.chat, ask.turn));
      // One project can lie in another: whoever is at work in either is at work in these files.
      const placeKey = (path: string): string => `${pathKey(path).replaceAll('\\', '/').replace(/\/$/, '')}/`;
      const isIn = (session: Session): boolean => placeKey(session.folder).startsWith(placeKey(folder)) || placeKey(folder).startsWith(placeKey(session.folder));
      const went = undo.go(folder, ask.chat, ask.turn, ask.way, ask.files, () => !closing && ![...sessions.values()].some((session) => isIn(session) && session.isWorking()));
      going = Promise.all([going, went.catch(() => undefined)]);
      const came = orGone(await went);
      if (came === 'busy') throw new Refused('busy');
      // Whoever knew one of them as it was is told with the next message; and it is as good as looked at by nobody.
      for (const file of came.done) for (const { other, session, place } of knewIt('', folder, file)) if (other !== ask.chat) void session.put([place.path], ask.way, false);
      if (came.done.length > 0) await sessions.get(ask.chat)?.put(came.done, ask.way, true);
      return came;
    }
    if (ask.type === 'draw') return drawing.draw(ask.what);
    if (ask.type === 'draw-on-page') return drawing.onPage(ask.what);
    if (ask.type === 'dress') return drawing.dress(ask.what);
    if (ask.type === 'draw-stop') {
      drawing.stop();
      return null;
    }
    if (ask.type === 'own-settings') return ownSettings.now(ask.folder);
    if (ask.type === 'own-settings-say') return ownSettings.say(ask.folder, ask.say, ask.mark);
    if (ask.type === 'vendor-rest') {
      const { vendor } = ask;
      const theirs = [...holding].filter((session) => session.vendor() === vendor);
      if (theirs.some((session) => session.idleSince() === null) || team.isAt(vendor) || drawing.isBy(vendor)) throw new Refused('busy');
      await Promise.all([...theirs.map((session) => session.ask(() => session.rest('asleep'))), ...[...brief].filter(([, by]) => by === vendor).map(([work]) => work)]);
      return null;
    }
    if (ask.type === 'terminal-begin') return briefly(ask.vendor, begin(ask));
    if (ask.type === 'terminal-read') {
      const { vendor, folder, session } = ask;
      const program = known().programs[vendor];
      if (program === null) throw new Refused(whyNone(known(), vendor));
      const enough = new AbortController();
      let stop = (): void => undefined;
      const read = async (): Promise<HostAnswers['terminal-read']> => {
        // Its program runs in the project as at any start, and the project can have got such settings since the terminal was opened. With limits it is not begun for this: none of those that are asked here takes any.
        if ((await shutFor(ownSettings, vendor, folder)) !== null) throw new Unusable('own-settings');
        stop = later(READ_MS, () => enough.abort());
        return readThere(vendor, { program, folder, env: known().env[vendor], session, signal: enough.signal });
      };
      return briefly(
        vendor,
        read()
          .catch((error: unknown) => Promise.reject(new Refused(error instanceof Unusable ? error.trouble : 'unknown')))
          .finally(() => stop()),
      );
    }
    if (ask.type === 'files-forget') {
      await Promise.all([undo.leave(ask.folder), ownSettings.forget(ask.folder)]);
      return null;
    }
    if (ask.type === 'chats-move') {
      if (ask.chats.some((chat) => sessions.get(chat)?.isWorking())) throw new Refused('busy');
      const summaries: ChatSummary[] = [];
      for (const chat of ask.chats) {
        await mended.get(chat);
        const summary = await moved(root, chat, ask.project);
        // One that cannot be moved just now keeps none of the others back.
        if (summary !== null) summaries.push(summary);
      }
      // Without it no turn can be taken back, which is no reason to leave the conversations where nobody finds them.
      await undo.move(ask.from, ask.project.folder).catch(() => undefined);
      await ownSettings.forget(ask.from);
      return summaries;
    }
    const chat = ask.type === 'command' ? ask.command.chat : ask.chat;
    // While something is done in it a record is not to be mended: nothing in it was left open.
    const held = sessions.get(chat);
    const isAtRest = held === undefined || held.idleSince() !== null;
    await mended.get(chat);
    const isWhole = ask.type !== 'read' || !isAtRest || (await isMended(root, chat));
    // A record is read between two additions to it, whatever is being done: also while a program starts.
    if (ask.type === 'read') {
      const read = orGone(await readChat(root, chat));
      // One that cannot be mended is told as it would be: nothing goes on in it, whatever its last line says.
      const records = isWhole ? read.records : [...read.records, ...recover(read.records, new Date(now()).toISOString())];
      // In this order: a card is on the disk before it is open, so one that is open by now and not in what was read is here.
      const session = sessions.get(chat);
      const leads = summaryOf(read.records, read.bytes)?.vendor;
      return { records, cards: session?.openCards() ?? [], mode: session?.mode() ?? (leads === undefined ? 'ask' : await modeOf(chat, leads)) };
    }
    const isClosing = ask.type === 'command' && ask.command.type === 'close';
    const session = await sessionOf(chat).catch((error: unknown) => {
      // One that cannot be opened has nothing running.
      if (isClosing) return null;
      throw error;
    });
    if (session === null) return null;
    // What is being started is given up at once, and not waited for behind the message that starts it.
    if (isClosing) await session.rest('closed');
    /** Whether the person has not taken it back since: said before that, and only now its turn. */
    const isSaid = (mode: Mode): boolean => {
      const since = lowered.get(chat);
      return since === undefined || since.ask < place || !isMore(mode, since.mode);
    };
    const work = async (): Promise<HostAnswers[keyof HostAnswers]> => {
      // Taken off this computer while this waited for its turn.
      if (sessions.get(chat) !== session) throw new Refused('gone');
      if (ask.type === 'rename') return orGone(await session.rename(ask.title));
      if (ask.type === 'remove') {
        await session.rest('closed');
        await session.written();
        await removeChat(root, chat);
        await undo.forget(chat, session.folder);
        session.forget();
        sessions.delete(chat);
        void modes.keep(chat, 'ask');
        lowered.delete(chat);
        touched.forget(chat);
        return null;
      }
      if (ask.type === 'page-picture') return unless(await session.pagePicture(ask.turn, ask.bytes, ask.apart));
      if (ask.type === 'terminal-ready' || ask.type === 'terminal-said') {
        if (!(await isMended(root, chat))) throw new Refused('unknown');
        if (ask.type === 'terminal-said') {
          const taken = await session.takeSaid(ask);
          if (typeof taken === 'string') throw new Refused(taken);
          return taken;
        }
        const begun = await session.forTerminal(ask.lead);
        if (typeof begun === 'string') throw new Refused(begun);
        return begun;
      }
      const { command } = ask;
      switch (command.type) {
        case 'send':
          if (!(await isMended(root, chat))) throw new Refused('unknown');
          // With its answer it is on the disk how much is left to them: whoever hears that it went well can go by it, also after this program went down.
          let isKept = true;
          const why = await session.send(command, ask.lead, ask.files, isSaid).finally(async () => {
            coming.delete(session);
            if (command.mode !== undefined) isKept = await modes.written();
          });
          unless(why);
          return isKept ? null : 'not-kept';
        case 'stop':
          session.stop(command.turn);
          return null;
        case 'enough':
          session.enough(command.turn);
          return null;
        case 'put-in':
          if (!(await session.putIn(command.turn, command.to, command.text))) throw new Refused('gone');
          return null;
        case 'answer-permission':
        case 'answer-question':
          return unless(await session.answer(command));
        case 'changes-applied':
          if (!(await session.applied(command.applied))) throw new Refused('unknown');
          return null;
        case 'set-model':
          session.setModel(command.model);
          return null;
        case 'set-mode':
          if (isSaid(command.mode)) session.setMode(command.mode, command.for);
          return (await modes.written()) ? null : 'not-kept';
        case 'close':
          await session.rest('closed');
          return null;
      }
    };
    // Less is left to them at once: a message that still waits for its program to take up the mode before this one goes out by this one.
    const isLess = ask.type === 'command' && ask.command.type === 'set-mode' && !isMore(ask.command.mode, session.mode());
    // And one that still waits for another to take the lead does not leave them more than was said since, though that is more than there is at this moment.
    if (ask.type === 'command' && ask.command.type === 'set-mode' && !((lowered.get(chat)?.ask ?? 0) > place)) lowered.set(chat, { ask: place, mode: ask.command.mode });
    // A stop does not wait in line behind the message whose turn it is to stop; nor does the word that enough was said in it, nor one that is put in.
    return isLess || (ask.type === 'command' && (ask.command.type === 'stop' || ask.command.type === 'enough' || ask.command.type === 'put-in')) ? work() : session.ask(work);
  }

  async function close(): Promise<void> {
    closing = true;
    untidied();
    drawing.stop();
    let hurry = (): void => undefined;
    const enough = new Promise<void>((settle) => (hurry = later(CLOSE_WITHIN, settle)));
    const all = Promise.all([...[...sessions.values()].map((session) => session.rest('closed', 'interrupted').then(() => session.written())), team.over(), drawing.over(), going]).then(modes.written);
    await Promise.race([all, enough]);
    hurry();
    say({ type: 'closed' });
  }

  return {
    tell: (message) => {
      if (message.type === 'close') {
        if (!closing) void close();
      } else if (message.type === 'facts') {
        if (facts === null) sayWaiting();
        facts = message.facts;
        speak(facts.language);
        factsCame();
        team.pump();
      } else {
        const { id, ask } = message;
        void first
          .then(() => (closing ? Promise.reject(new Refused('unknown')) : answer(ask)))
          .then(
            (value) => say({ type: 'answer', id, ok: true, value }),
            (error: unknown) => say({ type: 'answer', id, ok: false, why: error instanceof Refused ? error.why : 'unknown' }),
          );
      }
    },
  };
}
