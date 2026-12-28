import type { Applied, Better, BoardChange, Count } from '../contracts/better.ts';
import { Better as BetterForm, CHANGE_KINDS, CHANGES_MOST, type ChangeKind } from '../contracts/better.ts';
import { accessOf, type Access, type Board, type Seat } from '../contracts/board.ts';
import type { ChatRecord } from '../contracts/chat.ts';
import { namedBy, fieldsOf, isFields, line, listOf } from './model-form.ts';
import { effortIn, isBlock } from './board.ts';
import { canAskFirst, canBeTold, DOES_MOST, grouped, hasPick, helperRemoved, helperTold, PICKS_MOST, seatOf, switched, withAsking, withDoes, withFirst, withPick, withRow, withSeats } from './board-edit.ts';
import { branchOf } from './board-tree.ts';
import { effortWords, modelWords } from './model-words.ts';
import { pickFrom, PROPOSED_KINDS, rowWords, type Around } from './proposal.ts';
import { isCounted, isFew, type SeatTally, type Tally } from './tally.ts';
import { JOBS_MOST } from './team-tools.ts';
import { ours, quotedNames, sentences, tr } from '../words/tr.ts';

/**
 * Changes to the board that the person ticks in the chat, and what a meeting over how the work could go better proposes:
 * read from what the leading model wrote, and held against the counts. What they ask for themselves is read in
 * `asked-changes.ts`.
 */

/** What was made of the last such meeting, on which of the person's boards, and the counts since then. */
export type LastTime = { readonly at: number; readonly board: string; readonly changes: readonly BoardChange[]; readonly seats: Applied['seats']; readonly tally: Tally };
export type Counted = { readonly tally: Tally; readonly last: LastTime | null };

/** Not to be asked any more is proposed only where the person has said yes so often, in so many conversations, and never no. */
export const SURE_ASKED = 5;
export const SURE_CHATS = 3;
/** That a seat is not needed can be said only when there were so many conversations. */
export const UNUSED_CHATS = 5;

/** Whether a meeting can change it: a seat that is called on for one kind of work. */
export const canChange = (seat: Seat | undefined): seat is Seat => seat !== undefined && isCounted(seat) && PROPOSED_KINDS.some((kind) => kind === seat.kind);

/** The seat that a change is about, on this board, and never the one who leads. By its name as well, in whatever language it was put down: the same id can be quite another seat on another board. */
export function seatFor(board: Board, change: BoardChange): Seat | undefined {
  const seat = seatOf(board, change.seat);
  return seat !== undefined && seat.kind !== 'controller' && ours(seat.name) === ours(change.name) ? seat : undefined;
}
/** Whether one more in the row would push the last one out of it. */
const isFull = ({ picks }: Seat, pick: Seat['picks'][number]): boolean => picks.length >= PICKS_MOST && !hasPick(picks, pick);

/** The board with this change made; the very same board where nothing comes of it: it is so already, there is no room, or the seat is not there. */
export function withChange(board: Board, change: BoardChange): Board {
  const seat = seatFor(board, change);
  if (seat === undefined) return board;
  switch (change.is) {
    case 'stand-in':
      return withPick(board, seat.id, seat.picks.length, change.pick);
    case 'first':
      return isFull(seat, change.pick) ? board : withFirst(board, seat.id, change.pick);
    case 'does':
      return canBeTold(seat) ? withDoes(board, seat.id, change.does) : helperTold(board, seat.id, 'does', change.does);
    case 'ask':
    case 'no-ask':
      return canAskFirst(seat) ? withAsking(board, seat.id, change.is === 'ask') : board;
    case 'on':
    case 'off':
      return seat.on === (change.is === 'on') ? board : switched(board, seat.id, !seat.on);
    case 'add':
      return change.seats.every(({ under }) => under === seat.id) ? withSeats(board, change.seats) : board;
    case 'remove':
      // What hangs under it is not taken off without a word.
      return seat.kind === 'talk' || board.seats.some(({ under }) => under === seat.id) ? board : helperRemoved(board, seat.id);
    case 'who':
      return withRow(board, seat.id, change.picks);
    case 'name':
      return helperTold(board, seat.id, 'name', change.to);
  }
}
/** Whether it is as it was, wherever it lies now. A conversation has the app's own words for it in the language of then. */
const sameSeat = (a: Seat, b: Seat): boolean => {
  const [one, other] = [a, b].map(({ at: _, ...seat }) => JSON.stringify({ ...seat, name: ours(seat.name), does: ours(seat.does) }));
  return one === other;
};
type Became = Applied['seats'][number];
/** What a change says of which seats: those it puts on the board, all that a block holds where that is switched, or the one it is about. */
const touchedBy = (board: Board, change: BoardChange): readonly string[] => {
  if (change.is === 'add') return change.seats.map(({ id }) => id);
  const branch = branchOf(board, change.seat);
  return isBlock(seatOf(board, change.seat)!) ? board.seats.filter((seat) => branch.has(seat.id) && !isBlock(seat)).map(({ id }) => id) : [change.seat];
};

