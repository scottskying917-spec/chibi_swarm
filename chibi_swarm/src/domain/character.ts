import { tr } from '../words/tr.ts';

/**
 * What one character is doing, worked out from what it hears.
 *
 * This is the work, not the body. Where the character stands, whether it is being carried, how it walks over: none of
 * that is here, and none of it may hold this up. Everything is a pure function of what was heard and when, so the
 * same events give the same result however often and however late they are replayed. Times are milliseconds.
 */

/** What a character can be seen doing while it works. */
export const MOODS = ['think', 'sum', 'read', 'find', 'search', 'type', 'focus', 'uneasy', 'run', 'check', 'oops', 'yay', 'dazed'] as const;
export type Mood = (typeof MOODS)[number];

/** The small signs that can be drawn by a working character's head. */
export const SIGNS = ['question', 'dots', 'doc', 'glass', 'pencil', 'gear', 'checklist', 'tick'] as const;
export type Sign = (typeof SIGNS)[number];

/** How each mood looks and what it says overhead: the pose to draw, the plain words, the small sign by the head. */
export const MOOD_SHOWS: Readonly<Record<Mood, { pose: string; text: string; sign: Sign | null }>> = {
  think: { pose: 'think', text: tr`正在想怎麼做`, sign: 'question' },
  sum: { pose: 'think', text: tr`正在整理結果`, sign: 'dots' },
  read: { pose: 'think', text: tr`正在看檔案`, sign: 'doc' },
  find: { pose: 'search', text: tr`正在找檔案`, sign: 'glass' },
  search: { pose: 'search', text: tr`正在上網查資料`, sign: 'glass' },
  type: { pose: 'type', text: tr`正在改檔案`, sign: 'pencil' },
  focus: { pose: 'type', text: tr`正在專心改檔案`, sign: 'pencil' },
  uneasy: { pose: 'type', text: tr`正在修剛剛的錯`, sign: 'pencil' },
  run: { pose: 'wish', text: tr`正在執行指令`, sign: 'gear' },
  check: { pose: 'wish', text: tr`正在檢查結果`, sign: 'checklist' },
  oops: { pose: 'oops', text: tr`這一步沒成功`, sign: null },
  yay: { pose: 'yay', text: tr`檢查通過了！`, sign: 'tick' },
  dazed: { pose: 'dazed', text: tr`還在等結果`, sign: 'dots' },
};

/** Why a character wants the person, and what it says then: a question part-way, asked from its seat, or a result to come and see. */
export const CALL_TEXTS = { need: tr`需要你決定`, done: tr`做完了，來看看` } as const;
export type Call = keyof typeof CALL_TEXTS;
/** What it says when its allowance has run out and it waits for the person to have seen that. */
export const LIMIT_TEXT = tr`額度用完了`;
/** What it says when it ended without what was asked having been done. */
export const FAILED_TEXT = tr`沒做完，來看看`;
/** What its plate says while it is in the person's hand or coming down, and once it has been shaken dizzy: the sample's words. What it says of that itself, over its head, is in own-words.ts. */
export const HELD_TEXT = tr`被抓起來`;
/** What its tag says while it walks with nothing to ask the person (the sample's 「走動中」). */
export const WALK_TEXT = tr`走動中`;
export const DIZZY_TEXT = tr`被晃暈了`;

/** How long one that seems to have ended is given to go on after all, before the end is taken for one. */
export const LAST_WORD_MS = 3000;

/**
 * The timings, all from the sample. `hold`: the least any mood is shown, so a burst of events shows only its latest.
 * `rest`: how long after a tool ends, with nothing following, before "sorting out the result". `long`: how long the
 * same editing goes on before it looks concentrated. `quiet` and `patient`: how long without news before a blank
 * look, the longer one while a command runs. A failure and a pass are always shown, for at least `must`, and put
 * away after `over`.
 */
export const TIMING = { hold: 800, rest: 1500, long: 3000, quiet: 15000, patient: 60000, must: { oops: 1200, yay: 1800 }, over: { oops: 4000, yay: 3200 } } as const;

type Result = keyof typeof TIMING.must;
const isResult = (mood: Mood): mood is Result => mood === 'oops' || mood === 'yay';

