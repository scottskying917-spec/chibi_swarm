import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Board, Effort, Pick, Seat, SeatKind, TalkWays } from '../contracts/board.ts';
import type { Allowance, VendorState } from '../contracts/vendor-state.ts';
import { ours, tr } from '../words/tr.ts';

/**
 * The board as it is before the person has touched it, and what is to be known of any board: which vendors can be
 * used, and whether the chat may begin.
 */

const pick = (vendor: Vendor, model: string | null, effort: Effort | null): Pick => ({ vendor, model, effort });
export const NEON = pick('gemini', 'gemini-4-neon', 'high');
export const ASTRA = pick('gpt', 'gpt-6.3-astra', 'high');
export const OPUS = pick('claude', 'claude-opus-5-6', 'high');
export const SONNET = pick('claude', 'claude-sonnet-5-6', 'high');
export const GROK = pick('grok', null, null);

/**
 * How hard one is asked to think on the app's own boards, by the work: what is written to stay, what looks for mistakes
 * and what plans something large is thought over well. All else, and the talk with the person before all, is had sooner
 * and costs less that way, and is as good (the person's word, 2026-12-27).
 */
const HARD: ReadonlySet<SeatKind> = new Set<SeatKind>(['design', 'build', 'helper', 'review', 'review-high', 'second-review', 'debug']);
export const usualEffort = (kind: SeatKind): Effort => (HARD.has(kind) ? 'high' : 'medium');
const eased = (one: Pick): Pick => (one.effort === 'high' ? { ...one, effort: 'medium' } : one);

const FIRST_TALK: TalkWays = { when: 'choices', differ: 'choose' };
export const seat = (id: string, kind: SeatKind, under: string | null, name: string, does: string, picks: readonly Pick[] = []): Seat => ({ id, kind, name, does, under, picks: [...picks], at: null, on: true });
/** A seat of the app's own boards: whoever fills it thinks as hard as the work wants. */
export const usualSeat = (id: string, kind: SeatKind, under: string | null, name: string, does: string, picks: readonly Pick[] = []): Seat => seat(id, kind, under, name, does, usualEffort(kind) === 'high' ? picks : picks.map(eased));

/** A board with the app's own names in the language of now, whichever it was kept in: what the person called something stays as it is. */
export const inOurs = <T extends { readonly seats: readonly Seat[] }>(board: T): T => ({ ...board, seats: board.seats.map((one) => ({ ...one, name: ours(one.name), does: ours(one.does) })) });

/** The block for discussions, with the first two who speak in it (2026-12-23): one thinks of ways, the other looks for what is wrong with them. */
export const TALK_SEATS: readonly Seat[] = [
  { ...seat('talk', 'talk', 'lead', tr`一起討論`, tr`各說各的，主控整理`), talk: FIRST_TALK },
  usualSeat('idea', 'voice', 'talk', tr`出主意`, tr`想出可以怎麼做，說好處和代價`, [NEON, SONNET]),
  usualSeat('doubt', 'voice', 'talk', tr`挑毛病`, tr`專門找哪裡會出錯、漏了什麼`, [ASTRA, GROK]),
];

/** The one who leads, as every ready board has it. */
export const FIRST_LEAD: Seat = usualSeat('lead', 'controller', null, tr`主控`, tr`和你對話、安排工作、做最後決定`, [OPUS, NEON, ASTRA]);