/** The board with those of the changes made that something comes of; which these are; and each seat as it was and is. */
export function withChanges(board: Board, changes: readonly BoardChange[], ticked: readonly number[]): { readonly board: Board; readonly which: number[]; readonly seats: Applied['seats'] } {
  let next = board;
  const which: number[] = [];
  const ids = new Set<string>();
  for (const at of ticked) {
    const change = changes[at];
    const after = change === undefined ? next : withChange(next, change);
    const touched = after === next ? [] : touchedBy(next, change!);
    if (touched.length === 0) continue;
    for (const id of touched) ids.add(id);
    next = after;
    which.push(at);
  }
  const became = [...ids].map((id): Became => ({ was: seatOf(board, id) ?? null, now: seatOf(next, id) ?? null }));
  // One that was put on and taken off again, or was as it is before the first of them, is as it was.
  return { board: next, which, seats: became.filter(({ was, now }) => (was === null || now === null ? was !== now : !sameSeat(was, now))) };
}
/** Whether the person has changed the seat by hand since: it is not as the change left it. */
export function isTouched(board: Board, { was, now }: Became): boolean {
  const there = seatOf(board, (now ?? was)!.id);
  return now === null || there === undefined ? (now === null) !== (there === undefined) : !sameSeat(there, now);
}
/** The board as it was before them; null where one of those seats was changed since then, or something hangs under one that was not there. */
export function withoutChanges(board: Board, seats: Applied['seats']): Board | null {
  if (seats.some((one) => isTouched(board, one))) return null;
  const became = new Map(seats.map((one) => [(one.now ?? one.was)!.id, one]));
  // Back in its place, also when the person has moved it on the board since.
  const kept = board.seats.flatMap((there): Seat[] => {
    const one = became.get(there.id);
    return one === undefined ? [there] : one.was === null ? [] : [{ ...one.was, at: there.at }];
  });
  const back = grouped(board, [...kept, ...seats.flatMap(({ was, now }) => (now === null && was !== null ? [was] : []))]);
  return back === board ? null : back;
}

const rowOf = ({ seats }: Tally, id: string): SeatTally | undefined => seats.find((one) => one.seat === id);

/** What speaks against a change by the board or by the counts, for the model that proposed it; null when nothing does. */
function faultOf(change: BoardChange, seat: Seat, board: Board, tally: Tally): string | null {
  const row = rowOf(tally, seat.id);
  if (change.is === 'no-ask') {
    if (seat.asks !== true) return 'the person is not asked before it now';
    if (row === undefined || row.asked < SURE_ASKED || row.askedIn < SURE_CHATS || row.agreed < row.asked) return `"no-ask" only where they were asked at least ${SURE_ASKED} times in at least ${SURE_CHATS} conversations and said yes every time`;
  }
  if (change.is === 'off') {
    if (tally.chats < UNUSED_CHATS) return `with fewer than ${UNUSED_CHATS} conversations nobody can say that it is not needed`;
    if (row !== undefined && row.called + row.otherwise > 0) return `it was called on ${row.called + row.otherwise} times`;
  }
  if (change.is === 'stand-in' && seat.picks.length === 0) return 'the lead does it itself, and nobody can take over; "first" gives it to another';
  if ((change.is === 'stand-in' || change.is === 'first') && isFull(seat, change.pick)) return `it has ${PICKS_MOST} already, and no more fit`;
  if (change.is === 'ask' && !canAskFirst(seat)) return 'the lead does it itself, and there is nothing to ask before';
  return withChange(board, change) === board ? 'it is so already' : null;
}

