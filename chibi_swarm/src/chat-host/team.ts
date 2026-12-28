import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ToolKind, Vendor } from '../contracts/activity.ts';
import { accessOf, type Access, type Board, type Pick, type Seat } from '../contracts/board.ts';
import { plainBlock, type CardEnd, type ChatEventOf, type Mode, type Trouble } from '../contracts/chat.ts';
import type { HostFacts } from '../contracts/host.ts';
import { seenBlock } from '../contracts/plain-text.ts';
import type { OwnLimits } from '../contracts/own-settings.ts';
import { answerWords, failedWords, isSameModel, longTaskWords, nobodyWords, noSeatWords, noTaskWords, noTicketWords, noTurnWords, notBegunWords, OWN_SHUT, seatsToCall, stoppedWords, toldTeammate, waitWords } from '../domain/team-words.ts';
import { isTesting } from '../domain/board.ts';
import { lessOf } from '../domain/mode.ts';
import { ASK_TOOL, JOBS_MOST, WAIT_TOOL } from '../domain/team-tools.ts';
import type { Why } from '../domain/who-words.ts';
import { pathKey } from '../storage/safe-file.ts';
import { untilSettled, Unusable, type Adapter, type AdapterStart, type Picture, type Said, type StartAdapter } from './adapter.ts';
import { shutFor, type OwnGate } from './own.ts';
import type { Later, Told } from './bridge.ts';
import { wake, waitFor, type Awaited } from './waiting.ts';

/**
 * The teammates a leading model calls on. Each call is a job: one seat of the board, one task, and a program of the
 * one who fills the seat, started for it alone and ended with it. Who that is, is found when the work begins: the
 * first of the seat's models that can be used, and the next one when that one cannot finish, as long as nothing can
 * have been done that a second one would do again.
 */

/** How long one model may be at a job, the time it waits for the person not counted. */
export const JOB_TIME = 20 * 60_000;
/** The same for one who is only to say what it thinks of a question: others wait for it. */
export const VOICE_TIME = 5 * 60_000;
/** What of a teammate's message is held at the most, and of its task in the record. */
const TEXT_MOST = 200_000;
const TASK_MOST = 20_000;
/** What went wrong that another model may do better. */
const GOES_ON: ReadonlySet<Why> = new Set<Why>(['not-installed', 'updating', 'signed-out', 'no-quota', 'offline', 'version', 'own-settings', 'no-model', 'crashed', 'timeout']);
/** The calls that only look, or ask. */
const HARMLESS: ReadonlySet<ToolKind> = new Set<ToolKind>(['read', 'search', 'web', 'ask']);
/** Whether a call may change something: any that is not known to only look, and any of a tool server's, whatever it calls itself. */
const mayChange = (said: ToolSaid): boolean => !HARMLESS.has(said.kind) || said.name?.startsWith('mcp__') === true;

type News<T extends 'teammate' | 'discussion'> = Omit<ChatEventOf<T>, 'v' | 'chat' | 'connection' | 'seq' | 'turn' | 'at' | 'replay'>;
export type JobNews = News<'teammate'>;
export type TalkNews = News<'discussion'>;
export type ToolSaid = Extract<Said, { type: 'tool' }>;
export type CardSaid = Extract<Said, { type: 'permission' | 'question' }>;

/** Where the answer to a card goes, and who else is to know of it. */
export type Asker = {
  /** The job it comes from; null: the leading model. */
  readonly by: string | null;
  readonly vendor: Vendor;
  /** What asks is known to be one of the vendor's own tools for changing files: nothing else is ever answered without the person. */
  readonly edits: boolean;
  answer: Adapter['answer'];
  answerQuestion: Adapter['answerQuestion'];
  refuse: Adapter['refuse'];
  /** The person has it before them; it is over; it was allowed. */
  opened(): void;
  closed(): void;
  allowed(): void;
};