/** The person's own division of the work (2026-12-23), as a tree: the one who leads, three parts of the work, who does each, and the helpers they send for. */
export const FIRST_BOARD: Board = {
  v: 1,
  confirmed: false,
  seats: [
    FIRST_LEAD,
    ...TALK_SEATS,
    usualSeat('study', 'group', 'lead', tr`分析研究`, tr`動手之前先弄清楚`),
    usualSeat('analysis', 'analysis', 'study', tr`分析規劃`, tr`讀懂專案，想好要怎麼做`, [NEON, SONNET, ASTRA]),
    usualSeat('design', 'design', 'study', tr`架構設計`, tr`大改動時先畫好藍圖`, [NEON, OPUS, ASTRA]),
    usualSeat('google', 'google', 'study', tr`Google 研究`, tr`上網查資料`, [NEON]),
    usualSeat('x', 'x', 'study', tr`X 研究`, tr`看看大家在 X 上怎麼說`, [GROK, NEON]),
    usualSeat('read', 'read', 'study', tr`大量讀檔`, tr`一次看完很多檔案和紀錄`, [NEON]),
    usualSeat('make', 'group', 'lead', tr`實作測試`, tr`真的動手做，再確認做對了`),
    usualSeat('build', 'build', 'make', tr`實作`, tr`寫程式、改檔案`),
    usualSeat('coder', 'helper', 'build', tr`寫程式的子代理`, tr`分頭寫不同的部分`, [OPUS]),
    usualSeat('test', 'test', 'make', tr`測試`, tr`跑測試、看結果`),
    usualSeat('tester', 'helper', 'test', tr`跑測試的子代理`, tr`分頭跑測試、找原因`, [pick('claude', 'claude-sonnet-5-6', 'medium')]),
    usualSeat('check', 'group', 'lead', tr`審查把關`, tr`換一雙眼睛再看一次`),
    usualSeat('review', 'review', 'check', tr`一般審查`, tr`檢查改過的地方有沒有錯`, [ASTRA, NEON, SONNET]),
    usualSeat('review-high', 'review-high', 'check', tr`高風險審查`, tr`重要的改動再仔細檢查一次`, [ASTRA, NEON, SONNET]),
    usualSeat('second', 'second-review', 'check', tr`第二審查`, tr`第一位看完，再換人看一次`, [SONNET, ASTRA]),
    usualSeat('debug', 'debug', 'check', tr`疑難除錯`, tr`找出查不到原因的問題`, [NEON, SONNET, ASTRA]),
  ],
};

/**
 * Who has a tool of its own for what a seat makes; all four can do any other work. Tried with the person's accounts on
 * 2026-12-24: Gemini and Grok each made a picture. GPT has the tool and was not tried here yet. Claude has none. Only
 * Grok has one for films, and it does not work while its privacy mode is on.
 */
const MAKERS: Readonly<Partial<Record<SeatKind, readonly Vendor[]>>> = { picture: ['gemini', 'gpt', 'grok'], video: ['grok'] };
export const canFill = (kind: SeatKind, vendor: Vendor): boolean => MAKERS[kind]?.includes(vendor) ?? true;

/** Whether this seat tests, or helps the one that does: several of those can be at work in a project at once. */
export const isTesting = ({ seats }: { readonly seats: readonly Seat[] }, { kind, under }: { readonly kind: SeatKind; readonly under: string | null }): boolean => kind === 'test' || (kind === 'helper' && seats.some((one) => one.id === under && one.kind === 'test'));

/** How hard one in a seat of this board is asked to think, if nobody says: a helper as hard as the work it is sent for wants, through however many helpers; what the one who leads sends for may be to write code. */
export function effortIn(board: { readonly seats: readonly Seat[] }, { kind, under }: { readonly kind: SeatKind; readonly under: string | null }): Effort {
  const above = kind === 'helper' ? board.seats.find((one) => one.id === under) : undefined;
  return above === undefined || above.kind === 'controller' ? usualEffort(kind) : effortIn(board, above);
}

/** The seat of the one who leads: every board has it. */
export const leadOf = (board: Board): Seat => board.seats.find((one) => one.kind === 'controller')!;

/** Whether a vendor's models can be used just now: its program is there and nobody said it is signed out. One not looked at yet cannot be. */
export const usable = (state: VendorState | undefined): boolean => state !== undefined && state.installed && state.signedIn !== 'no' && state.checkedAt !== null;

/** Whether a model that is named is not in its vendor's list, or not any more: not every account has all of them. A list that is empty says nothing. */
export function isGone({ vendor, model }: Pick, vendors: readonly VendorState[]): boolean {
  const models = vendors.find((one) => one.vendor === vendor)?.models ?? [];
  return model !== null && models.length > 0 && !models.some((one) => one.id === model);
}
/** Who does it, with a model that can be had: where the account has none of that name, the one its program takes by itself. */
export const offeredPick = (one: Pick, vendors: readonly VendorState[]): Pick => (isGone(one, vendors) ? pick(one.vendor, null, null) : one);

/** Each model once, where it was named first. */
export const each = (picks: readonly Pick[]): Pick[] => picks.filter((one, at) => picks.findIndex((other) => other.vendor === one.vendor && other.model === one.model) === at);

/** Whether an allowance is known to be used up. An old figure says nothing of now: it keeps nobody from being asked. */
export const usedUp = (allowance: Allowance | undefined): boolean => allowance !== undefined && allowance.state === 'known' && allowance.left !== null && allowance.left <= 0;

