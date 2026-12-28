import type { Shape } from '../contracts/drawing.ts';
import type { LookSlot } from '../contracts/looks.ts';
import { tr } from '../words/tr.ts';
import type { View } from './poses.ts';
import { isHand, natureLine, posePrompt, setOf, strideOf, turnedTo, walksTo, wayLine, type Seen } from './pose-words.ts';

/**
 * Several poses in one picture: the four of a stride, so that it is one figure that walks, and the hands at the keys.
 * Every other pose is a picture by itself, whoever draws: with several different ones in a picture, one or another of
 * them came out awry (the person's word, 2026-12-26).
 */

/** How they lie in it: rows from the top, each from the left. */
export type Grid = { readonly rows: number; readonly columns: number; readonly shape: Shape };
export const gridOf = (count: number): Grid => (count === 1 ? { rows: 1, columns: 1, shape: '3:4' } : { rows: 2, columns: 2, shape: '1:1' });

/** How many places there are in the picture these are drawn in: the hands lie there by twos, left and right. */
export const placesFor = (slots: readonly LookSlot[]): number => (slots.length > 0 && slots.every(isHand) ? slots.length / 2 : slots.length);
/** Whether these are a whole set, which is put in together or not at all. */
export const isSet = (sheet: readonly LookSlot[]): boolean => sheet.length > 0 && setOf(sheet[0]!)?.join() === sheet.join();

/** Which way the figure in a sheet walks; null: it is no stride. */
export function strideIn(sheet: readonly LookSlot[]): View | null {
  const view = sheet.length === 0 ? null : walksTo(sheet[0]!);
  return view !== null && strideOf(view).join() === sheet.join() ? view : null;
}

/**
 * The poses put into the pictures they are drawn in. A set is one picture, all of it, whichever of it is asked for: the
 * hands, and the strides, which come last, when what they are drawn after is there. The others are one each, in the order given.
 */
export function sheetsOf(slots: readonly LookSlot[]): readonly (readonly LookSlot[])[] {
  const strides = [...new Set(slots.map(walksTo))].filter((view) => view !== null).map(strideOf);
  const hands = slots.find(isHand);
  const others = slots.filter((slot) => setOf(slot) === null);
  return [...others.map((slot) => [slot]), ...(hands === undefined ? [] : [setOf(hands)!]), ...strides];
}

/** The words for what is drawn in one picture, whatever that is: they go with the pattern of it and the character. */
export function promptFor(slots: readonly LookSlot[], nature = '', seen: Seen = {}): string {
  const view = strideIn(slots);
  if (slots.length > 1 && slots.every(isHand)) return handsPrompt();
  return view !== null ? stridePrompt(view, nature, seen) : posePrompt(slots[0]!, nature, seen);
}

/**
 * The words for a stride: they go with the app's own picture of one, four moments of it, and the character. That only
 * the legs differ from one to the next is said more than once: whatever else does flickers when it walks. (Tried with
 * Nano Banana 3 on 2026-12-25: all four ways came out right at the first try.)
 */