/** The app's own count that goes with a change: what the person sees beside it. */
function countFor(change: BoardChange, tally: Tally): Count {
  const row = rowOf(tally, change.seat);
  const of = tr`「${change.name}」`;
  const { called, stuck, takenOver, failed, asked } = row ?? { called: 0, stuck: 0, takenOver: 0, failed: 0, asked: 0 };
  if (change.is === 'no-ask') return { times: asked, words: tr`${of}開始前問你，你都同意` };
  if (change.is === 'off') return { times: 0, words: tr`用到${of}` };
  if (change.is === 'stand-in' || change.is === 'first') {
    if (stuck > 0) return { times: stuck, words: tr`${of}額度用完，停下來` };
    if (takenOver > 0) return { times: takenOver, words: tr`${of}換成備用的人做` };
    if (failed > 0) return { times: failed, words: tr`${of}沒有做完` };
  }
  return { times: called, words: tr`請${of}做事` };
}
function countsFor(changes: readonly BoardChange[], tally: Tally): Count[] {
  if (changes.length === 0) return [{ times: tally.calls, words: tr`請別的席位做事` }, { times: tally.talks + tally.meetings, words: tr`一起討論和開會` }];
  const all = changes.map((one) => countFor(one, tally));
  return all.filter((one, at) => all.findIndex(({ words }) => words === one.words) === at);
}

export type ReadBetter = { readonly ok: true; readonly better: Better } | { readonly ok: false; readonly faults: readonly string[] };
const isKind = (value: unknown): value is ChangeKind => CHANGE_KINDS.some((kind) => kind === value);

/** What the leading model wrote, as changes the person can tick: or all that is wrong with it. */
export function betterFrom(args: unknown, { board, vendors }: Around, tally: Tally): ReadBetter {
  const fields = fieldsOf(args);
  if (!('changes' in fields)) return { ok: false, faults: ['"changes" is missing: a list of at most three, which may be empty.'] };
  const given = listOf(fields['changes']);
  const wanted = given.filter(isFields);
  const faults: string[] = [];
  // Not taken for "nothing to change": something was meant by it.
  if (!Array.isArray(fields['changes']) || wanted.length < given.length) faults.push('"changes" is a list in which each change is an object with "seat", "is" and "why".');
  if (wanted.length > CHANGES_MOST) faults.push(`At most ${CHANGES_MOST} changes: keep the ones that help most.`);
  const changes: BoardChange[] = [];
  for (const one of wanted) {
    const said = line(one['seat'], 80);
    const seat = board.seats.find(({ id }) => id === said) ?? board.seats.find((other) => canChange(other) && other.name === said);
    const wrong = (words: string): void => void faults.push(`The change to "${said}": ${words}.`);
    if (!canChange(seat)) {
      wrong(`there is no such seat that can be changed; there are ${board.seats.filter(canChange).map(({ id }) => id).join(', ')}`);
      continue;
    }
    const { is } = one;
    if (!isKind(is)) {
      wrong(`"is" is one of ${CHANGE_KINDS.join(', ')}`);
      continue;
    }
    const why = line(one['why'], 200);
    if (why === '') {
      wrong('it needs "why", one short sentence for the person');
      continue;
    }
    const doubt = fieldsOf(one['against']);
    const who = namedBy(line(doubt['who'], 80));
    const words = line(doubt['words'], 200);
    const base = { seat: seat.id, name: seat.name, why, against: who === null || words === '' ? null : { who, words } };
    let change: BoardChange;
    if (is === 'stand-in' || is === 'first') {
      const pick = pickFrom(one['who'], seat.kind, vendors, effortIn(board, seat));
      if (typeof pick === 'string') {
        wrong(pick);
        continue;
      }
      change = { ...base, is, pick };
    } else if (is === 'does') {
      const does = line(one['does'], 400);
      if (does === '' || does.length > DOES_MOST) {
        wrong(`"does" says in one line of at most ${DOES_MOST} characters what it is called on for`);
        continue;
      }
      change = { ...base, is, does };
    } else change = { ...base, is };
    const against = faultOf(change, seat, board, tally);
    if (against !== null) wrong(against);
    else if (changes.some((other) => other.seat === seat.id && (other.is === change.is || other.is === 'off' || change.is === 'off'))) wrong('it is named twice: one change of a kind for a seat, and none beside "off"');
    else if ('pick' in change && changes.some((other) => other.seat === seat.id && 'pick' in other)) wrong('say one thing only of who fills it: "stand-in" or "first"');
    else changes.push(change);
  }
  if (faults.length > 0) return { ok: false, faults };
  const read = BetterForm.safeParse({ changes, counts: countsFor(changes, tally), few: isFew(tally) });
  return read.success ? { ok: true, better: read.data } : { ok: false, faults: ['It does not have the form that the tool asks for.'] };
}

/** Whether it is ticked before the person has done anything: not where one is against it, and never what has them asked less; nor what takes a seat away, unless they asked for it. */
export const startsTicked = (change: BoardChange, asked: boolean = false): boolean => change.against === null && change.is !== 'no-ask' && !(change.is === 'who' && change.unasks === true) && (asked || change.is !== 'off');

