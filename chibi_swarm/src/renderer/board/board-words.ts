import type { Vendor } from '../../contracts/activity.ts';
import type { Board, Pick, Seat } from '../../contracts/board.ts';
import type { NewModel, RoomNews, SeatDoing, SeatsAtWork, SetupRow } from '../../contracts/app-api.ts';
import type { Allowance, VendorState } from '../../contracts/vendor-state.ts';
import { isGone } from '../../domain/board-edit.ts';
import { canFill, isBlock, leadOf, leadPick, missed, readiness, TOGETHER_LEAST } from '../../domain/board.ts';
import { troubleOf, type Standing } from '../../domain/meeting.ts';
import { effortWords, modelWords } from '../../domain/model-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { allowanceWords, shownOf } from '../../domain/quota-words.ts';
import { tr } from '../../words/tr.ts';

/** What the board says of its seats and of the four that fill them. */

/** What is known of the four just now: what each is, has left, is being set up for, and has that is new; `now` is the time it is told at. */
export type Known = { readonly vendors: readonly VendorState[]; readonly allowances: readonly Allowance[]; readonly setups: readonly SetupRow[]; readonly newModels: readonly NewModel[]; readonly now: number };

export const GONE_WORDS = tr`這個模型現在找不到`;
export const OWN_WORDS = tr`主控親自做`;
export const OFF_WORDS = tr`先不用`;
export const ASKS_WORDS = tr`開始前先問你`;

/** What a seat's block shows. `said`: all of it in one go, for its hint and for whoever hears it. */
export type SeatShown = {
  /** The person is asked each time before it begins. */
  readonly asks: boolean;
  /** Whose head it wears; null on a group. */
  readonly who: Vendor | null;
  readonly model: string;
  readonly effort: string | null;
  readonly backups: number;
  /** The one that fills it cannot do anything just now. */
  readonly out: boolean;
  /** Something about it is not right, or not known yet. */
  readonly star: boolean;
  /** The one thing about it the person should see at once. */
  readonly note: string | null;
  readonly said: string;
};

export function seatShown(board: Board, seat: Seat, known: Known): SeatShown {
  const pick = seat.picks[0];
  const plain = { model: '', effort: null, backups: 0, out: false, star: false, note: null, asks: false };
  if (isBlock(seat)) return { ...plain, who: null, model: seat.on ? seat.does : OFF_WORDS, said: [seat.name, seat.on ? seat.does : OFF_WORDS].join(tr`，`) };
  const asks = seat.on && seat.asks === true && pick !== undefined;
  if (pick === undefined) return { ...plain, who: leadOf(board).picks[0]!.vendor, model: OWN_WORDS, said: [seat.name, seat.on ? OWN_WORDS : OFF_WORDS].join(tr`，`) };
  const model = modelWords(pick, known.vendors);
  const effort = pick.effort === null ? null : effortWords(pick.effort);
  const backups = seat.picks.length - 1;
  const trouble = troubleOf(pick.vendor, known);
  const gone = isGone(pick, known.vendors);
  const stand = trouble?.out === true ? seat.picks.slice(1).find((one) => troubleOf(one.vendor, known) === null) : undefined;
  const instead = stand === undefined ? null : tr`現在由 ${NAMES[stand.vendor]} 代替`;
  const who = model.toLowerCase().includes(pick.vendor) ? model : `${NAMES[pick.vendor]} ${model}`;
  const fills = [effort === null ? who : tr`${who}，強度${effort}`, backups === 0 ? null : tr`備用 ${backups} 位`, trouble?.whole ?? null, gone ? GONE_WORDS : null, instead];
  return {
    who: pick.vendor,
    model,
    effort,
    backups,
    out: trouble?.out === true,
    star: seat.on && (trouble !== null || gone),
    note: seat.on ? (instead ?? (trouble?.out === true ? trouble.short : gone ? GONE_WORDS : null)) : null,
    asks,
    said: [seat.name, ...(seat.on ? [...fills, asks ? ASKS_WORDS : null] : [OFF_WORDS, who])].filter((part) => part !== null).join(tr`，`),
  };
}

const DOING_WORDS: Readonly<Record<SeatDoing, string>> = { asking: tr`等你決定`, working: tr`執行中`, leading: tr`指揮中`, waiting: tr`排隊中`, failed: tr`沒做完`, done: tr`✓ 完成` };
/** What a seat is at just now. `who`: the one its block shows; when another of the four is at it, that is said. */
export const doingWords = ({ doing, by }: SeatsAtWork[string], who: Vendor | null): string => (doing === 'working' && who !== null && by !== who ? tr`${NAMES[by]} 代做中` : DOING_WORDS[doing]);

