/**
 * Which pictures a start asks the stage to load: `all`, or `i/n` for every n-th key starting at the i-th.
 * Anything else, a missing value included, loads none.
 */
export function pickPictures(keys: readonly string[], load: string | null): string[] {
  if (load === 'all') return [...keys];
  const match = /^(\d+)\/(\d+)$/.exec(load ?? '');
  if (!match) return [];
  const start = Number(match[1]);
  const every = Number(match[2]);
  return start < every ? keys.filter((_, at) => at % every === start) : [];
}
