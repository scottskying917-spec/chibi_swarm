import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { accessOf, Board, EFFORTS, SEATS_MOST, VOICES_MOST, type Effort, type Pick, type Purpose, type Seat, type SeatKind, type TalkWays } from '../contracts/board.ts';
import { plainLine } from '../contracts/plain-text.ts';
import type { ModelChoice, VendorState } from '../contracts/vendor-state.ts';
import { canFill, effortIn, FIRST_BOARD, isBlock, leadOf, TALK_SEATS, usable, usualEffort } from './board.ts';
import { branchOf, childrenOf, placed, roomBeside, roomOver, type Point } from './board-tree.ts';
import { readyBoard, readySeat } from './ready-boards.ts';
import { tr } from '../words/tr.ts';

/**
 * Every change the person can make to the board. Each gives a new board, or the very same one where nothing changed or
 * where the change would leave no proper board: what comes out of here can always be saved.
 */

/** Whether two boards say the same of every seat. Whether they were ever saved is not looked at. */
export const sameSeats = (a: Board, b: Board): boolean => {
  const told = (board: Board) => JSON.stringify(board.seats.map(({ id, kind, name, does, under, picks, at, on, asks, talk }) => [talk?.when, talk?.differ, id, kind, name, does, under, picks.map(({ vendor, model, effort }) => [vendor, model, effort]), at && [at.x, at.y], on, asks === true]));
  return a === b || told(a) === told(b);
};
const settled = (before: Board, seats: readonly Seat[]): Board => {
  const after = Board.safeParse({ ...before, seats });
  return !after.success || sameSeats(before, after.data) ? before : after.data;
};
const changed = (board: Board, id: string, change: (seat: Seat) => Partial<Seat>): Board => settled(board, board.seats.map((seat) => (seat.id === id ? { ...seat, ...change(seat) } : seat)));
export const seatOf = (board: Board, id: string): Seat | undefined => board.seats.find((seat) => seat.id === id);

// ---- Who fills a seat ----

/** The model that fills a seat and as many that take over for it. */
export const PICKS_MOST = 4;
const sameModel = (a: Pick, b: Pick): boolean => a.vendor === b.vendor && a.model === b.model;
export const hasPick = (picks: readonly Pick[], pick: Pick): boolean => picks.some((one) => sameModel(one, pick));

/**
 * `pick` at `index` of a seat's row: 0 fills the seat, the others take over in order; one past the last adds one. No
 * model is twice in a row: a take-over put first changes places with the one that was there, any other is not taken.
 */
export const withPick = (board: Board, id: string, index: number, pick: Pick): Board =>
  changed(board, id, ({ picks }) => {
    const twin = picks.findIndex((one, i) => i !== index && sameModel(one, pick));
    if (twin >= 0 && index !== 0) return {};
    const next = [...picks];
    if (twin > 0) next[twin] = picks[0]!;
    next[index] = pick;
    return { picks: next };
  });

/** `pick` fills the seat from now on, and who did so far takes over first; past as many as there can be, the last goes. */
export const withFirst = (board: Board, id: string, pick: Pick): Board =>
  changed(board, id, ({ picks }) => (picks[0] !== undefined && sameModel(picks[0], pick) ? {} : { picks: [pick, ...picks.filter((one) => !sameModel(one, pick))].slice(0, PICKS_MOST) }));

/** Takes one of those that take over out of the row. The one that fills the seat is not taken out. */
export const withoutPick = (board: Board, id: string, index: number): Board => (index < 1 ? board : changed(board, id, ({ picks }) => ({ picks: picks.filter((_, i) => i !== index) })));

/** Moves one of those that take over to another turn among them. */
export const withTurn = (board: Board, id: string, from: number, to: number): Board =>
  changed(board, id, ({ picks }) => {
    const moved = picks[from];
    if (moved === undefined || from < 1 || to < 1 || to >= picks.length) return {};
    const rest = picks.filter((_, i) => i !== from);
    return { picks: [...rest.slice(0, to), moved, ...rest.slice(to)] };
  });

/** Whether the leading one can do this part of the work itself. */
export const canBeOwn = (seat: Seat): boolean => seat.kind === 'build' || seat.kind === 'test';
/** The whole row at once: who fills the seat, then who takes over. Nobody where the leading one does it itself, and that only where it can. */
export const withRow = (board: Board, id: string, picks: readonly Pick[]): Board => changed(board, id, (seat) => (picks.length === 0 && !canBeOwn(seat) ? {} : { picks: [...picks] }));
/** Nobody else does it: the leading one does it itself. */
export const withOwn = (board: Board, id: string): Board => changed(board, id, (seat) => (canBeOwn(seat) ? { picks: [] } : {}));

