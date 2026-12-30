import { HAND_SLOTS, LOOK_NATURE_MOST, LOOK_SLOTS, type HandSlot, type Look, type LookSlot } from '../contracts/looks.ts';
import { isHandSlot } from './typing-hands.ts';
import { plainLine } from '../contracts/plain-text.ts';
import type { View } from './poses.ts';
import { lengthWords } from './took-words.ts';
import { tr } from '../words/tr.ts';

/** Having what a look does drawn by a model that makes pictures: how much of it, whose nature it shows, and the words for it. */

/** How many of its pictures a look is to have; each level holds all of the one before. */
export type Level = { readonly id: 'basic' | 'part' | 'whole'; readonly name: string; readonly says: string; readonly slots: readonly LookSlot[] };
/** The four ways there is to walk, and the pictures of a stride seen one of them. They are drawn together or not at all: from one try to the next a figure comes out a little another one, and one that walks would flicker. */
const WAYS_TO_WALK: readonly View[] = ['dl', 'dr', 'ul', 'ur'];
export const strideOf = (view: View): readonly LookSlot[] => ([0, 1, 2, 3] as const).map((step) => `walk${step}@${view}` as const);
/** Which way one of those walks; null: it is no picture of one walking. */
export const walksTo = (slot: LookSlot): View | null => (slot.startsWith('walk') ? (slot.slice(slot.indexOf('@') + 1) as View) : null);
/** Its feet go that way: with a picture of each foot before the other they do. */
export const feetGo = ({ pictures }: Pick<Look, 'pictures'>, view: View): boolean => pictures[`walk0@${view}`] !== undefined && pictures[`walk2@${view}`] !== undefined;

export const isHand = (slot: LookSlot): slot is HandSlot => isHandSlot(slot);
/**
 * Those that are drawn in one picture and put in together or not at all: the four of a stride, and the eight hands, for
 * a sleeve that is another one with the hand up would flicker. Null: a picture by itself.
 */
export function setOf(slot: LookSlot): readonly LookSlot[] | null {
  const way = walksTo(slot);
  return way !== null ? strideOf(way) : isHand(slot) ? HAND_SLOTS : null;
}
/** Whether what such a set is for goes already: its feet that way, its hands at the keys. */
export function setGoes(look: Pick<Look, 'pictures'>, set: readonly LookSlot[]): boolean {
  const way = walksTo(set[0]!);
  return way !== null ? feetGo(look, way) : set.every((slot) => look.pictures[slot] !== undefined);
}

const BASIC: readonly LookSlot[] = ['stand@dl', 'stand@dr', 'sofa@dl', 'sofa@dr', 'stand@ul', 'stand@ur', ...WAYS_TO_WALK.flatMap(strideOf)];
const PART: readonly LookSlot[] = [...BASIC, 'type0@dl', 'type0@dr', ...HAND_SLOTS, 'raise@dl', 'raise@dr', 'talk@dl', 'talk@dr', 'yay@dl', 'yay@dr', 'oops@dl', 'oops@dr'];
export const LEVELS: readonly Level[] = [
  { id: 'basic', name: tr`基本`, says: tr`站著、走路、坐著`, slots: BASIC },
  { id: 'part', name: tr`部分`, says: tr`再加打字、舉手、說話、開心、失望`, slots: PART },
  { id: 'whole', name: tr`完整`, says: tr`再加想事情、查資料、睡著、喝東西、打電動、伸懶腰、揮手、被抓起來、頭暈`, slots: [...PART, ...LOOK_SLOTS.filter((slot) => !PART.includes(slot))] },
];

/** What one picture of a look takes on the disk: the middle of the app's own four over 31 of them (44 to 57 KB, measured 2026-12-24). */
const PICTURE_BYTES = 49_000;
/** And of a hand (measured 2026-12-25). */
const HAND_BYTES = 4_000;
/** So much these pictures take in MB, to a tenth. */
export const takesUp = (slots: readonly LookSlot[]): string => `${Math.max(0.1, Math.round(slots.reduce((sum, slot) => sum + (isHand(slot) ? HAND_BYTES : PICTURE_BYTES), 0) / 100_000) / 10)} MB`;

/** Those of the level that are to be drawn for the look, in that order: what comes first is of the most use, and a back is there before anything else is drawn after it. Of a set all of it, unless it goes already. */
export const missingOf = ({ slots }: Level, look: Pick<Look, 'pictures'>): readonly LookSlot[] =>
  slots.filter((slot) => {
    const set = setOf(slot);
    return set === null ? look.pictures[slot] === undefined : !setGoes(look, set);
  });