/** Something the person has to allow, answer or decide. */
export type OpenAsk = {
  id: string;
  /** `limit`: the turn ended because the allowance ran out, and what to do next is the person's to say. */
  kind: 'approval' | 'question' | 'limit';
  /** Which tool call it is about, when it is about one. */
  call: string | null;
  tool: string | null;
  /** A bare notice that something waits, saying nothing of what: it stands for the request it came with and is no second one. */
  notice: boolean;
  /** Who asked, when that was one of the character's helpers and not the character itself. */
  by: string | null;
  /** The other ids the same request was said under: it is closed by any of them. */
  also?: readonly string[];
};
const LIMIT: OpenAsk = { id: 'limit', kind: 'limit', call: null, tool: null, notice: false, by: null };

/** A turn under way. */
export type Live = {
  mood: Mood;
  /** When this mood began, and the earliest it may give way to another. */
  moodAt: number;
  holdUntil: number;
  /** The latest ordinary mood waiting its turn: one that came sooner is dropped for it. */
  next: Mood | null;
  /** Failures and passes waiting their turn: these are never dropped (the last two are kept). */
  must: Result[];
  /** A tool ended with nothing after it: how long is still to pass before that shows, and since when it counts. */
  rest: number | null;
  restAt: number | null;
  /** When news last came. */
  heardAt: number;
  /** Something failed in this turn and nothing has passed since: editing looks nervous. */
  failed: boolean;
  /** The turn ended while a failure or a pass was still to be shown: wave once it has been. */
  ending: boolean;
};

export type Character = {
  /** Null while it has no turn under way. */
  live: Live | null;
  call: Call | null;
  /** What is waiting for the person: empty unless `call` is `need`. More than one can wait at once; answering one leaves the others. */
  asks: readonly OpenAsk[];
  /**
   * The tool calls that a request to allow is over with, each with whose call it was (null: the character's own): the
   * call that answered one, and the call a request named, however that request went. The last few, for as long as the
   * session lasts. A call is one request's: what it does afterwards answers no other.
   */
  spent: readonly { by: string | null; call: string }[];
  /** Its allowance ran out and the person has seen it: with nothing else going on, it sleeps until it is given work again. */
  sleeps: boolean;
  /** What its last turn ended with was no good result: with `call` done, that is what there is to come and see. */
  failed: boolean;
  /**
   * Its turn is over and its result is not in: only background work still runs. `failed`: some of that work went wrong.
   * `until`: the last of it is over, and with nothing more said by then so is the turn; null while some still runs.
   */
  waits: { failed: boolean; until: number | null } | null;
  /** The time this state is true for: it has been carried forward to here. */
  clock: number;
};
/** How many such calls are remembered. */
export const SPENT_KEPT = 32;

/** What a character hears. Built from an event by `heardOf` in `office.ts`; the test office makes them directly. */
export type Heard =
  /**
   * A tool went a step on, or a result came: `call` and `tool` say which tool, for the asks waiting on it. `starts`:
   * something began, which happens only when work goes on; a result can be of something begun long before.
   */
  | { is: 'step'; mood: Exclude<Mood, 'focus' | 'uneasy' | 'dazed'>; call: string | null; tool: string | null; starts: boolean }
  /** The person gave it something to do. */
  | { is: 'prompt' }
  | { is: 'ask'; ask: OpenAsk }
  /** One ask is over, by its own id and who had asked it (null: the character itself). */
  | { is: 'answer'; id: string; by: string | null }
  /** The turn ended. `failed`: it ended in failure. `quiet`: the person stopped it themselves, so there is nothing to wave about. */
  | { is: 'done'; failed: boolean; quiet: boolean }
  /** The turn ended because the allowance ran out. */
  | { is: 'limit' }
  /** The person has seen to what waited, saying nothing of what (a closing notice): that the allowance ran out, too. */
  | { is: 'seen' }
  /**
   * The turn is over and its result is not in: background work it waits on is still running. What the character itself
   * had asked in that turn is over with it; what its helpers ask stays asked.
   */
  | { is: 'waiting' }
  /** Background work it waited on is over. `failed`: it went wrong. `last`: nothing it waits on runs any more. */
  | { is: 'came'; failed: boolean; last: boolean }
  /**
   * Still at it, nothing to show. `helper`: one of its helpers went a step on with a tool, which answers what that
   * helper had asked to be allowed and shows nothing.
   */
  | { is: 'alive'; helper: { by: string; call: string | null; tool: string | null } | null }
  /** A helper went: whatever it had asked is over with it. */
  | { is: 'left'; by: string }
  /** Its session is over: whatever it was doing, it is not doing it now. */
  | { is: 'gone' };

