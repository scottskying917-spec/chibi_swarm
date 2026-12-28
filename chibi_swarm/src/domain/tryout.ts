import type { ActivityEvent, Outcome, ToolKind, Vendor } from '../contracts/activity.ts';
import { TIMING, type Mood } from './character.ts';
import { tr } from '../words/tr.ts';

/**
 * The try-out (「試玩」): made-up pieces of work that show every look a character has, without spending any allowance.
 * Nothing is faked on the way: each step becomes an event of the app's one format, from the test office, and goes
 * where every event goes. A script is plain data; the panel keeps the clock and plays the steps in order.
 *
 * Every whole run and every mood's script starts by putting away whatever the made-up character was at (`CLEAR`), so
 * that it shows the same whatever was played before it; an answer does not, it goes on from the call it answers. The
 * waits are as short as they can be while every look is still seen: each mood is on for the least time it is shown
 * (`TIMING.hold`, or a failure's or a pass's own), and a look that only comes with time comes after the wait in
 * `TIMING` that brings it.
 */

/**
 * What a step makes happen, in as few words as its event needs. `call` names a tool call within its script: its start,
 * its end and the request to allow it go by that name. A request is always one to allow, and closing one answers it;
 * closing with no call is a bare notice that the person has seen to what waited. `helper` is the number of one of the
 * character's helpers (subagents), which comes and goes.
 */
export type Does = Readonly<
  | { kind: 'turn.start' }
  | { kind: 'turn.end'; outcome: Outcome }
  | { kind: 'tool.start'; tool: ToolKind; call: string }
  | { kind: 'tool.end'; tool: ToolKind; call: string; outcome: Outcome; passed?: boolean }
  | { kind: 'ask.open'; call: string }
  | { kind: 'ask.close'; call: string | null }
  | { kind: 'session.end' }
  | { kind: 'agent.start'; helper: number }
  | { kind: 'agent.end'; helper: number }
>;

/**
 * One step: how long after the step before it, what the panel says of it, and what happens. Nothing happens on a step
 * whose `does` is null: the wait before it is the point, for a look that only comes with time.
 */
export type Step = { readonly afterMs: number; readonly label: string; readonly does: Does | null };

/** A whole made-up piece of work, by its id and its name. */
export type Script = { readonly id: string; readonly name: string; readonly steps: readonly Step[] };

/** What the person can do about a call: the ids of the scripts whose end it can follow, and its steps. */
export type Answer = Script & { readonly follows: readonly string[] };

/**
 * Where a step stands: whose character plays it, when (milliseconds since 1970), which play it is of (a number the
 * player counts up: nothing of the person's fits in one), which of the play's steps, and its place among everything
 * the try-out has made happen so far (`seq`, counted up over all plays: of two events at one instant the one made
 * later then comes later, also when it is of another play, as an answer given the instant a run ends is).
 */
export type StepPlace = { readonly vendor: Vendor; readonly at: number; readonly run: number; readonly index: number; readonly seq: number };

/** What the helpers of the test office are said to do: one after the other. */
const helperTask = (helper: number): string => [tr`查天氣資料`, tr`整理旅行照片`, tr`算這個月的花費`, tr`找便宜的機票和住的地方`, tr`寫一段介紹文字`][(helper - 1) % 5]!;

/**
 * The event a step makes, or null for a step where nothing happens. The test office was told only what the step says,
 * so everything else stays null. A step played twice in one play is one event, which the timeline keeps once. Every
 * play for one vendor is the same made-up agent: an answer goes on from the call the play before it left.
 */
export function eventOf(step: Step, place: StepPlace): ActivityEvent | null {
  const { does } = step;
  if (does === null) return null;
  const { vendor, at, run, index, seq } = place;
  const time = new Date(at).toISOString();
  const main = `test-office:${vendor}`;
  const helper = does.kind === 'agent.start' || does.kind === 'agent.end' ? does.helper : null;
  return {
    v: 3,
    id: `test-office:${vendor}:${run}:${index}`,
    source: 'test-office',
    origin: 'external',
    at: time,
    receivedAt: time,
    seq,
    project: null,
    account: null,
    vendor,
    owner: null,
    model: null,
    appSession: null,
    vendorSession: null,
    actor: helper === null ? main : `${main}:helper:${helper}`,
    parent: helper === null ? null : main,
    role: helper === null ? 'controller' : 'subagent',
    seat: null,
    kind: does.kind,
    ...(does.kind === 'agent.start' ? { does: helperTask(does.helper) } : {}),
    turn: null,
    tool: does.kind === 'tool.start' || does.kind === 'tool.end' ? { call: does.call, name: null, kind: does.tool, background: null, blocked: false } : null,
    ask: does.kind === 'ask.open' || does.kind === 'ask.close' ? { id: does.call ?? 'seen', kind: 'approval', call: does.call, tool: null, closed: does.kind === 'ask.close' ? 'answered' : null, notice: does.call === null } : null,
    outcome: does.kind === 'turn.end' || does.kind === 'tool.end' ? does.outcome : does.kind === 'agent.end' ? 'ok' : null,
    passed: does.kind === 'tool.end' && does.passed === true,
    pending: null,
    job: null,
    summary: step.label,
  };
}

