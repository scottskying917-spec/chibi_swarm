import type { Vendor } from '../../contracts/activity.ts';
import type { HookRow, HookState } from '../../contracts/app-api.ts';
import { agoWords } from '../../domain/chat-view.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { tr } from '../../words/tr.ts';

/** What the person is told of having a vendor's program tell the app what it does in the person's own windows, and what they can do about it. */

/** `does`: what the main button has done. `undo`: whether it can be taken out again. */
export type OutsideShown = { readonly chip: string; readonly words: string; readonly does: string | null; readonly undo: boolean };

const STATES: Readonly<Record<Exclude<HookState, 'on'>, OutsideShown>> = {
  off: { chip: tr`沒接上`, words: tr`在別的視窗用他，辦公室不會知道。`, does: tr`接上`, undo: false },
  old: { chip: tr`要更新`, words: tr`App 換了版本或搬了家，更新一下才看得到。`, does: tr`更新`, undo: true },
  unreadable: { chip: tr`接不了`, words: tr`他的設定檔寫法特別，App 看不懂，所以不去動它。`, does: null, undo: false },
  locked: { chip: tr`接不了`, words: tr`他的設定檔現在不能改，可能是唯讀，或正被別的程式用著。`, does: null, undo: false },
  unsupported: { chip: tr`接不了`, words: tr`你的使用者資料夾名稱有空格或特別的符號，他認不得。`, does: null, undo: false },
  left: { chip: tr`接不了`, words: tr`你的使用者資料夾名稱有空格或特別的符號，他認不得。之前加的可以拿掉。`, does: null, undo: true },
};
/** Nothing was heard yet. Codex runs no hook before the person has said that they trust it. */
const SILENT: Readonly<Record<Vendor, string>> = {
  claude: tr`還沒有動靜，從新開的視窗開始算。`,
  gpt: tr`還沒有動靜。要先在 Codex 裡輸入 /hooks，選擇信任。`,
  gemini: tr`還沒有動靜，從新開的視窗開始算。`,
  grok: tr`還沒有動靜，從新開的視窗開始算。`,
};

export function outsideShown({ vendor, state, heardAt }: Pick<HookRow, 'vendor' | 'state' | 'heardAt'>, now: number): OutsideShown {
  if (state !== 'on') return STATES[state];
  return { chip: tr`✓ 接上了`, words: heardAt === null ? SILENT[vendor] : tr`上次有動靜：${agoWords(heardAt, now)}`, does: null, undo: true };
}

/** What the person is told before anything is written in a file of theirs. */
export const connectWords = ({ vendor, file }: Pick<HookRow, 'vendor' | 'file'>): { readonly title: string; readonly facts: readonly string[]; readonly file: string; readonly then: string } => ({
  title: tr`讓辦公室看到別的視窗裡的 ${NAMES[vendor]}？`,
  file,
  facts: [
    vendor === 'grok' ? tr`會新增上面這個檔案，不動到別的。` : tr`會在上面這個檔案加幾行。原本的內容都留著，也先在旁邊複製一份。`,
    tr`只記下他在哪個專案、做哪一類的事。你打的字、指令和檔案內容都不記。`,
    tr`紀錄只留在這台電腦，一星期後自己清掉。隨時可以拿掉。`,
  ],
  then: vendor === 'gpt' ? tr`接上以後，還要在 Codex 裡輸入 /hooks，選擇信任，才會開始。` : tr`已經開著的視窗可能要重開，才會開始。`,
});

export const FAILED: Readonly<Record<'on' | 'off', string>> = { on: tr`沒有接上，那個檔案沒有變。等一下再試一次。`, off: tr`沒有拿掉，那個檔案沒有變。等一下再試一次。` };
