import { ADDED_MOST, ASKED_KINDS, ASKED_MOST, Better, type AskedKind, type BoardChange } from '../contracts/better.ts';
import { accessOf, SEATS_MOST, type Board, type Pick, type Seat, type SeatKind } from '../contracts/board.ts';
import type { VendorState } from '../contracts/vendor-state.ts';
import { withChange, type ReadBetter } from './better.ts';
import { canAskFirst, canBeOwn, DOES_MOST, isOwn, NAME_MOST, newId, PICKS_MOST, seatOf } from './board-edit.ts';
import { canFill, effortIn, isBlock, isTesting, leadOf, usable } from './board.ts';
import { isFields, fieldsOf, line, listOf, type Fields } from './model-form.ts';
import { asksFirst, pickFrom, PROPOSED_KINDS, type Around } from './proposal.ts';

/**
 * Changes to the board that the person asks for in the chat (「加三個測試的」): read from what the leading model made of
 * their words. They can be all that the person could do on the board by hand, but for who leads, how a question is
 * talked over, and where things lie; and no count has to speak for one, since they asked for it themselves. Nothing
 * else than the board can be named here.
 */

/** The seat a model means: by its id, or by its name where only one is called that. */
function seatNamed(board: Board, said: string): Seat | undefined {
  const called = board.seats.filter(({ name }) => name === said);
  return board.seats.find(({ id }) => id === said) ?? (called.length === 1 ? called[0] : undefined);
}

/** Who fills a new seat where nobody said: whoever fills those beside it that do the same, or the one it is like, or any of that kind, or whoever leads; the first row of these that can do it, with somebody in it who can be used here. */
function rowLike(board: Board, kind: SeatKind, under: Seat, like: Seat, vendors: readonly VendorState[]): readonly Pick[] {
  const beside = board.seats.filter((seat) => seat.kind === kind);
  const rows = [...beside.filter((seat) => seat.under === under.id), like, ...beside, leadOf(board)].map(({ picks }) => picks.filter(({ vendor }) => canFill(kind, vendor)));
  return rows.find((picks) => picks.some((pick) => usable(vendors.find(({ vendor }) => vendor === pick.vendor)))) ?? [];
}

/** What a new seat hangs under, and what it is for, by the part it was to go to or the seat it was to be like. */
function placeFor(board: Board, seat: Seat, kind: unknown): { readonly under: Seat; readonly kind: SeatKind } | string {
  const above = board.seats.find(({ id }) => id === seat.under);
  if (seat.kind === 'controller' || above === undefined) return 'say which part it goes to, or which seat it is to be like; who leads is changed by the person on the board itself';
  if (seat.kind === 'talk') return { under: seat, kind: 'voice' };
  if (seat.kind === 'voice' || seat.kind === 'helper') return { under: above, kind: seat.kind };
  const wanted = PROPOSED_KINDS.find((one) => one === kind);
  if (seat.kind === 'group') return wanted === undefined ? `a new seat in a part needs a "kind": one of ${PROPOSED_KINDS.join(', ')}` : { under: seat, kind: wanted };
  if (wanted !== undefined && wanted !== seat.kind) return { under: above, kind: wanted };
  // One more to build or to test is a helper of the seat that does it, as when the person puts one there by hand.
  return canBeOwn(seat) ? { under: seat, kind: 'helper' } : { under: above, kind: seat.kind };
}

/** So many names that nobody on the board has: the one wanted, or with a number behind it each. */
function namesFor(board: Board, wanted: string, count: number): readonly string[] {
  const taken = new Set(board.seats.map(({ name }) => name));
  if (count === 1 && !taken.has(wanted)) return [wanted];
  const free: string[] = [];
  for (let number = 1; free.length < count; number++) if (!taken.has(`${wanted} ${number}`)) free.push(`${wanted} ${number}`);
  return free;
}

/** Those who are to fill a seat, in order, or what is wrong with them. Null: nobody was named. */
function rowFrom(one: Fields, seat: { readonly kind: SeatKind; readonly under: string | null }, { board, vendors }: Around): readonly Pick[] | string | null {
  const read = listOf(one['who']).map((each) => pickFrom(each, seat.kind, vendors, effortIn(board, seat)));
  const wrong = read.filter((each) => typeof each === 'string');
  if (wrong.length > 0) return wrong.join('; ');
  const picks = read.filter((each) => typeof each !== 'string').filter((each, at, all) => all.findIndex((other) => other.vendor === each.vendor && other.model === each.model) === at);
  return picks.length > PICKS_MOST ? `at most ${PICKS_MOST} in "who"` : picks.length === 0 ? null : picks;
}

