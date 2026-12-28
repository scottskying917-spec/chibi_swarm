import type { TaskKind } from '../contracts/activity.ts';
import { tr } from '../words/tr.ts';

/** What the label of a helper says of the sort of work it is on, in the app's own words. */
const SAYS: Readonly<Record<TaskKind, string>> = {
  review: tr`幫忙檢查`,
  test: tr`跑測試`,
  mend: tr`修問題`,
  plan: tr`規劃做法`,
  picture: tr`處理圖片`,
  text: tr`整理文字`,
  make: tr`動手做`,
  find: tr`找資料`,
};
export const taskWords = (kind: TaskKind): string => SAYS[kind];