// ---- Which models there are to choose from ----

const modelsOf = (vendor: Vendor, vendors: readonly VendorState[]): readonly ModelChoice[] => vendors.find((one) => one.vendor === vendor)?.models ?? [];
/** The vendor's own pick on the ready board the seat is from: that seat's, else the first there is of it, thinking as hard as `usual`. */
function firstOf(seat: Seat, vendor: Vendor, usual: Effort): Pick | undefined {
  const is = (pick: Pick): boolean => pick.vendor === vendor;
  const any = FIRST_BOARD.seats.flatMap((one) => one.picks).find(is);
  return readySeat(seat.id)?.picks.find(is) ?? (any && { ...any, effort: any.effort && usual });
}
const firstModel = (seat: Seat, vendor: Vendor): string | null | undefined => firstOf(seat, vendor, 'medium')?.model;
/** What the ready board the seat is from has at this place of its row. */
export const firstPick = (seat: Seat, index: number): Pick | null => readySeat(seat.id)?.picks[index] ?? null;

/** Whether a model that is named is not in its vendor's list any more. A list that is empty says nothing. */
export function isGone(pick: Pick, vendors: readonly VendorState[]): boolean {
  const models = modelsOf(pick.vendor, vendors);
  return pick.model !== null && models.length > 0 && !models.some((one) => one.id === pick.model);
}

/** How hard a model can be asked to think; none where it has no such setting or it is not known. */
export const effortsOf = (pick: Pick, vendors: readonly VendorState[]): readonly Effort[] => modelsOf(pick.vendor, vendors).find((one) => one.id === pick.model)?.efforts ?? [];

/** The effort the model has that is nearest to `wanted`, less rather than more. */
export function fitEffort(wanted: Effort, efforts: readonly Effort[]): Effort | null {
  const most = EFFORTS.indexOf(wanted);
  return efforts.findLast((effort) => EFFORTS.indexOf(effort) <= most) ?? efforts[0] ?? null;
}

/**
 * The models of a vendor that can stand at `index` of the seat's row: those of its list, the one that is there now
 * even when the list has it no more, and `null`, its own usual one, where no list is known or nothing else is named.
 * For those that take over, the ones elsewhere in the row are left out. None of a vendor that cannot do what the seat is
 * for, but for one that stands there already.
 */
export function offered(seat: Seat, index: number, vendor: Vendor, vendors: readonly VendorState[]): readonly (string | null)[] {
  if (!canFill(seat.kind, vendor) && seat.picks[index]?.vendor !== vendor) return [];
  const listed = modelsOf(vendor, vendors).map((one) => one.id);
  const now = seat.picks[index]?.vendor === vendor ? seat.picks[index]!.model : undefined;
  const first = firstModel(seat, vendor) ?? null;
  const named = listed.length > 0 ? listed : [first];
  const kept = now === undefined || named.includes(now) ? [] : [now];
  const each = [...new Set([...kept, ...named])].filter((one) => one !== null);
  const ordered = listed.length === 0 || first === null || now === null ? [...each, null] : each;
  return index === 0 ? ordered : ordered.filter((model) => !seat.picks.some((one, i) => i !== index && one.vendor === vendor && one.model === model));
}

/** `model` of the vendor for this place, thinking as hard as the one there now as far as it can. */
export function pickOf(board: Board, seat: Seat, index: number, vendor: Vendor, model: string | null, vendors: readonly VendorState[]): Pick {
  if (model === null) return { vendor, model, effort: null };
  const usual = effortIn(board, seat);
  const first = firstOf(seat, vendor, usual);
  const wanted = seat.picks[index]?.effort ?? (first?.model === model ? first.effort : null);
  const known = modelsOf(vendor, vendors).find((one) => one.id === model);
  return { vendor, model, effort: known === undefined ? wanted : fitEffort(wanted ?? usual, known.efforts) };
}

/** What stands at `index` when the person chooses this vendor there: the first board's own model where it can be had. Null: the row has all of them. */
export function pickOfVendor(board: Board, seat: Seat, index: number, vendor: Vendor, vendors: readonly VendorState[]): Pick | null {
  const models = offered(seat, index, vendor, vendors);
  const first = firstModel(seat, vendor);
  const model = first !== undefined && models.includes(first) && !isGone({ vendor, model: first, effort: null }, vendors) ? first : models.find((one) => !isGone({ vendor, model: one, effort: null }, vendors));
  return model === undefined ? null : pickOf(board, seat, index, vendor, model, vendors);
}