/** What a job uses of the conversation it is done for. */
export type Lead = {
  readonly folder: string;
  /** The board as it was when the turn under way began, as those who could be used then can do it. */
  board(): Board;
  /** How much the person leaves to the models: a teammate is held to it like the one who leads. */
  mode(): Mode;
  /** The pictures that came with the person's words in the turn under way: they go to a teammate as well. */
  pictures(): readonly Picture[];
  /** The jobs of the turn under way; null when there is none, or it is ending. */
  jobs(): Job[] | null;
  tell(news: JobNews | TalkNews): void;
  tool(said: ToolSaid): void;
  /** Puts a card before the person. The request in it is `said.request`; the asker's `answer` is called with the one it knows itself. */
  card(said: CardSaid, asker: Asker, own: string): void;
  /** The job no longer asks what it asked by this request of its own. */
  takeBack(by: string, own: string): void;
  /** The job's program is gone: its cards and its calls are over. */
  drop(by: string, end: CardEnd): void;
};

/**
 * Where one sits that is asked to speak more than once: its program stays between its turns, with all it has read by
 * then. `left`: it is not asked again.
 */
export type Chair = { kept: Kept | null; left: boolean };
/** `now`, `named`: which model it turned out to be, as with a job. `shut`: what it was kept from when it was started (`shutFor`). */
type Kept = { readonly now: Pick; readonly named: string | null; readonly shut: OwnLimits | null; readonly adapter: Adapter; readonly place: { hears: Hears } };
/** Who hears a program: what it says, what it takes back, and that it is gone. */
type Hears = { readonly say: AdapterStart['say']; readonly withdrawn: AdapterStart['withdrawn']; readonly gone: AdapterStart['gone'] };

export type Job = Awaited & {
  readonly lead: Lead;
  readonly seat: Seat;
  /** Who can have it, one after the other: those of the seat, or what of them the person said yes to. */
  picks: readonly Pick[];
  readonly task: string;
  readonly chair: Chair | null;
  readonly access: Access;
  /** Its seat tests, or helps the one that does. */
  readonly tests: boolean;
  state: JobNews['state'];
  /** Who has it now, and how many of `picks` have been looked at. */
  now: Pick;
  /** The model the board has there, when the vendor says that another one has it. */
  named: string | null;
  /** The person was asked whether it may begin, and has not said. */
  asking: boolean;
  tried: number;
  passedOver: JobNews['passedOver'][number][];
  /** Something may have been changed: a permission was given, or a call that changes things ended. */
  touched: boolean;
  /** Its ids given out so far: every request and call of it goes by one of these. */
  ids: number;
  /** Its last message, as it was written; null until it is done, and when it said nothing that counts. */
  answer: string | null;
  /** Has the program at work take up another mode; null while none is. */
  setMode: ((mode: Mode) => void) | null;
  /** Ends the work under way; null while no program is. `busy`: that program is being started, or not gone yet. */
  end: ((why: Why | 'done' | 'stopped') => void) | null;
  busy: boolean;
  /** Resolves when nothing of it runs any more. */
  over: Promise<void>;
};

export type TeamParts = {
  facts(): HostFacts;
  readonly ownSettings: OwnGate;
  readonly adapters: Readonly<Record<Vendor, StartAdapter>>;
  now(): number;
  readonly later: Later;
  newId(): string;
  /** How long one tool call waits for a teammate before it gives a ticket, by whose program leads. */
  readonly slices: Readonly<Record<Vendor, number>>;
  /** A teammate's program has named its conversation: what is heard of that from elsewhere is the app's own work. */
  own(vendorSession: string): void;
  /** A teammate's program said something of its allowance. */
  allowance(vendor: Vendor, said: Extract<Said, { type: 'quota' }>): void;
};

export type Team = {
  /** One tool call of the leading model `vendor`. */
  call(lead: Lead, vendor: Vendor, name: string, args: unknown, signal: AbortSignal): Promise<Told>;
  /** Gives a seat a task of the app's own, by the id it is to have, in the turn under way; null when there is none. */
  begin(lead: Lead, seat: Seat, task: string, id: string, chair?: Chair): Job | null;
  /** Those who sit there are not asked again: resolves when no program is left of them. */
  leave(chairs: readonly Chair[]): Promise<void>;
  /** Ends these jobs, and resolves when no program of theirs runs any more. */
  stop(jobs: readonly Job[]): Promise<void>;
  /** Whether one of this vendor's is at a job. */
  isAt(vendor: Vendor): boolean;
  /** Starts what waits and can start: also to be called when the facts changed. */
  pump(): void;
  /** Resolves when nothing that was started for any job runs any more. */
  over(): Promise<void>;
};

