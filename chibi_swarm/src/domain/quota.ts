import type { Vendor } from '../contracts/activity.ts';
import { NAMES } from './name-tags.ts';
import { tr } from '../words/tr.ts';

/**
 * What is left of a tool's allowance, as the bar in the top bar shows it: a whole percent from 0 to 100, how the
 * character in the bar's circle looks at that number, which picture shows it, and what the bar says of itself.
 */
export type QuotaMood = 'lively' | 'fine' | 'poor' | 'out';

/** Each look in a few words, for the one who has the bar read out and for its hint. */
export const QUOTA_WORDS: Readonly<Record<QuotaMood, string>> = { lively: tr`活力滿滿`, fine: tr`狀況良好`, poor: tr`快沒額度了`, out: tr`額度用完` };

/** What is left as a whole percent: rounded, and never under 0 or over 100. */
export function quotaLeft(left: number): number {
  return Math.min(Math.max(Math.round(left), 0), 100);
}

/** How the character looks with what is left: lively when all is left, fine from 50, poor from 1, fainted at none. */
export function quotaMood(left: number): QuotaMood {
  const whole = quotaLeft(left);
  if (whole === 100) return 'lively';
  if (whole >= 50) return 'fine';
  if (whole >= 1) return 'poor';
  return 'out';
}

/** What a picture of the circle is called: whose it is, and the look. */
export type QuotaPictureName = `${Vendor}-${QuotaMood}`;

/** The name of the picture of the character in that look: each of the four characters has its four. */
export function quotaPicture(vendor: Vendor, mood: QuotaMood): QuotaPictureName {
  return `${vendor}-${mood}`;
}

/** What one bar says of itself: the name, what is left and the look's words, or, with no number, that it is not connected yet. */
export function quotaSaid(vendor: Vendor, left: number | null): string {
  if (left === null) return tr`${NAMES[vendor]}，尚未連接`;
  return tr`${NAMES[vendor]}，剩餘 ${quotaLeft(left)}%，${QUOTA_WORDS[quotaMood(left)]}`;
}