/** Where in the lead's row the one stands that this vendor leads with, the first of theirs as who can lead goes by the vendor; -1: it is not in it. */
export const leadsAt = (board: Board, vendor: Vendor): number => leadOf(board).picks.findIndex((one) => one.vendor === vendor);

/**
 * This one leads from now on: with the model of theirs that is on the lead's row, else the one that makes sense there.
 * Whoever led so far takes over first. The very same board: it leads already; null: there is no model of theirs to be had.
 */
export function ledBy(board: Board, vendor: Vendor, vendors: readonly VendorState[]): Board | null {
  const lead = leadOf(board);
  if (lead.picks[0]?.vendor === vendor) return board;
  const pick = lead.picks.find((one) => one.vendor === vendor && !isGone(one, vendors)) ?? pickOfVendor(board, lead, 0, vendor, vendors);
  return pick === null ? null : withFirst(board, lead.id, pick);
}

/** The next to take over that makes sense: one the first board has for the seat, else one of a vendor that can be used. Null: the row is full, or has all there are. */
export function nextBackup(board: Board, seat: Seat, vendors: readonly VendorState[]): Pick | null {
  const index = seat.picks.length;
  if (index >= PICKS_MOST) return null;
  const first = readySeat(seat.id)?.picks.find((pick) => !isGone(pick, vendors) && !seat.picks.some((one) => sameModel(one, pick)));
  if (first !== undefined) return pickOf(board, seat, index, first.vendor, first.model, vendors);
  const fresh = VENDORS.filter((vendor) => !seat.picks.some((one) => one.vendor === vendor));
  const able = [...fresh, ...VENDORS].filter((vendor) => usable(vendors.find((one) => one.vendor === vendor)));
  return [...able, ...VENDORS].map((vendor) => pickOfVendor(board, seat, index, vendor, vendors)).find((pick) => pick !== null) ?? null;
}

// ---- The seats ----

/** Whether the person can be asked before this one begins: whoever leads calls on it, so not that one itself, nor what only holds others, nor those who are asked all at once. */
export const canAskFirst = (seat: Seat): boolean => seat.kind !== 'controller' && !isBlock(seat) && seat.kind !== 'voice' && seat.picks.length > 0;
/** Has the person asked each time before the seat begins, or not any more. */
export const withAsking = (board: Board, id: string, asks: boolean): Board =>
  settled(board, board.seats.map(({ asks: was, ...seat }) => (seat.id === id ? { ...seat, ...(asks && { asks }) } : { ...seat, ...(was && { asks: was }) })));

/** The board with these seats, each group on while anything under it is. One that holds nobody is as the person left it. */
export function grouped(board: Board, seats: readonly Seat[]): Board {
  const next = { ...board, seats: [...seats] };
  const isOn = (group: Seat): boolean => {
    const branch = branchOf(next, group.id);
    const under = seats.filter((seat) => !isBlock(seat) && branch.has(seat.id));
    return under.length === 0 ? group.on : under.some((seat) => seat.on);
  };
  return settled(board, seats.map((seat) => (isBlock(seat) ? { ...seat, on: isOn(seat) } : seat)));
}
/** Switches a seat on or off; a group, everything under it at once. A group is on while anything under it is. */
export function switched(board: Board, id: string, on: boolean): Board {
  const seat = seatOf(board, id);
  const branch = seat !== undefined && isBlock(seat) ? branchOf(board, id) : new Set([id]);
  return grouped(board, board.seats.map((one) => (branch.has(one.id) ? { ...one, on } : one)));
}

export const NAME_MOST = 24;
export const DOES_MOST = 120;
/** Words as the board keeps them: on one line, with nothing around them. Null when nothing is left or it is too long. */
export function boardWords(text: string, most: number): string | null {
  const words = plainLine(text).trim();
  return words === '' || words.length > most ? null : words;
}

const signs = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' });
/** The beginning of a line that is too long. By whole characters: a cut through the middle of one would leave half a character at the end. */
export function cutTo(text: string, most: number): string {
  let kept = '';
  for (const { segment } of signs.segment(text)) {
    if (kept.length + segment.length > most) break;
    kept += segment;
  }
  return kept.trim();
}
/** The name, with a number behind it where one of those `taken` is the same. */
export function freeAmong(name: string, taken: ReadonlySet<string>): string {
  let free = name;
  for (let number = 2; taken.has(free); number++) free = `${cutTo(name, NAME_MOST - 1 - String(number).length)} ${number}`;
  return free;
}

