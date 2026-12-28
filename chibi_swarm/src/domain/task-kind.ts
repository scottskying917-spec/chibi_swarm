import { TASK_KINDS, type TaskKind } from '../contracts/activity.ts';

/**
 * What sort of work a helper is sent out for, by the few words the model calls its task by. It is all that is kept of
 * those words where they come from outside the app: a list of this app's own, so that nothing private can be in it.
 *
 * The words are looked for in the three languages the app speaks. Of several the first in the sentence counts: what is
 * to be done is said before what it is to be done to. (In Japanese the other way round, so its words are the clear ones.)
 */
const WORDS: Readonly<Record<TaskKind, RegExp>> = {
  review: /\b(?:re-?view|audit|critique|proof-?read|double-check|second opinion)|審查|審核|審閱|檢查|核對|校對|レビュー|見直|チェック|確認/i,
  test: /\b(?:tests?|testing|verif(?:y|ies)|validate|benchmark)\b|測試|驗證|試跑|テスト|検証/i,
  mend: /\b(?:fix|debug|diagnos|repair|troubleshoot|bugs?\b)|修正|修復|修好|除錯|找出原因|直す|デバッグ/i,
  plan: /\b(?:plan|design|architect|outline|propose|brainstorm)|規劃|計畫|設計|構想|計画|企画/i,
  picture: /\b(?:draw|images?\b|pictures?\b|icons?\b|illustrat|photos?\b|screenshot)|圖片|照片|畫圖|插圖|截圖|画像|写真|イラスト/i,
  text: /\b(?:translat|summari[sz]|draft|document|write (?:up|an? )|article|report\b)|翻譯|整理|摘要|文件|文章|報告|翻訳|要約|まとめ/i,
  make: /\b(?:implement|build|add|creat|refactor|writ|updat|port|migrat|convert|chang|remov|renam|make)|實作|新增|製作|建立|改寫|撰寫|更新|実装|追加|作成|作る|変更/i,
  find: /\b(?:explor|search|find|look|research|investigat|read|check|analy|gather|collect|list|locat|map|compar|inspect|scan|trac)|搜尋|尋找|查|找|研究|調查|分析|比較|收集|探す|調べ|調査|検索/i,
};

/** The sort of work these words are for, or null where none of them says. */
export function taskKindOf(words: string | null): TaskKind | null {
  if (words === null) return null;
  // A task is called by a few words; what is longer is a text, of which nothing need be known.
  const said = words.slice(0, 200);
  let best: { readonly kind: TaskKind; readonly at: number } | null = null;
  for (const kind of TASK_KINDS) {
    const at = said.search(WORDS[kind]);
    if (at !== -1 && (best === null || at < best.at)) best = { kind, at };
  }
  return best?.kind ?? null;
}
