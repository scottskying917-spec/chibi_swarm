import { PURPOSES, type Board, type Proposal, type Purpose, type Seat } from '../contracts/board.ts';
import { ASTRA, FIRST_BOARD, FIRST_LEAD, GROK, NEON, OPUS, SONNET, TALK_SEATS, usualSeat as seat } from './board.ts';
import type { VendorState } from '../contracts/vendor-state.ts';
import { fitted } from './fit-board.ts';
import { tr } from '../words/tr.ts';

/**
 * A ready board for each thing people mostly do here, so that nobody has to work out a division of the work by
 * themselves (2026-12-24, after the table the person looked over on the 23rd). Every one has the same one to lead and
 * the same block for discussions; the rest is as few seats as the work needs, for each one costs an allowance.
 */

export const PURPOSE_NAMES: Readonly<Record<Purpose, string>> = { code: tr`寫程式`, art: tr`美術插圖`, motion: tr`動畫影片`, ui: tr`UI 設計`, writing: tr`文章企劃`, research: tr`查資料做報告` };

const group = (id: string, name: string, does: string): Seat => seat(id, 'group', 'lead', name, does);
const READY: Readonly<Record<Exclude<Purpose, 'code'>, readonly Seat[]>> = {
  art: [
    group('art-study', tr`準備`, tr`畫之前先想清楚`),
    seat('art-find', 'google', 'art-study', tr`找參考`, tr`找參考圖片和風格相近的作品`, [NEON, GROK]),
    seat('art-style', 'design', 'art-study', tr`畫風設定`, tr`定下線條、顏色和角色長相`, [OPUS, NEON, ASTRA]),
    group('art-make', tr`製作`, tr`真的把圖做出來`),
    seat('art-draw', 'picture', 'art-make', tr`產圖`, tr`照畫風設定把圖做出來`, [NEON, ASTRA, GROK]),
    seat('art-mend', 'picture', 'art-make', tr`修圖`, tr`只改被指出來的地方，其他不動`, [NEON, ASTRA, GROK]),
    group('art-check', tr`把關`, tr`換一雙眼睛挑毛病`),
    seat('art-choose', 'review', 'art-check', tr`挑圖`, tr`看手、臉、文字有沒有畫壞，選出最好的`, [OPUS, NEON, ASTRA]),
    seat('art-same', 'second-review', 'art-check', tr`一致檢查`, tr`和畫風設定比對，看像不像同一套`, [SONNET, ASTRA]),
  ],
  motion: [
    group('motion-study', tr`準備`, tr`先把故事講清楚`),
    seat('motion-script', 'analysis', 'motion-study', tr`腳本`, tr`寫出每一段在演什麼、說什麼`, [OPUS, NEON, ASTRA]),
    seat('motion-shots', 'design', 'motion-study', tr`分鏡`, tr`排好每個畫面怎麼拍、多長`, [NEON, OPUS, ASTRA]),
    group('motion-make', tr`製作`, tr`先有畫面，再讓它動`),
    seat('motion-key', 'picture', 'motion-make', tr`關鍵畫面`, tr`把每一段的第一張畫面做出來`, [NEON, ASTRA, GROK]),
    seat('motion-film', 'video', 'motion-make', tr`圖片變影片`, tr`讓關鍵畫面動起來，做成短片`, [GROK]),
    group('motion-check', tr`把關`, tr`換一雙眼睛從頭看一次`),
    seat('motion-flow', 'review', 'motion-check', tr`連貫檢查`, tr`看前後接不接得上、角色有沒有走樣`, [SONNET, NEON, ASTRA]),
  ],
  ui: [
    group('ui-study', tr`準備`, tr`先看別人怎麼做`),
    seat('ui-find', 'google', 'ui-study', tr`看同類產品`, tr`找類似的畫面，說它們好在哪裡`, [NEON, GROK]),
    seat('ui-steps', 'design', 'ui-study', tr`排流程`, tr`想好使用的人從哪開始、下一步按哪裡`, [NEON, OPUS, ASTRA]),
    group('ui-make', tr`製作`, tr`真的把畫面做出來`),
    seat('ui-build', 'build', 'ui-make', tr`畫面`, tr`把畫面做成看得到、按得動的樣子`),
    seat('ui-words', 'analysis', 'ui-make', tr`介面文字`, tr`按鈕和說明怎麼寫，一看就懂`, [SONNET, ASTRA]),
    group('ui-check', tr`把關`, tr`換一雙眼睛試用一次`),
    seat('ui-new', 'review', 'ui-check', tr`新手試用`, tr`假裝第一次用，找出看不懂的地方`, [NEON, ASTRA, SONNET]),
  ],
  writing: [
    group('writing-study', tr`準備`, tr`先想好要寫什麼`),
    seat('writing-find', 'google', 'writing-study', tr`找題材`, tr`找資料、例子和大家關心的事`, [NEON, GROK]),
    seat('writing-plan', 'analysis', 'writing-study', tr`大綱`, tr`排出段落的順序和每段的重點`, [NEON, OPUS, ASTRA]),
    group('writing-make', tr`製作`, tr`真的寫出來`),
    seat('writing-draft', 'build', 'writing-make', tr`初稿`, tr`照大綱把整篇寫完`),
    seat('writing-art', 'picture', 'writing-make', tr`配圖`, tr`替文章做需要的圖片`, [NEON, ASTRA, GROK]),
    group('writing-check', tr`把關`, tr`換一雙眼睛再讀一次`),
    seat('writing-facts', 'review', 'writing-check', tr`查證`, tr`一件一件查，寫的是不是真的`, [NEON, ASTRA, SONNET]),
    seat('writing-polish', 'second-review', 'writing-check', tr`潤稿`, tr`看順不順、語氣對不對`, [SONNET, ASTRA]),
  ],
  research: [
    group('research-study', tr`準備`, tr`先把資料找齊`),
    seat('research-find', 'google', 'research-study', tr`廣泛找`, tr`多找幾個可靠的來源`, [NEON, GROK]),
    seat('research-people', 'x', 'research-study', tr`大家怎麼說`, tr`看看大家在 X 上的看法`, [GROK, NEON]),
    seat('research-match', 'analysis', 'research-study', tr`交叉比對`, tr`來源說法不同時，看哪個可信`, [NEON, SONNET, ASTRA]),
    group('research-make', tr`製作`, tr`整理成看得懂的東西`),
    seat('research-table', 'read', 'research-make', tr`整理成表`, tr`把一大堆資料變成一張表`, [NEON, SONNET]),
    seat('research-write', 'build', 'research-make', tr`寫報告`, tr`把結論寫清楚，附上來源`),
    group('research-check', tr`把關`, tr`換一雙眼睛再看一次`),
    seat('research-source', 'review', 'research-check', tr`核對出處`, tr`每個數字都回去看原文對不對`, [ASTRA, SONNET, NEON]),
  ],
};