/** The vendors named on the board, each once, in their own order: seats switched off do not count. */
export function vendorsOn(board: Board): Vendor[] {
  const named = new Set(board.seats.filter((one) => one.on).flatMap((one) => one.picks.map((each) => each.vendor)));
  return VENDORS.filter((vendor) => named.has(vendor));
}

/** The model one of the four comes to a meeting with: the one it speaks with first in a discussion on this board, else the one it leads with, which sums up as well; else the one it would step in with there, or that of any seat that is on; the one its vendor uses where the board names none. */
export function atMeeting(board: Board, vendor: Vendor): Pick {
  const seats = board.seats.filter((one) => one.on);
  const voices = seats.filter((one) => one.kind === 'voice');
  const named = [...voices.flatMap((one) => one.picks.slice(0, 1)), ...[leadOf(board), ...voices, ...seats].flatMap((one) => one.picks)].find((each) => each.vendor === vendor);
  return named ?? pick(vendor, null, null);
}

/** How many vendors have to be there for the chat to begin (the person's word, 2026-12-28; it was two before). */
export const BEGIN_LEAST = 1;

/** The one vendor whose models can be used, where every one was looked at and there is no other; null while there are more, or none, or one is still being looked at. */
export function aloneOf(vendors: readonly VendorState[]): Vendor | null {
  const can = vendors.filter(usable);
  return can.length === 1 && VENDORS.every((vendor) => vendors.some((one) => one.vendor === vendor && one.checkedAt !== null)) ? can[0]!.vendor : null;
}
/** Those that may lead, the first who can before the others: the board's own, or the only one there is, also where the board has it lead nowhere. */
export function leadersOf(board: Board, vendors: readonly VendorState[]): readonly Pick[] {
  const { picks } = leadOf(board);
  const alone = aloneOf(vendors);
  return alone === null ? picks : [picks.find(({ vendor }) => vendor === alone) ?? atMeeting(board, alone)];
}
/**
 * The board as the one who leads is told of it. With one vendor alone there is nobody of the others to call on: its own
 * models keep their seats, a seat that names none of them is work the leading one does itself, and what it has no tool
 * for, or needs others for, is left out. A model the account does not have makes way for one it has. What the person has
 * set up stays as it is.
 */
export function teamOf(whole: Board, vendors: readonly VendorState[]): Board {
  const alone = aloneOf(vendors);
  const board = whole.seats.some((one) => one.picks.some((named) => isGone(named, vendors))) ? { ...whole, seats: whole.seats.map((one) => ({ ...one, picks: each(one.picks.map((named) => offeredPick(named, vendors))) })) } : whole;
  if (alone === null) return board;
  const seats = board.seats.map((one): Seat => (one.kind === 'controller' || isBlock(one) ? one : one.kind === 'voice' || !canFill(one.kind, alone) ? { ...one, on: false } : { ...one, picks: one.picks.filter(({ vendor }) => vendor === alone) }));
  return { ...board, seats };
}

/** Whether it only holds the seats under it together. */
export const isBlock = ({ kind }: { readonly kind: SeatKind }): boolean => kind === 'group' || kind === 'talk';
/** Whether a model beside the one who leads has something to do here: the seat is switched on and names one. */
const isManned = (one: Seat): boolean => one.on && one.kind !== 'controller' && !isBlock(one) && one.picks.length > 0;
/** Whether a seat is there for the one who leads to call on. Those who talk a question over are none: they are asked all at once. */
export const canBeCalled = (one: Seat): boolean => isManned(one) && one.kind !== 'voice';
/** Whether the board has a part of the work for one of this vendor's models, who leads or not. */
const hasPart = (board: Board, vendor: Vendor): boolean => board.seats.some((one) => isManned(one) && one.picks.some((each) => each.vendor === vendor));
/** The block for discussions, where the board has one that is on. */
export const talkOf = (board: Board): Seat | undefined => board.seats.find((one) => one.kind === 'talk' && one.on);
/** Those who speak in a discussion the leading model calls for. */
export const voicesOf = (board: Board): readonly Seat[] => (talkOf(board) === undefined ? [] : board.seats.filter((one) => one.kind === 'voice' && isManned(one)));

/**
 * Whether the chat may begin: the person has saved the board once, and one that may lead can be used and has something
 * left of its allowance. It needs nobody beside it: it does the work by itself then. `why`: what is still missing, the
 * first of it that the person can do something about; `checking` while who leads is not known yet.
 */
