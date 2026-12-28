/**
 * What a vendor's program sends, looked at field by field. Nothing in it is taken for granted: a field that is missing
 * or of another kind reads as nothing, so no message can bring an adapter down.
 */
export type Json = { readonly [key: string]: unknown };

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
/** `value` as an object; one with no fields when it is none. */
export const obj = (value: unknown): Json => (isObject(value) ? value : {});
export const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
/** A text with something in it, else null. */
export const str = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
export const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** The JSON object a line holds; null when it holds none. */
export function objectIn(line: string): Json | null {
  try {
    const value: unknown = JSON.parse(line);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}
