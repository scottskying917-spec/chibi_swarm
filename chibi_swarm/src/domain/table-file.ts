import type { FileTable } from '../contracts/file-look.ts';

/** Tables as programs write them into a file of words: a line for each row, and a comma, a semicolon or a tab between its cells. */

/** So much of one is shown. */
export const ROWS_MOST = 2000;
export const COLUMNS_MOST = 60;

/** What stands between the cells: of the three, the one the first line has the most of outside quotation marks. */
function dividerOf(text: string): string {
  const counts = new Map([',', ';', '\t'].map((one) => [one, 0]));
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === '\n' || c === '\r')) break;
    else if (!quoted && counts.has(c)) counts.set(c, counts.get(c)! + 1);
  }
  return [...counts].reduce((most, one) => (one[1] > most[1] ? one : most))[0];
}

/**
 * The table in `text`; its first line is what the columns are called. A cell in quotation marks can hold anything, also
 * the end of a line, and a quotation mark written twice. A mark that nothing closes is a letter like any other.
 * `tabs`: the file's name says that tabs are between the cells.
 */
export function readTable(text: string, tabs = false): FileTable {
  const whole = text.replace(/^\uFEFF/, '');
  const divider = tabs ? '\t' : dividerOf(whole);
  const kept: string[][] = [];
  let [rows, columns, at] = [0, 0, 0];
  /** The last quotation mark there is: one that opens a cell after it closes nowhere. */
  const lastMark = whole.lastIndexOf('"');
  while (at < whole.length) {
    const row: string[] = [];
    let width = 0;
    for (;;) {
      let cell = '';
      if (whole[at] === '"') {
        let from = at + 1;
        let read = '';
        while (from <= lastMark) {
          const mark = whole.indexOf('"', from);
          read += whole.slice(from, mark);
          from = mark + 1;
          if (whole[from] !== '"') {
            [cell, at] = [read, from];
            break;
          }
          read += '"';
          from++;
        }
      }
      const begun = at;
      while (at < whole.length && whole[at] !== divider && whole[at] !== '\n' && whole[at] !== '\r') at++;
      cell += whole.slice(begun, at);
      width++;
      if (width <= COLUMNS_MOST) row.push(cell);
      if (whole[at] !== divider) break;
      at++;
    }
    at += whole.startsWith('\r\n', at) ? 2 : 1;
    // A line with nothing in it is no row.
    if (width === 1 && row[0] === '') continue;
    columns = Math.max(columns, width);
    if (rows <= ROWS_MOST) kept.push(row);
    rows++;
  }
  const [head = [], ...shown] = kept;
  const wide = Math.min(columns, COLUMNS_MOST);
  const full = (row: readonly string[]): readonly string[] => (row.length === wide ? row : [...row, ...Array.from({ length: wide - row.length }, () => '')]);
  return { head: full(head), rows: shown.map(full), moreRows: Math.max(0, rows - 1 - ROWS_MOST), moreColumns: columns - wide };
}