/** Whether a helper can be hung under it: whoever may change files can send for one. */
export const canSend = (seat: Seat): boolean => accessOf(seat.kind) === 'write';
export const isFull = (board: Board): boolean => board.seats.length >= SEATS_MOST;

/** What a helper is called until the person gives it a name. */
export const NEW_HELPER = tr`新的子代理`;

/** Seats the person had put on the board from the chat, or made after one that was there, have an id that begins so, whatever they are for. */
export const ADDED = 'added-';
/** An id that no seat ever had: work under way that names one from before must not go to the new. */
export const newId = (kind: SeatKind): string => `${kind === 'helper' || kind === 'voice' ? `${kind}-` : ADDED}${crypto.randomUUID().slice(0, 13)}`;

/**
 * A new helper under a seat, the last of those there: the same model as the one who leads, thinking as hard as the work
 * wants, or as the person has set the lead to where that is not its usual. `id`: the new one's, null when there is none.
 */
export function helperAdded(board: Board, under: string): { board: Board; id: string | null } {
  const above = seatOf(board, under);
  if (above === undefined || !canSend(above) || isFull(board)) return { board, id: null };
  const id = newId('helper');
  const lead = leadOf(board).picks[0]!;
  const pick: Pick = lead.effort === usualEffort('controller') ? { ...lead, effort: effortIn(board, { kind: 'helper', under }) } : lead;
  const helper: Seat = { id, kind: 'helper', name: NEW_HELPER, does: tr`分頭幫忙做一部分`, under, picks: [pick], at: null, on: true };
  return { board: settled(board, [...board.seats, helper]), id };
}

/** Whether it is the person's own to name and to take off: a helper, one who talks questions over, or a seat they had put on the board. The other seats keep their names and their places. */
export const isOwn = (seat: Seat): boolean => seat.kind === 'helper' || seat.kind === 'voice' || seat.id.startsWith(ADDED);

/** Seats that were not there before, each under one that is. The very same board where there is no room for all of them, or one of them is there. */
export const withSeats = (board: Board, seats: readonly Seat[]): Board => grouped(board, [...board.seats, ...seats]);

/** Gives one of the person's own another name or another thing to do. */
export const helperTold = (board: Board, id: string, part: 'name' | 'does', text: string): Board => {
  const words = boardWords(text, part === 'name' ? NAME_MOST : DOES_MOST);
  return changed(board, id, (seat) => (!isOwn(seat) || words === null ? {} : { [part]: words }));
};

/** Whether it is called on for one kind of work, and the person can say when. */
export const canBeTold = (seat: Seat): boolean => seat.kind !== 'controller' && !isBlock(seat) && seat.kind !== 'helper' && seat.kind !== 'voice';
/** Has a seat called on for something else than so far. */
export const withDoes = (board: Board, id: string, text: string): Board => {
  const does = boardWords(text, DOES_MOST);
  return changed(board, id, (seat) => (!canBeTold(seat) || does === null ? {} : { does }));
};

/** Takes one of the person's own off the board, with the helpers of its own; or the block for discussions, with all who are in it. Nothing else can be taken off. */
export function helperRemoved(board: Board, id: string): Board {
  const seat = seatOf(board, id);
  if (seat === undefined || !(isOwn(seat) || seat.kind === 'talk')) return board;
  const branch = branchOf(board, id);
  return grouped(board, board.seats.filter((one) => !branch.has(one.id)));
}

// ---- Those who talk a question over ----

/** Whether the block for discussions can be put on the board: it is not there, and there is room for it with its first two voices. */
export const canTalk = (board: Board): boolean => !board.seats.some((seat) => seat.kind === 'talk') && board.seats.length + TALK_SEATS.length <= SEATS_MOST;

/** The board with the block for discussions over all others, as the first board has it. The seats it had stay as they are; where the person has moved some, the block goes where there is room. */
export function talkAdded(board: Board): Board {
  if (!canTalk(board)) return board;
  const { seats } = board;
  const taken = new Set(seats.map((seat) => seat.id));
  const freeId = (id: string): string => {
    let free = id;
    for (let number = 2; taken.has(free); number++) free = `${id}-${number}`;
    return free;
  };
  const talk = freeId('talk');
  const lead = seats.findIndex((seat) => seat.kind === 'controller');
  const added = TALK_SEATS.map((seat) => (seat.kind === 'talk' ? { ...seat, id: talk, under: seats[lead]!.id } : { ...seat, id: freeId(seat.id), under: talk }));
  const next = seats.toSpliced(lead + 1, 0, ...added);
  const at = roomOver({ ...board, seats: next }, talk);
  return settled(board, next.map((seat) => (seat.id === talk ? { ...seat, at } : seat)));
}