/** What the change says besides its seat, or what is wrong with it. */
function changeOf(is: AskedKind, one: Fields, seat: Seat, { board, vendors }: Around, before: Board): BoardChange | string {
  const base = { seat: seat.id, name: seat.name, why: line(one['why'], 200) || null, against: null };
  const does = line(one['does'], 400);
  const isDoes = does !== '' && does.length <= DOES_MOST;
  const doesWords = `"does" says in one line of at most ${DOES_MOST} characters what it is called on for`;
  const name = line(one['name'], 200);
  switch (is) {
    case 'add': {
      const place = placeFor(board, seat, one['kind']);
      if (typeof place === 'string') return place;
      const { under, kind } = place;
      const count = one['count'] ?? 1;
      if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > ADDED_MOST) return `"count" is a whole number from 1 to ${ADDED_MOST}`;
      if (board.seats.length + count > SEATS_MOST) return `there is room for ${SEATS_MOST - board.seats.length} more seats only`;
      const names = namesFor(board, name, count);
      if (name === '' || names.some((each) => each.length > NAME_MOST)) return `it needs a "name" of at most ${NAME_MOST} characters, the number behind it counted`;
      if (!isDoes) return doesWords;
      const picks = rowFrom(one, { kind, under: under.id }, { board, vendors }) ?? rowLike(board, kind, under, seat, vendors);
      if (typeof picks === 'string') return picks;
      if (picks.length === 0) return 'it needs "who": the one that fills it, then those that take over';
      // Asked before those like them begin, the person is asked before these too: also where another of these changes would
      // end that, for it is theirs to tick or not.
      const isAsked = (on: Board): boolean => (kind === 'helper' ? on.seats.some((other) => (other.under === under.id || other.id === under.id) && other.asks === true) : asksFirst(on, kind));
      const asks = kind !== 'voice' && (isAsked(board) || isAsked(before));
      const turns = count > 1 && accessOf(kind) === 'write' && !isTesting(board, { kind, under: under.id });
      const seats = names.map((each): Seat => ({ id: newId(kind), kind, name: each, does, under: under.id, picks: [...picks], at: null, on: true, ...(asks && { asks: true as const }) }));
      return { ...base, seat: under.id, name: under.name, is, seats, ...(turns && { turns }) };
    }
    case 'who': {
      if (isBlock(seat)) return 'nobody fills a part: name the seats in it one by one';
      if (one['who'] === undefined || one['who'] === null) return 'it needs "who": the one that fills it, then those that take over; an empty list where the lead is to do it itself';
      const picks = rowFrom(one, seat, { board, vendors }) ?? [];
      if (typeof picks === 'string') return picks;
      return picks.length === 0 && !canBeOwn(seat) ? 'it needs "who": the one that fills it, then those that take over' : { ...base, is, picks: [...picks], ...(picks.length === 0 && (seat.asks === true || seatOf(before, seat.id)?.asks === true) && { unasks: true as const }) };
    }
    case 'does':
      return isDoes ? { ...base, is, does } : doesWords;
    case 'name':
      return name === '' || name.length > NAME_MOST ? `it needs a "name" of at most ${NAME_MOST} characters` : { ...base, is, to: name };
    default:
      return { ...base, is };
  }
}

/** Why nothing came of a change. */
function nothingOf(change: BoardChange, seat: Seat, board: Board): string {
  const hangs = board.seats.filter(({ under }) => under === seat.id).map(({ id }) => `"${id}"`);
  if ((change.is === 'remove' || change.is === 'name') && !isOwn(seat)) return `only what the person put on the board themselves can be ${change.is === 'remove' ? 'taken off: switch it "off" instead' : 'called something else: say with "does" what it is called on for'}`;
  if (change.is === 'remove' && hangs.length > 0) return `${hangs.join(', ')} hang under it: take those off first`;
  if (change.is === 'does' && isBlock(seat)) return 'a part is not called on: name a seat in it';
  if ((change.is === 'ask' || change.is === 'no-ask') && !canAskFirst(seat)) return 'there is nothing to ask before: name a seat that somebody else than the lead fills';
  if (change.is === 'add') return 'there is no room for them there';
  return 'it is so already';
}

const isKind = (value: unknown): value is AskedKind => ASKED_KINDS.some((kind) => kind === value);

/** What the leading model wrote, as changes the person can tick: or all that is wrong with it, so that it can put it right in one go. */
export function askedFrom(args: unknown, around: Around, of?: string): ReadBetter {
  const given = listOf(fieldsOf(args)['changes']);
  const wanted = given.filter(isFields);
  const faults: string[] = [];
  if (wanted.length === 0 || wanted.length < given.length) faults.push('"changes" is a list in which each change is an object with "seat" and "is".');
  if (wanted.length > ASKED_MOST) faults.push(`At most ${ASKED_MOST} changes at once. Several new seats of the same sort are one change, with a "count".`);
  const changes: BoardChange[] = [];
  // Each is made to what the ones before it have made of the board; and a new name comes last, for a seat is found by the one it had.
  let { board } = around;
  for (const one of wanted.toSorted((a, b) => Number(a['is'] === 'name') - Number(b['is'] === 'name'))) {
    const said = line(one['seat'], 80);
    const wrong = (words: string): void => void faults.push(`The change to "${said}": ${words}.`);
    const { is } = one;
    const seat = seatNamed(board, said);
    if (!isKind(is)) wrong(`"is" is one of ${ASKED_KINDS.join(', ')}`);
    else if (seat === undefined) wrong(`there is no such seat; there are ${around.board.seats.map(({ id }) => id).join(', ')}`);
    else if (seat.kind === 'controller' && is !== 'add') wrong('who leads is changed by the person on the board itself');
    else {
      const change = changeOf(is, one, seat, { ...around, board }, around.board);
      if (typeof change === 'string') {
        wrong(change);
        continue;
      }
      const after = withChange(board, change);
      if (is !== 'add' && changes.some((other) => other.is === is && other.seat === seat.id)) wrong(`"${is}" is named twice for it`);
      else if (after === board) wrong(nothingOf(change, seat, board));
      else changes.push(change);
      board = after;
    }
  }
  if (faults.length > 0) return { ok: false, faults };
  const read = Better.safeParse({ changes, counts: [], few: false, asked: true, ...(of !== undefined && { of }) });
  return read.success ? { ok: true, better: read.data } : { ok: false, faults: ['It does not have the form that the tool asks for.'] };
}

