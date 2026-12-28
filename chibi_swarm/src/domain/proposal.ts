import { VENDORS } from '../contracts/activity.ts';
import { Proposal, PURPOSES, SEATS_MOST, type Board, type Effort, type Pick as Filler, type Seat, type SeatKind } from '../contracts/board.ts';
import type { VendorState } from '../contracts/vendor-state.ts';
import { canFill, isBlock, leadOf, seat as seatWith, usable, usualEffort } from './board.ts';
import { canAskFirst, DOES_MOST, fitEffort, NAME_MOST, PICKS_MOST } from './board-edit.ts';
import { fieldsOf, isFields, line, listOf, namedBy, type Fields } from './model-form.ts';
import { effortWords, modelWords } from './model-words.ts';
import { PURPOSE_NAMES } from './ready-boards.ts';
import { ours, quotedNames, tr } from '../words/tr.ts';

/**
 * A division of the work that nobody has taken yet (「提議」): read from what the leading model wrote, so that only a
 * proper board comes out of it, and laid beside the board the person has, to say what is different.
 */

/** What a seat of a proposed board can be for. Who leads, who talks a question over and the helpers are not the model's to say. */
export const PROPOSED_KINDS = ['analysis', 'design', 'build', 'test', 'review', 'review-high', 'second-review', 'debug', 'google', 'x', 'read', 'picture', 'video'] as const satisfies readonly SeatKind[];
export type ProposedKind = (typeof PROPOSED_KINDS)[number];
/** What the leading one can do itself: a seat of it needs nobody named. */
const OWN: ReadonlySet<SeatKind> = new Set<SeatKind>(['build', 'test']);

/** So many parts, and seats in each: more is no help to anybody, and does not fit on the page. */
export const PARTS_MOST = 6;
export const IN_PART_MOST = 8;
const FAULTS_MOST = 8;

export type ReadProposal = { readonly ok: true; readonly proposal: Proposal } | { readonly ok: false; readonly faults: readonly string[] };
/** The board the person has now, and what is known of the four. */
export type Around = { readonly board: Board; readonly vendors: readonly VendorState[] };

const isKind = (value: unknown): value is ProposedKind => PROPOSED_KINDS.some((kind) => kind === value);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Who a model named for a seat: by the vendor and the model, or in one word. `usual`: how hard one thinks there where that was not said. A string says what is wrong with it. */
export function pickFrom(one: unknown, kind: SeatKind, vendors: readonly VendorState[], usual: Effort): Filler | string {
  const fields: Fields = isFields(one) ? one : { vendor: text(one), model: text(one) };
  const said = line(fields['vendor'], 80) || line(fields['model'], 80);
  const vendor = namedBy(said);
  if (vendor === null) return `"${said}" is none of claude, gpt, gemini, grok`;
  if (!canFill(kind, vendor)) return `${vendor} has no tool for "${kind}": ${VENDORS.filter((other) => canFill(kind, other)).join(', ')} can`;
  const state = vendors.find((other) => other.vendor === vendor);
  if (!usable(state)) return `${vendor} cannot be used on this computer now`;
  const models = state!.models;
  const wanted = line(fields['model'], 80);
  const effort = line(fields['effort'], 10).toLowerCase();
  // Its vendor's own name, or a word for "whichever it is", is no model.
  const model = models.find((other) => other.id === wanted || other.label.toLowerCase() === wanted.toLowerCase());
  if (model !== undefined) return { vendor, model: model.id, effort: fitEffort(model.efforts.find((other) => other === effort) ?? usual, model.efforts) };
  if (wanted === '' || wanted.toLowerCase() === 'null' || wanted.toLowerCase() === vendor || !/\d/.test(wanted)) return { vendor, model: null, effort: null };
  return `${vendor} has no model "${wanted}" here: ${models.map((other) => other.id).join(', ') || 'name none, and it takes its usual one'}`;
}

/** Who leads and how questions are talked over: the person's, on whatever board. */
const isTheirs = (one: Seat): boolean => one.kind === 'controller' || one.kind === 'talk' || one.kind === 'voice';
/** The kinds of work that make something in the project's folder: whoever wants to be asked before one of them is asked before each. */
const MAKING: ReadonlySet<SeatKind> = new Set<SeatKind>(['build', 'picture', 'video']);
/** Whether the person is asked first, on their own board, before work of this kind begins. */
export function asksFirst(board: Board, kind: SeatKind): boolean {
  const alike = (other: SeatKind): boolean => other === kind || (MAKING.has(other) && MAKING.has(kind));
  return board.seats.some((one) => one.asks === true && alike(one.kind));
}

/**
 * A proposed board with what is the person's own as it is on the board they have now: who leads, how questions are
 * talked over, and what they are asked about first. A ready one knows nothing of that, and one that stands in an
 * older conversation only how it was then.
 */
export function onBoard(proposal: Proposal, board: Board): Proposal {
  const lead = leadOf(board);
  const was = proposal.seats.find((one) => one.kind === 'controller')!.id;
  const own = board.seats.filter(isTheirs).map((one) => ({ ...one, at: null }));
  const rest = proposal.seats
    .filter((one) => !isTheirs(one))
    .map((one) => ({ ...one, under: one.under === was ? lead.id : one.under, ...(canAskFirst(one) && asksFirst(board, one.kind) && { asks: true as const }) }));
  return { ...proposal, seats: [...own, ...rest] };
}