export function readiness(board: Board, vendors: readonly VendorState[], allowances: readonly Allowance[]): { ready: boolean; usable: Vendor[]; why: 'not-saved' | 'nobody' | 'no-lead' | 'used-up' | 'checking' | null } {
  const alone = aloneOf(vendors);
  const named = vendorsOn(board);
  const can = VENDORS.filter((vendor) => (named.includes(vendor) || vendor === alone) && usable(vendors.find((one) => one.vendor === vendor)));
  const checking = vendors.length === 0 || vendors.some((one) => one.checkedAt === null);
  const why = (): ReturnType<typeof readiness>['why'] => {
    if (!board.confirmed) return 'not-saved';
    const there = vendors.filter(usable).length;
    if (there < BEGIN_LEAST) return checking ? 'checking' : 'nobody';
    // Whether the first one there is alone, and so whom it can call on, is known once the others were looked at.
    if (there === 1 && checking) return 'checking';
    if (!leadersOf(board, vendors).some((each) => can.includes(each.vendor))) return checking ? 'checking' : 'no-lead';
    const lead = leadPick(board, vendors, allowances);
    if (lead === null) return leadersOf(board, vendors).some(({ vendor }) => vendors.some((one) => one.vendor === vendor && one.checkedAt === null)) ? 'checking' : 'used-up';
    // In the first moments of the app one that is quicker to answer does not take what is another's to lead.
    return isTheirs(board, vendors, lead) ? null : 'checking';
  };
  const missing = why();
  return { ready: missing === null, usable: can, why: missing };
}

/** Those on the board, with a part of the work or before `lead` among those who may lead, who would be there but for their allowance, while nobody else has anything left to help `lead` with: it does all of the work by itself until then. None when there is somebody to call on, or may be: one that was not looked at yet. */
export function missed(board: Board, vendors: readonly VendorState[], allowances: readonly Allowance[], lead: Vendor): Vendor[] {
  const isOut = (vendor: Vendor): boolean => usedUp(allowances.find((one) => one.vendor === vendor));
  const named = vendorsOn(board).filter((vendor) => vendor !== lead);
  const others = named.filter((vendor) => usable(vendors.find((one) => one.vendor === vendor)));
  const checking = named.some((vendor) => vendors.some((one) => one.vendor === vendor && one.checkedAt === null));
  const may = leadOf(board).picks.map(({ vendor }) => vendor);
  const before = may.slice(0, Math.max(0, may.indexOf(lead)));
  return checking || isOut(lead) || others.some((vendor) => !isOut(vendor) && hasPart(board, vendor)) ? [] : others.filter((vendor) => isOut(vendor) && (hasPart(board, vendor) || before.includes(vendor)));
}

/**
 * The first of those that may lead who can: its program is there, it is signed in, and its allowance is not used up. Null
 * when none can. One whose program is just making way for a newer one leaves it to the next, and has it where there is none.
 */
export function leadPick(board: Board, vendors: readonly VendorState[], allowances: readonly Allowance[]): Pick | null {
  const stateOf = (vendor: Vendor): VendorState | undefined => vendors.find((one) => one.vendor === vendor);
  const able = leadersOf(board, vendors).filter(({ vendor }) => usable(stateOf(vendor)) && !usedUp(allowances.find((one) => one.vendor === vendor)));
  return able.find(({ vendor }) => stateOf(vendor)!.updating !== true) ?? able[0] ?? null;
}

/** Whether it is this one that leads: each that comes before it on the board was looked at, and cannot. */
function isTheirs(board: Board, vendors: readonly VendorState[], lead: Pick): boolean {
  const { picks } = leadOf(board);
  return picks.slice(0, picks.indexOf(lead)).every((one) => vendors.some((state) => state.vendor === one.vendor && state.checkedAt !== null));
}

/**
 * Who leads a conversation from its next message on, which `soFar` has led: the first who can. While one before that
 * one has not been looked at yet, as in the first moments of the app, nobody new takes it: null, as when none can.
 */
export function nextLead(board: Board, vendors: readonly VendorState[], allowances: readonly Allowance[], soFar: Vendor): Pick | null {
  const lead = leadPick(board, vendors, allowances);
  return lead === null || lead.vendor === soFar || isTheirs(board, vendors, lead) ? lead : null;
}
