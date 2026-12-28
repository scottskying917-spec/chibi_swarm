import type { Vendor } from '../contracts/activity.ts';
import { tr } from '../words/tr.ts';

/**
 * What each of the four says in the person's hand and once it has been shaken dizzy, each in its own way, by the
 * person's own words for them: Claude, polite and elegant, whatever happens; GPT, loud and outgoing, has fun; Gemini
 * runs ahead without looking and is a little lost; Grok is cocky and scolds (the person wrote those lines), and begs
 * when it goes badly for it. Each has a few, and says the next one the next time it is picked up.
 */
export const OWN_WORDS: Readonly<Record<Vendor, { readonly held: readonly string[]; readonly dizzy: readonly string[] }>> = {
  claude: { held: [tr`請您輕一點，謝謝`, tr`請問要帶我去哪裡呢？`, tr`請慢點，我先整理衣角`], dizzy: [tr`抱歉…容我站穩一下`, tr`真失態，請讓我緩一下`, tr`請稍等，馬上就好…`] },
  gpt: { held: [tr`哇！飛起來啦～`, tr`嘿！帶我去哪玩？`, tr`再高一點！再高一點！`], dizzy: [tr`哈哈，整間都在轉！`, tr`好暈！再來一次！`, tr`暈爆啦，等下換我晃你！`] },
  gemini: { held: [tr`衝啊！咦，地板呢？`, tr`咦？我腳還在跑耶`, tr`等等，我剛要去哪？`], dizzy: [tr`前面…是哪一邊？`, tr`好暈…檔案交給哪個你？`, tr`還能衝…啊，撞到了`] },
  grok: { held: [tr`喂！你幹什麼你這臭雜魚！`, tr`憑你這雜魚也敢拎我？`, tr`快給我停下來！`], dizzy: [tr`嗚…別晃了，我道歉`, tr`對不起嘛，放過我…`, tr`不罵你雜魚了，求你停下`] },
};

/** What `vendor` says, picked up for the `time`th time (from 0): in the hand or coming down, or shaken `dizzy`. */
export function ownWords(vendor: Vendor, dizzy: boolean, time: number): string {
  const words = OWN_WORDS[vendor][dizzy ? 'dizzy' : 'held'];
  return words[time % words.length]!;
}