/** Why the board stays as it is just now, and how it can be changed all the same: where the settings of a seat and the list of boards are looked at. */
export const LOCKED_WORDS = tr`有工作正在進行，做完才能在這裡改分工。急著改的話，到聊天室開一個新對話，跟主控說要怎麼改。`;
/** The work under way, for the board's head line. `asks`: something of it waits for the person. `elsewhere`: a project other than the one on show where someone is at work. Null: nothing is under way. */
export function workWords(board: Board, atWork: SeatsAtWork, elsewhere: string | null): { readonly asks: boolean; readonly words: string } | null {
  const names = (doing: SeatDoing) => board.seats.filter((seat) => atWork[seat.id]?.doing === doing).map((seat) => seat.name);
  const [asking, working] = [names('asking'), names('working')];
  if (asking.length > 0) return { asks: true, words: tr`${asking[0]}有事等你決定` };
  if (working.length > 0) return { asks: false, words: tr`正在做：${working.join(tr`、`)}。做完才能改分工` };
  if (Object.keys(atWork).length > 0) return { asks: false, words: tr`工作進行中，做完才能改分工` };
  return elsewhere === null ? null : { asks: false, words: tr`「${elsewhere}」還在工作，做完才能改分工` };
}

/** Who is at work on the project outside the app's own conversations, for the head line: this board does not reach there. `short`: only where, for beside something that comes first. `said`: with their names. Null: nobody. */
export function outsideWords(outside: RoomNews['outside']): { readonly words: string; readonly short: string; readonly said: string } | null {
  if (outside.length === 0) return null;
  const at = (where: RoomNews['outside'][number]['at']) => outside.every((one) => one.at === where);
  const words = at('window') ? tr`正在別的視窗做這個專案，那邊不照這張分工` : at('terminal') ? tr`正在終端機做這個專案，那邊不照這張分工` : tr`正在終端機或別的視窗做這個專案，那邊不照這張分工`;
  const short = at('window') ? tr`別的視窗` : at('terminal') ? tr`終端機` : tr`終端機、別的視窗`;
  return { words, short, said: [outside.map(({ vendor }) => NAMES[vendor]).join(tr`、`), words].join(tr`，`) };
}

/** What stands beside one of the four where it can be chosen: why it cannot be used, else what is left of its allowance. */
export function vendorAside(vendor: Vendor, known: Standing): { readonly short: string; readonly whole: string } {
  const trouble = troubleOf(vendor, known);
  if (trouble !== null) return trouble;
  const allowance = known.allowances.find((one) => one.vendor === vendor);
  if (allowance === undefined) return { short: tr`讀不到`, whole: tr`${NAMES[vendor]}，這次讀不到額度` };
  const { short, whole } = allowanceWords(allowance, known.now);
  const shown = shownOf(allowance, known.now);
  return { short: short ?? shown.short ?? tr`${shown.span}剩 ${Math.round(shown.left)}%`, whole };
}

/** Whether the four on the board can begin, said in the head line. Whether the board was ever saved is the button's to say. */
export function readyWords(board: Board, vendors: readonly VendorState[], allowances: readonly Allowance[]): { readonly ready: boolean; readonly words: string } {
  const { ready, usable, why } = readiness({ ...board, confirmed: true }, vendors, allowances);
  if (ready) {
    const lead = leadPick(board, vendors, allowances)!.vendor;
    return { ready, words: missed(board, vendors, allowances, lead).length > 0 ? tr`✓ 隊友沒額度，先由 ${NAMES[lead]} 自己做` : tr`✓ ${usable.length} 家可以用` };
  }
  if (why === 'checking') return { ready, words: tr`還在檢查` };
  if (why === 'too-few') return { ready, words: tr`還差 ${TOGETHER_LEAST - usable.length} 家可以用` };
  return { ready, words: why === 'used-up' ? tr`主控的額度都用完了` : why === 'no-team' ? tr`還沒有別家的隊友` : tr`主控現在不能用` };
}

/** What not all of the four can do alike, or at all, and who can: only for the seats that ask for it. */
export function searchWords(seat: Seat): string | null {
  if (seat.kind === 'picture') return tr`Claude 不會產圖。畫好的圖會放進專案的 pictures 資料夾`;
  if (seat.kind === 'video') return tr`只有 Grok 能把圖變成影片，做好會放進 films 資料夾。Grok 帳號開著「隱私模式」時做不了影片，要不要關由你決定，在哪裡關寫在「使用說明」`;
  if (seat.kind === 'x') return tr`只有 Grok 能直接看 X，其他家會用一般搜尋代替`;
  return seat.kind === 'google' ? tr`四家都可以上網查資料` : null;
}
/** Whether this one looks things up another way than the seat means. */
export const looksElsewhere = (seat: Seat, vendor: Vendor): boolean => seat.kind === 'x' && vendor !== 'grok';
export const ELSEWHERE_WORDS = tr`用一般搜尋代替`;
/** Why this one cannot be given the seat at all; null when it can. */
export const cannotWords = ({ kind }: Seat, vendor: Vendor): string | null => (canFill(kind, vendor) ? null : kind === 'video' ? tr`不會做影片` : tr`不會產圖`);

/** One that can fill a seat, in few words. */
export const pickWords = (pick: Pick, vendors: readonly VendorState[]): string => {
  const model = modelWords(pick, vendors);
  return pick.effort === null ? model : tr`${model}・${effortWords(pick.effort)}`;
};
