import { type LookSlot } from '../contracts/looks.ts';
import { FIRST_ROWS, MORE_ROWS } from './looks.ts';
import { isSet, strideIn } from './pose-sheets.ts';
import { tr } from '../words/tr.ts';

const rowOf = (slot: LookSlot) => [...FIRST_ROWS, ...MORE_ROWS].find(({ slots }) => slots.some((one) => one.slot === slot))!;
/** What a slot is called in one line, for the page's titles. */
export const slotName = (slot: LookSlot): string => tr`${rowOf(slot).name}・${rowOf(slot).slots.find((one) => one.slot === slot)!.name}`;

/** The same of several: a set is told of as one, for all of it is drawn together. */
export const slotNames = (slots: readonly LookSlot[]): string => (!isSet(slots) ? slots.map(slotName).join(tr`、`) : strideIn(slots) === null ? tr`打字的 ${slots.length} 隻手` : tr`${rowOf(slots[0]!).name}的四格`);

/** What one take is called where it is played: a walk by the way it goes, and not by the pictures it is made of. */
export const takeName = (slots: readonly LookSlot[]): string => (strideIn(slots) === null ? slotNames(slots) : rowOf(slots[0]!).name);

/** What makes a picture easy to cut out, and right to stand in the room. */
const RULES = [
  tr`從頭到腳整個人都要畫到，不要切掉。`,
  tr`背景是單一的純綠色，不要陰影、地板、文字、邊框，也不要畫成透明的格子。角色身上不要用到這個綠色。`,
].join('\n');

/** What the person can give a picture maker of their own to have a character drawn, before there is any picture of it. */
export const FIRST_PROMPT = [tr`請畫一個 Q 版角色（頭大身體小，大約兩頭身）：（在這裡寫他長什麼樣子）`, '', tr`站著，身體和臉都朝畫面的左前方。`, tr`深色的乾淨外框線，柔和的動畫上色。`, RULES].join('\n');

/** Why a picture was not taken. */
export type NotTaken = 'kind' | 'large' | 'unreadable' | 'busy' | 'empty' | 'unsaved';
export const NOT_TAKEN: Readonly<Record<NotTaken, string>> = {
  kind: tr`這種檔案不能用。請用 PNG、JPG 或 WebP 的圖片。`,
  large: tr`這張圖太大了。請用長和寬都在 6,000 點以內、30 MB 以內的圖。`,
  unreadable: tr`這張圖打不開，可能壞掉了。換一張試試。`,
  busy: tr`分不出哪裡是背景。請換一張背景單純一點的，或請 AI 用單一顏色的背景再畫一次。`,
  empty: tr`圖裡找不到角色，或角色太小。`,
  unsaved: tr`這次沒有存起來，再試一次。`,
};