export function stridePrompt(view: View, nature = '', seen: Seen = {}): string {
  const said = natureLine(nature);
  const back = view.startsWith('u');
  const turned = turnedTo(view, seen);
  return [
    tr`我給你兩張圖。圖一是走路的動作參考，裡面有 4 格，是同一個走路動作的 4 個瞬間；圖二是我的角色。請讓圖二的角色照圖一走路，畫成一張新圖，位置和圖一一樣：左上、右上、左下、右下各一個。`,
    '',
    tr`【照圖二的角色】`,
    tr`・每一格都是同一個角色。臉、眼睛的形狀和顏色、髮型、耳朵、角、尾巴、翅膀、衣服、配件、顏色、頭和身體的比例都和圖二一樣，每一格的大小也一樣。畫風、上色的方式和線條粗細也照圖二，不要變成圖一的畫風，像同一位畫家畫的。`,
    tr`・左右不一樣的地方（頭髮的分線、髮飾、單邊的配件）留在他身上原本的那一側。不要把圖二整張翻面。`,
    ...(seen.fromBehind ? [tr`・圖二的左邊是他的正面，右邊是他的背面。背面的頭髮、衣服和配件照右邊那張。`] : []),
    '',
    tr`【走路的 4 格】`,
    tr`・四格連著播會變成走路的動畫，所以四格要是同一個人、同一個方向、同樣大小：${wayLine(view)}。頭、臉、表情、頭髮、衣服四格都一樣，只有兩條腿和擺動的手臂不一樣。`,
    ...(turned === null ? [] : [tr`・${turned}`]),
    tr`・左上：跨出一大步，兩隻腳一前一後明顯分開，後面那隻腳的腳跟離地。`,
    tr`・右上：兩隻腳交會，後面的腳正往前收，身體站直。`,
    tr`・左下：換另一隻腳跨出去，兩隻腳一前一後交叉，和左上相反。`,
    tr`・右下：兩隻腳再交會一次，換另一隻腳正往前收。`,
    tr`・每一格哪隻腳在前、怎麼踩都照圖一的同一格，一眼就看得出在走路；腿的長短照圖二。手臂跟著步伐輕輕前後擺，不要舉起來。`,
    tr`・圖一那個角色的臉、頭髮、耳朵、尾巴、衣服和配件都不要畫進去。`,
    '',
    tr`【照他的個性】`,
    ...(said === '' ? [tr`・看圖二的樣子，想想他是什麼樣的人，再決定他走路的樣子。`] : [tr`・他的個性：${said}`]),
    back ? tr`・走路的力道和姿態要像這樣的人，但四格要一致。` : tr`・走路的力道和姿態要像這樣的人，但四格的表情一樣，眼睛的大小、形狀、顏色和畫法不要變。`,
    '',
    tr`【畫面】`,
    tr`・正方形的圖。整張圖剛好 4 個角色，兩排，每排兩個，排得整整齊齊。每一個從頭到腳都要畫完整，彼此不要碰到，中間和四周都留寬寬的空白。`,
    tr`・整張圖的背景是同一個單一的純綠色，沒有陰影、地板、格線、文字和邊框，也不要畫成透明的格子。角色身上有綠色的話，背景改成單一的純洋紅色。`,
  ].join('\n');
}

/**
 * The words for the hands at the keys: they go with the app's own picture of such hands, by twos in four places, and the
 * character. Which place is down and which is up is said, for that is all the typing there is. (Tried with Nano Banana 3
 * on Gemini's page on 2026-12-25: all eight came out right at the first try.)
 */
export function handsPrompt(): string {
  return [
    tr`我給你兩張圖。圖一是動作參考，裡面有 4 格，每一格只有兩隻前臂，是坐在桌子前面打鍵盤的手；圖二是我的角色。請把圖一的 8 隻前臂都換成圖二角色的前臂，畫成一張新圖，位置和圖一一樣：左上、右上、左下、右下，每一格兩隻。`,
    '',
    tr`【照圖二的角色】`,
    tr`・手臂穿的就是圖二那件衣服的袖子：布料、顏色、花紋、袖口和扣子都一樣。圖二沒有袖子或袖子很短的話，就畫露出來的手臂。膚色、手的樣子和手臂的粗細也照圖二。`,
    tr`・每一格左邊那隻是他的右手，右邊那隻是他的左手。只有一邊才有的東西（手環、手錶、手套）畫在對的那一隻。`,
    tr`・畫風、上色的方式和線條粗細照圖二，不要變成圖一的畫風，像同一位畫家畫的。`,
    '',
    tr`【手的 4 格】`,
    tr`・每一隻前臂的位置、角度、長度和大小都和圖一同一格的那一隻一樣，手掌和手指的姿勢也一樣。`,
    tr`・上面兩格朝畫面的左前方，下面兩格朝右前方。`,
    tr`・左上和左下：兩隻手放在鍵盤上，手指按下去。右上和右下：兩隻手抬起來一點，手腕往上。`,
    tr`・同一隻手在按下和抬起的兩格，袖子和手要長得一樣，手肘在同一個位置，只有手的角度不一樣，連著播就像在打字。`,
    tr`・只畫前臂和手，手肘那一端照圖一收尾。不要畫身體、頭、頭髮、腿、鍵盤和桌子。`,
    '',
    tr`【畫面】`,
    tr`・正方形的圖。四格排兩排，每排兩格，排得整整齊齊。每一隻前臂彼此不要碰到，中間和四周都留寬寬的空白。`,
    tr`・整張圖的背景是同一個單一的純綠色，沒有陰影、地板、格線、文字和邊框，也不要畫成透明的格子。角色身上有綠色的話，背景改成單一的純洋紅色。`,
  ].join('\n');
}
