/** A passage of the conversation that the person takes up again in what they write (「回覆這段」): lines that begin with `> `, as in any letter. */

/** So much of it at most, in characters. */
export const QUOTE_MOST = 2000;

/** The passage as such lines, cut where it is too long; empty where there is nothing in it. */
export function quoteOf(passage: string): string {
  const all = [...passage.replace(/\n{3,}/g, '\n\n').trim()];
  const text = all.length <= QUOTE_MOST ? all.join('') : `${all.slice(0, QUOTE_MOST - 1).join('').trimEnd()}…`;
  return text === '' ? '' : text.split('\n').map((line) => `> ${line}`.trimEnd()).join('\n');
}

const QUOTED = /^>(?: |$)/;
/** What the person said, in parts, each a quote or their own words: without the signs, and without the empty lines that only keep the two apart. */
export function saidParts(text: string): readonly { readonly isQuote: boolean; readonly text: string }[] {
  const parts: { isQuote: boolean; lines: string[] }[] = [];
  for (const line of text.split('\n')) {
    const isQuote = QUOTED.test(line);
    if (parts.at(-1)?.isQuote !== isQuote) parts.push({ isQuote, lines: [] });
    parts.at(-1)!.lines.push(isQuote ? line.replace(QUOTED, '') : line);
  }
  return parts.length === 1 && !parts[0]!.isQuote ? [{ isQuote: false, text }] : parts.map(({ isQuote, lines }) => ({ isQuote, text: lines.join('\n').replace(/^\n+|\n+$/g, '') })).filter((part) => part.text !== '');
}