/** What each who joins a discussion is there for, the first two as the first board has them: as many as can speak in one, so that a new one always finds words that nobody there has. */
const VOICE_WORDS: readonly { readonly name: string; readonly does: string }[] = [...TALK_SEATS.filter((seat) => seat.kind === 'voice'), { name: tr`替人著想`, does: tr`站在要用的人那邊，看哪一種最好用` }, { name: tr`算算代價`, does: tr`看每一種要花多少時間和力氣，哪一種划算` }];

export const voicesUnder = (board: Board, block: string): readonly Seat[] => board.seats.filter((seat) => seat.kind === 'voice' && seat.under === block);
/** Whether one more can join. */
export const canJoin = (board: Board, block: string): boolean => seatOf(board, block)?.kind === 'talk' && voicesUnder(board, block).length < VOICES_MOST && !isFull(board);

/**
 * One more who joins the discussions, the last of those there: one of the four that has no voice yet and can be used,
 * whoever leads after the others, since that one puts together what is said; else any that can be used, else any.
 */
export function voiceAdded(board: Board, block: string, vendors: readonly VendorState[]): Board {
  if (!canJoin(board, block)) return board;
  const there = voicesUnder(board, block);
  const words = VOICE_WORDS.find(({ name }) => !there.some((seat) => seat.name === name))!;
  const blank: Seat = { id: newId('voice'), kind: 'voice', name: words.name, does: words.does, under: block, picks: [], at: null, on: true };
  const lead = leadOf(board).picks[0]!.vendor;
  const all = [...VENDORS.filter((vendor) => vendor !== lead), lead];
  const able = all.filter((vendor) => usable(vendors.find((one) => one.vendor === vendor)));
  const vendor = able.find((one) => !there.some((seat) => seat.picks[0]!.vendor === one)) ?? able[0] ?? all[0]!;
  return grouped(board, [...board.seats, { ...blank, picks: [pickOfVendor(board, blank, 0, vendor, vendors)!] }]);
}

// ---- One more like one that is there ----

/** Whether there can be one more like it: there is one who leads, and a block is nothing without those in it. */
export const canCopy = (seat: Seat): boolean => seat.kind !== 'controller' && !isBlock(seat);

/** Whether a seat for this can hang under that one. */
const canHold = (above: Seat, kind: SeatKind): boolean => (kind === 'voice' ? above.kind === 'talk' : kind === 'helper' ? canSend(above) : above.kind === 'group' || above.kind === 'controller');
/** What one more like `seat` hangs under: what the `picked` one does, or that one itself where only it can have it there; a block takes it in. Else what `seat` hung under, or the first that can have it. */
function placeBy(board: Board, seat: Seat, picked: Seat | null): Seat | undefined {
  const above = (one: Seat | null): Seat | undefined => (one === null || one.under === null ? undefined : seatOf(board, one.under));
  const near = picked === null ? [] : isBlock(picked) ? [picked, above(picked)] : [above(picked), picked];
  return [...near, above(seat), ...board.seats].find((one) => one !== undefined && canHold(one, seat.kind));
}

/** Why there cannot be one more: the board is full, as many speak in a discussion as can, or there is none to speak in. */
export type NoMore = 'full' | 'voices' | 'no-talk';
/**
 * One more like `seat`, which may have been changed or taken off since: for the same, filled by the same, with its name
 * or that and a number, beside the `picked` one or else beside where `seat` is. It is the person's own.
 */
