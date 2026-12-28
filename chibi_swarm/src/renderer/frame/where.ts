import { z } from 'zod';

/**
 * Where in the app the person is, over the page being opened anew, as it is for another language: until the window
 * closes. A window that is opened begins in the office.
 */
export const Where = z.strictObject({
  /** The page on the office's back, and whether the office is turned over to it. */
  page: z.enum(['board', 'setup', 'looks']),
  turned: z.boolean(),
  /** What of the help lies over it; `alone`: the office was turned over for the help. */
  help: z.strictObject({ tab: z.enum(['first', 'questions', 'papers', 'about']), alone: z.boolean() }).nullable(),
});
export type Where = z.infer<typeof Where>;

export function parseWhere(text: string | null): Where | null {
  try {
    return Where.parse(JSON.parse(text ?? ''));
  } catch {
    return null;
  }
}

/** Under this name it is kept while the page is opened anew. */
const WHERE_KEY = 'chibi.where';
export function whereWas(): Where | null {
  try {
    return parseWhere(sessionStorage.getItem(WHERE_KEY));
  } catch {
    return null;
  }
}
export function keepWhere(where: Where): void {
  try {
    sessionStorage.setItem(WHERE_KEY, JSON.stringify(where));
  } catch {
    // Not kept: the page begins in the office.
  }
}