export const idle = (clock: number = 0): Character => ({ live: null, call: null, asks: [], spent: [], sleeps: false, failed: false, waits: null, clock });

const begin = (at: number): Live => ({ mood: 'think', moodAt: at, holdUntil: at, next: null, must: [], rest: null, restAt: null, heardAt: at, failed: false, ending: false });

/** Puts `mood` on at `at`. The same ordinary mood again changes nothing: it goes on, and so does its clock. */
function show(live: Live, mood: Mood, at: number): Live {
  if (mood === live.mood && !isResult(mood)) return live;
  return { ...live, mood, moodAt: at, holdUntil: at + (isResult(mood) ? TIMING.must[mood] : TIMING.hold) };
}

type Due = { at: number; then: (c: Character, at: number) => Character };

/** The next thing that happens by itself, and when; null when nothing will until more is heard. */
function due(c: Character): Due | null {
  const next = moodDue(c);
  if (c.live === null || c.waits === null || c.waits.until === null) return next;
  // The background work is over and nothing was said since: the turn is done with what that work came to.
  const { failed, until } = c.waits;
  return next !== null && next.at <= until ? next : { at: until, then: (state, t) => heardNow(state, { is: 'done', failed, quiet: false }, t) };
}

/** The next change of what is shown while it works. */
function moodDue(c: Character): Due | null {
  const live = c.live;
  if (live === null) return null;
  const set = (next: Live) => (state: Character): Character => ({ ...state, live: next });
  if (live.must.length > 0 || live.next !== null || live.ending) {
    const at = Math.max(live.holdUntil, c.clock);
    if (live.must.length > 0) return { at, then: (state, t) => set(show({ ...live, must: live.must.slice(1) }, live.must[0]!, t))(state) };
    if (live.next !== null) return { at, then: (state, t) => set(show({ ...live, next: null }, live.next!, t))(state) };
    return { at, then: (state) => ({ ...state, live: null, call: 'done', asks: [] }) };
  }
  if (isResult(live.mood)) return { at: live.moodAt + TIMING.over[live.mood], then: (state, t) => set(show({ ...live, rest: null, restAt: null }, 'sum', t))(state) };
  if (live.rest !== null) {
    // The wait counts from the first moment nothing else is in the way, which is now.
    const restAt = live.restAt ?? c.clock + live.rest;
    return { at: restAt, then: (state, t) => set(show({ ...live, rest: null, restAt: null }, 'sum', t))(state) };
  }
  if (live.mood === 'type' || live.mood === 'uneasy') return { at: live.moodAt + TIMING.long, then: (state, t) => set(show({ ...live, failed: false }, 'focus', t))(state) };
  if (live.mood === 'dazed') return null;
  const patience = live.mood === 'run' || live.mood === 'check' ? TIMING.patient : TIMING.quiet;
  return { at: live.heardAt + patience, then: (state, t) => set(show(live, 'dazed', t))(state) };
}

/**
 * The moment the next thing happens to this character by itself, or null when nothing will until more is heard. Up to
 * then, carrying it forward changes nothing that shows but how long its mood has been on. (A wait after a tool not yet
 * fixed counts from the character's own time, as `carry` fixes it on the first look: the moment is the same before and
 * after any look.)
 */
export const dueAt = (c: Character): number | null => due(c)?.at ?? null;

/**
 * Carries the character forward, doing everything that falls due on the way: up to and with `until`, or only what
 * falls due before it. What is heard at an instant comes before what falls due at that same instant, so of two things
 * heard together only the later is shown, as in the sample (where a frame's events all arrive before the frame moves).
 */
function carry(c: Character, until: number, including: boolean): Character {
  let state = c;
  for (;;) {
    // Once the wait after a tool can start counting, when it ends is fixed: a later look must not push it back.
    if (state.live !== null && state.live.rest !== null && state.live.restAt === null && state.live.must.length === 0 && state.live.next === null && !state.live.ending && !isResult(state.live.mood)) {
      state = { ...state, live: { ...state.live, restAt: state.clock + state.live.rest } };
    }
    const next = due(state);
    if (next === null || next.at > until || (!including && next.at === until)) break;
    // Something that fell due while a wait stood in its way happens now, not back when it fell due.
    const at = Math.max(state.clock, next.at);
    state = next.then({ ...state, clock: at }, at);
  }
  return until > state.clock ? { ...state, clock: until } : state;
}

