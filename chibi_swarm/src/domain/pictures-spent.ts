/** The allowance for making pictures: it is counted apart from the rest, and that it is used up is told in words alone. */

/** Words for an allowance that is used up, as the tools for making pictures have them, and as a model tells of them. */
const SPENT = /quota|resource.?exhausted|\b429\b|exhausted your capacity|rate.?limit|usage limit|額度|配額|配额|利用枠|クォータ/i;
const PARTS: readonly (readonly [RegExp, number])[] = [
  [/(\d+)\s*(?:d(?:ays?)?\b|d(?=\d)|天|日間)/i, 86_400],
  [/(\d+)\s*(?:h(?:(?:ou)?rs?)?\b|h(?=\d)|個?小時|个?小时|時間)/i, 3600],
  [/(\d+)\s*(?:m(?:in(?:ute)?s?)?\b|m(?=\d)|分)/i, 60],
  [/(\d+)\s*(?:s(?:ec(?:ond)?s?)?\b|秒)/i, 1],
];
/**
 * What a model that ended without a picture said of its allowance for making them; null: nothing. Its tool is often one
 * it has another model use, so that nothing but its own words tells. `until`: when it can go on, where they say after how long.
 */
export const picturesSpent = (words: string, now: number): Spent | null => (SPENT.test(words) ? backAfter(words, now) : null);
export type Spent = { readonly until?: string };
/** When it is back, by words that tell of it. */
export function backAfter(words: string, now: number): Spent {
  for (const { index } of words.matchAll(/reset|again|available|恢復|重置|補滿|恢复|リセット|回復/gi)) {
    // In the words about it, and a little before them: 「4 小時 29 分後恢復」.
    const near = words.slice(Math.max(0, index - 30), index + 60);
    const seconds = PARTS.reduce((sum, [part, each]) => sum + Number(part.exec(near)?.[1] ?? 0) * each, 0);
    if (seconds > 0 && seconds <= 40 * 86_400) return { until: new Date(now + seconds * 1000).toISOString() };
  }
  return {};
}