/** Whether something of a set that is to be drawn is there, and will give way to all of it. */
export const givesWay = (look: Pick<Look, 'pictures'>, slots: readonly LookSlot[]): boolean => slots.some((slot) => setOf(slot) !== null && look.pictures[slot] !== undefined);

/** Natures to begin with: a press puts the words in the field, where they can be changed. */
export const NATURES: readonly { readonly name: string; readonly says: string }[] = [
  { name: tr`熱情外向`, says: tr`大剌剌、嗓門大，看到人就熱情打招呼，動作都很大。` },
  { name: tr`溫柔有禮`, says: tr`說話輕聲細語，動作優雅端正，對誰都很有禮貌。` },
  { name: tr`活力天然呆`, says: tr`做什麼都往前衝，有點粗線條，搞錯了還笑嘻嘻的。` },
  { name: tr`嘴硬愛逞強`, says: tr`愛擺架子、嘴巴不饒人，被說中就慌張，其實很怕寂寞。` },
  { name: tr`安靜慢熟`, says: tr`話很少、容易害羞，習慣躲在後面偷看，熟了才會笑。` },
  { name: tr`慵懶隨性`, says: tr`懶洋洋的，老是想睡，能坐著就不站著，什麼事都不急。` },
];
export const natureLine = (text: string): string => plainLine(text).replace(/\s+/g, ' ').trim().slice(0, LOOK_NATURE_MOST).trim();

type Pose = Exclude<LookSlot, HandSlot> extends infer S ? (S extends `${infer P}@${string}` ? P : never) : never;
/** What goes on in each: it is for whoever draws, and says why the figure does it. */
const GOES_ON: Readonly<Record<Pose, { readonly does: string; readonly sits?: true }>> = {
  stand: { does: tr`站著，等人來找他` },
  type0: { does: tr`坐在位子上專心打字，兩隻手放在身體前面`, sits: true },
  sofa: { does: tr`坐著休息，很放鬆，做他自己喜歡的事`, sits: true },
  walk0: { does: tr`正在走路，跨出一大步，兩隻腳一前一後明顯分開，腳步照圖一` },
  walk1: { does: tr`正在走路，兩隻腳交會，後面的腳正往前收，腳步照圖一` },
  walk2: { does: tr`正在走路，換另一隻腳跨出去，兩隻腳一前一後交叉，腳步照圖一` },
  walk3: { does: tr`正在走路，兩隻腳再交會一次，換另一隻腳正往前收，腳步照圖一` },
  raise: { does: tr`坐著高高舉起一隻手：有事要請老闆決定，請他看過來`, sits: true },
  think: { does: tr`坐著想事情，想得很認真`, sits: true },
  talk: { does: tr`站著和別人說話，手跟著比畫` },
  yay: { does: tr`坐著，事情做成功了，非常開心`, sits: true },
  oops: { does: tr`坐著，事情沒有做好，很失望`, sits: true },
  sleep: { does: tr`坐著睡著了`, sits: true },
  cup: { does: tr`拿著杯子喝飲料，休息一下` },
  game: { does: tr`坐著打電動，兩隻手拿著一台掌上型遊戲機`, sits: true },
  stretch: { does: tr`站起來伸個大懶腰，兩隻手往上舉` },
  search: { does: tr`坐著查資料，找得很認真，手上拿著書或放大鏡`, sits: true },
  wavepose: { does: tr`站著揮手，叫老闆看過來` },
  held: { does: tr`被人從上面拎起來，兩隻腳懸空` },
  dizzy: { does: tr`被搖到頭暈，站都站不穩` },
};
const WAYS = { dl: tr`身體和臉都朝畫面的左前方`, dr: tr`身體和臉都朝畫面的右前方`, ul: tr`背對畫面，朝左後方，看不到臉`, ur: tr`背對畫面，朝右後方，看不到臉` } as const;
/** What the two pictures show: the character from behind as well, and it facing right; `across`: the pattern is the character itself in this pose the other way round, turned left for right. */
export type Seen = { readonly fromBehind?: boolean; readonly toRight?: boolean; readonly across?: boolean };
const TURNED = { dl: tr`圖二朝另一邊的話，要讓他整個人轉過來：臉在頭的左半邊，後腦勺的頭髮在右半邊。`, dr: tr`圖二朝另一邊的話，要讓他整個人轉過來：臉在頭的右半邊，後腦勺的頭髮在左半邊。` } as const;
/**
 * How it is to look the other way round than in its picture: whoever draws leaves it as it faces there more often than
 * not. Null where there is nothing to turn. Most characters face left in theirs: to the right it is always said.
 */