/** The character as it is at `now`, given that nothing more was heard until then. */
export const advance = (c: Character, now: number): Character => carry(c, now, true);

/**
 * Whether a request under another id is one already open, said again by another source: of the same kind, from the same
 * asker, about the same call. Two requests that name no call are two requests, even for the same tool.
 */
const sameAsk = (open: OpenAsk, asked: OpenAsk): boolean => open.kind === asked.kind && open.by === asked.by && open.call !== null && open.call === asked.call;

/** Whether an open request goes by this id, from this asker. An id is its asker's own: the same id from the character and from one of its helpers are two requests. */
const goesBy = (open: OpenAsk, id: string, by: string | null): boolean => open.by === by && (open.id === id || open.also?.includes(id) === true);

/** What is open once `ask` has been asked too. */
function asked(asks: readonly OpenAsk[], ask: OpenAsk): readonly OpenAsk[] {
  // Said again under its id, it is still one. A question and a request to allow are two things to answer, even under one id.
  if (asks.some((open) => goesBy(open, ask.id, ask.by) && open.kind === ask.kind)) return asks;
  // A notice is said for the whole session, whoever asked. Beside a request of its kind it is that request said again;
  // alone, it stands for the request not heard.
  if (ask.notice) return asks.some((open) => open.kind === ask.kind) ? asks : [...asks, ask];
  // The request a notice stood for takes the notice's place: it says which tool and who asked, and only that lets a tool's next step answer it.
  const stoodFor = (open: OpenAsk): boolean => open.notice && open.kind === ask.kind;
  if (asks.some(stoodFor)) return asks.map((open) => (stoodFor(open) ? ask : open));
  // The same request under another id goes by both from now on: whichever of them its closing names, it is closed.
  const same = asks.find((open) => sameAsk(open, ask));
  return same === undefined ? [...asks, ask] : asks.map((open) => (open === same ? { ...open, also: [...(open.also ?? []), ask.id] } : open));
}

type Waits = Pick<Character, 'asks' | 'spent'>;

/** `spent` with these calls put down too, each once, the last few kept. */
const spend = (spent: Waits['spent'], calls: Waits['spent']): Waits['spent'] =>
  calls.reduce((all, one) => (all.some((other) => other.by === one.by && other.call === one.call) ? all : [...all, one]), spent).slice(-SPENT_KEPT);

/**
 * What is still open after a tool of `by` (null: the character itself) went a step on. A tool going on answers a
 * request to allow it; a question is over only by its own answer. The call's own id settles which request when both
 * the step and an ask have one. Without one, the tool's name does when exactly one ask could be meant. Of several, the
 * ones that name no call are as good as each other, and the earliest of them is answered: one step, one request. When
 * every one of them names its call and the step does not, it cannot tell which, and answers none.
 *
 * A call is the answer to one request. Once it has answered one, its later steps (it goes on, it ends) answer no other
 * by the tool's name: the next request for that tool waits for the next call.
 */
function afterStep({ asks, spent }: Waits, by: string | null, step: { call: string | null; tool: string | null }): Waits {
  const own = asks.filter((ask) => ask.by === by && ask.kind === 'approval');
  const exact = own.filter((ask) => ask.call !== null && step.call !== null && ask.call === step.call);
  const used = step.call !== null && spent.some((one) => one.by === by && one.call === step.call);
  const named = used ? [] : own.filter((ask) => ask.tool !== null && ask.tool === step.tool && (ask.call === null || step.call === null));
  const meant = exact.length > 0 ? exact : named.length === 1 ? named : named.filter((ask) => ask.call === null).slice(0, 1);
  if (meant.length === 0) return { asks, spent };
  return { asks: asks.filter((ask) => !meant.includes(ask)), spent: step.call === null ? spent : spend(spent, [{ by, call: step.call }]) };
}

/**
 * While the person is being waited on, only these end the wait: the same tool going a step on, the person giving a new
 * instruction, the turn ending, the one who asked going away, or the ask itself being closed. News of any other tool
 * leaves the question standing. "Out of allowance, what now" is the person's to answer: only a new instruction, work
 * beginning again or the session ending puts it away, never the late result of a step from before or a second word that
 * the turn ended. Returns what is still open, and whether the wait is over.
 *
 * However a request went (answered, closed by its id, over with its turn or with the helper that asked), the call it
 * named is spent: that call was this request's, and answers no other.
 */