const whoWords = ({ pick }: { readonly pick: Seat['picks'][number] }): string => `${modelWords(pick, [])}${pick.effort === null ? '' : tr`（${effortWords(pick.effort)}）`}`;
/** What a change is, in a line. */
export function changeWords(change: BoardChange): string {
  const of = tr`「${change.name}」`;
  switch (change.is) {
    case 'stand-in':
      return tr`${of}加一位備用：${whoWords(change)}`;
    case 'first':
      return tr`${of}改由${whoWords(change)}先做`;
    case 'does':
      return tr`${of}改成這時候叫它：${change.does}`;
    case 'ask':
      return tr`${of}開始前先問你`;
    case 'no-ask':
      return tr`${of}不用再先問你`;
    case 'on':
      return tr`打開${of}`;
    case 'off':
      return tr`先關掉${of}`;
    case 'add':
      return change.seats.length === 1 ? tr`${of}下面多一位「${change.seats[0]!.name}」` : tr`${of}下面多 ${change.seats.length} 位：${quotedNames(change.seats.map(({ name }) => name))}`;
    case 'remove':
      return tr`拿掉${of}`;
    case 'who':
      return tr`${of}改成：${rowWords(change)}`;
    case 'name':
      return tr`${of}改名「${change.to}」`;
  }
}
/** Of seats that are put on the board: who fills them, what they do, and what the person would be surprised by. */
const MAY: Readonly<Record<Access, string>> = { write: tr`可以改檔案、執行指令。`, read: tr`只能看，不能改檔案。`, search: tr`只上網查資料，不碰檔案。` };
function addedNote(seats: readonly Seat[], turns: boolean): string {
  const { kind, picks, does, asks } = seats[0]!;
  return sentences(tr`${rowWords({ picks })}：${does}。`, MAY[accessOf(kind)], ...(asks === true ? [tr`跟旁邊的一樣，開始前會先問你。`] : []), ...(turns ? [tr`會改檔案的一次只有一位動手，其他的排隊。`] : seats.length > JOBS_MOST ? [tr`同時最多 ${JOBS_MOST} 位在做事，其他的排隊。`] : []));
}
/** What else there is to know of it, in the app's own words. */
export function noteOf(change: BoardChange): string | null {
  switch (change.is) {
    case 'no-ask':
      return tr`改檔案、執行指令，還是照聊天室的權限問你。`;
    case 'off':
      return tr`它還在分工板上，想用再打開。`;
    case 'first':
      return tr`原本的人當備用。`;
    case 'add':
      return addedNote(change.seats, change.turns === true);
    case 'who':
      return change.unasks === true ? tr`主控自己做，開始前就不會再先問你。` : null;
    default:
      return null;
  }
}

/** What stands over them. */
export const headOf = ({ changes, asked }: Better): string => (changes.length === 0 ? tr`這次沒有要改的地方` : asked === true ? tr`分工板要這樣改` : tr`建議的改動`);
/** The changes a conversation came to, as plain lines: for copying them, for looking for words in them, and for another one who leads. */
export const betterWords = (better: Better): string => [headOf(better), ...better.changes.map((one) => `- ${changeWords(one)}${one.why === null ? '' : tr`：${one.why}`}${one.against === null ? '' : tr`（有人不同意：${one.against.words}）`}`)].join('\n');

/** The last changes of a conversation that a meeting came to and that were made to a board and not taken back. What the person asked for themselves says nothing of whether a meeting helped. */
export type Taken = Omit<LastTime, 'tally'>;
export function takenIn(records: readonly ChatRecord[]): Taken | null {
  const came = new Map<number, Better>();
  const made = new Map<number, { at: number; applied: Applied }>();
  for (const record of records) {
    if (record.type === 'event' && record.event.type === 'changes-proposed' && record.event.better !== null && record.event.better.asked !== true) came.set(record.event.turn!, record.event.better);
    if (record.type === 'changes-applied' && record.applied.copied !== true) made.set(record.applied.turn, { at: Date.parse(record.at), applied: record.applied });
  }
  const all = [...made].flatMap(([turn, { at, applied }]): Taken[] => {
    const changes = applied.which.flatMap((one) => came.get(turn)?.changes[one] ?? []);
    return changes.length === 0 ? [] : [{ at, board: applied.board, changes, seats: applied.seats }];
  });
  return latest(all);
}
export const latest = (all: readonly Taken[]): Taken | null => all.toSorted((a, b) => a.at - b.at).at(-1) ?? null;
