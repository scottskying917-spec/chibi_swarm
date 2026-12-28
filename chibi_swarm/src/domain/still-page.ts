/**
 * A page of the web made fit to be looked at in the app: how it looks stays, and what could run, fetch or lead anywhere
 * is taken out. The page is read tag by tag and written anew from what was understood of it. That is the first of three
 * walls: where it is shown nothing may run (`sandbox`), its own policy lets nothing be fetched, and the window's
 * programs cannot reach the network at all.
 */

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
/** What was a link still looks like one, unless the page says otherwise. */
const LINKS = '<style>:where([data-was-link]){color:#0645ad;text-decoration:underline}</style>';

/** Taken out with all that is in them. */
const GONE = new Set(['script', 'iframe', 'frameset', 'object', 'applet', 'portal', 'fencedframe', 'xmp', 'noembed', 'noframes', 'plaintext']);
/** Taken out, and what is in them stays. */
const BARE = new Set(['frame', 'embed', 'form', 'base', 'link', 'meta', 'noscript', 'animate', 'animatemotion', 'animatetransform', 'set']);
/** What they hold is letters and no tags. */
const LETTERS = new Set(['title', 'textarea', 'style']);
/** What a tag can say that has something run, sent or fetched, or takes the keyboard. */
const TOLD_OUT = /^(?:on.*|srcdoc|srcset|imagesrcset|action|formaction|ping|poster|background|data|manifest|http-equiv|target|autofocus|autoplay)$/;
const NAME = /^[a-z_:][\w:.-]*$/;

type Said = readonly [name: string, value: string | null];

/** What a tag may go on saying: a picture that is in the page itself, and what a drawing takes from another part of it. */
function mayStay(tag: string, [name, value]: Said): boolean {
  if (!NAME.test(name) || TOLD_OUT.test(name)) return false;
  if (name === 'src') return /^data:image\//i.test(value ?? '');
  if (name === 'href' || name === 'xlink:href') return tag !== 'a' && tag !== 'area' && /^(?:#|data:image\/)/i.test(value ?? '');
  return true;
}

/** The tag that begins at `from` (after its name): what it says, and where it is over; null: it is not over before the page is. */
function readTag(html: string, from: number): { readonly said: readonly Said[]; readonly end: number } | null {
  const said: Said[] = [];
  let at = from;
  const skip = (of: RegExp): void => {
    of.lastIndex = at;
    at += of.exec(html)![0].length;
  };
  for (;;) {
    skip(/[\s/]*/y);
    if (at >= html.length) return null;
    if (html[at] === '>') return { said, end: at + 1 };
    const begun = at;
    at++;
    skip(/[^\s/>=]*/y);
    const name = html.slice(begun, at).toLowerCase();
    const after = at;
    skip(/\s*/y);
    if (html[at] !== '=') {
      at = after;
      said.push([name, null]);
      continue;
    }
    at++;
    skip(/\s*/y);
    const mark = html[at];
    if (mark === '"' || mark === "'") {
      const over = html.indexOf(mark, at + 1);
      if (over === -1) return null;
      said.push([name, html.slice(at + 1, over)]);
      at = over + 1;
    } else {
      const value = at;
      skip(/[^\s>]*/y);
      said.push([name, html.slice(value, at)]);
    }
  }
}

const written = (tag: string, said: readonly Said[]): string => {
  const stays = said.filter((one, at) => mayStay(tag, one) && said.findIndex(([name]) => name === one[0]) === at);
  const link = tag === 'a' && said.some(([name]) => name === 'href') ? ' data-was-link' : '';
  return `<${tag}${stays.map(([name, value]) => (value === null ? ` ${name}` : ` ${name}="${value.replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`)).join('')}${link}>`;
};

/** Where what stands at `at` and is neither a tag nor letters is over: a comment, or what is said to the reader of the page. */
function pastRemark(html: string, at: number): number {
  if (!html.startsWith('<!--', at)) {
    const over = html.indexOf('>', at);
    return over === -1 ? html.length : over + 1;
  }
  const over = /^<!--(?:-?>)/.exec(html.slice(at, at + 6));
  if (over !== null) return at + over[0].length;
  const end = /--!?>/g;
  end.lastIndex = at + 4;
  return end.exec(html) === null ? html.length : end.lastIndex;
}

/** The page as it is shown, to be put into a frame that lets nothing run. */
export function stillPage(html: string): string {
  const out: string[] = [];
  let at = 0;
  while (at < html.length) {
    const next = html.indexOf('<', at);
    if (next === -1) {
      out.push(html.slice(at));
      break;
    }
    out.push(html.slice(at, next));
    at = next;
    const closes = html[at + 1] === '/';
    const from = at + (closes ? 2 : 1);
    if (!/[a-z]/i.test(html[from] ?? '')) {
      if (closes || html[from] === '!' || html[from] === '?') at = pastRemark(html, at);
      else {
        out.push('&lt;');
        at++;
      }
      continue;
    }
    const name = /[^\s/>]+/y;
    name.lastIndex = from;
    const tag = name.exec(html)![0].toLowerCase();
    const read = readTag(html, name.lastIndex);
    if (read === null) break;
    at = read.end;
    const known = /^[a-z][\w:-]*$/.test(tag);
    if (closes) {
      if (known && !GONE.has(tag) && !BARE.has(tag)) out.push(`</${tag}>`);
      continue;
    }
    if (!GONE.has(tag) && !LETTERS.has(tag)) {
      if (known && !BARE.has(tag)) out.push(written(tag, read.said));
      continue;
    }
    const end = new RegExp(`</${tag}(?=[\\s/>])`, 'gi');
    end.lastIndex = at;
    const over = end.exec(html)?.index ?? html.length;
    if (LETTERS.has(tag)) out.push(written(tag, read.said), html.slice(at, over).replace(/</g, tag === 'style' ? '\\3c ' : '&lt;'), `</${tag}>`);
    at = over;
    if (at < html.length) at = readTag(html, at + tag.length + 2)?.end ?? html.length;
  }
  return `${/^\s*<!doctype html/i.test(html.replace(/^\uFEFF/, '')) ? '<!doctype html>' : ''}<meta http-equiv="Content-Security-Policy" content="${POLICY}">${LINKS}${out.join('')}`;
}