export function copyAdded(board: Board, seat: Seat, picked: string | null): { readonly board: Board; readonly id: string } | { readonly no: NoMore } {
  if (isFull(board)) return { no: 'full' };
  const by = picked === null ? null : (seatOf(board, picked) ?? null);
  const under = placeBy(board, seat, by);
  if (under === undefined) return { no: 'no-talk' };
  if (seat.kind === 'voice' && !canJoin(board, under.id)) return { no: 'voices' };
  const brothers = childrenOf(board, under.id);
  // With nobody there yet it comes first of what hangs there.
  const beside = brothers.find((one) => one.id === by?.id) ?? brothers.find((one) => one.id === seat.id) ?? brothers.at(-1) ?? under;
  const taken = new Set(board.seats.map(({ name }) => name));
  // One more like 「審查 2」 is 「審查 3」, and not 「審查 2 2」.
  const first = seat.name.replace(/ \d+$/, '');
  const id = newId(seat.kind);
  const one: Seat = { ...seat, id, name: freeAmong(taken.has(first) ? first : seat.name, taken), under: under.id, at: null };
  const next = grouped(board, board.seats.toSpliced(board.seats.indexOf(beside) + 1, 0, one));
  return { board: changed(next, id, () => ({ at: roomBeside(next, id, beside === under ? '' : beside.id) })), id };
}

/** When the leading one has questions talked over, or what happens when they do not agree. */
export const talkedBy = (board: Board, block: string, ways: Partial<TalkWays>): Board => changed(board, block, ({ talk }) => (talk === undefined ? {} : { talk: { ...talk, ...ways } }));

// ---- Where the blocks are ----

export const GRID = 12;
/** As far as a block can be put, to each side: on the grid, and inside what a board may say. */
const FARTHEST = 19_992;

/**
 * Moves a block by hand, and everything under it with it: what has a place of its own there by the same distance.
 * The block comes to rest on a grid of `grid` points.
 */
export function moved(board: Board, id: string, by: Point, grid: number): Board {
  const box = placed(board).find((block) => block.seat.id === id)?.box;
  if (box === undefined || (by.x === 0 && by.y === 0)) return board;
  const branch = branchOf(board, id);
  const own = board.seats.filter((seat) => seat.id !== id && seat.at !== null && branch.has(seat.id)).map((seat) => seat.at!);
  const along = (axis: 'x' | 'y'): number => {
    const within = (place: number) => Math.min(FARTHEST, Math.max(-FARTHEST, place));
    const way = within(Math.round((box[axis] + by[axis]) / grid) * grid) - box[axis];
    // As far as the one under it that is nearest to the edge can go, in whole steps of the grid.
    const over = Math.max(0, ...own.map((at) => Math.abs(at[axis] + way) - Math.max(FARTHEST, Math.abs(at[axis]))));
    return way - Math.sign(way) * Math.ceil(over / GRID) * GRID;
  };
  const way = { x: along('x'), y: along('y') };
  return settled(
    board,
    board.seats.map((seat) => {
      if (seat.id === id) return { ...seat, at: { x: Math.round(box.x + way.x), y: Math.round(box.y + way.y) } };
      return seat.at !== null && branch.has(seat.id) ? { ...seat, at: { x: Math.round(seat.at.x + way.x), y: Math.round(seat.at.y + way.y) } } : seat;
    }),
  );
}

export const isMoved = (board: Board): boolean => board.seats.some((seat) => seat.at !== null);
/** Every block back where the tree puts it. */
export const tidied = (board: Board): Board => settled(board, board.seats.map((seat) => ({ ...seat, at: null })));

// ---- Whole boards ----

/**
 * What was changed from `was` to `mine`, made to `now`, which `was` has become in the meantime by another way: seat by
 * seat, and of a seat each thing it says by itself. What both changed is as in `mine`. Where the two together would be
 * no proper board it is `mine`, whole.
 */
export function carriedOver(mine: Board, was: Board, now: Board): Board {
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  const seats = mine.seats.flatMap((seat): Seat[] => {
    const [before, after] = [seatOf(was, seat.id), seatOf(now, seat.id)];
    if (before === undefined) return [seat];
    // Taken off there: it stays only where something was changed of it here.
    if (after === undefined) return same(seat, before) ? [] : [seat];
    const { asks, talk, ...rest } = seat;
    const of = <K extends keyof Seat>(part: K): Seat[K] => (same(seat[part], before[part]) ? after[part] : seat[part]);
    const both = { ...rest, name: of('name'), does: of('does'), under: of('under'), picks: of('picks'), at: of('at'), on: of('on') };
    return [{ ...both, ...(of('asks') === true && { asks: true as const }), ...(of('talk') !== undefined && { talk: of('talk') }) }];
  });
  const added = now.seats.filter((seat) => seatOf(was, seat.id) === undefined && seatOf(mine, seat.id) === undefined);
  return grouped(mine, [...seats, ...added]);
}

/** Everything as it was at the very first. */
export const startedOver = (board: Board, of: Purpose = 'code'): Board => settled(board, readyBoard(of).seats);
