import { stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import * as z from 'zod';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { FIRST_SETTINGS, SEARCHED_MOST, Settings, type AppAsk, type AppNews, type AppReply, type AppState, type ChatRow, type HandedFile, type HookRow, type LeftRow, type NewModel, type FromTerminal, type OpenTerminal, type ProjectRow, type RoomNews, type SetupRow } from '../contracts/app-api.ts';
import type { Board, BoardSet, Pick } from '../contracts/board.ts';
import type { ChatCommand, ChatEvent, ChatSummary, Mode, Sent } from '../contracts/chat.ts';
import { PAGE_ADDRESS } from '../contracts/drawing.ts';
import type { FromHost, HostFacts, HostProject, Programs } from '../contracts/host.ts';
import type { Language } from '../contracts/language.ts';
import { QueueFile, type QueuedWith, type QueueNews } from '../contracts/queue.ts';
import { checkWords, readCheck } from '../domain/skill-check.ts';
import { languageNow, speak } from '../words/tr.ts';
import type { HookLine } from '../contracts/hook-line.ts';
import { KeptPhrases, TO_BEGIN_WITH } from '../contracts/phrases.ts';
import { FIRST_SIZE } from '../contracts/terminal.ts';
import { saysSignInNext } from '../domain/setup-talk.ts';
import { isNewer } from '../contracts/update.ts';
import type { Allowance, VendorState } from '../contracts/vendor-state.ts';
import { eventForPage, recordForPage } from '../domain/chat-log.ts';
import { follow, NO_LOG } from '../domain/chat-view.ts';
import { boardIn, FIRST_SET, refitted } from '../domain/board-set.ts';
import { atMeeting, inOurs, leadersOf, leadOf, leadPick, nextLead, offeredPick, readiness } from '../domain/board.ts';
import { agentOf, placeOf, projectKey } from '../domain/from-hook.ts';
import { cameBackWords, endedSpent, goOnWords, spareLead } from '../domain/handover.ts';
import { isMore, lessOf } from '../domain/mode.ts';
import { isOlder } from '../domain/model-order.ts';
import type { Ring } from '../domain/office-view.ts';
import { tr } from '../words/tr.ts';
import { firstBack } from '../domain/quota-words.ts';
import { seatsAtWork, turnsAfter, type Turns } from '../domain/seats-at-work.ts';
import { roomTalks, talksAfter, type Talks } from '../domain/talks.ts';
import { hearOutside, letGo, NOTHING_OUTSIDE, outsideDue, type Outside } from '../domain/outside-work.ts';
import { keptFile } from '../storage/kept-file.ts';
import { inTurn, isUnread } from '../storage/safe-file.ts';
import { createTermLink, type TerminalProcess } from './term-link.ts';
import { createTerminalSaid } from './terminal-said.ts';
import { beginsWith, goesOnWith, withModel } from './terminal.ts';
import { allowanceSources } from './allowance-sources.ts';
import { createAllowanceKeeper } from './allowances.ts';
import { createHookReader } from './hook-reader.ts';
import { createHookSetup } from './hook-setup.ts';
import { createHostLink, type HostProcess, type HostReply } from './host-link.ts';
import { linkToOpen } from './links.ts';
import { createLiveOffice, type Call } from './live-office.ts';
import { createPapers } from './papers.ts';
import { createSkills } from './skills.ts';
import { answerFile } from './shown-files.ts';
import type { Places } from './places.ts';
import { claudeFollows, createNewest, type Follows, type NewestAt } from './newest.ts';
import { broughtBy, findPrograms, outsideOf, programEnv, type Program, type Search } from './programs.ts';
import { createProjects, parentName, type Project } from './projects.ts';
import { createQueue, type Done, type Way } from './queue.ts';
import { createDownloads } from './downloads.ts';
import { createDrawings } from './drawings.ts';
import { createOwnPieces } from './own-pieces.ts';
import { kindsOf } from '../domain/own-kinds.ts';
import { tellOwnKinds } from '../domain/room.ts';
import { freeFolder, freeFolders } from './free-chat.ts';
import { worksFolder } from '../storage/works.ts';
import { createBoards } from './boards.ts';
import { giveLook, takeLook } from './look-file.ts';
import { createLooks } from './looks.ts';
import { createRooms } from './rooms.ts';
import { endPrograms } from './run.ts';
import { installedAt, installScript, signInScript, updateScript } from './setup.ts';
import { createUpdates, type UpdateWays } from './updates.ts';
import { AGY_ENV, checkVendor } from './vendor-check.ts';

/**
 * The app behind the page: the person's projects, their board and settings, what the four vendors' programs are and
 * have left, the work the tools do outside, and the chat host. It answers what the page asks and tells it what
 * changed. Nothing here knows of a window: what belongs to one is given to it.
 */
export type OfficeAppDeps = {
  readonly places: Places;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly home: string;
  readonly platform: NodeJS.Platform;
  readonly arch: string;
  /** The program the app runs as, which can also run a script, and the folder it runs in. */
  readonly self: string;
  readonly current: string;
  /** The teammate tool's little program. */
  readonly toolServer: string;
  /** The hook that the vendors' programs run in the person's own terminals; null where they are not to be had to. */
  readonly hookScript: string | null;
  now(): number;
  later(run: () => void, ms: number): () => void;
  newId(): string;
  tell(news: AppNews): void;
  forkHost(): HostProcess;
  /** The system's own dialog for a folder: its whole path, or null when the person chose none. */
  pickFolder(): Promise<string | null>;
  /** The system's own dialogs for the file of a look: where one is to be saved, with this name proposed, and which one is to be taken in. Null when the person closed it. */
  saveLook(name: string): Promise<string | null>;
  pickLook(): Promise<string | null>;
  /** The same for a skill the person has. */
  pickSkill(what: 'folder' | 'file'): Promise<string | null>;
  /** Puts a file or folder in the system's bin; false where that could not be done, and then it is still there. */
  trash(path: string): Promise<boolean>;
  /** A notification of the system's, unless the person is looking at the window already. */
  notify(call: Ring & { project: Project; /** The conversation of the app's own it is from; null for work outside the app. */ chat: { readonly chat: string; readonly title: string } | null }): void;
  /** The process that holds the terminals in the window. */
  forkTerminals(): TerminalProcess;
  /** What to start for a vendor's program in one of them. */
  inTerminal(program: Program): Program;
  /** The number of this Windows; null on another system. */
  readonly build: number | null;
  /** What to start in a terminal so that PowerShell does what `script` says; null where there is none. */
  setupProgram(script: string, about: { readonly vendor: Vendor; readonly does: SetupRow['does'] }): Program | null;
  openLink(url: string): Promise<void>;
  /** Opens Windows' own voice typing in the app's window; false: it could not be. */
  openVoiceTyping(): Promise<boolean>;
  /** Keeps the computer from going to sleep by itself, or lets it again. Its screen may go dark all the same. */
  stayAwake(on: boolean): void;
  /** Shows a file in its folder, in the system's own window for that. */
  showFile(path: string): void;
  /** Holds a PDF for the page to show, in place of the one before; the address the page finds it at. */
  holdPdf(bytes: Uint8Array<ArrayBuffer>): string;
  /** Opens a folder there; whether it could. */
  openFolder(folder: 'kept' | 'here' | 'licences'): Promise<boolean>;
  /** The same of one that is known by its place. */
  openPlace(folder: string): Promise<boolean>;
  /** Which one this is of the app. */
  readonly version: string;
  /** What the app speaks until the person says otherwise. */
  readonly language: Language;
  /** Opens the window's page anew: it says everything in the language it was opened in. */
  openPage(): void;
  /** Where a newer one is looked for, and what it takes for that one to be put in this one's place. */
  readonly updates: UpdateWays;
  /** Where each vendor tells which one of its own program is the newest; null: nowhere is looked. */
  readonly newest: NewestAt | null;
  /** Ends the app as a whole, and then starts the program that puts a newer one in its place and opens that. It is asked for at that moment; null: there is none that could be started. */
  giveWay(program: () => Promise<string | null>): void;
};

export type OfficeApp = {
  start(): Promise<void>;
  /** Answers one ask of the page's, already of the form. Never throws. */
  ask<A extends AppAsk>(ask: A): Promise<AppReply<A['type']>>;
  /** Takes the place of a file or folder the person dropped on the window or chose; null when nothing is there. */
  hand(path: string): Promise<HandedFile | null>;
  /** Those a newer one of whose program is just being put in its place: with the app closed now, that would be left half done. */
  updating(): readonly Vendor[];
  /** The person has come back to the window: from signing in, it may be. */
  cameBack(): void;
  stop(): Promise<void>;
};

/** How much later something heard of a vendor's program has to be than the last the page was told of. */
const TELL_AGAIN = 30_000;
/** How many of the tools' latest lines are remembered, for the folders worked in lately. */
const LINES_KEPT = 2000;
/** The vendors' programs are looked at again this often by themselves. */
const CHECK_EVERY = 6 * 60 * 60_000;
/** How long what is being ended is waited for before the app goes on without it. */
const END_MS = 2000;
/** How long the work in a project may take to end before the person is told that it has not: longer than a program is given to end by itself. */
const LEAVE_MS = 10_000;
/** How long the chat host's word on which conversations are its own is waited for before the hook's lines are read without it. */
const LIST_MS = 3000;
/** How long until it is looked again whether what the person does in a terminal is done: soon at first, and less often the longer it takes. For how long at the most. */
const setupPause = (waited: number): number => Math.min(20_000, 4000 + waited / 10);
const SETUP_MOST = 20 * 60_000;
/** The same for a newer one of a program that is being put in its place. */
const UPDATE_MOST = 30 * 60_000;
/** What asks one of the programs something while it is to make way is waited for this long. */
const ASKED_MOST = 10_000;
/** A second press within this time was meant for the same one, unless that was given up in between. */
const SAME_PRESS = 2000;
/** A program that was just signed in to is left alone for this long to end by itself: it may still be writing that down. */
const LET_END = 15_000;
/** What the hook still writes for so long after a terminal was closed is of what ended with it. */
const LAST_WORDS = 10_000;
/** So much of what was said while one of the four is got ready is kept, for a page that begins anew: far more than an installer says. */
const WORDS_KEPT = 64 * 1024;
/** How many models of a vendor's are remembered as told of. */
const TOLD_MOST = 400;
/** The models of each vendor's the person has been told of, by their ids. A vendor whose list was never read has none here: then all of them were always there. */
const Told = z.strictObject({ v: z.literal(1), told: z.partialRecord(z.enum(VENDORS), z.array(z.string().max(64)).max(TOLD_MOST)) });
type Told = z.infer<typeof Told>;
/** What is to go out by itself within this time keeps the computer awake: a night. */
const AWAKE_FOR = 12 * 60 * 60_000;
/** The longest path that is told of a file. */
const PATH_MOST = 1000;
/** How many of the files the person handed over are remembered: more than would ever wait to be sent. */
const HANDED_KEPT = 500;
/** How many of the ways to say no to what is asked are remembered: more than can be on screen. */
const REFUSALS_KEPT = 1000;

/** What tells the app's own hook that what goes on is known to the app already. */
const IN_CHAT = { CHIBI_SWARM_CHAT: '1' } as const;
/** What a line of the hook's has beside what it is of. */
const SAYS_NOTHING = { v: 1, model: null, helper: null, tool: null, call: null, job: null, launched: null, hands: null, verifies: false, passed: false, limited: false, running: null, notice: null, by: null } as const;
/** What a program is told of the terminal it is in. For one of the four's there is also that terminal's id (`CHIBI_SWARM_TERMINAL`): it and all it starts have that, and the hook writes it down. */
const IN_TERMINAL = { TERM: 'xterm-256color', COLORTERM: 'truecolor' } as const;

const NOT_LOOKED = (vendor: Vendor): VendorState => ({ vendor, installed: false, signedIn: 'unknown', version: null, models: [], checkedAt: null });
const NONE: Programs = { claude: null, gpt: null, gemini: null, grok: null };

/** A project as the page knows it. The folder it is in is told only where another project has its name. */
export function projectRows(projects: readonly Project[], home: string, platform: NodeJS.Platform): ProjectRow[] {
  return projects.map(({ key, label, style, folder }) => {
    const twin = projects.some((other) => other.key !== key && other.label === label);
    return { key, label, style, parent: twin ? parentName(folder, home, platform) : null };
  });
}
/** How long after a conversation was handed on a word that the one before ran out is still on its way. */
const HANDED_FOR = 1000;
const chatRow = ({ chat, vendor, title, createdAt, lastAt, model, turns, ended, project }: ChatSummary): ChatRow => ({ chat, vendor, title, createdAt, lastAt, model, turns, ended, project: project?.key ?? null });

export function createOfficeApp(deps: OfficeAppDeps): OfficeApp {
  const { places, now, later, tell } = deps;
  const envOf = (vendor: Vendor): Record<string, string> => ({ ...programEnv(deps.env, places.bin, vendor), ...AGY_ENV, ...IN_CHAT });
  const envs: HostFacts['env'] = { claude: envOf('claude'), gpt: envOf('gpt'), gemini: envOf('gemini'), grok: envOf('grok') };
  const projects = createProjects({ file: places.projects, home: deps.home, platform: deps.platform, now });
  const ownLooks = createLooks({ file: places.looks, folder: places.lookPictures, now, newId: deps.newId });
  /** Tells the page of the looks, and answers whether what it asked was done. */
  const dressed = (done: boolean): Reply => {
    if (done) say({ looks: ownLooks.looks(), worn: ownLooks.worn() });
    return done ? did : refused;
  };
  const downloads = createDownloads(places.downloads);
  /** So many times Claude is asked for at Gemini's page for the person. */
  let onPage = 0;
  const ownDrawings = createDrawings({ file: places.drawings, folder: places.drawnPictures, now, newId: deps.newId });
  const ownPieces = createOwnPieces({ file: places.pieces, folder: places.piecePictures, now, newId: deps.newId });
  const ownRooms = createRooms({ rooms: places.rooms, templates: places.templates, now, newId: deps.newId, isMissing: ownPieces.isMissing });
  /** The rooms are read with the furniture there is: without it they would be without those pieces, and be kept so. */
  const loadRooms = async (): Promise<void> => {
    await ownPieces.load();
    tellOwnKinds(kindsOf(ownPieces.all()));
    await ownRooms.load();
  };
  /** The furniture that was drawn for the person is another now: the rooms go by it, and the page is told of all of it at once. */
  const furnished = (): void => {
    tellOwnKinds(kindsOf(ownPieces.all()));
    ownRooms.again();
    say({ pieces: ownPieces.all(), arranged: ownRooms.arranged(), templates: ownRooms.templates() });
  };
  const ownBoards = createBoards({ file: places.boards, old: places.oldBoard });
  const firstSettings: Settings = { ...FIRST_SETTINGS, language: deps.language };
  const settingsFile = keptFile(places.settings, Settings, firstSettings);
  const phrasesFile = keptFile(places.phrases, KeptPhrases, TO_BEGIN_WITH);
  const toldFile = keptFile<Told>(places.models, Told, { v: 1, told: {} });
  const papers = createPapers(places.home);
  const skills = createSkills(deps);
  const updates = createUpdates({ ...deps.updates, folder: places.updates, version: deps.version, later, tell: (update) => say({ update }) });

  let mine: readonly Project[] = [];
  let boards: BoardSet = FIRST_SET;
  let board: Board = boardIn(boards);
  let settings = firstSettings;
  let { phrases } = TO_BEGIN_WITH;
  let programs: Programs = NONE;
  /** Those whose program is just making way for a newer one: nothing of theirs is started meanwhile. */
  const updating = new Set<Vendor>();
  let told: Told['told'] = {};
  let vendors: readonly VendorState[] = VENDORS.map(NOT_LOOKED);
  let allowances: readonly Allowance[] = VENDORS.map((vendor) => ({ vendor, state: 'checking', left: null, windows: [], at: null }));
  let rooms: Readonly<Record<string, RoomNews>> = {};
  let chats: ReadonlyMap<string, ChatSummary> = new Map();
  /** The conversations with something that waits for the person's answer. */
  let waiting: readonly string[] = [];
  /** The vendors' own ids of the app's conversations: what the hook writes of one of them is known here already. */
  const ownSessions = new Set<string>();
  /** Of these, the ones that went on in a terminal in the window: there the hook's word is the only one there is. */
  const inTerminal = new Set<string>();
  /** The terminals of the projects that are open in the window: the folder of each, and who is known to work in it, by the conversations of the vendors' programs, and in which folders: that need not be the terminal's own. */
  const openThere = new Map<string, { readonly folder: string; readonly agents: Map<string, { readonly from: Vendor; readonly session: string; readonly folders: Set<string> }> }>();
  /** When each of them was closed. */
  const closedThere = new Map<string, number>();
  /** Where the files are that the person handed over, by the names the page has for them. */
  const handed = new Map<string, string>();
  /** The vendors whose own service turned the app away for want of a sign-in, though their programs may still say that someone is signed in. */
  const turnedAway = new Set<Vendor>();
  /** The teammates' work, and whom it was heard of each that nobody was signed in there. */
  const passedOver = new Set<string>();
  /** How much is left to the models in each conversation, as the person last said it. */
  const lastWord = new Map<string, Mode>();
  /** That word again, where the host has not said yet that it keeps it. */
  const unheard = new Map<string, Extract<ChatCommand, { type: 'set-mode' }>>();
  /** How much is left to them there, as the page shows it as long as nothing else is said: by what the host last told. */
  const modeThere = new Map<string, Mode>();
  /** The turn the person last stopped in each: whatever else it comes to, nothing of it is gone on with by itself. */
  const stoppedIn = new Map<string, number>();
  /** So often something was said there, or a turn was begun: whether anything was, while something else was looked up. */
  const saidIn = new Map<string, number>();
  const heardIn = (chat: string): void => void saidIn.set(chat, (saidIn.get(chat) ?? 0) + 1);
  /** The projects that were taken away before it was known which conversations they have. */
  const leftEarly = new Set<string>();
  /** The projects being taken away or moved just now: nothing is begun in one any more. */
  const leaving = new Set<string>();
  /** The turns under way in the app's own conversations, and what the page was told of them. */
  let turns: Turns = new Map();
  let atWork: AppState['atWork'] = {};
  /** Which of a conversation's turns that is. */
  const turnNow = new Map<string, number>();
  /** The discussions under way in them, and what the page was told of those. */
  let talking: Talks = new Map();
  let talks: AppState['talks'] = {};
  let missed = false;
  let lines: HookLine[] = [];
  let stopped = false;

  const say = (state: Partial<AppState>): void => tell({ type: 'state', state });
  const rows = (): ChatRow[] => [...chats.values()].map(chatRow).sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt));

  /** Those whose allowance ran out in a conversation since the person last said something in it: by itself it goes to none of them again. */
  const spentIn = new Map<string, ReadonlySet<Vendor>>();
  /** Who is being taken over from, by the project and the one, with the calls to the person that wait for how that goes: gone on with, there is nothing for them to do. */
  const handing = new Map<string, { running: number; readonly calls: Call[]; lost: boolean }>();
  let takenOver: AppState['takenOver'] = {};
  const calls = (heard: readonly Call[]): void => {
    if (settings.sound) tell({ type: 'ring', ring: heard.some(({ ring }) => ring.ring === 'need') ? 'need' : 'done' });
    if (!settings.toast) return;
    // One for each of the four in each project, however many things it asks at once.
    const each = new Map(heard.map((call) => [`${call.project} ${call.ring.vendor}`, call]));
    for (const { project: key, chat, ring } of each.values()) {
      const project = mine.find((one) => one.key === key);
      if (project !== undefined) deps.notify({ ...ring, project, chat: chat === null ? null : { chat, title: chats.get(chat)?.title || tr`另一個對話` } });
    }
  };

  // The work, from inside and outside, as the rooms show it.
  const live = createLiveOffice({
    now,
    later,
    told(next) {
      rooms = next;
      say({ rooms });
    },
    whereIs: (actor) => ([...openThere.values()].some(({ agents }) => agents.has(actor)) ? 'terminal' : 'window'),
    rang(heard) {
      const now = heard.filter((call) => {
        // Not everything is done where the next sentence goes out by itself.
        if (call.ring.ring === 'done' && !call.ring.failed && chatsIn(call.project).some(({ chat }) => queue.follows(chat))) return false;
        const waits = call.ring.spent === true ? handing.get(`${call.project} ${call.ring.vendor}`) : undefined;
        waits?.calls.push(call);
        return waits === undefined;
      });
      if (now.length > 0) calls(now);
    },
  });
  /** Waits for something, but not longer than `ms`: null when it was not there by then. */
  const within = async <T>(what: Promise<T>, ms: number): Promise<T | null> => {
    let cancel = (): void => undefined;
    const first = await Promise.race([what, new Promise<null>((done) => (cancel = later(() => done(null), ms)))]);
    cancel();
    return first;
  };
  let outside: Outside = NOTHING_OUTSIDE;
  let cancelHeld: (() => void) | null = null;
  let seq = 0;
  const hookSetup = deps.hookScript === null ? null : createHookSetup({ places, env: deps.env, self: deps.self, script: deps.hookScript });
  let hooks: readonly HookRow[] = [];
  /** When each vendor's program last told of something, and what the page knows of that. */
  const heardAt = new Map<Vendor, string>();
  const sayHooks = (): void => say({ hooks: (hooks = hooks.map((row) => ({ ...row, heardAt: heardAt.get(row.vendor) ?? null }))) });
  const lookAtHooks = async (): Promise<void> => {
    if (hookSetup === null) return;
    const files = await hookSetup.look(Object.fromEntries(vendors.map(({ vendor, version }) => [vendor, version])));
    hooks = VENDORS.map((vendor) => ({ vendor, ...files[vendor], heardAt: null }));
    if (!stopped) sayHooks();
  };
  const heardFrom = (lines: readonly HookLine[]): void => {
    for (const { from, at } of lines) if (Date.parse(at) > Date.parse(heardAt.get(from) ?? '1970-01-01')) heardAt.set(from, at);
    // That it goes on is told now and then, and not with every line.
    if (hooks.some((row) => Date.parse(heardAt.get(row.vendor) ?? '') - Date.parse(row.heardAt ?? '1970-01-01') >= TELL_AGAIN)) sayHooks();
  };
  /** A turn's end that was held back goes on when nothing followed it. */
  const letHeldGo = (): void => {
    cancelHeld?.();
    const due = outsideDue(outside);
    cancelHeld =
      due === null
        ? null
        : later(() => {
            cancelHeld = null;
            const told = letGo(outside, now());
            outside = told.outside;
            live.hear(told.events);
            letHeldGo();
          }, Math.max(1, due - now()));
  };
  /** What is ended with its terminal says nothing of it any more: all that anyone was at there is over. */
  function goneWith(terminal: string): void {
    const there = openThere.get(terminal);
    openThere.delete(terminal);
    closedThere.set(terminal, now());
    if (there === undefined || stopped) return;
    const at = new Date(now()).toISOString();
    for (const { folders, ...one } of there.agents.values()) for (const folder of folders) {
      const told = hearOutside(outside, { ...SAYS_NOTHING, ...one, at, event: 'session.end', folder }, { seq: seq++, receivedAt: at, place: (folder) => placeOf(folder, mine, deps.platform) });
      outside = told.outside;
      live.hear(told.events);
    }
    letHeldGo();
  }
  /** What of a line of the hook's is news: the line, or nothing. One from a terminal in the window is while that is open: what ran in it ended with it, also with the app itself. `before`: it was written before the app was there. */
  const newsIn = (line: HookLine, before: boolean): readonly HookLine[] => {
    const { from, terminal, ...others } = line;
    if (terminal === undefined) return line.session === null || !ownSessions.has(line.session) || inTerminal.has(line.session) ? [line] : [];
    const there = openThere.get(terminal);
    if (there === undefined) {
      // A window that was opened from there goes on without it, and has the terminal's id all the same.
      const goesOn = !before && Date.parse(line.at) > (closedThere.get(terminal) ?? 0) + LAST_WORDS;
      return goesOn ? newsIn({ from, ...others }, before) : [];
    }
    // Who does not say which conversation it is in is told from the others by the terminal.
    const session = line.session ?? terminal;
    const agent = agentOf(from, session);
    const { folders } = there.agents.get(agent) ?? { folders: new Set<string>() };
    there.agents.set(agent, { from, session, folders: folders.add(line.folder ?? there.folder) });
    return [{ ...line, session }];
  };
  const reader = createHookReader({
    folder: join(places.hook, 'lines'),
    later,
    given(all, how) {
      const found = all.flatMap((line) => newsIn(line, how.replay));
      if (how.missed > 0 && !missed && !how.replay) say({ missed: (missed = true) });
      const receivedAt = new Date(now()).toISOString();
      const events = found.flatMap((line) => {
        const told = hearOutside(outside, line, { seq: seq++, receivedAt, place: (folder) => placeOf(folder, mine, deps.platform) });
        outside = told.outside;
        return told.events;
      });
      lines = [...lines, ...found].slice(-LINES_KEPT);
      if (how.replay) {
        // An end that is still held back is of before the app was opened, like the rest: nobody is called for it, now or
        // when its time is up.
        const told = letGo(outside, Infinity);
        outside = told.outside;
        events.push(...told.events);
      }
      live.hear(events, how.replay);
      letHeldGo();
      heardFrom(all);
    },
  });

  const keeper = createAllowanceKeeper({
    sources: allowanceSources({ places, programs: () => programs, isUpdating: (vendor) => updating.has(vendor), env: envs, now }),
    now,
    later,
    told(next) {
      const before = allowances;
      allowances = next;
      say({ allowances });
      sayFacts();
      queue.look();
      // Its service has answered since: that it cannot be reached is no longer so.
      for (const { vendor, state, at } of next) {
        const { cutOff, checkedAt, signedIn } = vendors.find((one) => one.vendor === vendor)!;
        const isNew = state === 'known' && Date.parse(at ?? '') > Date.parse(checkedAt ?? '');
        if ((cutOff === true || turnedAway.has(vendor)) && isNew) answered(vendor);
        // Said anew, and not left from before someone signed in.
        if (state === 'signed-out' && signedIn === 'yes' && before.find((one) => one.vendor === vendor)?.state !== 'signed-out') isTurnedAway(vendor);
      }
    },
  });

  // The chat host.
  const facts = (): HostFacts => ({ chats: places.chats, undo: places.undo, ownSettings: { file: places.ownSettings, home: places.home }, documents: places.documents, programs: { ...programs, ...Object.fromEntries([...updating].map((vendor) => [vendor, null])) }, updating: [...updating], language: languageNow(), env: envs, board: inOurs(board), used: boards.used, vendors, allowances, timed, bridge: { command: deps.self, script: deps.toolServer, env: { ELECTRON_RUN_AS_NODE: '1' } } });
  const host = createHostLink({
    fork: deps.forkHost,
    now,
    later,
    hear: heardOfHost,
    ended() {
      say({ waiting: (waiting = []) });
      const cutOff = [...turns.keys()];
      turns = new Map();
      for (const chat of cutOff) queue.ended(chat, 'interrupted', null);
      sayAtWork();
      talking = new Map();
      sayTalks();
      live.cutOff();
    },
    // The conversations are taken up again from what is kept of them.
    begun: () => void listChats(),
  });
  const terminals = createTermLink({
    fork: deps.forkTerminals,
    later,
    said(terminal, text) {
      tell({ type: 'terminal-said', terminal, text });
      saidThere.spoke(terminal);
      for (const one of setups.values()) if (one.row.terminal === terminal) one.heard(text);
    },
    ended(terminal, begun) {
      atTerminal.delete(terminal);
      goneWith(terminal);
      saidThere.over(terminal);
      tell({ type: 'terminal-ended', terminal, begun });
      for (const one of setups.values()) if (one.row.terminal === terminal) one.closed(begun);
    },
  });
  /** Whose program runs in which of the person's terminals, or is about to. */
  const atTerminal = new Map<string, Vendor>();
  /** What is said in the terminals, on its way into the conversations. */
  const saidThere = createTerminalSaid({ folder: places.said, ask: (ask) => host.ask(ask), now, later, newId: deps.newId, taken: (terminal, what) => tell({ type: 'terminal-taken', terminal, ...what }), begun: (terminal, chat) => terminals.give(terminal, chat), said: (chat) => queue.spoken(chat) });
  const nameOf = (path: string): string => basename(path) || path;
  let begun = false;
  function sayFacts(): void {
    if (begun && !stopped) host.facts(facts());
  }
  /** The ways to say no to what is asked just now, each as the answer that says it. */
  const refusals = new Set<string>();
  const answerKey = ({ chat, connection, request, option }: { chat: string; connection: string; request: string; option: string }): string => JSON.stringify([chat, connection, request, option]);
  /** Tells the page which seats are at work, where that changed. */
  function sayAtWork(): void {
    const own = [...turns].flatMap(([chat, turn]) => {
      const summary = chats.get(chat);
      return summary === undefined || summary.project === null ? [] : [{ key: summary.project.key, lead: summary.vendor, turn }];
    });
    sayAwake();
    const next = Object.fromEntries([...new Set(own.map(({ key }) => key))].map((key) => [key, seatsAtWork(own.filter((one) => one.key === key), board)]));
    if (JSON.stringify(next) !== JSON.stringify(atWork)) say({ atWork: (atWork = next) });
  }
  let isAwake = false;
  /** So many pictures are being drawn, or looks put together. */
  let drawing = 0;
  /** Keeps the computer awake while someone works, and while something goes out by itself soon. One that waits for the person's answer needs no computer that is awake. */
  function sayAwake(): void {
    const soon = (at: number | null): boolean => at !== null && at - now() <= AWAKE_FOR;
    const back = firstBack(leadersOf(board, vendors).map(({ vendor }) => vendor), allowances);
    const works = [...turns.keys()].some((chat) => !waiting.includes(chat)) || updating.size > 0 || drawing > 0;
    /** What waits for the person, for a terminal to be closed, or for nobody knows how long, waits asleep as well: its time alone keeps nobody up. */
    const canGo = (chat: string): boolean => {
      const way = wayOf(chat);
      return way === 'free' || (way === 'busy' && !waiting.includes(chat)) || (way === 'spent' && back !== null && soon(Date.parse(back.at)));
    };
    const follows = (): boolean => queue.waiting().some(canGo) || [...queue.times()].some(([chat, at]) => soon(at) && canGo(chat));
    const next = !stopped && settings.awake && (works || follows());
    if (next !== isAwake) deps.stayAwake((isAwake = next));
  }

  /** Whether something could go out in a conversation just now. */
  function wayOf(chat: string): Way {
    if (!areListed) return 'not-yet';
    const project = projectOfChat(chat);
    if (project === undefined) return 'gone';
    if (turns.has(chat) || takenOver[chat] !== undefined || leaving.has(project.key)) return 'busy';
    if (terminals.has((of) => of.chat === chat)) return 'terminal';
    const { ready, why } = readiness(board, vendors, allowances);
    return ready ? 'free' : why === 'used-up' ? 'spent' : 'not-yet';
  }
  /** What the person has said for later, and when it goes out. */
  const queue = createQueue({
    file: keptFile(places.queue, QueueFile, { v: 1, lists: [] }),
    now,
    later,
    newId: deps.newId,
    way: wayOf,
    send: (chat, text, those, begins) => sayLater(chat, text, those, begins),
    takesIn: (chat) => turns.has(chat) && stoppedIn.get(chat) !== turnNow.get(chat) && (talking.get(chat)?.meeting !== true || talking.get(chat)!.state === 'done'),
    async putIn(chat, text, begins) {
      const came = await command({ type: 'put-in', chat, turn: turnNow.get(chat)!, to: 'lead', text }, begins);
      return came.ok ? null : came.why;
    },
    goOn(chat, from, begins) {
      const to = nextLead(board, vendors, allowances, chats.get(chat)?.vendor ?? from)?.vendor ?? from;
      return sayLater(chat, to === from ? cameBackWords(from) : goOnWords(from), [], begins, to);
    },
    stop(chat) {
      const turn = turnNow.get(chat);
      if (turn === undefined) return;
      stoppedIn.set(chat, turn);
      void host.ask({ type: 'command', command: { type: 'stop', chat, turn }, files: {} }).catch(() => undefined);
    },
    told(next) {
      say({ queues: (queues = next) });
      sayAwake();
      const those = queue.timed();
      if (JSON.stringify(those) === JSON.stringify(timed)) return;
      timed = those;
      sayFacts();
    },
    looked: sayAwake,
  });
  let queues: Readonly<Record<string, QueueNews>> = {};
  let timed: HostFacts['timed'] = {};
  /** Says it in a conversation without the person there. How much is left to the models goes by what the conversation has: with none told, the host holds to that, and lets nobody have more by it than they had (`keepForLead`). Where it did not say that it has the person's last word on that, as when it went down just then, it is told again; and where that comes to nothing, everything is asked first, or only planned where that was the word. */
  async function sayLater(chat: string, text: string, those: readonly QueuedWith[], begins: () => boolean, lead?: Vendor): Promise<string | null> {
    const attached = those.map((one): Sent => {
      if (one.is === 'file') return { is: 'file', id: one.id };
      const { file, ...picture } = one;
      return { ...picture, ...(file !== undefined && { file }) };
    });
    const came = await atChat(chat, async (): Promise<Reply> => {
      // A terminal was opened there meanwhile: the person is in it, and it is not closed under their hands.
      if (terminals.has((of) => of.chat === chat)) return { ok: false, why: 'terminal' };
      if (!chats.has(chat)) return { ok: false, why: 'gone' };
      spentIn.delete(chat);
      let less: Mode | null = null;
      for (let word = unheard.get(chat); word !== undefined; ) {
        const came = await command(word);
        const now = unheard.get(chat);
        // Another word has come by the time this one is heard.
        if (now !== word) {
          word = now;
          continue;
        }
        if (came.ok && came.value !== 'not-kept') unheard.delete(chat);
        if (!came.ok) {
          less = lessOf(word.mode, 'ask');
          lastWord.set(chat, less);
          unheard.set(chat, { type: 'set-mode', chat, mode: less });
        }
        break;
      }
      return command({ type: 'send', chat, message: deps.newId(), text, ...(attached.length > 0 && { attached }), ...(lead !== undefined && { lead }), ...(less !== null && { mode: less }) }, begins);
    });
    return came.ok ? null : came.why;
  }

  /** Tells the page who is at a discussion, where that changed. */
  function sayTalks(): void {
    const next = roomTalks(talking, (chat) => {
      const summary = chats.get(chat);
      return summary === undefined || summary.project === null ? null : { project: summary.project.key, host: summary.vendor };
    });
    if (JSON.stringify(next) !== JSON.stringify(talks)) say({ talks: (talks = next) });
  }
  /** Whether one of the four is at work, in the project of this conversation, on something that is not of it. */
  const hasOtherWork = (chat: string, vendor: Vendor): boolean => {
    const desk = rooms[chats.get(chat)?.project?.key ?? '']?.desks[vendor];
    return desk !== undefined && desk.shown.mood !== null && desk.chat !== chat;
  };
  /** Its service answered the app: whoever is signed in there still is. */
  function answered(vendor: Vendor): void {
    turnedAway.delete(vendor);
    void lookAt(vendor, true);
  }
  /** Its service would not answer without someone signing in: that holds, whatever its program says, until someone has. Nothing new where the program says itself that nobody is. */
  function isTurnedAway(vendor: Vendor): void {
    if (turnedAway.has(vendor) || vendors.some((one) => one.vendor === vendor && one.signedIn === 'no')) return;
    turnedAway.add(vendor);
    void lookAt(vendor, false);
  }
  /** It turned something down for want of allowance: it has none left, and whoever is asked next goes by that. */
  function ranOut(vendor: Vendor): void {
    keeper.ranOut(vendor);
    if (settings.quota) void keeper.refresh(vendor);
  }
  /** What is drawn or put together is no part of any conversation: what it says of the one who was at it is heard here. */
  async function drawnBy<T extends 'draw' | 'draw-on-page' | 'dress'>(vendor: Vendor, asked: Promise<HostReply<T>>): Promise<HostReply<T>> {
    drawing += 1;
    sayAwake();
    const came: HostReply<'draw' | 'draw-on-page' | 'dress'> = await asked.finally(() => {
      drawing -= 1;
      sayAwake();
    });
    const why = !came.ok ? came.why : 'why' in came.value ? came.value.why : null;
    if (why === 'no-quota') ranOut(vendor);
    if (why === 'signed-out') isTurnedAway(vendor);
    return asked;
  }
  /** What is to be known here of an event before the page has it. */
  function note(event: ChatEvent): void {
    const next = turnsAfter(turns, event);
    if (event.type === 'turn-started' && next !== turns) {
      turnNow.set(event.chat, event.turn!);
      heardIn(event.chat);
    }
    if (event.type === 'mode') modeThere.set(event.chat, event.mode);
    if (next !== turns) {
      turns = next;
      sayAtWork();
      void refit();
    }
    const heard = talksAfter(talking, event, (vendor) => hasOtherWork(event.chat, vendor));
    if (heard !== talking) {
      talking = heard;
      sayTalks();
    }
    if (event.type === 'session' && event.vendorSession !== null) ownSessions.add(event.vendorSession);
    if (event.type === 'turn-ended' && event.trouble === 'no-quota' && !event.replay && chats.has(event.chat)) {
      // Who leads next goes by what is left.
      const { vendor } = chats.get(event.chat)!;
      ranOut(vendor);
      // It was coming to its end already when the person stopped it: that is still the last they said of it.
      if (stoppedIn.get(event.chat) === event.turn) queue.ended(event.chat, 'stopped', null);
      else if (!handOn(event.chat, vendor)) queue.ended(event.chat, event.reason, { from: vendor, goes: settings.resume });
    } else if (event.type === 'turn-ended' && !event.replay) queue.ended(event.chat, event.reason, null);
    if (event.type === 'turn-ended' && !event.replay && chats.has(event.chat)) {
      const { vendor } = chats.get(event.chat)!;
      if (event.trouble === 'signed-out') isTurnedAway(vendor);
      else if (event.reason === 'completed' && turnedAway.has(vendor)) answered(vendor);
    }
    if (event.type === 'teammate' && !event.replay)
      for (const { vendor, why } of event.passedOver) {
        // Each word about the same work says it again: it is news once, and the person may have signed in since.
        const key = `${event.ask} ${vendor}`;
        if (why !== 'signed-out' || passedOver.has(key)) continue;
        passedOver.add(key);
        isTurnedAway(vendor);
      }
    if (event.type !== 'permission') return;
    for (const { id, kind } of event.options) if (kind === 'reject-once' || kind === 'reject-always') refusals.add(answerKey({ ...event, option: id }));
    while (refusals.size > REFUSALS_KEPT) refusals.delete(refusals.values().next().value!);
  }
  function takeChats(summaries: Iterable<ChatSummary>): void {
    chats = new Map([...summaries].map((summary) => [summary.chat, summary]));
    for (const { vendorSession } of chats.values()) if (vendorSession !== null) ownSessions.add(vendorSession);
    say({ chats: rows() });
  }
  const takeChat = (summary: ChatSummary): void => takeChats(new Map([...chats, [summary.chat, summary]]).values());
  function heardOfHost(message: Exclude<FromHost, { type: 'answer' | 'closed' }>): void {
    switch (message.type) {
      case 'record':
        if (message.record.type === 'event') note(message.record.event);
        return tell({ type: 'record', record: recordForPage(message.record) });
      case 'passing':
        note(message.event);
        return tell({ type: 'passing', event: eventForPage(message.event) });
      case 'summary':
        return takeChat(message.summary);
      case 'waiting':
        say({ waiting: (waiting = message.chats) });
        return sayAwake();
      case 'activity':
        return live.hear([message.event]);
      case 'own-session':
        return void ownSessions.add(message.vendorSession);
      case 'allowance':
        return keeper.heard(message.allowance);
    }
  }
  let areListed = false;
  async function listChats(): Promise<void> {
    const listed = await host.ask({ type: 'list' });
    if (!listed.ok) return;
    takeChats(listed.value);
    const left = [...chats.values()].filter(({ project }) => project !== null && leftEarly.has(project.key)).map(({ chat }) => chat);
    leftEarly.clear();
    if (left.length > 0) void queue.leave(left);
    areListed = true;
  }

  const searchNow = (): Search => ({ bin: places.bin, env: deps.env, home: deps.home, platform: deps.platform, arch: deps.arch, self: deps.self, current: deps.current, projects: mine.flatMap(({ folder, real }) => (real === undefined ? [folder] : [folder, real])) });

  // The models of someone who is signed in are the ones there are: before that a program may tell of others, or of none.
  const listOf = (state: VendorState): VendorState['models'] => (state.signedIn === 'yes' ? state.models : []);
  /** Those the person has not been told of, but for an old one that is only told of again. */
  const newModels = (): NewModel[] =>
    vendors.flatMap((state) => {
      const known = told[state.vendor];
      return known === undefined ? [] : listOf(state).filter(({ id }) => !known.includes(id) && !isOlder(id, state.models)).map(({ id, label }) => ({ vendor: state.vendor, id, label }));
    });
  /** Of these vendors every model there is now is one the person knows of. */
  async function tellOf(these: readonly VendorState[]): Promise<void> {
    const more = these.filter((state) => listOf(state).length > 0).map((state) => [state.vendor, [...new Set([...listOf(state).map(({ id }) => id), ...(told[state.vendor] ?? [])])].slice(0, TOLD_MOST)] as const);
    if (more.length === 0) return;
    told = { ...told, ...Object.fromEntries(more) };
    await toldFile.write({ v: 1, told });
  }

  /** Which versions the person's Claude Code follows. (An isolated run looks at nothing of theirs, wherever their settings are.) */
  const ofClaude = (): Promise<Follows | null> => claudeFollows(places.bin === null ? deps.env : {}, places.home);
  /** Which one of each program is the newest. */
  const newest = createNewest({
    at: deps.platform === 'win32' ? deps.newest : null,
    there: () => VENDORS.filter((vendor) => programs[vendor] !== null),
    follows: ofClaude,
    fetch: deps.updates.fetch,
    later,
    told: () => {
      vendors = vendors.map(withNewer);
      say({ vendors });
    },
  });
  const withNewer = ({ newer: _, ...state }: VendorState): VendorState => {
    const newer = state.installed ? newest.than(state.vendor, state.version) : null;
    return { ...state, ...(newer !== null && { newer }) };
  };
  /** Its program begins to make way for a newer one, or is over with that: until then nothing begins it, and nobody is given to it. */
  function makesWay(vendor: Vendor, begins: boolean): void {
    if (begins) updating.add(vendor);
    else updating.delete(vendor);
    vendors = vendors.map(({ updating: _, ...state }) => ({ ...state, ...(updating.has(state.vendor) && { updating: true as const }) }));
    sayFacts();
    say({ vendors });
  }

  /** The look at each of the programs that began last. */
  const looks = new Map<Vendor, Promise<void>>();
  /** What each of the programs is being asked just now. */
  const asked = new Map<Vendor, Promise<unknown>>();
  /** Asks one of the programs what it says of itself. Of two looks at the same one, what the later one saw holds, and both are over with that one. */
  function lookAt(vendor: Vendor, quota: boolean): Promise<void> {
    // It is asked once the newer one is in its place.
    if (updating.has(vendor)) return Promise.resolve();
    const look: Promise<void> = see(vendor, quota, () => (looks.get(vendor) === look ? null : looks.get(vendor)!));
    looks.set(vendor, look);
    return look;
  }
  /** `after`: the look that began after this one, if there is one. */
  async function see(vendor: Vendor, quota: boolean, after: () => Promise<void> | null): Promise<void> {
    const asks = checkVendor(vendor, { program: programs[vendor], env: envs[vendor], folder: places.empty, now, quota });
    asked.set(vendor, Promise.allSettled([asked.get(vendor), asks]).then(() => undefined));
    const found = await asks;
    if (stopped) return;
    const next = after();
    if (next !== null) return next;
    // Not asked whether its service can be reached: what was seen of that last still holds.
    const cutOff = !quota && found.installed && found.signedIn === 'unknown' && vendors.some((one) => one.vendor === vendor && one.cutOff === true);
    const signedIn = found.installed && turnedAway.has(vendor) ? 'no' : found.signedIn;
    // Someone who was signed in here before has been told of its models; or its program still says that they are.
    const lapsed = signedIn === 'no' && found.installed && (told[vendor] !== undefined || found.signedIn === 'yes');
    const state = withNewer({ ...found, signedIn, ...(cutOff && { cutOff }), ...(lapsed && { lapsed }) });
    vendors = vendors.map((one) => (one.vendor === vendor ? state : one));
    if (told[vendor] === undefined) void tellOf([state]).catch(() => undefined);
    sayFacts();
    say({ vendors, newModels: newModels() });
    if (state.models.length > 0) modelsOf.set(vendor, state.models);
    void refit();
    queue.look();
    if (state.signedIn === 'yes') setups.get(vendor)?.done(state.until);
  }

  let finding: Promise<void> = Promise.resolve();
  /** The models each was last known to have: a look that did not learn them says nothing against them. */
  const modelsOf = new Map<Vendor, VendorState['models']>();
  /** The board that is always there goes by who is connected, until the person has said otherwise on it (`refitted`). Not while somebody is at work by it: once they are done. */
  function refit(): Promise<void> {
    return inTurn(`boards:${places.boards}`, async () => {
      const next = refitted(boards, vendors.map((one) => (one.models.length > 0 ? one : { ...one, models: modelsOf.get(one.vendor) ?? [] })));
      if (next === boards || stopped || turns.size > 0) return;
      const kept = await ownBoards.save(next);
      putBoards(kept ?? next);
    }).catch(() => undefined);
  }
  /** These are the person's boards from here on. */
  function putBoards(now: BoardSet): void {
    boards = now;
    board = boardIn(boards);
    say({ board, boards });
    sayAtWork();
    sayFacts();
    queue.look();
  }

  /** Looks for where the programs are. One time after the other: what an earlier one saw is not to be put in the place of what a later one did. */
  function find(): Promise<void> {
    const next = finding.then(async () => {
      const found = await findPrograms(searchNow());
      // A project may have been added while they were looked for.
      const next = await outsideOf(found, searchNow());
      // One that is making way may be nowhere at all for a moment.
      programs = { ...next, ...Object.fromEntries([...updating].map((vendor) => [vendor, programs[vendor]])) };
    });
    finding = next.catch(() => undefined);
    return next;
  }
  /** `whole`: every program is asked all there is to ask. `asks`: they are being asked by now, so what somebody did just now may not be in it. */
  let checking: { readonly found: Promise<void>; readonly done: Promise<void>; readonly whole: boolean; readonly asks: boolean } | null = null;
  let cancelCheck: (() => void) | null = null;
  /** Looks at the four programs: where they are, and what each says of itself. One look at a time. `asked`: the person has asked for it, and not the clock. `byHand`: they pressed for it, so it is as things are from now on. */
  const check = (asked: boolean = false, byHand: boolean = false): Promise<void> => checkOf(asked, byHand).done;
  /** The same, and of that very look also when it is known which of them are on this computer. */
  function checkOf(asked: boolean, byHand: boolean): { readonly found: Promise<void>; readonly done: Promise<void> } {
    const before = checking;
    // What they are being asked by now may be from before what the person did: it counts for nothing, and they are asked anew at once.
    const anew = before !== null && before.asks && byHand;
    const whole = asked || settings.quota;
    if (before !== null && !anew) {
      if (before.whole || !whole) return before;
      const next = before.done.catch(() => undefined).then(() => checkOf(asked, byHand));
      const found = next.then((one) => one.found);
      // Not everybody waits for that, and what went wrong is told by `done` as well.
      found.catch(() => undefined);
      return { found, done: next.then((one) => one.done) };
    }
    const how: { asks: boolean; whole: boolean; /** It is known which of them are on this computer. */ found: Promise<void>; done: Promise<void> } = { whole, asks: false, found: Promise.resolve(), done: Promise.resolve() };
    checking = how;
    how.done = (async () => {
      cancelCheck?.();
      await (how.found = find());
      if (stopped) return;
      // The host knows where they are, and what each says of itself, before the page can ask anything by it.
      sayFacts();
      how.asks = true;
      await Promise.all(VENDORS.map((vendor) => lookAt(vendor, whole)));
      if (!stopped && checking === how) cancelCheck = later(() => void check(), CHECK_EVERY);
    })().finally(() => {
      if (checking === how) checking = null;
    });
    if (anew) for (const vendor of VENDORS) looks.set(vendor, how.done);
    return how;
  }
  /** Looks once more, after the look that may be under way: that one began with other projects. */
  const checkAnew = (): void => void (checking?.done ?? Promise.resolve()).then(() => check()).catch(() => undefined);

  /** Looks for this one's program where it was not there before, and asks it what it says of itself. */
  async function lookFor(vendor: Vendor): Promise<void> {
    if (programs[vendor] === null) {
      await find();
      if (programs[vendor] === null) return;
      sayFacts();
    }
    await lookAt(vendor, true);
  }
  /** Whole lines, as many of the last as are kept. */
  const lastOf = (words: string): string => (words.length > WORDS_KEPT ? words.slice(words.indexOf('\n', words.length - WORDS_KEPT) + 1) : words);
  /** What goes on in a terminal to get each of the four ready, or did and came to nothing. `words`: all that was said there; `look`: is it done? `done`: it is; `closed`: its terminal is over; `end`: it is not waited for any more. */
  const setups = new Map<Vendor, { readonly row: SetupRow; words(): string; heard(text: string): void; look(atOnce?: boolean): void; done(until?: string): void; closed(begun: boolean): void; end(): void }>();
  const setupRows = (): SetupRow[] => VENDORS.flatMap((vendor) => setups.get(vendor)?.row ?? []);
  const saySetups = (): void => say({ setups: setupRows() });
  const endSetup = (terminal: string): Promise<void> => terminals.close((_, id) => id === terminal);
  /** Looks again and again whether someone is signed in to this one, until someone is or its terminal is over. */
  function waitFor(begun: Omit<SetupRow, 'stands'>): void {
    const { vendor, terminal, began } = begun;
    let row: SetupRow = { ...begun, stands: 'going' };
    let ended: Exclude<SetupRow['stands'], 'going'> | null = null;
    let cancel = (): void => undefined;
    let looking = false;
    let again = false;
    let words = '';
    /** Until when the sign-in holds that is to be made anew before its time: it is done once there is a later one. */
    const heldUntil = begun.renews === true ? (vendors.find((one) => one.vendor === vendor)?.until ?? null) : null;
    /** Whether its installer is over, if there is one. */
    let isIn = row.does !== 'install';
    let isDone = false;
    const isOn = (): boolean => !stopped && setups.get(vendor) === own;
    const soon = (): void => void (cancel = later(() => own.look(), setupPause(now() - began)));
    const own: NonNullable<ReturnType<typeof setups.get>> = {
      get row() {
        return row;
      },
      words: () => words,
      heard(text: string): void {
        words = lastOf(words + text);
        if (isIn || !saysSignInNext(words)) return;
        isIn = true;
        if (isDone) own.done(undefined);
      },
      look(atOnce = false): void {
        if (!isOn()) return;
        // The one under way may have begun before what is to be seen now.
        if (looking) return void (again ||= atOnce);
        looking = true;
        again = false;
        cancel();
        void lookFor(vendor).catch(() => undefined).then(() => {
          looking = false;
          if (!isOn()) return;
          if (again) return own.look();
          if (ended !== null) {
            if (row.stands === ended) return;
            row = { ...row, stands: ended };
            return saySetups();
          }
          if (now() - began < SETUP_MOST) return soon();
          // The person will hardly come back to it.
          void endSetup(terminal);
        });
      },
      done(until): void {
        if (heldUntil !== null && ended === null && !(Date.parse(until ?? heldUntil) > Date.parse(heldUntil))) return;
        // Someone was signed in here from before. The installer is not cut short at its last steps, and nobody is asked to sign in after it.
        if (!isIn && ended === null) return void (isDone = true);
        own.end();
        saySetups();
        later(() => void endSetup(terminal), isDone ? 0 : LET_END);
        void keeper.refresh(vendor);
      },
      closed(begun: boolean): void {
        ended = begun ? 'over' : 'never';
        // Whoever signed in has done so by now: its program is to be believed again.
        if (begun) turnedAway.delete(vendor);
        own.look(true);
      },
      end(): void {
        cancel();
        if (isOn()) setups.delete(vendor);
      },
    };
    setups.set(vendor, own);
    soon();
    saySetups();
  }
  /** Has a line of PowerShell done in a terminal of its own, for a page to look at. False: there are as many as there can be. What puts one vendor's program there, or signs in to it, is given no other vendor's keys. */
  function openSetup(vendor: Vendor, terminal: string, starts: Program): boolean {
    // The app may have been started from another PowerShell: with the modules of that one Windows' own cannot do its work.
    const env = { ...Object.fromEntries(Object.entries(programEnv(deps.env, places.bin, vendor)).filter(([name]) => name.toUpperCase() !== 'PSMODULEPATH')), ...IN_TERMINAL };
    return terminals.open(terminal, { project: null, chat: null }, { file: starts.file, args: starts.before, folder: deps.home, env, ...FIRST_SIZE });
  }

  /** Once nothing puts a newer one of this program in its place any more: looks for where it is now, and which one. */
  async function lookAnew(vendor: Vendor): Promise<void> {
    makesWay(vendor, false);
    await find();
    sayFacts();
    await lookAt(vendor, true);
    void keeper.refresh(vendor);
  }
  /** Sees it through that a newer one of a program takes its place: it has when its terminal is over and the program is another one than before. */
  function seeThrough(begun: Omit<SetupRow, 'stands'>, was: string | null): void {
    const { vendor, terminal } = begun;
    let row: SetupRow = { ...begun, stands: 'going' };
    let words = '';
    const giveUp = (): (() => void) => later(() => void endSetup(terminal), UPDATE_MOST);
    let cancel = giveUp();
    const isOn = (): boolean => !stopped && setups.get(vendor) === own;
    const isThere = (): boolean => {
      const { installed, version, newer } = vendors.find((one) => one.vendor === vendor)!;
      return installed && version !== null && (newer === undefined || isNewer(version, was ?? version));
    };
    /** One that did not get there may have since, by the person's own hand: that is seen whenever its program is looked at. */
    const seen = (): void => {
      if (row.stands === 'going' || !isOn() || !isThere()) return;
      own.end();
      saySetups();
    };
    const own: NonNullable<ReturnType<typeof setups.get>> = {
      get row() {
        return row;
      },
      words: () => words,
      heard(text) {
        words = lastOf(words + text);
        // It is at it still: cut off in the middle there would be neither the older one nor the newer.
        cancel();
        cancel = giveUp();
      },
      look: seen,
      done: seen,
      closed(ran) {
        cancel();
        void lookAnew(vendor)
          .catch(() => undefined)
          .then(() => {
            if (!isOn()) return;
            if (ran && isThere()) own.end();
            else row = { ...row, stands: ran ? 'over' : 'never' };
            saySetups();
          });
      },
      end() {
        cancel();
        if (isOn()) setups.delete(vendor);
      },
    };
    setups.set(vendor, own);
    saySetups();
  }
  /** Has the newest one of a program take the place of the one that is there. Nothing of that vendor's runs meanwhile: Windows does not let go of a program that does. */
  async function bringNewest(vendor: Vendor): Promise<Reply> {
    const program = programs[vendor];
    if (program === null) return { ok: false, why: 'not-installed' };
    const last = setups.get(vendor);
    if (updating.has(vendor)) return did;
    // Someone is just signing in to it.
    if (last?.row.stands === 'going' || [...atTerminal.values()].includes(vendor)) return { ok: false, why: 'busy' };
    if (terminals.isFull()) return { ok: false, why: 'all-busy' };
    makesWay(vendor, true);
    let begun = false;
    try {
      const rests = await host.ask({ type: 'vendor-rest', vendor });
      // Where the chat's own process does not answer, nothing of the chat's runs either.
      if (!rests.ok && rests.why === 'busy') return rests;
      // The app itself may be asking it something: Windows would not let go of it for that either.
      if ((await within(Promise.allSettled([asked.get(vendor), keeper.settled(vendor)]), ASKED_MOST)) === null) return { ok: false, why: 'busy' };
      const [from, follows] = await Promise.all([broughtBy(vendor, program, searchNow()), ofClaude()]);
      if (vendor === 'claude' && follows === null) {
        // The person has since said that theirs is to stay as it is: what was offered before is over.
        void newest.look();
        return refused;
      }
      const script = updateScript(vendor, program, from, follows ?? 'latest');
      const starts = script === null || stopped ? null : deps.setupProgram(script, { vendor, does: 'update' });
      if (starts === null) return refused;
      last?.end();
      const terminal = deps.newId();
      if (!openSetup(vendor, terminal, starts)) {
        saySetups();
        return { ok: false, why: 'all-busy' };
      }
      seeThrough({ vendor, does: 'update', terminal, build: deps.build, began: now() }, vendors.find((one) => one.vendor === vendor)?.version ?? null);
      begun = true;
      return did;
    } finally {
      if (!begun) makesWay(vendor, false);
    }
  }
  async function setUp(vendor: Vendor, does: SetupRow['does'] | 'stop'): Promise<Reply> {
    if (does === 'update') return bringNewest(vendor);
    const last = setups.get(vendor);
    // It is not cut short but by the person's own word.
    if (does !== 'stop' && updating.has(vendor)) return { ok: false, why: 'updating' };
    /** Two at a time would be in each other's way: the browser answers only one of them. */
    const giveUp = async (): Promise<void> => {
      last?.end();
      if (last !== undefined) await endSetup(last.row.terminal);
    };
    if (does === 'stop') {
      const over = giveUp();
      saySetups();
      await over;
      if (last?.row.does === 'update') {
        void lookAnew(vendor).catch(() => undefined);
        return did;
      }
      // It may have come further than was seen.
      void lookFor(vendor).catch(() => undefined);
      return did;
    }
    const program = programs[vendor];
    if (does !== 'install' && program === null) return { ok: false, why: 'not-installed' };
    // One that is there already is not put there again.
    const really = program === null ? 'install' : does === 'install' ? 'sign-in' : does;
    if (last?.row.stands === 'going' && last.row.does === really && now() - last.row.began < SAME_PRESS) return did;
    const script = program === null ? installScript(vendor, installedAt(vendor, deps.env, deps.home)) : signInScript(vendor, program, really === 'sign-in-code');
    const starts = script === null ? null : deps.setupProgram(script, { vendor, does: really });
    if (starts === null) return refused;
    if (last?.row.stands !== 'going' && terminals.isFull()) return { ok: false, why: 'all-busy' };
    // The page is told only of the new one, in the old one's place: whoever looks at its screen goes on looking.
    await giveUp();
    if (stopped) return refused;
    const terminal = deps.newId();
    if (!openSetup(vendor, terminal, starts)) {
      saySetups();
      return { ok: false, why: 'all-busy' };
    }
    const renews = really !== 'install' && vendors.some((one) => one.vendor === vendor && one.signedIn === 'yes' && one.until !== undefined);
    waitFor({ vendor, does: really, terminal, build: deps.build, began: now(), ...(renews && { renews }) });
    return did;
  }

  const setProjects = (next: readonly Project[]): void => {
    mine = next;
    live.watch(mine.map((project) => project.key));
    say({ projects: rowsOf(), rooms: live.rooms() });
  };
  /** The keys the projects had before their folders were found at other places, since the app began. */
  const wereAt = new Map<string, string>();
  /** Where the app's own folder can be: their documents, or their own folder where nothing may be put into those. */
  const ownIn = [places.documents, places.home];
  const free: ReadonlySet<string> = new Set(freeFolders(ownIn).map((folder) => projectKey(folder, deps.platform)));
  const rowsOf = (): ProjectRow[] =>
    projectRows(mine, deps.home, deps.platform).map((plain) => {
      const row: ProjectRow = free.has(plain.key) ? { ...plain, free: true } : plain;
      const was = wereAt.get(row.key);
      // A folder that is where the other one was is a project of its own.
      return was === undefined || mine.some(({ key }) => key === was) ? row : { ...row, was };
    });
  const projectOf = (key: string): Project | undefined => (leaving.has(key) ? undefined : mine.find((project) => project.key === key));
  /** The project a conversation is of, as long as that is one of the person's and still has the folder the conversation works in. */
  const projectOfChat = (chat: string): Project | undefined => {
    const summary = chats.get(chat);
    const project = projectOf(summary?.project?.key ?? '');
    return project !== undefined && projectKey(summary!.folder, deps.platform) === project.key ? project : undefined;
  };
  /** What was found inside a folder that is a project from now on is no program to start any more. */
  const looksOutside = async (): Promise<void> => {
    programs = await outsideOf(programs, searchNow());
    sayFacts();
    checkAnew();
  };
  const added = async (project: Project | null) => {
    if (project === null) return null;
    // By this key it is itself again, and no other one's past.
    for (const [now, was] of wereAt) if (was === project.key || now === project.key) wereAt.delete(now);
    setProjects(await projects.list());
    await looksOutside();
    return { key: project.key };
  };

  const chatsIn = (key: string): ChatSummary[] => [...chats.values()].filter((summary) => summary.project?.key === key);
  /** Moving a project and taking one away, one after the other: what the one has in its hands the next is not to take from it. */
  let moving: Promise<unknown> = Promise.resolve();
  const inOrder = <T>(work: () => Promise<T>): Promise<T> => {
    const next = moving.then(work);
    moving = next.catch(() => undefined);
    return next;
  };
  /** Ends all that is open in a project, with what was said in its terminals on the records it belongs to. `forgets`: what was said in one with no conversation yet is brought in no more. False: something still works there. */
  async function emptied(key: string, forgets: boolean): Promise<boolean> {
    const its = chatsIn(key);
    const ended = await within(Promise.all(its.map(({ chat }) => host.ask({ type: 'command', command: { type: 'close', chat } }))), LEAVE_MS);
    if (ended === null || ended.some((reply) => !reply.ok && reply.why !== 'gone')) return false;
    await terminals.close((of) => of.project === key);
    if (forgets) await saidThere.forget((of) => of.project.key === key && of.chat === null, async () => undefined);
    await within(Promise.all(its.map(({ chat }) => saidThere.settled(chat))), LEAVE_MS);
    return true;
  }
  const isAtWork = (key: string): boolean => chatsIn(key).some(({ chat }) => turns.has(chat)) || terminals.has((of) => of.project === key);
  /**
   * Puts the conversations of a project whose folder is at another place now with the one it is there. Nothing is open
   * in them, and the page is told of nothing yet. `some`: not all of them could be moved, and those are where they were.
   */
  async function goAlong(from: { readonly key: string; readonly folder: string }, { key, label, folder }: HostProject): Promise<'all' | 'some' | 'none'> {
    const its = chatsIn(from.key);
    const reply = await host.ask({ type: 'chats-move', from: from.folder, chats: its.map(({ chat }) => chat), project: { key, label, folder } });
    if (!reply.ok) return 'none';
    chats = new Map([...chats, ...reply.value.map((summary) => [summary.chat, summary] as const)]);
    return reply.value.length < its.length ? 'some' : 'all';
  }
  /** All of it in one: the page never has a project without its conversations. Then what was said in the terminals of `from` and could not be brought in from there. */
  async function haveMoved(from: string, { key, label, folder }: HostProject): Promise<void> {
    live.watch(mine.map((one) => one.key));
    say({ projects: rowsOf(), rooms: live.rooms(), arranged: ownRooms.arranged(), chats: rows() });
    await within(saidThere.moved(from, { key, label, folder }).catch(() => undefined), LEAVE_MS);
  }
  /** The folder of this project is at `folder` now. */
  async function moveProject(key: string, folder: string): Promise<AppReply<'project-move'>> {
    const [to, project] = [await projects.look(folder), projectOf(key)];
    if (project === undefined || to === null || !areListed) return { ok: false, why: 'refused' };
    // Two projects become one only where the person was asked about that: from the tab of the other one.
    if (to.key !== key && mine.some((one) => one.key === to.key)) return { ok: true, value: (await projects.gone(project.folder)) ? 'taken' : 'both' };
    if (isAtWork(key)) return { ok: true, value: 'busy' };
    leaving.add(key);
    let left = false;
    try {
      if (!(await emptied(key, false))) return { ok: true, value: 'busy' };
      if (to.key !== key) {
        const went = await goAlong({ key, folder: project.real ?? project.folder }, to);
        if (went === 'none') return { ok: false, why: 'refused' };
        left = went === 'some';
        // What another project at that place was arranged like once, nobody sees any more.
        await ownRooms.move(key, to.key, 'from');
      }
      // The last of all: until then the project is where it was, and all of this can be asked for again.
      mine = await projects.move(key, to);
      if (to.key !== key) wereAt.set(to.key, key);
    } finally {
      leaving.delete(key);
    }
    await haveMoved(key, to);
    await looksOutside();
    return { ok: true, value: { key: to.key, left } };
  }
  /** The projects whose folders are not there any more, but for `here`; and those a project was moved from with something left behind. The one last spoken in first. */
  async function leftBehind(here: string): Promise<(LeftRow & { folder: string })[]> {
    const found = new Map<string, LeftRow & { folder: string }>();
    for (const { project, folder } of [...chats.values()].sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt))) {
      if (project === null || project.key === here) continue;
      const own = mine.find(({ key }) => key === project.key);
      found.set(project.key, { key: project.key, label: project.label, folder: own?.real ?? folder, tab: own !== undefined, chats: (found.get(project.key)?.chats ?? 0) + 1 });
    }
    const were = new Set(wereAt.values());
    const gone = await Promise.all([...found.values()].map(async (row) => ((!row.tab && were.has(row.key)) || (await projects.gone(row.folder)) ? [row] : [])));
    return gone.flat();
  }
  /** Puts the conversations of one of those, and its rooms, with this project. False: not all of it could be done; asked again, the rest follows. */
  async function joinChats(key: string, into: string): Promise<boolean> {
    const from = (await leftBehind(into)).find((row) => row.key === key);
    const to = projectOf(into);
    if (from === undefined || to === undefined || isAtWork(key)) return false;
    leaving.add(key);
    let went: 'all' | 'some' | 'none' = 'none';
    try {
      if (await emptied(key, false)) went = await goAlong(from, to);
      if (went === 'all') {
        await ownRooms.move(key, into, 'to');
        if (from.tab) mine = await projects.remove(key);
      }
    } finally {
      leaving.delete(key);
    }
    if (went !== 'none') await haveMoved(key, to);
    return went === 'all';
  }

  /** Who leads a new conversation: the one asked for, as the board has it, else the first on the board that can. */
  const leadFor = (vendor: Vendor | null): Pick | null => (vendor === null ? leadPick(board, vendors, allowances) : (leadersOf(board, vendors).find((one) => one.vendor === vendor) ?? atMeeting(board, vendor)));
  /** The same with a model its account has. */
  const asOffered = (lead: Pick | null): Pick | null => lead && offeredPick(lead, vendors);

  type Reply = { ok: true; value: unknown } | { ok: false; why: string };
  const did: Reply = { ok: true, value: null };
  const refused: Reply = { ok: false, why: 'refused' };
  const doneAs = (done: Done): Reply => (done === 'gone' ? { ok: false, why: 'gone' } : { ok: true, value: done });

  const modeSaid = (given: ChatCommand): Mode | undefined => (given.type === 'send' || given.type === 'set-mode' ? given.mode : undefined);
  /** `begins`: asked right before it is handed on, for what may have been called off meanwhile. Whether the host may be given this: whatever can start a program or let one do more only in the project the conversation is of, and only while its folder is the one that was chosen. */
  async function command(asked: Exclude<ChatCommand, { type: 'open' }>, begins: () => boolean = () => true): Promise<Reply> {
    let given = asked;
    let lead: Pick | null = null;
    const files: Record<string, string> = {};
    if (given.type === 'send') {
      for (const one of given.attached ?? []) {
        const id = one.is === 'file' ? one.id : one.file;
        if (id === undefined) continue;
        const path = handed.get(id);
        // Of an earlier life of the app: nobody knows any more which file that was.
        if (path === undefined) return refused;
        files[id] = path;
      }
    }
    const says = modeSaid(given);
    const endsOnly = given.type === 'stop' || given.type === 'close' || (given.type === 'answer-permission' && refusals.has(answerKey(given)));
    if (!endsOnly) {
      if (!chats.has(given.chat)) return { ok: false, why: 'gone' };
      if (given.type === 'send') {
        // Two programs at one conversation would each write the other's words over. First of all, for it takes a moment: what is looked at below is as it is when the words go out.
        const { chat } = given;
        await terminals.close((of) => of.chat === chat);
        await saidThere.settled(chat);
        inTerminal.delete(chats.get(chat)?.vendorSession ?? '');
      }
      const project = projectOfChat(given.chat);
      if (project === undefined) return refused;
      // One that is not there at all is the host's to say: it has its own word for that.
      if ((given.type === 'send' || (given.type === 'set-mode' && given.mode !== 'ask' && given.mode !== 'plan')) && (await projects.still(project)) === 'moved') return refused;
      if (projectOfChat(given.chat) === undefined) return refused;
      // The person has said otherwise while the folder was looked at, and the host has that already or is given it next: what was said before does not undo it.
      if (says !== undefined && lastWord.get(given.chat) !== says) {
        if (given.type !== 'send') return did;
        const { mode: _, ...words } = given;
        given = words;
      }
      if (given.type === 'send') {
        // Whoever the board has lead by now takes the conversation as it is: one that was begun with another goes on with this one.
        const { lead: wished, ...words } = given;
        lead = asOffered(wished === undefined ? nextLead(board, vendors, allowances, chats.get(given.chat)!.vendor) : leadFor(wished));
        given = words;
      }
    }
    if (!begins()) return { ok: false, why: 'called-off' };
    return host.ask({ type: 'command', command: given, files, ...(lead !== null && { lead }) });
  }
  /**
   * The one who led it has nothing left, in the middle of the work: the next of the board's leading ones goes on where
   * that one stopped, and the person has nothing to press. What was left to the one before is not left to one that has
   * no check of its own: the host sees to that. Where nobody can, the page says so and why; whether somebody can.
   */
  function handOn(chat: string, from: Vendor): boolean {
    const spent = new Set(spentIn.get(chat)).add(from);
    spentIn.set(chat, spent);
    const project = projectOfChat(chat);
    const to = readiness(board, vendors, allowances).ready ? spareLead(board, vendors, allowances, from, spent) : null;
    if (project === undefined || stopped) return false;
    const key = `${project.key} ${from}`;
    if (to === null) {
      handing.delete(key);
      return false;
    }
    // Two conversations of one can run out together: the person is called when one of the two could not be handed on.
    const waits = handing.get(key) ?? { running: 0, calls: [], lost: false };
    waits.running++;
    handing.set(key, waits);
    say({ takenOver: (takenOver = { ...takenOver, [chat]: to }) });
    void atChat(chat, () => command({ type: 'send', chat, message: deps.newId(), text: goOnWords(from), lead: to }))
      .catch(() => refused)
      .then((came) => {
        const { [chat]: _, ...others } = takenOver;
        say({ takenOver: (takenOver = others) });
        // Under way already: the person was faster. Taken away meanwhile: there is nothing left to call them to.
        waits.lost ||= !came.ok && came.why !== 'busy' && !stopped && projectOfChat(chat) !== undefined;
        if (!came.ok && came.why !== 'busy') queue.ended(chat, 'failed', came.why === 'no-quota' ? { from: to, goes: settings.resume } : null);
        waits.running--;
        if (waits.running > 0) return;
        const over = (): void => {
          if (waits.running === 0 && handing.get(key) === waits) handing.delete(key);
        };
        // Gone on with: a call that is only just coming is for nothing any more.
        if (!waits.lost) return void later(over, HANDED_FOR);
        over();
        if (waits.calls.length > 0) calls(waits.calls);
      });
    return true;
  }
  /** What begins a program at a conversation or takes it away, one after the other: a terminal and the chat never begin at the same one at once. */
  const atChat = <T>(chat: string, work: () => Promise<T>): Promise<T> => inTurn(`terminal:${places.chats}:${chat}`, work);

  async function openTerminal(ask: Extract<AppAsk, { type: 'terminal-open' }>): Promise<Reply> {
    if (updating.has(ask.vendor)) return { ok: false, why: 'updating' };
    const terminal = deps.newId();
    atTerminal.set(terminal, ask.vendor);
    const reply = await openedAs(terminal, ask).catch((): Reply => refused);
    if (!reply.ok) atTerminal.delete(terminal);
    return reply;
  }
  async function openedAs(terminal: string, { project: key, vendor, chat, cols, rows }: Extract<AppAsk, { type: 'terminal-open' }>): Promise<Reply> {
    const project = projectOf(key);
    if (project === undefined) return refused;
    const program = programs[vendor];
    if (program === null) return { ok: false, why: 'not-installed' };
    if (chat !== null) {
      if (projectOfChat(chat)?.key !== key || turns.has(chat)) return refused;
      // Another one's, or one left over from before the page was loaded anew: what was said there comes first.
      await terminals.close((of) => of.chat === chat);
      await saidThere.settled(chat);
    }
    if (terminals.isFull()) return { ok: false, why: 'all-busy' };
    const still = await projects.still(project);
    if (still !== 'same') return still === 'gone' ? { ok: false, why: 'folder-missing' } : refused;
    // Things may have changed while that was waited for.
    if (projectOf(key) === undefined || stopped || (chat !== null && (!chats.has(chat) || turns.has(chat)))) return refused;
    // One that another led so far is with none of this vendor's models.
    const summary = chat === null || chats.get(chat)!.vendor !== vendor ? undefined : chats.get(chat);
    const lead = leadFor(vendor);
    // As the next message in the chat: by the model the board has it lead with, which is not always the one it went by so far.
    const model = lead?.model ?? summary?.model ?? null;
    const effort = leadOf(board).picks.find((pick) => pick.vendor === vendor && pick.model === model)?.effort ?? null;
    // The chat's own program ends, and the one who leads from here on is told what it was not there for.
    const ready = await host.ask(chat === null ? { type: 'terminal-begin', vendor, folder: project.folder, model, effort } : { type: 'terminal-ready', chat, lead: { vendor, model, effort } });
    if (!ready.ok) return ready;
    if (projectOf(key) === undefined || stopped || (chat !== null && !chats.has(chat))) return refused;
    const own = ready.value;
    const hears = own === null || vendor !== 'claude' ? null : ((await hookSetup?.said(terminal)) ?? null);
    const { file, before } = deps.inTerminal(program);
    const env = { ...programEnv(deps.env, places.bin, vendor), ...AGY_ENV, ...IN_TERMINAL, CHIBI_SWARM_TERMINAL: terminal };
    const args = [...before, ...(own === null ? [] : own.fresh ? beginsWith(own.session) : goesOnWith[vendor](own.session)), ...(model === null ? [] : withModel[vendor](model, effort)), ...(hears === null ? [] : ['--settings', hears])];
    const heard = own !== null && (vendor !== 'claude' || hears !== null);
    if (heard) saidThere.begin(terminal, { project: { key, label: project.label, folder: project.folder }, chat, vendor, session: own.session, model, effort });
    if (!terminals.open(terminal, { project: key, chat }, { file, args, folder: project.folder, env, cols, rows })) return { ok: false, why: 'all-busy' };
    openThere.set(terminal, { folder: project.folder, agents: new Map(own === null ? [] : [[agentOf(vendor, own.session), { from: vendor, session: own.session, folders: new Set([project.folder]) }]]) });
    if (own !== null) inTerminal.add(own.session);
    return { ok: true, value: { terminal, build: deps.build, goesOn: own?.goesOn === true, heard } satisfies OpenTerminal };
  }

  async function answer(ask: AppAsk): Promise<Reply> {
    switch (ask.type) {
      case 'hello':
        await loaded;
        // The page began anew, and knows of none that was there before. What is being got ready goes on: the state tells of that.
        await terminals.close((of) => of.project !== null);
        return { ok: true, value: { projects: rowsOf(), rooms: live.rooms(), allowances, vendors, board, boards, atWork, talks, takenOver, arranged: ownRooms.arranged(), templates: ownRooms.templates(), looks: ownLooks.looks(), worn: ownLooks.worn(), drawings: ownDrawings.all(), pieces: ownPieces.all(), settings, phrases, chats: rows(), waiting, queues, missed, hooks, setups: setupRows(), newModels: newModels(), update: updates.now() } satisfies AppState };
      case 'project-pick': {
        const folder = await deps.pickFolder();
        if (folder === null) return did;
        const project = await added(await projects.add(folder));
        return project === null ? refused : { ok: true, value: project };
      }
      case 'project-recent':
        return { ok: true, value: await projects.recent(lines) };
      case 'project-add': {
        const project = await added(await projects.addRecent(ask.key));
        return project === null ? refused : { ok: true, value: project };
      }
      case 'project-free': {
        const folder = await freeFolder(ownIn, languageNow());
        const project = folder === null ? null : await added(await projects.add(folder));
        return project === null ? refused : { ok: true, value: project };
      }
      case 'project-remove':
        // At once, and again when its turn has come: a move that was under way lets go of it at its end.
        leaving.add(ask.key);
        return inOrder(async () => {
          leaving.add(ask.key);
          try {
            // Something still works in that folder: gone from the window, nobody could see that or stop it.
            if (!(await emptied(ask.key, true))) return { ok: false, why: 'busy' };
            const its = mine.find(({ key }) => key === ask.key);
            const said = chatsIn(ask.key).map(({ chat }) => chat);
            if (!areListed) leftEarly.add(ask.key);
            setProjects(await projects.remove(ask.key));
            await queue.leave(said);
            // What was in its files goes with it. Should that fail, it goes by itself after a while.
            if (its !== undefined) await host.ask({ type: 'files-forget', folder: its.real ?? its.folder }).catch(() => undefined);
          } finally {
            leaving.delete(ask.key);
          }
          return did;
        });
      case 'project-move': {
        if (projectOf(ask.key) === undefined) return refused;
        const folder = await deps.pickFolder();
        return folder === null ? did : inOrder(() => moveProject(ask.key, folder));
      }
      case 'chats-left':
        return { ok: true, value: (await leftBehind(ask.project)).map(({ key, label, tab, chats: count }) => ({ key, label, tab, chats: count })) };
      case 'chats-take':
        return (await inOrder(() => joinChats(ask.from, ask.project))) ? did : refused;
      case 'project-style':
        setProjects(await projects.restyle(ask.key, ask.style));
        return did;
      case 'room-keep': {
        const project = projectOf(ask.project);
        if (project === undefined) return refused;
        await ownRooms.keep(ask.project, ask.own);
        // Before the style: a room that comes on show is the one that was arranged.
        say({ arranged: ownRooms.arranged() });
        if (project.style !== ask.style) setProjects(await projects.restyle(ask.project, ask.style));
        return did;
      }
      case 'template-save': {
        const id = await ownRooms.save(ask, ask.id);
        say({ templates: ownRooms.templates() });
        return id === null ? refused : did;
      }
      case 'template-rename': {
        const done = await ownRooms.rename(ask.id, ask.name);
        say({ templates: ownRooms.templates() });
        return done ? did : refused;
      }
      case 'template-there': {
        const isIt = await ownRooms.has(ask.id);
        say({ templates: ownRooms.templates() });
        return isIt ? did : refused;
      }
      case 'template-remove':
        await ownRooms.remove(ask.id);
        say({ templates: ownRooms.templates() });
        return did;
      case 'look-make': {
        const id = await ownLooks.make(ask.name, ask.slot, ask.picture, ask.vendor, ask.from);
        if (id === null) return refused;
        dressed(true);
        return { ok: true, value: { id } };
      }
      case 'look-save': {
        const id = await ownLooks.save(ask);
        if (id === null) return refused;
        dressed(true);
        return { ok: true, value: { id } };
      }
      case 'look-redraw':
        return dressed(await ownLooks.redraw(ask.id, ask.how, ask.pictures));
      case 'look-put':
        return dressed(await ownLooks.put(ask.id, ask.pictures));
      case 'look-fit':
        return dressed(await ownLooks.fit(ask.id, ask.slot, ask.fit));
      case 'look-take-out':
        return dressed(await ownLooks.takeOut(ask.id, ask.slot));
      case 'look-rename':
        return dressed(await ownLooks.rename(ask.id, ask.name));
      case 'look-nature':
        return dressed(await ownLooks.nature(ask.id, ask.nature));
      case 'look-remove':
        return dressed(await ownLooks.remove(ask.id));
      case 'look-give': {
        const its = await ownLooks.whole(ask.id);
        return its === null ? refused : { ok: true, value: await giveLook(its.look, its.bytesOf, deps.saveLook, its.lacks) };
      }
      case 'look-take': {
        const came = await takeLook(deps.pickLook, ownLooks.takeIn);
        if (typeof came === 'object') dressed(true);
        return { ok: true, value: came };
      }
      case 'look-wear':
        return dressed(await ownLooks.wear(ask.vendor, ask.id));
      case 'look-draw':
      case 'look-draw-change': {
        const { type: _, ...what } = ask;
        const came = await drawnBy(ask.vendor, host.ask({ type: 'draw', what }));
        if (!came.ok || 'why' in came.value) return came as Reply;
        // Kept before the page hears of it: it cost the person allowance, and the page may be gone by now.
        const id = await ownDrawings.keep({ vendor: ask.vendor, drawn: came.value.bytes, given: ask.character.bytes });
        if (id !== null) say({ drawings: ownDrawings.all() });
        return { ok: true, value: { bytes: came.value.bytes, id } };
      }
      case 'piece-keep': {
        const { type: _, ...piece } = ask;
        const id = await ownPieces.keep(piece);
        if (id !== null) furnished();
        return { ok: true, value: id };
      }
      case 'piece-remove': {
        const done = await ownPieces.remove(ask.id);
        if (done) furnished();
        return done ? did : refused;
      }
      case 'piece-draw':
      case 'look-draw-pose': {
        const { type: _, ...what } = ask;
        return drawnBy(ask.vendor, host.ask({ type: 'draw', what }));
      }
      case 'look-dress': {
        const { type: _, ...what } = ask;
        return drawnBy(ask.vendor, host.ask({ type: 'dress', what }));
      }
      case 'drawing-remove': {
        const done = await ownDrawings.remove(ask.id);
        if (done) say({ drawings: ownDrawings.all() });
        return done ? did : refused;
      }
      case 'look-draw-stop':
        return host.ask({ type: 'draw-stop' });
      case 'page-begin':
        await downloads.begin();
        return did;
      case 'page-end':
        downloads.end();
        return onPage > 0 ? host.ask({ type: 'draw-stop' }) : did;
      case 'page-open':
        await deps.openLink(PAGE_ADDRESS);
        return did;
      case 'page-draw': {
        const { type: _, ...what } = ask;
        // One that was called back may still be on its way out as the next is asked for: the host has that wait for it, and refuses what cannot wait.
        onPage++;
        try {
          return await drawnBy('claude', host.ask({ type: 'draw-on-page', what }));
        } finally {
          onPage--;
        }
      }
      case 'page-came':
        return { ok: true, value: await downloads.came(ask.not) };
      case 'drawing-keep': {
        const id = await ownDrawings.keep({ vendor: 'gemini', drawn: ask.drawn, given: ask.given.bytes });
        if (id !== null) say({ drawings: ownDrawings.all() });
        return { ok: true, value: id };
      }
      case 'allowance-refresh':
        await Promise.all(VENDORS.map((vendor) => keeper.refresh(vendor)));
        return did;
      case 'vendor-check': {
        turnedAway.clear();
        // Only of those on this computer the newest is asked for: they are looked for first, and what each says of itself is not waited for.
        const { found, done } = checkOf(true, ask.byHand);
        // The person may have turned that off while they were looked for.
        await Promise.all([done, found.then(() => (ask.byHand || settings.updates ? within(newest.look(), ASKED_MOST) : undefined))]);
        // The person may be on another network now: what is left is asked for anew as well.
        for (const { vendor, state } of allowances) if (state === 'cut-off') void keeper.refresh(vendor);
        return did;
      }
      case 'hook-set': {
        const done = (await hookSetup?.set(ask.vendor, ask.on, vendors.find((one) => one.vendor === ask.vendor)?.version ?? null)) === true;
        await lookAtHooks();
        return done ? did : refused;
      }
      case 'hooks-look':
        await lookAtHooks();
        return did;
      case 'vendor-setup':
        return inTurn(`setup:${places.own}:${ask.vendor}`, () => setUp(ask.vendor, ask.does));
      case 'models-seen':
        await tellOf(vendors);
        say({ newModels: newModels() });
        return did;
      case 'boards-save':
        // One after the other: what it is to take the place of is looked at once the one before is written.
        return inTurn(`boards:${places.boards}`, async () => {
          if (ask.instead !== undefined && !isDeepStrictEqual(ask.instead, boards)) return { ok: false, why: 'gone' };
          const kept = await ownBoards.save(ask.boards);
          putBoards(kept ?? ask.boards);
          // Who is connected may have changed while they were being changed.
          void refit();
          return kept === null ? did : { ok: false, why: 'gone' };
        });
      case 'voice-typing':
        return (await deps.openVoiceTyping()) ? did : { ok: false, why: 'not-open' };
      case 'phrases-save':
        await phrasesFile.write({ v: 1, phrases: ask.phrases });
        ({ phrases } = ask);
        say({ phrases });
        return did;
      case 'settings-save': {
        const was = settings;
        const anew = ask.settings.language !== was.language;
        // Another language only once it is kept: else half of the app would speak it, with no page to come that does.
        if (anew) await settingsFile.write(ask.settings);
        settings = ask.settings;
        say({ settings });
        if (settings.quota !== was.quota) askByItself();
        if (!settings.resume && was.resume) await queue.goesOnNoMore();
        sayAwake();
        if (settings.updates !== was.updates) for (const looks of [updates, newest]) looks.byItself(settings.updates);
        if (!anew) {
          await settingsFile.write(ask.settings);
          return did;
        }
        speak(settings.language);
        sayFacts();
        // Last of all: the page is another one from here on, and has nobody waiting for this answer.
        deps.openPage();
        return did;
      }
      case 'chat-create': {
        const project = projectOf(ask.project);
        if (project === undefined) return refused;
        const still = await projects.still(project);
        if (still !== 'same') return still === 'gone' ? { ok: false, why: 'folder-missing' } : refused;
        if (projectOf(ask.project) === undefined || !readiness(board, vendors, allowances).ready) return refused;
        const lead = asOffered(leadFor(ask.vendor));
        if (lead === null) return { ok: false, why: 'no-lead' };
        const about: HostProject = { key: project.key, label: project.label, folder: project.folder };
        const made = await host.ask({ type: 'create', chat: deps.newId(), project: about, vendor: lead.vendor, model: lead.model, effort: lead.effort });
        if (!made.ok) return made;
        takeChat(made.value);
        return { ok: true, value: chatRow(made.value) };
      }
      case 'chat-branch': {
        if (projectOfChat(ask.chat) === undefined) return refused;
        // Neither is its project moved nor taken away meanwhile.
        return inOrder(async () => {
          const project = projectOfChat(ask.chat);
          const still = project === undefined ? 'moved' : await projects.still(project);
          if (still !== 'same') return still === 'gone' ? { ok: false, why: 'folder-missing' } : refused;
          const made = await host.ask({ type: 'branch', chat: ask.chat, turn: ask.turn, to: deps.newId() });
          if (!made.ok) return made;
          takeChat(made.value);
          return { ok: true, value: chatRow(made.value) };
        });
      }
      case 'chat-read': {
        const read = await host.ask({ type: 'read', chat: ask.chat });
        if (!read.ok) return read;
        const { records, cards, mode } = read.value;
        cards.forEach(note);
        modeThere.set(ask.chat, mode);
        return { ok: true, value: { records: records.map(recordForPage), cards: cards.map(eventForPage), mode } };
      }
      case 'chat-rename': {
        const renamed = await host.ask({ type: 'rename', chat: ask.chat, title: ask.title });
        return renamed.ok ? did : renamed;
      }
      case 'chat-remove':
        return atChat(ask.chat, async () => {
          const removed = await host.ask({ type: 'remove', chat: ask.chat });
          if (!removed.ok) return removed;
          for (const map of [lastWord, unheard, modeThere, stoppedIn, saidIn]) map.delete(ask.chat);
          await saidThere.forget((of) => of.chat === ask.chat, () => terminals.close((of) => of.chat === ask.chat));
          takeChats([...chats.values()].filter(({ chat }) => chat !== ask.chat));
          queue.forget([ask.chat]);
          return did;
        });
      case 'chat-command': {
        const asked = ask.command;
        // Kept as it is said, not when its turn comes: what the person says later is the later word.
        const says = modeSaid(asked);
        const word: Extract<ChatCommand, { type: 'set-mode' }> | null = says === undefined || !chats.has(asked.chat) ? null : asked.type === 'set-mode' ? asked : { type: 'set-mode', chat: asked.chat, mode: says, ...(asked.type === 'send' && asked.modeFor !== undefined && { for: asked.modeFor }) };
        if (word !== null) {
          lastWord.set(asked.chat, word.mode);
          unheard.set(asked.chat, word);
        }
        if (asked.type === 'send') {
          spentIn.delete(asked.chat);
          heardIn(asked.chat);
          queue.spoken(asked.chat);
        }
        if (asked.type === 'stop') {
          stoppedIn.set(asked.chat, asked.turn);
          queue.stopped(asked.chat);
        }
        const came = await (asked.type === 'send' ? atChat(asked.chat, () => command(asked)) : command(asked));
        // Unless something else was said since.
        if (word !== null && unheard.get(asked.chat) === word) {
          const was = modeThere.get(asked.chat) ?? 'ask';
          if (came.ok) {
            modeThere.set(asked.chat, word.mode);
            if (came.value !== 'not-kept') unheard.delete(asked.chat);
          } else if (asked.type === 'set-mode' && isMore(word.mode, was)) {
            // The page shows again what there was before: more is not left to them later on without a word, and what the host may have of it is taken back.
            lastWord.set(asked.chat, was);
            unheard.set(asked.chat, { type: 'set-mode', chat: asked.chat, mode: was });
          }
        }
        return came.ok ? did : came;
      }
      case 'queue-add': {
        // Whoever is no longer known by the name they were handed over under is said to be gone now, and not when it goes out.
        if (ask.with.some((one) => (one.is === 'file' ? !handed.has(one.id) : one.file !== undefined && !handed.has(one.file)))) return refused;
        // A file is called what it is called, whatever the page says.
        const those = ask.with.map((one) => (one.is === 'file' ? { ...one, name: nameOf(handed.get(one.id)!) } : one));
        const why = await queue.add(ask.chat, ask.text, those, ask.when, ask.id);
        return why === null || why === 'full' || why === 'past' || why === 'not-kept' ? { ok: true, value: why } : { ok: false, why };
      }
      case 'queue-arrange': {
        const why = await queue.arrange(ask.chat, ask.puts, ask.takes);
        return why === null || why === 'full' || why === 'past' || why === 'not-kept' ? { ok: true, value: why } : { ok: false, why };
      }
      case 'queue-take': {
        const taken = await queue.take(ask.chat, ask.id);
        return taken === null ? { ok: false, why: 'gone' } : { ok: true, value: taken };
      }
      case 'queue-remove':
        return doneAs(await queue.remove(ask.chat, ask.id));
      case 'queue-move':
        return (await queue.move(ask.chat, ask.id, ask.by)) ? did : { ok: false, why: 'gone' };
      case 'queue-now':
        return (await queue.now(ask.chat, ask.id)) ? did : { ok: false, why: 'gone' };
      case 'queue-go':
        return (await queue.go(ask.chat, ask.on)) ? did : { ok: false, why: 'gone' };
      case 'queue-goes-on': {
        if (!ask.on) return doneAs(await queue.setGoesOn(ask.chat, null));
        // Only where the last thing that came of it is that the allowance ran out: the page may be behind, and the person may say something else while that is read.
        const before = saidIn.get(ask.chat);
        const read = await host.ask({ type: 'read', chat: ask.chat });
        if (!read.ok) return read;
        const from = endedSpent(follow(NO_LOG, read.value.records.map((record) => ({ type: 'record', record }))));
        if (from === null || turns.has(ask.chat) || saidIn.get(ask.chat) !== before) return { ok: false, why: 'gone' };
        return doneAs(await queue.setGoesOn(ask.chat, from));
      }
      case 'chat-picture':
        return host.ask({ type: 'picture', chat: ask.chat, id: ask.id });
      case 'chat-film':
        return host.ask({ type: 'film', chat: ask.chat, place: ask.place });
      case 'file-look':
      case 'file-show':
        return answerFile(ask, projectOfChat(ask.chat), projects.still, host, deps);
      case 'chat-files':
        return host.ask({ type: 'files', chat: ask.chat, turn: ask.turn });
      case 'chat-page-picture': {
        const project = projectOfChat(ask.chat);
        if (project === undefined) return { ok: false, why: 'gone' };
        // Something else lies there by now, or the way to it leads somewhere else: that is not the folder the person chose.
        const apart = (await projects.still(project)) === 'moved';
        return host.ask({ type: 'page-picture', chat: ask.chat, turn: ask.turn, bytes: ask.bytes, apart });
      }
      case 'chat-files-go':
        return host.ask({ type: 'files-go', chat: ask.chat, turn: ask.turn, way: ask.way, files: ask.files });
      case 'own-settings':
      case 'own-settings-say': {
        const folder = projectOf(ask.project)?.folder;
        if (folder === undefined) return refused;
        return host.ask(ask.type === 'own-settings' ? { type: 'own-settings', folder } : { type: 'own-settings-say', folder, say: ask.say, mark: ask.mark });
      }
      case 'chat-search': {
        // Of a project that was taken away, also while it is looked through, nothing is told any more.
        const isTold = (chat: string): boolean => {
          const project = projectOfChat(chat);
          return project !== undefined && (ask.project === null || project.key === ask.project);
        };
        const found = await host.ask({ type: 'search', chats: rows().map(({ chat }) => chat).filter(isTold), words: ask.words, ...(ask.project === null && { most: SEARCHED_MOST }) });
        return found.ok && found.value !== null ? { ok: true, value: found.value.filter(({ chat }) => isTold(chat)) } : found;
      }
      case 'chats-tally':
        return host.ask({ type: 'tally' });
      case 'desk-seen':
        live.seen(ask.project, ask.vendor, ask.result);
        return did;
      case 'terminal-open':
        return ask.chat === null ? openTerminal(ask) : atChat(ask.chat, () => openTerminal(ask));
      case 'terminal-write':
        saidThere.typed(ask.terminal, ask.text);
        terminals.write(ask.terminal, ask.text);
        return did;
      case 'terminal-size':
        terminals.size(ask.terminal, ask.cols, ask.rows);
        return did;
      case 'terminal-close':
        await terminals.close((_, terminal) => terminal === ask.terminal);
        return did;
      case 'terminal-back':
        return { ok: true, value: (await saidThere.take(ask.terminal)) satisfies FromTerminal };
      case 'terminal-again':
        for (const one of setups.values()) if (one.row.terminal === ask.terminal) tell({ type: 'terminal-said', terminal: ask.terminal, text: one.words(), anew: true });
        return did;
      case 'papers':
        return { ok: true, value: await papers.list(mine.find((project) => project.key === ask.project)?.folder ?? null) };
      case 'paper-read': {
        const value = await papers.read(ask.id);
        return value === null ? { ok: false, why: 'gone' } : { ok: true, value };
      }
      case 'paper-show': {
        const path = papers.pathOf(ask.id);
        if (path === null) return refused;
        deps.showFile(path);
        return did;
      }
      case 'skill-pick': {
        const path = await deps.pickSkill(ask.what);
        return { ok: true, value: path === null ? null : await skills.look(path) };
      }
      case 'skill-look': {
        const path = handed.get(ask.file);
        return path === undefined ? { ok: false, why: 'gone' } : { ok: true, value: await skills.look(path) };
      }
      case 'skill-put': {
        const folder = ask.project === null ? null : projectOf(ask.project)?.folder;
        if (folder === undefined) return refused;
        return { ok: true, value: await skills.put({ id: ask.id, for: ask.for, root: folder ?? places.home, everywhere: folder === null, does: ask.does, instead: ask.instead }) };
      }
      case 'skill-check': {
        const read = skills.toCheck(ask.id);
        if (read === null) return { ok: true, value: { vendor: null, why: 'gone' } };
        const vendor = leadPick(board, vendors, allowances)?.vendor;
        if (vendor === undefined) return { ok: true, value: { vendor: null, why: 'nobody' } };
        const { words, whole } = checkWords(read, deps.newId());
        const came = await drawnBy(vendor, host.ask({ type: 'dress', what: { kind: 'skill', vendor, words, picture: null } }));
        if (!came.ok) return came;
        if ('why' in came.value) return { ok: true, value: { vendor, why: came.value.why } };
        const check = readCheck(came.value.text);
        if (check === null) return { ok: true, value: { vendor, why: 'no-answer' } };
        // Nothing found in a part says nothing of the rest.
        return { ok: true, value: { vendor, ...check, verdict: check.verdict === 'fine' && !whole ? 'careful' : check.verdict, whole } };
      }
      case 'skill-remove': {
        return (await skills.take(() => papers.foldersOf(ask.id))) ? did : refused;
      }
      case 'about':
        return { ok: true, value: { version: deps.version } };
      case 'update-look':
        return { ok: true, value: await updates.look() };
      case 'update': {
        if (ask.does === 'take') return updates.take() ? did : refused;
        if (ask.does === 'page') {
          if (deps.updates.source === null) return refused;
          await deps.openLink(deps.updates.source.page);
          return did;
        }
        // The app would take with it what is only half in its place. Asked before too: what puts the newer one there has it written down that it was tried.
        if (updating.size > 0) return { ok: false, why: 'updating' };
        if ((await updates.program()) === null || stopped) return refused;
        if (updating.size > 0) return { ok: false, why: 'updating' };
        deps.giveWay(updates.program);
        return did;
      }
      case 'folder-show':
        return (await deps.openFolder(ask.folder)) ? did : refused;
      case 'works-show': {
        const project = ask.chat === null ? null : projectOfChat(ask.chat);
        if (project === undefined) return { ok: false, why: 'gone' };
        const folder = await worksFolder(ownIn, languageNow(), project?.folder ?? null);
        return folder !== null && (await deps.openPlace(folder)) ? did : refused;
      }
      case 'link-open': {
        const url = linkToOpen(ask.url);
        if (url === null) return refused;
        await deps.openLink(url);
        return did;
      }
    }
  }

  /** The programs have been looked for once: before that there is nobody to ask what is left. */
  let looked = false;
  /** Has the allowances asked for by themselves, or not, as the person has it. */
  const askByItself = (): void => {
    if (!settings.quota) keeper.rest();
    else if (looked) keeper.start();
  };

  let isLoaded: () => void = () => undefined;
  /** What is kept on this computer has been read: only then does the page hear how things stand. */
  const loaded = new Promise<void>((done) => (isLoaded = done));
  let isKnown: () => void = () => undefined;
  /** The conversations have been read, and the programs looked for. */
  const known = new Promise<void>((done) => (isKnown = done));

  return {
    async start() {
      const [listOfMine, savedBoards, savedSettings, { told: toldBefore }] = await Promise.all([projects.list(), ownBoards.load(), settingsFile.read(), toldFile.read(), loadRooms(), ownLooks.load(), ownDrawings.load(), saidThere.recall(known), phrasesFile.read().then((kept) => void ({ phrases } = kept)), queue.load()]);
      [mine, boards, settings, told] = [listOfMine, savedBoards, savedSettings, toldBefore];
      // It may have been switched off while the lists could not be written down.
      if (!settings.resume) await queue.goesOnNoMore();
      /** One that is not on the list may still be in the file, which nobody can read just now. */
      const areAllMine = !isUnread(places.projects);
      board = boardIn(boards);
      live.watch(mine.map((project) => project.key));
      isLoaded();
      askByItself();
      updates.byItself(settings.updates);
      newest.byItself(settings.updates);
      begun = true;
      sayFacts();
      const listed = within(listChats(), LIST_MS).then(() => {
        if (!stopped) reader.start();
      });
      // The programs are looked for before their allowances are asked of them.
      // The little files lead to where the app is now, which may be another folder than last time.
      const led = hookSetup?.lead().catch(() => undefined);
      hookSetup?.forget();
      await Promise.all([listed, check(), led]).finally(isKnown);
      await lookAtHooks().catch(() => undefined);
      looked = true;
      if (!stopped) askByItself();
      queue.look();
      // Said in a terminal that ended with the app. While it is not known which conversations there are, none is taken to be gone; nor is one that is there and could not be read this time.
      if (areListed && !stopped) await saidThere.left(({ project, chat }) => (projectOf(project.key) === undefined ? (areAllMine ? 'gone' : 'unknown') : chat === null || chats.has(chat) ? 'there' : existsSync(join(places.chats, chat)) ? 'unknown' : 'gone')).catch(() => undefined);
    },
    ask: async (ask) => (await answer(ask).catch((): Reply => refused)) as AppReply<(typeof ask)['type']>,
    async hand(path) {
      // Too long a path is one that could not be told on: said here, while the person can still choose something else.
      if (!isAbsolute(path) || path.length > PATH_MOST) return null;
      const found = await stat(path).catch(() => null);
      if (found === null) return null;
      const id = deps.newId();
      handed.set(id, path);
      while (handed.size > HANDED_KEPT) handed.delete(handed.keys().next().value!);
      return { id, name: nameOf(path), folder: found.isDirectory() };
    },
    updating: () => [...updating],
    cameBack() {
      setups.forEach((one) => one.look(true));
      queue.look();
      void lookAtHooks().catch(() => undefined);
    },
    async stop() {
      for (const one of setups.values()) one.end();
      stopped = true;
      reader.stop();
      keeper.stop();
      updates.stop();
      newest.stop();
      live.stop();
      cancelHeld?.();
      cancelCheck?.();
      sayAwake();
      await Promise.all([queue.stop(), host.close(), terminals.close(() => true), within(endPrograms(), END_MS)]);
    },
  };
}