function answered(waits: Waits, heard: Exclude<Heard, { is: 'came' }>): Waits & { over: boolean } {
  const after = settled(waits, heard);
  // Asking closes nothing: a request said again is that request still.
  if (heard.is === 'ask') return after;
  const over = waits.asks.filter((ask) => !after.asks.includes(ask));
  return { ...after, spent: spend(after.spent, over.flatMap((ask) => (ask.call === null ? [] : [{ by: ask.by, call: ask.call }]))) };
}

function settled(waits: Waits, heard: Exclude<Heard, { is: 'came' }>): Waits & { over: boolean } {
  const { asks, spent } = waits;
  const left = (still: readonly OpenAsk[], calls: Waits['spent'] = spent) => ({ asks: still, spent: calls, over: still.length === 0 });
  switch (heard.is) {
    case 'prompt':
    case 'limit':
    case 'gone':
      return left([]);
    case 'done':
      return left(asks.filter((ask) => ask.kind === 'limit'));
    case 'waiting':
      return left(asks.filter((ask) => ask.by !== null || ask.kind === 'limit'));
    case 'ask':
      return left(asked(asks, heard.ask));
    case 'answer':
      // "Out of allowance" is no request of anyone's: no answer closes it, whatever id the answer names.
      return left(asks.filter((ask) => ask.kind === 'limit' || !goesBy(ask, heard.id, heard.by)));
    case 'seen':
      // Only the person's having seen it puts "out of allowance" away; a request is over only by its own answer.
      return left(asks.filter((ask) => ask.kind !== 'limit'));
    case 'left':
      return left(asks.filter((ask) => ask.by !== heard.by));
    case 'step': {
      const after = afterStep(waits, null, heard);
      // Beginning something is going on working, which is itself the answer to "out of allowance, what now".
      return left(after.asks.filter((ask) => ask.kind !== 'limit' || !heard.starts), after.spent);
    }
    case 'alive': {
      if (heard.helper === null) return left(asks);
      const after = afterStep(waits, heard.helper.by, heard.helper);
      return left(after.asks, after.spent);
    }
  }
}

/**
 * The character after hearing `heard` at `at`. One that sleeps because its allowance ran out wakes only for what would
 * have put "out of allowance" away (a new instruction, work beginning again, its session ending), or for a new call.
 */
export function hear(c: Character, heard: Heard, at: number): Character {
  const next = heardNow(c, heard, at);
  return next.sleeps && (next.live !== null || next.call !== null) ? { ...next, sleeps: false } : next;
}

/** What it says of the turn that ended before, after `heard`: anything new it does or asks, and any other end, takes the place of that. */
function endAfter(c: Character, heard: Heard): Pick<Character, 'failed' | 'waits'> {
  switch (heard.is) {
    case 'alive':
    case 'answer':
    case 'left':
    case 'seen':
      return { failed: c.failed, waits: c.waits };
    case 'ask':
      // What a helper asks, or a bare notice, is no word of its own that it went on.
      return { failed: false, waits: heard.ask.by !== null || heard.ask.notice ? c.waits : null };
    case 'came':
      return { failed: c.failed, waits: c.waits && { failed: c.waits.failed || heard.failed, until: heard.last ? c.clock + LAST_WORD_MS : null } };
    case 'waiting':
      return { failed: false, waits: { failed: false, until: null } };
    case 'done':
      return { failed: heard.failed, waits: null };
    default:
      return { failed: false, waits: null };
  }
}

