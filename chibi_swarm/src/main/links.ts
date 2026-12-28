/** The address to open for one the page asks for, as the system is to be given it, or null when it is none to open: only a page of the web, with no name or password in it and nothing hidden. */
export function linkToOpen(asked: string): string | null {
  // An address is read with these left out, or shown in another order by them: what was seen would not be what is opened.
  if (/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/.test(asked)) return null;
  const url = URL.parse(asked);
  return url !== null && (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname !== '' && url.username === '' && url.password === '' ? url.href : null;
}
