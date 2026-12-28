import type { Vendor } from '../contracts/activity.ts';
import type { ChatEvent } from '../contracts/chat.ts';
import { tr } from '../words/tr.ts';

/**
 * What the person may say next, as it stands faintly in the empty field of the chat: Tab puts it in, and it is only sent
 * as anything else is. Claude's own program guesses it (`own`). The others' tell nothing of the kind, so for them the end
 * of the answer is gone by, which costs nothing: where that does not say plainly what comes next, there is none.
 */

/** A question that a yes answers. */
const YES_OR_NO = /要不要|好不好|可不可以|需不需要|是不是|(?:要|可以|需要|開始|同意|確定)[^。！？?!\n]{0,40}嗎|\b(?:shall i|should i|do you want|would you like|want me to|may i|ready to|is that ok(?:ay)?)\b|(?:ましょうか|ますか|でしょうか|いいですか)/i;
/** One is asked which of several it is to be. */
const WHICH = /哪|還是|或是|選|\b(?:which|or)\b|どちら|どれ|どの|それとも/i;
/** What cannot be brought back is not put into the person's mouth. */
const GRAVE = /刪|清空|移除|覆蓋|付款|購買|付費|發布|公開|推送|上傳|寄出|送出|密碼|\b(?:(?:delet|remov|eras|overwrit|pay|buy|purchas|publish|deploy|push|upload|send|password)\w*|(?:drop|reset|force)(?:s|d|ped|ping|ting)?)\b|削除|消去|上書き|支払|購入|公開|送信|パスワード/i;
const ADVISES = /建議|推薦|\brecommend|おすすめ|お勧め/i;

type Turn = { readonly events: readonly ChatEvent[] };

/** What was said last in it: the words of its last message. */
function lastSaid({ events }: Turn): string {
  const last = events.findLast((e) => e.type === 'text');
  return last?.type === 'text' ? events.flatMap((e) => (e.type === 'text' && e.message === last.message ? [e.text] : [])).join('') : '';
}

export function nextWords(turn: Turn | undefined, vendor: Vendor, own: string | null): string | null {
  const end = turn?.events.findLast((e) => e.type === 'turn-ended');
  if (turn === undefined || end?.type !== 'turn-ended' || end.reason !== 'completed') return null;
  const said = lastSaid(turn).trim();
  // What is asked at the very end; a mark or a sign after it is none of it.
  const asked = /[^。．！？?!\n]*[？?][\s*_」』)）]*$/.exec(said)?.[0] ?? null;
  // What the question is about may stand anywhere before it.
  if (GRAVE.test(own ?? '') || (asked !== null && GRAVE.test(said))) return null;
  if (vendor === 'claude') return own;
  if (asked !== null) {
    if (WHICH.test(asked)) return ADVISES.test(said) ? tr`照你建議的做` : null;
    return YES_OR_NO.test(asked) ? tr`好，就這樣做` : null;
  }
  return turn.events.some((e) => e.type === 'files-changed' && e.files.length > 0) ? tr`檢查一下剛剛改的有沒有問題` : null;
}