export const turnedTo = (view: View, { toRight = false }: Seen): string | null => (view === 'dr' || (view === 'dl' && toRight) ? TURNED[view] : null);
export const viewOf = (slot: LookSlot): View => wayOf(slot);
export const wayLine = (view: View): string => WAYS[view];
const poseOf = (slot: LookSlot): Pose => slot.slice(0, slot.indexOf('@')) as Pose;
const wayOf = (slot: LookSlot): keyof typeof WAYS => slot.slice(slot.indexOf('@') + 1) as keyof typeof WAYS;
export const isBack = (slot: LookSlot): boolean => wayOf(slot).startsWith('u');
const NONE: ReadonlySet<LookSlot> = new Set();
/**
 * The one standing that faces as this pose is to, where the look has it. That is the one to give to whoever draws: told in
 * words to turn it round, they still leave it as it faces now and then (a cup held to the right, 2026-12-26). Null from
 * behind, for a hand, and for that one itself. `but`: these are not wanted as they are, and nothing is drawn after them.
 */
export function facingAs({ pictures }: Pick<Look, 'pictures'>, slot: LookSlot, but: ReadonlySet<LookSlot> = NONE): LookSlot | null {
  const by = `stand@${wayOf(slot)}` as LookSlot;
  return isHand(slot) || isBack(slot) || by === slot || pictures[by] === undefined || but.has(by) ? null : by;
}
/**
 * The same pose the other way round, where the look has it: turned left for right that one is the pattern to draw this
 * one after, so that both hold the same thing in the same way. After the app's own, one had a green cup to the left and a
 * white one on a saucer to the right (2026-12-26). Null for what is drawn in sets, and where the look has none standing
 * that faces as this one is to: by that one it is told on which side the hair is parted, for in the pattern it is on the
 * wrong one.
 */
export function acrossOf(look: Pick<Look, 'pictures'>, slot: LookSlot, but: ReadonlySet<LookSlot> = NONE): LookSlot | null {
  if (setOf(slot) !== null || facingAs(look, slot, but) === null) return null;
  const other = `${poseOf(slot)}@${wayOf(slot) === 'dl' ? 'dr' : 'dl'}` as LookSlot;
  return look.pictures[other] === undefined || but.has(other) ? null : other;
}

export const isSitting = (slot: LookSlot): boolean => !isHand(slot) && GOES_ON[poseOf(slot)].sits === true;

const EYES: Partial<Record<Pose, string>> = { sleep: tr`眼睛閉著，畫成一條彎彎的線。`, dizzy: tr`只有眼睛要照圖一，不照圖二：兩隻眼睛都只畫成一條捲起來的黑線（蚊香眼），線的中間直接露出膚色。不要畫眼珠、眼白和睫毛，裡面不要塗任何顏色。` };

/**
 * The words for one more pose of a character there is: they go with two pictures, the pose and the character. The
 * nature is what makes the same pose another one for each: so whoever draws is to think first what this one would do.
 */