/** What speaks for a seat where its own words do not say it: who was chosen, and why. */
const WHY: Readonly<Record<string, string>> = {
  'art-draw': tr`交給會產圖的 Gemini，備用是 GPT 和 Grok。Claude 不會產圖，所以沒有排它。`,
  'art-choose': tr`請沒有畫圖的那一家來看，比較挑得出毛病。`,
  'motion-film': tr`四位裡只有 Grok 會把圖片變成影片。它的「隱私模式」開著時會拒絕，在哪裡關寫在「使用說明」。`,
  'ui-build': tr`主控親自做，畫面和你說的話才接得起來。`,
  'writing-draft': tr`主控親自寫，整篇的語氣才會一致。`,
  'research-people': tr`只有 Grok 能直接看 X，其他家會用一般搜尋代替。`,
  'research-source': tr`請沒有參加找資料的那一家來核對。`,
};

/** The ready board for a purpose. */
export const readyBoard = (purpose: Purpose): Pick<Board, 'seats'> => (purpose === 'code' ? FIRST_BOARD : { seats: [FIRST_LEAD, ...TALK_SEATS, ...READY[purpose]] });

const SEATS: ReadonlyMap<string, Seat> = new Map([...PURPOSES].reverse().flatMap((purpose) => readyBoard(purpose).seats.map((one) => [one.id, one] as const)));
/** The seat of this id on the ready board that has it. */
export const readySeat = (id: string): Seat | undefined => SEATS.get(id);

/** The same as those who are there can fill it (`fitted`). */
export function readyFor(id: string, vendors: readonly VendorState[]): Seat | undefined {
  const purpose = PURPOSES.find((one) => readyBoard(one).seats.some((seat) => seat.id === id));
  return purpose && fitted(readyBoard(purpose).seats, vendors).find((seat) => seat.id === id);
}

/** The ready board, for those who are there, as something to be looked at first and then taken, or not. Why somebody was chosen is said only where it is them. */
export function readyProposal(purpose: Purpose, vendors: readonly VendorState[]): Proposal {
  const seats = fitted(readyBoard(purpose).seats, vendors);
  const isAsMade = ({ id, picks, on }: Seat): boolean => on && JSON.stringify(picks) === JSON.stringify(readySeat(id)!.picks);
  return { name: PURPOSE_NAMES[purpose], of: purpose, seats: [...seats], why: seats.flatMap((one) => (WHY[one.id] === undefined || !isAsMade(one) ? [] : [{ seat: one.id, words: WHY[one.id]! }])) };
}