/** Why there is no program of this vendor's to start. */
export const whyNone = (facts: HostFacts, vendor: Vendor): Trouble => (facts.updating.includes(vendor) ? 'updating' : 'not-installed');
/** Why this vendor cannot be asked just now, as far as is known; null when nothing speaks against it. */
export function outOf(facts: HostFacts, vendor: Vendor, now: number): Trouble | null {
  const state = facts.vendors.find((one) => one.vendor === vendor);
  if (facts.programs[vendor] === null) return whyNone(facts, vendor);
  if (state?.installed === false) return 'not-installed';
  if (state?.signedIn === 'no') return 'signed-out';
  const allowance = facts.allowances.find((one) => one.vendor === vendor);
  const usedUp = allowance?.state === 'known' && allowance.left === 0 && allowance.windows.some((window) => window.left === 0 && window.resetsAt !== null && Date.parse(window.resetsAt) > now);
  return usedUp ? 'no-quota' : null;
}

/** The arguments of a tool call as fields: whatever a model wrote there. */
export const field = (args: unknown, name: string): string => {
  const value = typeof args === 'object' && args !== null ? (args as Record<string, unknown>)[name] : undefined;
  return typeof value === 'string' ? value : '';
};

export function createTeam(parts: TeamParts): Team {
  const queue: Job[] = [];
  const running = new Set<Job>();
  /** Those whose program waits for their next turn, and what of them is still going. */
  const seated = new Set<Chair>();
  const going = new Set<Promise<void>>();
  const failed = (text: string): Told => ({ text, failed: true });

  function tell(job: Job, answer: string | null = null): void {
    const { id, seat, now, state, passedOver, task } = job;
    job.lead.tell({ type: 'teammate', ask: id, seat: seat.id, seatName: seat.name, vendor: now.vendor, model: now.model, effort: now.effort, state, passedOver: [...passedOver], task: plainBlock(task).slice(0, TASK_MOST), answer: answer === null ? null : plainBlock(answer) });
  }

  function finish(job: Job, state: 'done' | 'failed' | 'stopped', told: Told, answer: string | null): void {
    job.state = state;
    job.told = told;
    job.answer = answer;
    tell(job, answer);
    wake(job);
  }

  const pass = (job: Job, pick: Pick, why: Why): void => void job.passedOver.push({ vendor: pick.vendor, model: pick.model, why });

  /** The next of the seat's models that can be used, the ones before it passed over; null when none is left. */
  function next(job: Job): Pick | null {
    while (job.tried < job.picks.length) {
      const pick = job.picks[job.tried++]!;
      const why = outOf(parts.facts(), pick.vendor, parts.now());
      // At a meeting one stands there twice, with the model the board names and with whichever its program takes: the second is for an account that has not got the first, and no other trouble is gone by it.
      const before = job.seat.kind === 'voice' && pick.model === null ? job.passedOver.findLast((one) => one.vendor === pick.vendor) : undefined;
      if (before !== undefined && before.why !== 'no-model') continue;
      if (why === null) return pick;
      job.now = pick;
      pass(job, pick, why);
    }
    return null;
  }

  /** One model at the job, from its program's start to its end: how it ended, and what its last message was. */
  async function attempt(job: Job): Promise<{ end: Why | 'done' | 'stopped'; text: string; declined?: boolean }> {
    const { lead, seat, access } = job;
    const facts = parts.facts();
    const pick = job.now;
    const program = facts.programs[pick.vendor];
    if (program === null) return { end: whyNone(facts, pick.vendor), text: '' };
    const folder = access === 'search' ? resolve(facts.chats, '..', 'search') : lead.folder;

    let ended = false;
    let resolveEnd!: (why: Why | 'done' | 'stopped') => void;
    const end = new Promise<Why | 'done' | 'stopped'>((settle) => (resolveEnd = settle));
    let adapter: Adapter | null = null;
    const unwanted = new AbortController();
    let cancelClock = (): void => undefined;
    const finishWith = (why: Why | 'done' | 'stopped', cards: CardEnd): void => {
      if (ended) return;
      ended = true;
      if (why !== 'done') job.touched ||= [...changing].some(mayHaveRun);
      cancelClock();
      lead.drop(job.id, cards);
      resolveEnd(why);
    };
    job.end = (why) => {
      finishWith(why, 'cancelled');
      if (adapter === null) unwanted.abort();
    };

    // Its time runs while it is at work, and stands still while the person has something of it to decide.
    let left = seat.kind === 'voice' ? VOICE_TIME : JOB_TIME;
    let since: number | null = null;
    let open = 0;
    const run = (): void => {
      since = parts.now();
      cancelClock = parts.later(left, () => finishWith('timeout', 'cancelled'));
    };
    const pause = (): void => {
      if (since !== null) left -= parts.now() - since;
      since = null;
      cancelClock();
    };

    const texts = new Map<string, string>();
    /** It stopped at the person's no. */
    let declined = false;
    /** Its calls under way that may change something; and which call each request still open is about. */
    const changing = new Set<string>();
    const unallowed = new Map<string, string | null>();
    /** The calls the person refused: they end without having run. */
    const refused = new Set<string>();
    /** Whether a call that changes things may have been carried out: not one refused, or still waiting to be allowed. */
    const mayHaveRun = (call: string): boolean => !refused.has(call) && ![...unallowed.values()].includes(call);
    const known = new Map<string, string>();
    const idOf = (kind: 'call' | 'request', own: string): string => {
      const key = `${kind} ${own}`;
      const id = known.get(key) ?? `${job.id}.${++job.ids}`;
      known.set(key, id);
      return id;
    };

    const say = (said: Said, edits: boolean = false): void => {
      if (ended) return;
      switch (said.type) {
        case 'session':
          {
            if (said.vendorSession !== null) parts.own(said.vendorSession);
            const same = pick.model !== null && said.model !== null && isSameModel(pick.model, said.model);
            const model = same ? pick.model : said.model;
            job.named = same ? null : pick.model;
            if (model === job.now.model) return;
            // Which model it is was not said: then nothing is known of how hard it thinks either.
            job.now = { ...pick, model, effort: model === null ? null : pick.effort };
            return tell(job);
          }
        case 'quota':
          return parts.allowance(pick.vendor, said);
        case 'text':
          return void texts.set(said.message, ((texts.get(said.message) ?? '') + said.text).slice(0, TEXT_MOST));
        case 'tool':
          if (mayChange(said)) {
            if (said.status === 'running') changing.add(said.call);
            else {
              changing.delete(said.call);
              job.touched ||= said.status !== 'cancelled' || mayHaveRun(said.call);
            }
          }
          return lead.tool({ ...said, call: idOf('call', said.call), by: job.id });
        case 'permission':
        case 'question': {
          // Only a seat that writes asks anyone: the guard of the others is the adapter's, and this one behind it.
          if (said.type === 'permission' && access !== 'write') return void adapter?.refuse(said.request);
          const asker: Asker = {
            by: job.id,
            vendor: pick.vendor,
            edits,
            answer: (request, option, kind) => {
              if (said.type === 'permission' && said.call !== null && kind === 'reject-once') refused.add(said.call);
              return adapter?.answer(request, option, kind) ?? false;
            },
            refuse: (request) => {
              if (said.type === 'permission' && said.call !== null) refused.add(said.call);
              return adapter?.refuse(request) ?? false;
            },
            answerQuestion: (request, answers) => adapter?.answerQuestion(request, answers) ?? false,
            opened: () => {
              if (open++ === 0) pause();
            },
            closed: () => {
              unallowed.delete(said.request);
              if (--open === 0 && !ended) run();
            },
            allowed: () => {
              job.touched = true;
            },
          };
          if (said.type === 'question') return lead.card({ ...said, request: idOf('request', said.request), by: job.id }, asker, said.request);
          unallowed.set(said.request, said.call);
          return lead.card({ ...said, request: idOf('request', said.request), call: said.call === null ? null : idOf('call', said.call), by: job.id }, asker, said.request);
        }
        case 'turn-ended':
          declined = said.reason === 'declined';
          return finishWith(said.reason === 'completed' ? 'done' : (said.trouble ?? 'failed'), 'cancelled');
        default:
          return;
      }
    };

    const gone = (why: Trouble): void => finishWith(why, 'expired');
    const hears: Hears = { say, withdrawn: (request) => lead.takeBack(job.id, request), gone };
    /** Its program, where it sits there since it last spoke. */
    const kept = await sitting(job.chair, pick.vendor, folder);
    /** Whoever hears that program: this job, and between its turns nobody. */
    const place = kept?.place ?? { hears };
    let shut = kept?.shut ?? null;

    try {
      if (kept !== null) {
        place.hears = hears;
        adapter = kept.adapter;
        [job.now, job.named] = [kept.now, kept.named];
        if (kept.now !== pick) tell(job);
      } else {
        if (access === 'search') await mkdir(folder, { recursive: true });
        const began = access === 'write' ? lead.mode() : 'ask';
        shut = await shutFor(parts.ownSettings, pick.vendor, folder);
        const started = await parts.adapters[pick.vendor]({ program, folder, env: facts.env[pick.vendor], vendorSession: null, once: true, model: pick.model, effort: pick.effort, access, mode: began, shut, told: [toldTeammate(seat, pick.vendor, access, job.tests), ...(shut === null ? [] : [OWN_SHUT])].join('\n'), tools: null, say: (...what) => place.hears.say(...what), withdrawn: (request) => place.hears.withdrawn(request), gone: (why) => place.hears.gone(why), signal: unwanted.signal });
        if (ended) {
          // Stopped while its program was starting: it never had its task.
          await started.close();
          return { end: await end, text: '' };
        }
        adapter = started;
        if (access === 'write') {
          // GPT keeps to what is left to it as its turn begins, and the page can only tell by when it was called who still goes by more than there is now (`late-mode.ts`): it takes up no more than there was then.
          const asLeft = (mode: Mode): Mode => (pick.vendor === 'gpt' ? lessOf(mode, began) : mode);
          if (asLeft(lead.mode()) !== began) started.setMode(asLeft(lead.mode()));
          job.setMode = (mode) => started.setMode(asLeft(mode));
        }
      }
    } catch (error) {
      if (!ended) finishWith(error instanceof Unusable ? error.trouble : 'unknown', 'expired');
      return { end: await end, text: '' };
    }
    await untilSettled(adapter);
    if (ended) {
      // Stopped, or its program went, before it had its task.
      await adapter.close();
      return { end: await end, text: '' };
    }
    run();
    // One that sat there has seen the pictures.
    adapter.send(job.task, access === 'search' || kept !== null ? [] : lead.pictures());
    const why = await end;
    if (why === 'timeout' || why === 'stopped') adapter.stop();
    const text = [...texts.values()].filter((one) => one.trim() !== '').at(-1) ?? '';
    if (why === 'done' && text !== '' && job.chair !== null && !job.chair.left) stay(job.chair, { now: job.now, named: job.named, shut, adapter, place });
    else {
      if (job.chair !== null) job.chair.kept = null;
      await adapter.close();
    }
    return { end: why, text, declined };
  }

  /**
   * The program that waits there, for one whose turn it is. Where the project has got settings of its own meanwhile that it
   * is to be kept from, or others, it ends, and the turn begins with a new one.
   */
  async function sitting(chair: Chair | null, vendor: Vendor, folder: string): Promise<Kept | null> {
    if (chair === null || chair.kept === null) return null;
    const { shut } = chair.kept;
    const isSame = await shutFor(parts.ownSettings, vendor, folder).then(
      (now) => JSON.stringify(now) === JSON.stringify(shut),
      () => false,
    );
    const { kept } = chair;
    seated.delete(chair);
    if (kept === null || isSame) return kept;
    chair.kept = null;
    await kept.adapter.close();
    return null;
  }
  /** Its program waits for its next turn. Should it go meanwhile, the next turn begins with another. */
  function stay(chair: Chair, kept: Kept): void {
    chair.kept = kept;
    seated.add(chair);
    const goes = (): void => {
      if (chair.kept === kept) chair.kept = null;
      seated.delete(chair);
    };
    kept.place.hears = { say: (said) => void (said.type === 'quota' && parts.allowance(kept.now.vendor, said)), withdrawn: () => undefined, gone: goes };
  }
  /** Ends the program that waits there. */
  async function rise(chair: Chair): Promise<void> {
    chair.left = true;
    const { kept } = chair;
    // One whose turn it is ends with it.
    if (kept === null || !seated.delete(chair)) return;
    chair.kept = null;
    await kept.adapter.close();
  }

  /** Whether the job was ended from outside. (Asked anew each time: it can come at any moment.) */
  const isStopped = (job: Job): boolean => job.state === 'stopped';

  async function work(job: Job): Promise<void> {
    while (!isStopped(job)) {
      const pick = next(job);
      if (pick === null) return finish(job, 'failed', failed(nobodyWords(job.passedOver)), null);
      job.now = pick;
      job.named = null;
      job.state = 'working';
      tell(job);
      job.busy = true;
      const { end: came, text, declined } = await attempt(job);
      job.busy = false;
      job.end = null;
      job.setMode = null;
      if (isStopped(job) || came === 'stopped') return;
      // One that only looks and comes back without a word has done nothing: another one may.
      const silent = came === 'done' && text === '' && job.access !== 'write';
      const end = silent ? 'failed' : came;
      if (end === 'done') return finish(job, 'done', { text: answerWords(job.now, job.passedOver, text, job.named), failed: false }, text);
      const touched = job.access === 'write' && job.touched;
      // One who speaks in a discussion is not waited for twice: the others have had their say long ago.
      const late = end === 'timeout' && job.seat.kind === 'voice';
      if (!(silent || GOES_ON.has(end)) || touched || late) {
        const told = failed(failedWords(job.now, job.passedOver, end, touched, text, declined));
        // Of one who is missing at a discussion it is said why, for each who was tried for its place: this one too.
        if (job.seat.kind === 'voice') pass(job, job.now, end);
        return finish(job, 'failed', told, text === '' ? null : text);
      }
      pass(job, job.now, end);
    }
  }

  const project = (job: Job): string => pathKey(job.lead.folder);
  /** Two that write in one project would write over each other. Those that test change none of its files, and are at it together. */
  const inTheWay = (job: Job): boolean => job.access === 'write' && [...running].some((other) => other.access === 'write' && !(other.tests && job.tests) && project(other) === project(job));

  function pump(): void {
    for (const job of [...queue]) {
      if (running.size >= JOBS_MOST) return;
      if (inTheWay(job)) continue;
      queue.splice(queue.indexOf(job), 1);
      running.add(job);
      job.over = work(job)
        .catch(() => {
          if (!isStopped(job) && job.told === null) finish(job, 'failed', failed(failedWords(job.now, job.passedOver, 'unknown', job.touched, '')), null);
        })
        .then(() => {
          running.delete(job);
          pump();
        });
    }
  }

  function begin(lead: Lead, jobs: Job[], seat: Seat, task: string, id: string = parts.newId(), chair: Chair | null = null): Job {
    const usable = seat.picks.find((pick) => outOf(parts.facts(), pick.vendor, parts.now()) === null);
    const usual = accessOf(seat.kind);
    // While it is only planned nobody of the team changes anything.
    const access = usual === 'write' && lead.mode() === 'plan' ? 'read' : usual;
    const job: Job = { id, lead, seat, picks: seat.picks, task, chair, access, tests: isTesting(parts.facts().board, seat), state: 'waiting', now: usable ?? seat.picks[0]!, named: null, asking: false, tried: 0, passedOver: [], touched: false, ids: 0, told: null, answer: null, heard: false, waiters: new Set(), setMode: null, end: null, busy: false, over: Promise.resolve() };
    jobs.push(job);
    if (seat.asks === true) askFirst(job);
    else enqueue(job);
    return job;
  }
  function enqueue(job: Job): void {
    queue.push(job);
    pump();
    if (queue.includes(job)) tell(job);
  }
  /** Asks the person whether the work may begin, where they have it so on the board. Until they say yes nobody has it. */
  function askFirst(job: Job): void {
    const { id, lead, seat, now, task } = job;
    const from = seat.picks.indexOf(now);
    // Who is not on the card has nothing the person said yes to, also where they could be used by then.
    const before = seat.picks.slice(0, from).map((one) => [one, outOf(parts.facts(), one.vendor, parts.now()) ?? 'unknown'] as const);
    // The one list of who is asked about and who is then gone to, in that order: a vendor that comes once more after another one is named once more.
    const picks = seat.picks.slice(from);
    const [, ...then] = picks.map((pick) => pick.vendor).filter((vendor, at, all) => vendor !== all[at - 1]);
    job.asking = true;
    const answered = (begins: boolean): boolean => {
      if (job.told !== null) return false;
      job.asking = false;
      if (begins) {
        for (const [one, why] of before) pass(job, one, why);
        job.picks = picks;
        enqueue(job);
      } else finish(job, 'stopped', failed(notBegunWords(seat)), null);
      return true;
    };
    const nothing = (): void => undefined;
    lead.card(
      {
        type: 'permission',
        request: `${id}.begins`,
        call: null,
        kind: 'agent',
        subject: { file: null, also: [], partly: false, command: null, url: null, begins: { seatName: seat.name, vendor: now.vendor, model: now.model, task, ...(job.access !== 'search' && lead.pictures().length > 0 && { pictures: true as const }), ...(then.length > 0 && { then }) } },
        options: [
          { id: 'yes', kind: 'allow-once', label: null },
          { id: 'no', kind: 'reject-once', label: null },
        ],
        by: null,
      },
      { by: null, vendor: now.vendor, edits: false, answer: (_, __, kind) => answered(kind === 'allow-once'), refuse: () => answered(false), answerQuestion: () => false, opened: nothing, closed: nothing, allowed: nothing },
      id,
    );
  }

  const waits = (job: Job, slice: number, signal: AbortSignal): Promise<Told> => waitFor(job, () => waitWords(job.id, job.asking), parts.later, slice, signal);

  return {
    isAt: (vendor) => [...running].some((job) => job.now.vendor === vendor) || [...seated].some(({ kept }) => kept?.now.vendor === vendor),
    begin: (lead, seat, task, id, chair) => {
      const jobs = lead.jobs();
      return jobs === null ? null : begin(lead, jobs, seat, task, id, chair);
    },
    leave: async (chairs) => {
      const gone = Promise.all(chairs.map(rise)).then(() => undefined);
      going.add(gone);
      await gone.finally(() => going.delete(gone));
    },
    call: async (lead, vendor, name, args, signal) => {
      const jobs = lead.jobs();
      if (jobs === null) return failed(noTurnWords);
      const slice = parts.slices[vendor];
      if (name === WAIT_TOOL) {
        const job = jobs.find((one) => one.id === field(args, 'ticket'));
        return job === undefined ? failed(noTicketWords) : waits(job, slice, signal);
      }
      const board = lead.board();
      const seat = name === ASK_TOOL ? seatsToCall(board).find((one) => one.id === field(args, 'seat')) : undefined;
      if (seat === undefined) return failed(noSeatWords(board));
      // Where the person is asked first they are shown the whole task, and what is sent is what they were shown: nothing in it that a card cannot show, and no more than it holds.
      const task = (seat.asks === true ? seenBlock(field(args, 'task')) : field(args, 'task')).trim();
      if (task === '') return failed(noTaskWords);
      if (seat.asks === true && task.length > TASK_MOST) return failed(longTaskWords(TASK_MOST));
      // The same asked again before its answer was heard is the same job: a call can be given up and made again.
      const same = jobs.find((one) => one.seat.id === seat.id && one.task === task && !one.heard);
      return waits(same ?? begin(lead, jobs, seat, task), slice, signal);
    },
    stop: async (jobs) => {
      const ending: Promise<void>[] = [];
      for (const job of jobs) {
        if (job.told !== null) continue;
        const waiting = queue.indexOf(job);
        if (waiting >= 0) queue.splice(waiting, 1);
        job.state = 'stopped';
        job.end?.('stopped');
        finish(job, 'stopped', failed(stoppedWords), null);
        if (job.busy) ending.push(job.over);
      }
      await Promise.all(ending);
    },
    pump,
    over: async () => {
      await Promise.all([...[...running].map((job) => job.over), ...going]);
    },
  };
}
