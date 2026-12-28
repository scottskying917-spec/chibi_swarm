import { tr } from '../words/tr.ts';

/** How long something took, or has been going on, to the second. */
export function lengthWords(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return tr`${seconds} 秒`;
  return seconds % 60 === 0 ? tr`${seconds / 60} 分鐘` : tr`${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
}
