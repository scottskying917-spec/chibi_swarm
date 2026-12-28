import type { Vendor } from '../contracts/activity.ts';
import type { OwnKind, OwnSettings, OwnState, OwnThing, OwnVendor } from '../contracts/own-settings.ts';
import { tr } from '../words/tr.ts';

/** What the person reads of the settings a project brings along that act by themselves. */

/** In one line over the chat. */
export const OWN_LINES: Readonly<Record<Exclude<OwnState, 'none'>, string>> = {
  asks: tr`這個專案附了會自己執行的設定，為了安全先關著。`,
  changed: tr`這個專案自己帶的設定改過了，先關起來。確定是你知道的改動，再打開。`,
  left: tr`這個專案自己帶的設定是關著的。`,
  used: tr`這個專案自己帶的設定是打開的。`,
};

/** What each kind does, before the commands and names themselves; `alone`: there are none to name. */
export const OWN_KIND_WORDS: Readonly<Record<OwnKind, string>> = {
  runs: tr`對話的時候會自己執行：`,
  starts: tr`會自己啟動工具程式，或連到外面的服務：`,
  allows: tr`這些事不再先問你：`,
  reaches: tr`可以看專案外面的資料夾：`,
  env: tr`會改程式的環境設定，可能改變它做什麼、連到哪裡：`,
  adds: tr`會加上外掛：`,
  other: tr`其他設定：`,
  unread: tr`有一個檔案讀不懂，不知道會做什麼。`,
  link: tr`這是一個捷徑，指到別的地方：`,
  much: tr`這裡的東西太多或太大，沒有看完。`,
};

/** Where it stands: a file in a folder over the project's is not found by its short name. */
export const placeWords = (file: string): string => (file.startsWith('../') ? tr`上層資料夾的 ${file.replace(/^(?:\.\.\/)+/, '')}` : file);

const WHO: Readonly<Record<OwnVendor, string>> = { claude: tr`Claude 會用到的`, gemini: tr`Gemini 會用到的` };
export type OwnGroup = { readonly vendor: OwnVendor; readonly name: string; readonly things: readonly OwnThing[] };
/** The things by who would use them. */
export const ownGroups = (things: readonly OwnThing[]): readonly OwnGroup[] =>
  (['claude', 'gemini'] as const).map((vendor) => ({ vendor, name: WHO[vendor], things: things.filter((one) => one.vendor === vendor) })).filter((one) => one.things.length > 0);

/** What it means for the work that it is shut: said of those alone whom it is about. */
export function shutWords({ things }: Pick<OwnSettings, 'things'>): string {
  const about = new Set(things.map((one) => one.vendor));
  const claude = about.has('claude') ? tr`Claude 照常工作，只是上面這些都不作用，也不會自動載入專案的技能；專案裡讀得到的「不准做」規則照樣有效。` : '';
  const gemini = about.has('gemini') ? tr`Gemini 避不開這些設定，所以在這個專案先不開工：輪到它的工作會找下一個人選，它當主控的話要先換一位。` : '';
  return tr`關著的時候：${claude}${gemini}`;
}

/** Why it cannot be opened. */
export const NOT_WHOLE = tr`裡面有捷徑，或讀不到、太多、太大的內容，沒辦法確定它會做什麼，所以不能打開。`;
export const TRUST_WORDS = tr`是你自己放的，或來自你完全信任的人，才打開。打開以後，上面列的內容或它們直接叫用的檔案改過，會先關掉再問你一次；那些檔案再去叫用的其他檔案，App 不會檢查。`;

/**
 * Whether the line is over the chat without being asked for: while it waits for the person's word, and when the one
 * who leads cannot work here because of it.
 */
export const isOwnShown = (own: OwnSettings | null, lead: Vendor): boolean =>
  own !== null && (own.state === 'asks' || own.state === 'changed' || (own.state === 'left' && lead === 'gemini' && own.things.some((one) => one.vendor === 'gemini')));