const { hold, must, over, rest, long, quiet, patient } = TIMING;
const step = (afterMs: number, label: string, does: Does | null): Step => ({ afterMs, label, does });
/** What every run and every mood's script begins with: the made-up session ends, and with it whatever the character was at. */
export const CLEAR: Step = step(0, tr`放下之前的工作`, { kind: 'session.end' });
const START = step(0, tr`接到工作`, { kind: 'turn.start' });

/** The most helpers the try-out sends one character: as many as the room draws around one. */
export const HELPERS_MOST = 12;

/**
 * What takes a character from `have` helpers to `want` (at the most `HELPERS_MOST`): the ones that are missing come,
 * the lowest number first, or the ones too many go, the one that came last first. All at once: no step waits.
 */
export function helperSteps(have: number, want: number): Step[] {
  const to = Math.min(Math.max(want, 0), HELPERS_MOST);
  if (to >= have) return Array.from({ length: to - have }, (_, i) => step(0, tr`子代理 ${have + i + 1} 來了`, { kind: 'agent.start', helper: have + i + 1 }));
  return Array.from({ length: have - to }, (_, i) => step(0, tr`子代理 ${have - i} 收工了`, { kind: 'agent.end', helper: have - i }));
}

/** The whole pieces of work, each showing its looks in order. */
export const RUNS: readonly Script[] = [
  {
    id: 'success',
    name: tr`一次成功`,
    steps: [
      CLEAR,
      START,
      step(hold, tr`開始看檔案`, { kind: 'tool.start', tool: 'read', call: 'read' }),
      step(hold, tr`看完檔案`, { kind: 'tool.end', tool: 'read', call: 'read', outcome: 'ok' }),
      step(0, tr`開始改檔案`, { kind: 'tool.start', tool: 'edit', call: 'edit' }),
      step(hold, tr`改好檔案`, { kind: 'tool.end', tool: 'edit', call: 'edit', outcome: 'ok' }),
      step(0, tr`開始檢查`, { kind: 'tool.start', tool: 'verify', call: 'check' }),
      step(hold, tr`檢查通過`, { kind: 'tool.end', tool: 'verify', call: 'check', outcome: 'ok', passed: true }),
      // The pass is put away for "sorting out the result" once it has been shown its time.
      step(over.yay, tr`整理結果`, null),
      step(hold, tr`做完了`, { kind: 'turn.end', outcome: 'ok' }),
    ],
  },
  {
    id: 'fix',
    name: tr`失敗再修好`,
    steps: [
      CLEAR,
      START,
      step(hold, tr`開始改檔案`, { kind: 'tool.start', tool: 'edit', call: 'edit' }),
      step(hold, tr`改好檔案`, { kind: 'tool.end', tool: 'edit', call: 'edit', outcome: 'ok' }),
      step(0, tr`開始檢查`, { kind: 'tool.start', tool: 'verify', call: 'check-1' }),
      step(hold, tr`檢查沒通過`, { kind: 'tool.end', tool: 'verify', call: 'check-1', outcome: 'failed' }),
      step(must.oops, tr`開始修剛剛的錯`, { kind: 'tool.start', tool: 'edit', call: 'mend' }),
      step(hold, tr`修好了`, { kind: 'tool.end', tool: 'edit', call: 'mend', outcome: 'ok' }),
      step(0, tr`再檢查一次`, { kind: 'tool.start', tool: 'verify', call: 'check-2' }),
      step(hold, tr`檢查通過`, { kind: 'tool.end', tool: 'verify', call: 'check-2', outcome: 'ok', passed: true }),
      // Ended while the pass is shown, it waves once the pass has had its time: which is now.
      step(must.yay, tr`做完了`, { kind: 'turn.end', outcome: 'ok' }),
    ],
  },
  {
    id: 'ask',
    name: tr`中途問你`,
    steps: [CLEAR, START, step(hold, tr`想執行指令，先問你`, { kind: 'ask.open', call: 'command' })],
  },
  {
    id: 'long',
    name: tr`等很久`,
    steps: [
      CLEAR,
      START,
      step(hold, tr`開始執行指令`, { kind: 'tool.start', tool: 'shell', call: 'long' }),
      step(patient, tr`很久沒有消息`, null),
      step(hold, tr`指令跑完了`, { kind: 'tool.end', tool: 'shell', call: 'long', outcome: 'ok' }),
      step(0, tr`做完了`, { kind: 'turn.end', outcome: 'ok' }),
    ],
  },
  {
    id: 'limit',
    name: tr`額度用完`,
    steps: [
      CLEAR,
      START,
      step(hold, tr`開始改檔案`, { kind: 'tool.start', tool: 'edit', call: 'edit' }),
      step(hold, tr`改好檔案`, { kind: 'tool.end', tool: 'edit', call: 'edit', outcome: 'ok' }),
      step(0, tr`額度用完了`, { kind: 'turn.end', outcome: 'rate-limited' }),
    ],
  },
];

