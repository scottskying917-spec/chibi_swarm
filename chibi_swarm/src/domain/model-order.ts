import type { ModelChoice } from '../contracts/vendor-state.ts';

/** Which of a vendor's models are the newest, told from their ids alone: `claude-opus-5-6` is one of `claude opus`, of version 5.6. */

/** The words of an id without its numbers, and the numbers. A day it was made on is neither. */
function kindOf(id: string): { readonly family: string; readonly version: readonly number[] } {
  const parts = id.toLowerCase().split(/[-_:.]+/).filter((part) => part !== '' && !/^\d{8}$/.test(part));
  const isNumber = (part: string): boolean => /^\d{1,3}$/.test(part);
  return { family: parts.filter((part) => !isNumber(part)).join(' '), version: parts.filter(isNumber).map(Number) };
}
/** Whether version `a` came before version `b`: 5.5 before 5.6, and 5 before 5.1. */
const before = (a: readonly number[], b: readonly number[]): boolean => {
  const at = Math.max(a.length, b.length);
  for (let i = 0; i < at; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
};

/** Whether there is a newer one of its kind among `models`. */
export function isOlder(id: string, models: readonly Pick<ModelChoice, 'id'>[]): boolean {
  const { family, version } = kindOf(id);
  return models.some((other) => {
    const one = kindOf(other.id);
    return one.family === family && before(version, one.version);
  });
}

/** The newest of each kind first, then the older ones; within both, as the vendor has them. */
export function newestFirst<T extends Pick<ModelChoice, 'id'>>(models: readonly T[]): T[] {
  const older = (one: T): boolean => isOlder(one.id, models);
  return [...models.filter((one) => !older(one)), ...models.filter(older)];
}