/** What the leading model wrote, as a proposal: or all that is wrong with it, so that it can put it right in one go. */
export function proposalFrom(args: unknown, { board, vendors }: Around): ReadProposal {
  const fields = fieldsOf(args);
  const faults: string[] = [];
  const nameIn = (value: unknown, where: string): string => {
    const name = line(value, 200);
    if (name === '') faults.push(`${where} needs a "name".`);
    else if (name.length > NAME_MOST) faults.push(`${where}: the name "${name}" is longer than ${NAME_MOST} characters.`);
    return name;
  };
  const name = nameIn(fields['name'], 'The board');
  const parts = listOf(fields['parts']).filter(isFields);
  if (parts.length === 0) faults.push('"parts" is empty: a board has at least one part with one seat.');
  if (parts.length > PARTS_MOST) faults.push(`At most ${PARTS_MOST} parts: put some together.`);

  const lead = leadOf(board);
  const seats: Seat[] = board.seats.filter(isTheirs);
  const taken = new Set(seats.map((one) => one.id));
  const freeId = (wanted: string): string => {
    let number = 1;
    while (taken.has(`${wanted}-${number}`)) number += 1;
    taken.add(`${wanted}-${number}`);
    return `${wanted}-${number}`;
  };
  const why: Proposal['why'] = [];
  for (const part of parts) {
    const called = nameIn(part['name'], 'Each part');
    const under = seatWith(freeId('part'), 'group', lead.id, called, line(part['does'], DOES_MOST) || called);
    seats.push(under);
    const inIt = listOf(part['seats']).filter(isFields);
    if (inIt.length === 0) faults.push(`The part "${called}" has no seats.`);
    if (inIt.length > IN_PART_MOST) faults.push(`The part "${called}" has more than ${IN_PART_MOST} seats.`);
    for (const one of inIt) {
      const own = nameIn(one['name'], `Each seat of "${called}"`);
      const { kind } = one;
      if (!isKind(kind)) {
        faults.push(`The seat "${own}" needs a "kind": one of ${PROPOSED_KINDS.join(', ')}.`);
        continue;
      }
      const does = line(one['does'], DOES_MOST);
      if (does === '') faults.push(`The seat "${own}" needs "does": what it is called on for.`);
      const read = listOf(one['who']).map((each) => pickFrom(each, kind, vendors, usualEffort(kind)));
      for (const wrong of read) if (typeof wrong === 'string') faults.push(`The seat "${own}": ${wrong}.`);
      const picks = read.filter((each): each is Filler => typeof each !== 'string').filter((each, at, all) => all.findIndex((other) => other.vendor === each.vendor && other.model === each.model) === at);
      if (read.length === 0 && !OWN.has(kind)) faults.push(`The seat "${own}" needs "who": the one that fills it, then those that take over.`);
      if (picks.length > PICKS_MOST) faults.push(`The seat "${own}" names more than ${PICKS_MOST} in "who".`);
      const id = freeId(kind);
      seats.push(seatWith(id, kind, under.id, own, does, picks));
      const reason = line(one['why'], 200);
      if (reason !== '') why.push({ seat: id, words: reason });
    }
  }
  if (seats.length > SEATS_MOST) faults.push(`At most ${SEATS_MOST} seats in all, the lead and the discussion among them.`);
  if (faults.length > 0) return { ok: false, faults: faults.slice(0, FAULTS_MOST) };
  const of = PURPOSES.find((purpose) => fields['for'] === purpose) ?? null;
  const whole = Proposal.safeParse({ name, of, seats, why });
  return whole.success ? { ok: true, proposal: onBoard(whole.data, board) } : { ok: false, faults: ['It does not have the form that the tool asks for.'] };
}

/** How a seat of a proposed board stands to the board the person has: there is none like it, one like it has another name, another one fills it, only who takes over or how hard they think is not the same, or only what it is told to do. */
export type Change = { readonly seat: Seat; readonly is: 'new' | 'renamed' | 'refilled' | 'tuned' | 'retold'; readonly was: Seat | null; readonly why: string | null };
export type Compared = {
  readonly changes: readonly Change[];
  /** Seats of the person's board with none like them on the other. */
  readonly gone: readonly Seat[];
  /** Seats the leading one fills itself, of a kind that the person is asked about first now: there is nobody to ask about any more. */
  readonly unasked: readonly Seat[];
};

const isWork = (one: Seat): boolean => one.on && one.kind !== 'controller' && one.kind !== 'voice' && !isBlock(one);
const samePick = (a: Filler | undefined, b: Filler | undefined): boolean => a?.vendor === b?.vendor && a?.model === b?.model;
const sameRow = (a: readonly Filler[], b: readonly Filler[]): boolean => a.length === b.length && a.every((one, i) => samePick(one, b[i]) && one.effort === b[i]!.effort);