/**
 * What the person can answer. 「同意」: the command it asked about runs, and the work is done. 「拒絕」: the request is
 * answered and the work stops. 「看過了」: nothing in the event format says the person has seen a result; what puts the
 * wave away is the end of the made-up session. 「確認」: the person has seen that the allowance ran out, and the
 * character goes to sleep at its place.
 */
export const ANSWERS: readonly Answer[] = [
  {
    id: 'allow',
    name: tr`同意`,
    follows: ['ask'],
    steps: [
      step(0, tr`你同意了，開始執行指令`, { kind: 'tool.start', tool: 'shell', call: 'command' }),
      step(hold, tr`指令跑完了`, { kind: 'tool.end', tool: 'shell', call: 'command', outcome: 'ok' }),
      step(0, tr`做完了`, { kind: 'turn.end', outcome: 'ok' }),
    ],
  },
  {
    id: 'deny',
    name: tr`拒絕`,
    follows: ['ask'],
    steps: [step(0, tr`你拒絕了`, { kind: 'ask.close', call: 'command' }), step(0, tr`停下來不做了`, { kind: 'turn.end', outcome: 'interrupted' })],
  },
  {
    id: 'seen',
    name: tr`看過了`,
    follows: ['success', 'fix', 'long', 'allow'],
    steps: [{ ...CLEAR, label: tr`看過了` }],
  },
  {
    id: 'confirm',
    name: tr`確認`,
    follows: ['limit'],
    steps: [step(0, tr`你確認了，原地睡覺`, { kind: 'ask.close', call: null })],
  },
];

const MOOD_SCRIPTS: Readonly<Record<Mood, readonly Step[]>> = {
  think: [CLEAR, START],
  sum: [CLEAR, step(0, tr`看完檔案`, { kind: 'tool.end', tool: 'read', call: 'read', outcome: 'ok' }), step(rest, tr`整理結果`, null)],
  read: [CLEAR, step(0, tr`開始看檔案`, { kind: 'tool.start', tool: 'read', call: 'read' })],
  find: [CLEAR, step(0, tr`開始找檔案`, { kind: 'tool.start', tool: 'search', call: 'find' })],
  search: [CLEAR, step(0, tr`開始上網查資料`, { kind: 'tool.start', tool: 'web', call: 'web' })],
  type: [CLEAR, step(0, tr`開始改檔案`, { kind: 'tool.start', tool: 'edit', call: 'edit' })],
  focus: [CLEAR, step(0, tr`開始改檔案`, { kind: 'tool.start', tool: 'edit', call: 'edit' }), step(long, tr`一直在改同一個檔案`, null)],
  uneasy: [CLEAR, step(0, tr`檢查沒通過`, { kind: 'tool.end', tool: 'verify', call: 'check', outcome: 'failed' }), step(must.oops, tr`開始修剛剛的錯`, { kind: 'tool.start', tool: 'edit', call: 'mend' })],
  run: [CLEAR, step(0, tr`開始執行指令`, { kind: 'tool.start', tool: 'shell', call: 'command' })],
  check: [CLEAR, step(0, tr`開始檢查`, { kind: 'tool.start', tool: 'verify', call: 'check' })],
  oops: [CLEAR, step(0, tr`檢查沒通過`, { kind: 'tool.end', tool: 'verify', call: 'check', outcome: 'failed' })],
  yay: [CLEAR, step(0, tr`檢查通過`, { kind: 'tool.end', tool: 'verify', call: 'check', outcome: 'ok', passed: true })],
  dazed: [CLEAR, START, step(quiet, tr`很久沒有消息`, null)],
};

/** The fewest steps after which the character shows `mood`, whatever it was at before: the old work is put away, then one thing happens. */
export const moodScript = (mood: Mood): readonly Step[] => MOOD_SCRIPTS[mood];