export function posePrompt(slot: LookSlot, nature = '', seen: Seen = {}): string {
  if (isHand(slot)) return handPrompt();
  const { does, sits } = GOES_ON[poseOf(slot)];
  const said = natureLine(nature);
  const back = isBack(slot);
  const turned = turnedTo(wayOf(slot), seen);
  const { across = false } = seen;
  return [
    tr`我給你兩張圖。圖一是動作參考，圖二是我的角色。請讓圖二的角色做圖一的動作，重新畫成一張新圖。`,
    '',
    tr`【照圖二的角色】`,
    tr`・臉、眼睛的形狀和顏色、髮型、耳朵、角、尾巴、翅膀、衣服、配件、顏色、頭和身體的比例都和圖二一樣。畫風、上色的方式和線條粗細也照圖二，不要變成圖一的畫風，像同一位畫家畫的同一個角色。`,
    tr`・左右不一樣的地方（頭髮的分線、髮飾、單邊的配件）留在他身上原本的那一側。不要把圖二整張翻面。`,
    ...(seen.fromBehind ? [tr`・圖二的左邊是他的正面，右邊是他的背面。背面的頭髮、衣服和配件照右邊那張。`] : []),
    '',
    tr`【照圖一的動作】`,
    ...(across ? [tr`・圖一是他朝另一邊做同一個動作的樣子，左右翻了面。新圖要像是同一刻、只是換一邊看：手上拿的東西（樣子、顏色、大小）、表情、兩隻手的姿勢都照圖一，不要多畫也不要少畫東西。`] : []),
    tr`・他在做的事：${does}。`,
    // Once a stranger's hand was at its head (2026-12-30).
    ...(poseOf(slot) === 'held' ? [tr`・拎著他的那個人不要畫：畫面上只有他自己的兩隻手，頭上和衣領上都沒有別人的手。`] : []),
    turned !== null ? tr`・面向：${WAYS[wayOf(slot)]}，和圖一同一邊。${turned}` : tr`・面向：${WAYS[wayOf(slot)]}。`,
    across
      ? tr`・坐或站、身體的方向、腳的位置照圖一。頭髮的分線、髮飾和單邊的配件在圖一是左右相反的，要照圖二。`
      : tr`・坐或站、身體的方向、腳的位置照圖一。圖一那個角色的臉、頭髮、衣服、配件和手上的東西都不要畫進去。`,
    ...(sits === true ? [tr`・坐著的樣子也照圖一：像坐在椅子上那樣，不是坐在地上。身體朝前，膝蓋彎著，小腿往下，長短照圖二。不要畫椅子、沙發、桌子和電腦。`] : []),
    // What this one does in the pose is settled where the pattern is this one itself: nothing is left to think of.
    ...(across && said === '' ? [] : ['', tr`【照他的個性】`, said === '' ? tr`・看圖二的樣子，想想他是什麼樣的人，再決定他做這件事時的手勢和表情。` : tr`・他的個性：${said}`]),
    ...(across
      ? []
      : back
        ? [tr`・先想好這樣的人做這件事時，身體的力道、另一隻手、頭的角度會是什麼樣子，再畫。手勢可以和圖一不同，讓人一眼就看出是他。`]
        : [tr`・先想好這樣的人做這件事時，身體的力道、另一隻手、眉毛和嘴巴會是什麼樣子，再畫。手勢可以和圖一不同，讓人一眼就看出是他。`]),
    ...(back ? [] : [tr`・${EYES[poseOf(slot)] ?? tr`眼睛的大小、形狀、顏色和畫法不要變，心情用眉毛、嘴巴、耳朵和手來表現。`}`]),
    '',
    tr`【畫面】`,
    tr`・只畫一個角色。直式的圖，從頭到腳整個人都要畫到，連腳也不要切掉，四周留一點空白。`,
    tr`・背景是單一的純綠色，沒有陰影、地板、文字和邊框，也不要畫成透明的格子。角色身上有綠色的話，背景改成單一的純洋紅色。`,
  ].join('\n');
}

/** The words for one of the hands by itself, for a picture maker somewhere else. */
const handPrompt = (): string =>
  [
    tr`我給你兩張圖。圖一是一隻打鍵盤的前臂，圖二是我的角色。請把圖一換成圖二角色的前臂，重新畫成一張新圖。`,
    '',
    tr`・手臂穿的就是圖二那件衣服的袖子：布料、顏色、花紋、袖口和扣子都一樣。圖二沒有袖子或袖子很短的話，就畫露出來的手臂。膚色、手的樣子和手臂的粗細也照圖二。`,
    tr`・畫風、上色的方式和線條粗細照圖二，不要變成圖一的畫風，像同一位畫家畫的。`,
    tr`・前臂的角度、手掌和手指的姿勢都和圖一一樣。只畫這一隻前臂和手，不要畫身體、頭、鍵盤和桌子。`,
    tr`・背景是單一的純綠色，沒有陰影、地板、文字和邊框，也不要畫成透明的格子。角色身上有綠色的話，背景改成單一的純洋紅色。`,
  ].join('\n');

/** What stood in the way of one picture, in a few words. */
const IN_THE_WAY: Readonly<Record<string, string>> = {
  ground: tr`背景去不掉`,
  empty: tr`圖裡找不到角色`,
  short: tr`腳被切掉了`,
  touch: tr`和旁邊的黏在一起`,
  facing: tr`朝錯邊`,
  feet: tr`腳沒有動`,
  still: tr`手沒有動`,
  theirs: tr`你剛放了自己的圖`,
  'too-long': tr`畫太久`,
  'no-picture': tr`沒有畫出圖`,
  declined: tr`它說不能畫`,
  kind: tr`圖打不開`,
  large: tr`圖太大`,
  unreadable: tr`圖打不開`,
};
export const inTheWay = (why: string): string => IN_THE_WAY[why] ?? tr`出了一點問題`;
/** About how long it takes to have so many made, one after the other. `last`: how long whoever draws took for one the last time; where that is not known, 80 to 250 seconds each, as measured with Gemini on 2026-12-24. */
export function howLong(times: number, last: number | null): string {
  if (last === null) return times <= 1 ? tr`大約一到四分鐘` : tr`大約 ${Math.ceil(times * 1.5)} 到 ${times * 3} 分鐘`;
  return times <= 1 ? tr`上次花了 ${lengthWords(last)}` : tr`照上次的速度，大約 ${Math.max(1, Math.round((times * last) / 60_000))} 分鐘`;
}
