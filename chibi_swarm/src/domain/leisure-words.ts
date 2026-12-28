import type { Kinds } from './room.ts';
import type { Refusal } from './leisure.ts';
import type { Living, Thing } from './leisure-things.ts';
import type { Doing } from './poses.ts';
import { tr } from '../words/tr.ts';

/**
 * What is said of one of the four in its free time, in each room's own words: whole, for the plate under the pointer,
 * and in at most four characters. No one says it itself: there is no bubble over a head for any of this.
 */

type Said = { readonly whole: string; readonly short: string };
/** What one drinks, does at the arcade, watches and plays with another, where the room calls it something of its own. */
type RoomWords = { readonly cup: Said; readonly arcade: Said; readonly watch: Said; readonly game: Said };
const ARCADE: Said = { whole: tr`打街機`, short: tr`打街機` };
const GAME: Said = { whole: tr`打電動`, short: tr`打電動` };
const WATCH: Said = { whole: tr`看電視`, short: tr`看電視` };
const PLAIN: RoomWords = { cup: { whole: tr`喝杯熱茶`, short: tr`喝茶` }, arcade: ARCADE, watch: WATCH, game: GAME };
/** By the letter a room's pictures begin with. The words are the approved sample's. */
const ROOM_WORDS: Readonly<Record<string, RoomWords>> = {
  'g:': { ...PLAIN, cup: { whole: tr`喝杯特調`, short: tr`喝特調` } },
  'r:': { watch: WATCH, cup: { whole: tr`品宮廷紅茶`, short: tr`喝紅茶` }, arcade: { whole: tr`在壁爐前暖手`, short: tr`壁爐暖手` }, game: { whole: tr`彈鋼琴`, short: tr`彈鋼琴` } },
  'd:': { watch: { whole: tr`看魚群游過`, short: tr`看魚群` }, cup: { whole: tr`喝海鹽氣泡飲`, short: tr`喝氣泡飲` }, arcade: { whole: tr`逗發光水母`, short: tr`逗水母` }, game: { whole: tr`看聲納`, short: tr`看聲納` } },
  'j:': { watch: WATCH, cup: { whole: tr`沖一碗抹茶`, short: tr`喝抹茶` }, arcade: { whole: tr`抽運勢籤`, short: tr`抽籤` }, game: { whole: tr`品茶賞花`, short: tr`品茶賞花` } },
  's:': { watch: WATCH, cup: { whole: tr`泡杯熱拿鐵`, short: tr`喝拿鐵` }, arcade: { whole: tr`挑免費零食`, short: tr`拿零食` }, game: { whole: tr`打手足球`, short: tr`打手足球` } },
};
const wordsIn = (room: string): RoomWords => ROOM_WORDS[room] ?? PLAIN;

/** What the button for each thing says in this room. */
export const labelFor = (thing: Exclude<Thing, 'calm'>, room: string): string => {
  const words = wordsIn(room);
  return { cup: words.cup.short, board: tr`看白板`, file: tr`翻資料`, sofa: tr`坐沙發`, doze: tr`小睡一下`, stretch: tr`伸懶腰`, arcade: words.arcade.short, watch: words.watch.short, chat: tr`找人聊天`, game: words.game.short, fight: tr`找人吵架` }[thing];
};

/** Why something the person asked one of them to do cannot be done just now, in a few words. `kinds`: what the furniture of the room is called. */
export function refusalWords(why: Refusal | { readonly is: 'busy' | 'waits' }, kinds: Kinds): string {
  const name = (of: readonly string[]): string => kinds[of[0] ?? '']?.name ?? tr`那樣東西`;
  switch (why.is) {
    case 'busy':
      return tr`現在走不開`;
    case 'waits':
      return tr`要先等你回覆`;
    case 'alone':
      return tr`大家都在忙`;
    case 'missing':
      return tr`房間裡沒有${name(why.kinds)}`;
    case 'full':
      return tr`${name(why.kinds)}沒有空位`;
    case 'no way':
      return tr`那裡走不過去`;
  }
}

const WALKS: Said = { whole: tr`走動中`, short: tr`走動中` };
/** What the pose of one who reads, or eats, says before what it is out for does. */
const BY_POSE: Readonly<Record<string, Said>> = {
  puzzled: { whole: tr`嗯？看不懂…`, short: tr`看不懂` },
  gotit: { whole: tr`懂了！`, short: tr`懂了！` },
  snack: { whole: tr`吃洋芋片`, short: tr`吃零食` },
};

/** What is said of one alone at a thing. */
function saidAlone({ thing, room }: Living, act: string | null): Said {
  const words = wordsIn(room);
  const byPose = act === null || (thing === 'arcade' && act !== 'snack') ? undefined : BY_POSE[act];
  if (byPose !== undefined) return byPose;
  switch (thing) {
    case 'cup':
    case 'arcade':
    case 'watch':
      return words[thing];
    case 'board':
      return { whole: tr`看白板`, short: tr`看白板` };
    case 'file':
      return { whole: tr`翻翻資料`, short: tr`翻資料` };
    case 'doze':
      return { whole: tr`打瞌睡`, short: tr`打瞌睡` };
    case 'stretch':
      return { whole: tr`伸懶腰`, short: tr`伸懶腰` };
    default:
      return { whole: tr`在休息區坐一下`, short: tr`休息中` };
  }
}

/** What is said of one that is out in its free time, doing this; `partner` is the name of the one it is with. */
export function saidOf(life: Living, doing: Doing, partner: string | null): Said {
  const { thing, there, shows, room } = life;
  if (thing === 'calm') return { whole: tr`來勸架`, short: tr`來勸架` };
  if (partner === null) return doing.is === 'walking' ? WALKS : saidAlone(life, 'act' in doing ? doing.act : null);
  const { game } = wordsIn(room);
  if (thing === 'fight') {
    if (shows?.is === 'smoke') return { whole: tr`打成一團`, short: tr`打成一團` };
    return there ? { whole: tr`和 ${partner} 吵架`, short: tr`吵架中` } : { whole: tr`和 ${partner} 槓上了`, short: tr`槓上了` };
  }
  if (thing === 'game') return there ? { whole: tr`和 ${partner} ${game.whole}`, short: game.short } : { whole: tr`和 ${partner} 去${game.whole}`, short: tr`走動中` };
  return there ? { whole: tr`和 ${partner} 聊天`, short: tr`聊天中` } : { whole: tr`去找 ${partner} 聊天`, short: tr`找人聊天` };
}
