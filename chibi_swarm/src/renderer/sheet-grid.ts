/**
 * The grid a contact sheet of `count` square cells takes inside `width` x `height`: how many columns, and a cell's side.
 * Every row fits: the side is the largest whole number that lets all the columns and all the rows in.
 */
export function sheetGrid(count: number, width: number, height: number): { columns: number; side: number } {
  const cells = Math.max(1, count);
  const columns = Math.max(1, Math.ceil(Math.sqrt((cells * width) / height)));
  const rows = Math.ceil(cells / columns);
  return { columns, side: Math.max(1, Math.floor(Math.min(width / columns, height / rows))) };
}