/** What is different from `now` on the proposed one. Seats are laid beside each other by what they are for: first those with the same name too. */
export function compared(now: Board, { seats, why }: Pick<Proposal, 'seats' | 'why'>): Compared {
  const left = now.seats.filter(isWork);
  const like = new Map<string, Seat>();
  const works = seats.filter(isWork);
  for (const sameName of [true, false])
    for (const one of works) {
      if (like.has(one.id)) continue;
      const at = left.findIndex((other) => other.kind === one.kind && (!sameName || other.name === one.name));
      if (at >= 0) like.set(one.id, left.splice(at, 1)[0]!);
    }
  const changes = works.flatMap((one): Change[] => {
    const was = like.get(one.id) ?? null;
    const is = was === null ? 'new' : was.name !== one.name ? 'renamed' : !samePick(was.picks[0], one.picks[0]) ? 'refilled' : !sameRow(was.picks, one.picks) ? 'tuned' : ours(was.does) !== ours(one.does) ? 'retold' : null;
    return is === null ? [] : [{ seat: one, is, was, why: why.find((each) => each.seat === one.id)?.words ?? null }];
  });
  return { changes, gone: left, unasked: works.filter((one) => one.picks.length === 0 && asksFirst(now, one.kind)) };
}

/** The mark a seat bears while the proposed board is looked at. */
export const CHANGE_MARKS: Readonly<Record<Change['is'], string>> = { new: tr`新`, renamed: tr`改名‖標記`, refilled: tr`換人`, tuned: tr`微調`, retold: tr`微調` };
/** What a change is, as the head of its card. */
export function changeWords({ seat, is, was }: Change): string {
  if (is === 'new') return tr`多了「${seat.name}」`;
  if (is === 'renamed') return tr`「${was!.name}」換成「${seat.name}」`;
  if (is === 'retold') return tr`「${seat.name}」做的事不同`;
  return is === 'tuned' ? tr`「${seat.name}」的備用或強度不同` : tr`「${seat.name}」換人做`;
}
/** Who fills a seat and who takes over, in a line. */
export const rowWords = ({ picks }: { readonly picks: readonly Filler[] }): string => (picks.length === 0 ? tr`主控親自做` : picks.map((one) => `${modelWords(one, [])}${one.effort === null ? '' : tr`（${effortWords(one.effort)}）`}`).join(tr`，備用 `));
/** Why it is so on the proposed one; where nobody said it, what it was and what it is, or what the seat is for. Of what it is told to do always both: the person's own words may be gone with it. */
export const reasonWords = ({ seat, is, was, why }: Change): string => (is === 'retold' ? tr`現在：${was!.does}。這張：${seat.does}` : why) ?? (is === 'tuned' ? tr`現在：${rowWords(was!)}。這張：${rowWords(seat)}` : seat.does);
const namesOf = (seats: readonly Seat[]): string => quotedNames(seats.map(({ name }) => name));
export const goneWords = (gone: readonly Seat[]): string => tr`拿掉${namesOf(gone)}`;
export const unaskedWords = (unasked: readonly Seat[]): string => tr`${namesOf(unasked)}不會先問你`;

/** A proposed board as plain lines: for copying it, for looking for words in it, and for another one who leads. */
export function proposalWords({ name, seats }: Proposal): string {
  const who = ({ picks }: Seat): string => (picks.length === 0 ? tr`主控親自做` : picks.map((one) => modelWords(one, [])).join(tr`，備用 `));
  return [tr`提議的分工板「${name}」`, ...seats.filter((one) => one.kind === 'group').flatMap((part) => [part.name, ...seats.filter((one) => one.under === part.id).map((one) => tr`- ${one.name}（${one.does}）：${who(one)}`)])].join('\n');
}

// ---- What the person wishes for ----

export const MATTERS = ['good', 'fast', 'cheap'] as const;
export type Matter = (typeof MATTERS)[number];
export const MATTER_NAMES: Readonly<Record<Matter, string>> = { good: tr`做得好`, fast: tr`做得快`, cheap: tr`省額度` };
/** What a board is wanted for (「請大家幫我排」): one of the purposes, or `other` in the person's own words; what matters most to them; and what else they say. */
export type Wish = { readonly purpose: keyof typeof PURPOSE_NAMES | 'other'; readonly other: string; readonly matter: Matter; readonly more: string };
export const NO_WISH: Wish = { purpose: 'art', other: '', matter: 'good', more: '' };
export const OTHER_MOST = 24;
export const MORE_MOST = 1000;
/** What it is for, in words; empty where the person has not said it yet. */
export const wishedFor = ({ purpose, other }: Wish): string => (purpose === 'other' ? line(other, OTHER_MOST) : PURPOSE_NAMES[purpose]);
/** The wish as the person would say it: it is the question of the meeting, and stands in the conversation. */
export function wishWords(wish: Wish): string {
  const more = wish.more.trim();
  return [tr`幫我排一張「${wishedFor(wish)}」的分工板。`, tr`最在意的是${MATTER_NAMES[wish.matter]}。`, ...(more === '' ? [] : [tr`還有：${more}`])].join('\n');
}