function heardNow(c: Character, heard: Heard, at: number): Character {
  const now = carry(c, Math.max(at, c.clock), false);
  const t = now.clock;
  if (heard.is === 'gone') return idle(t);
  if (now.sleeps && heard.is !== 'prompt' && heard.is !== 'ask' && heard.is !== 'limit' && !(heard.is === 'step' && heard.starts)) return now;

  let state: Character = { ...now, ...endAfter(now, heard) };
  if (heard.is === 'came') return state;
  if (state.call === 'need') {
    const { asks, spent, over } = answered(state, heard);
    if (!over) return { ...state, asks, spent };
    // Everything asked has been answered: back to work, starting from thinking; or, the allowance being gone, to sleep.
    state = { ...state, call: null, asks: [], spent, live: null };
    if (heard.is === 'seen') return { ...state, sleeps: true };
    if (heard.is === 'answer' || heard.is === 'left' || heard.is === 'alive' || heard.is === 'waiting') return { ...state, live: begin(t) };
  }

  switch (heard.is) {
    case 'alive':
      return state.live === null ? state : { ...state, live: { ...state.live, heardAt: t } };
    case 'waiting':
      // There is a result to wait for: it is at work, also when this is the first thing heard of it, or when it had
      // waved the person over for the turn before. A wave still to come, behind a failure or a pass being shown, is
      // called off: that is shown out, and the work goes on.
      return { ...state, call: null, asks: [], live: state.live === null ? begin(t) : { ...state.live, heardAt: t, ending: false } };
    case 'answer':
    case 'left':
    case 'seen':
      // An answer to nothing that is open, a helper gone that had asked nothing: nothing changes.
      return state;
    case 'ask':
      // Asking comes before everything: whatever was showing is dropped for it.
      return { ...state, live: null, call: 'need', asks: [heard.ask] };
    case 'limit':
      return { ...state, live: null, call: 'need', asks: [LIMIT] };
    case 'done': {
      // Stopped by the person, it is free; the session goes on, and so does what is remembered of its calls.
      if (heard.quiet) return { ...idle(t), spent: state.spent };
      if (heard.failed) {
        const live = state.live ?? begin(t);
        return { ...state, call: null, live: { ...live, heardAt: t, failed: true, next: null, rest: null, restAt: null, must: (live.must.at(-1) === 'oops' ? live.must : [...live.must, 'oops' as const]).slice(-2), ending: true } };
      }
      // Ended just after a failure or a pass: let that be seen first. At the very instant its least time is up it is
      // still the one showing (what is heard comes before what falls due), so whatever waits behind it is shown too.
      const live = state.live;
      if (live !== null && (live.must.length > 0 || (isResult(live.mood) && t - live.moodAt <= TIMING.must[live.mood]))) return { ...state, live: { ...live, heardAt: t, ending: true } };
      return { ...state, live: null, call: 'done', asks: [] };
    }
    case 'prompt':
    case 'step': {
      const mood = heard.is === 'prompt' ? 'think' : heard.mood;
      const live: Live = { ...(state.live ?? begin(t)), heardAt: t, ending: false };
      const working = { ...state, call: null, asks: [] };
      if (mood === 'sum') return { ...working, live: { ...live, rest: TIMING.rest, restAt: null } };
      if (isResult(mood)) return { ...working, live: { ...live, rest: null, restAt: null, failed: mood === 'oops', must: (live.must.at(-1) === mood ? live.must : [...live.must, mood]).slice(-2), next: null } };
      const next: Mood = mood !== 'type' ? mood : live.failed ? 'uneasy' : live.mood === 'focus' ? 'focus' : 'type';
      return { ...working, live: { ...live, rest: null, restAt: null, next } };
    }
  }
}

/** What to draw and say for a character at the time it has been carried to. */
export type CharacterView = {
  /** Null: nothing to do with work is showing (the character is free). */
  mood: Mood | null;
  pose: string | null;
  sign: Sign | null;
  /** How long the mood has been on. */
  moodFor: number;
  call: Call | null;
  /** With `call` done: it ended without what was asked having been done. */
  failed: boolean;
  /** How many things wait for the person. */
  waiting: number;
  text: string | null;
  /** Its allowance is gone: it calls the person for that (with `call`), or it sleeps because of it (without). */
  allowanceGone: boolean;
};

export function viewOf(c: Character): CharacterView {
  if (c.call !== null) {
    const gone = c.asks.some((ask) => ask.kind === 'limit');
    const failed = c.call === 'done' && c.failed;
    return { mood: null, pose: null, sign: null, moodFor: 0, call: c.call, failed, waiting: c.asks.length, text: gone ? LIMIT_TEXT : failed ? FAILED_TEXT : CALL_TEXTS[c.call], allowanceGone: gone };
  }
  if (c.live === null) return { mood: null, pose: null, sign: null, moodFor: 0, call: null, failed: false, waiting: 0, text: null, allowanceGone: c.sleeps };
  const shown = MOOD_SHOWS[c.live.mood];
  return { mood: c.live.mood, pose: shown.pose, sign: shown.sign, moodFor: c.clock - c.live.moodAt, call: null, failed: false, waiting: 0, text: shown.text, allowanceGone: false };
}
