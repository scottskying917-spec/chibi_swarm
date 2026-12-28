import { tr } from '../words/tr.ts';

/**
 * What a model writes, as a tree of data: the page draws it from this and never as HTML. It reads the markdown the
 * models use and leaves everything else as the words it is. The time it takes grows with the length of the text and
 * no faster, whatever is in it.
 */

export type Inline =
  | { readonly is: 'text'; readonly text: string }
  | { readonly is: 'break' }
  | { readonly is: 'code'; readonly text: string }
  | { readonly is: 'strong' | 'em'; readonly in: readonly Inline[] }
  /** `url`: an `http` or `https` address, whole. */
  | { readonly is: 'link'; readonly url: string; readonly in: readonly Inline[] }
  /** A link to a file (`fileNamed`). `place`: where, as it was written; nothing says that there is one. */
  | { readonly is: 'file'; readonly place: string; readonly in: readonly Inline[] }
  /** A picture that lies on this computer, or a film (`namesFilm`). `path`: its place as it was written; nothing says that there is one. */
  | { readonly is: 'picture'; readonly path: string; readonly name: string };

export type Block =
  | { readonly is: 'paragraph'; readonly in: readonly Inline[] }
  | { readonly is: 'heading'; readonly level: number; readonly in: readonly Inline[] }
  | { readonly is: 'code'; readonly text: string }
  | { readonly is: 'list'; readonly start: number | null; readonly items: readonly (readonly Block[])[] }
  | { readonly is: 'quote'; readonly in: readonly Block[] }
  | { readonly is: 'table'; readonly head: readonly (readonly Inline[])[]; readonly rows: readonly (readonly (readonly Inline[])[])[] }
  | { readonly is: 'rule' };

/** How deep lists and quotes, and marks inside marks, may go: what is deeper stays as it was written. */
const DEEPEST = 8;
const URL_MOST = 2000;
/** No name of a host is longer. */
const HOST_MOST = 253;

// Inside a line.

type EmphasisMark = '*' | '**' | '_' | '__';
type Mark = EmphasisMark | '[' | '![';
/** A mark that may turn out to begin something, and where it stands in what has been read. */
type Opened = { readonly mark: Mark; readonly at: number; readonly startsWord: boolean };

const SPACE = /\s/;
const WORD = /[A-Za-z0-9]/;
const ESCAPABLE = /[!-/:-@[-`{-~]/;
/** Where an address written by itself ends: at a space, or at what no address holds. */
const ENDS_ADDRESS = /[\s<>"`|\\^{}]/;
/**
 * These stand around an address as well as in it. After its host they are part of it where it goes on right after a mark,
 * and in its query where brackets come in pairs. An `'s` with an English word after it is the sentence's own.
 */
const MAY_END_ADDRESS = /['*[\]]/;
const MARK_INSIDE = /['*](?!s [A-Za-z])(?=[A-Za-z0-9/])/y;
const PAIR_INSIDE = /\[[\w.,:~%-]*\]/y;
const PLAIN = /[!-~]/;
const LETTER = /[\p{L}\p{M}\p{N}]/u;
/**
 * Where the address that begins at `at` ends. Letters that are not English are part of it where they begin a piece of
 * it (`/報告`, `=台北`), and up to the end of that run; right after an English letter or a figure they are the sentence
 * going on (`https://a.com/x的說明`). Chinese marks always end it.
 */
function addressEnd(text: string, at: number): number {
  let end = at;
  let foreign = false;
  let isPastHost = false;
  let isQuery = false;
  const host = text.indexOf('//', at) + 2;
  while (end < text.length && !ENDS_ADDRESS.test(text[end]!)) {
    const c = text[end]!;
    if (MAY_END_ADDRESS.test(c)) {
      const inside = c === '[' ? PAIR_INSIDE : MARK_INSIDE;
      inside.lastIndex = end;
      const length = (c === '[' ? isQuery : isPastHost) ? (inside.exec(text)?.[0].length ?? 0) : 0;
      if (length === 0) break;
      foreign = false;
      end += length;
      continue;
    }
    if (end >= host && /[/?#]/.test(c)) isPastHost = true;
    if (c === '?') isQuery = true;
    const letter = String.fromCodePoint(text.codePointAt(end)!);
    if (PLAIN.test(letter)) foreign = false;
    else if (!LETTER.test(letter) || !(foreign || !WORD.test(text[end - 1]!))) break;
    else foreign = true;
    end += letter.length;
  }
  return end;
}

/** A host with nothing after it; and letters of another script that go on, over a dot, as a name does (`中文.tw`). */
const HOST_ALONE = /^https?:\/\/[^/?#]*$/i;
const NAME_GOES_ON = /^[^\x00-\x7f][\p{L}\p{M}\p{N}-]*\.[\p{L}\p{N}]/u;
/**
 * Whether what stands right after an address may be more of its host's name: nobody can tell where the name ends then,
 * and a link to the part before would lead to another place than the one that is written.
 */
const hostUnclear = (written: string, text: string, end: number): boolean => HOST_ALONE.test(written) && LETTER.test(String.fromCodePoint(text.codePointAt(end) ?? 32)) && NAME_GOES_ON.test(text.slice(end, end + HOST_MOST));

/** The whole address of a link when it is one the app opens: with a name or a password in it, it never does (`main/links.ts`). */
export function webAddress(written: string): string | null {
  if (!/^https?:\/\//i.test(written)) return null;
  try {
    const { href, username, password } = new URL(written);
    return href.length <= URL_MOST && username === '' && password === '' ? href : null;
  } catch {
    return null;
  }
}

/** Whether a file's name says that it is a film. */
export const namesFilm = (path: string): boolean => /\.(?:mp4|m4v|mov|webm)$/i.test(path);
/**
 * The place of a picture or a film on this computer, in the brackets after its name: a whole path, one from the project's
 * folder, or a `file:` address, with spaces in it if they are there, and brackets that come in pairs. It is longer than none can be.
 */
const PICTURE_PLACE = /^\((?:<([^<>\n]+)>|((?:[^\n()]|\([^\n()]*\))+?\.(?:png|jpe?g|webp|gif|mp4|m4v|mov|webm)))(?: "[^"\n]*")?\)/i;
const PLACE_MOST = 1100;
/** The same for any other file: what stands in the brackets is looked at after that. */
const FILE_PLACE = /^\((?:<([^<>\n]+)>|((?:[^\n()]|\([^\n()]*\))+?))(?: "[^"\n]*")?\)/;
/** A name for what an address goes by, as `https:`; the one letter of a drive is none. */
const HAS_SCHEME = /^(?!file:)[a-z][a-z0-9+.-]+:/i;
/** The last part of a path. */
const fileName = (path: string): string => path.split(/[\\/]/).at(-1) || path;

/** How the names of files end that a project is likely to have. Many a `name.part` in the words of a program is no file. */
const FILE_END =
  '(?:txt|text|md|markdown|csv|tsv|html?|pdf|png|jpe?g|gif|webp|svg|bmp|ico|heic|mp[34]|m4[av]|mov|webm|wav|ogg|docx?|xlsx?|pptx?|od[tsp]|rtf|zip|7z|rar|jsonl?|json5|ya?ml|toml|ini|cfg|conf|log|xml|sql|sqlite|css|scss|less|[cm]?[jt]sx?|vue|svelte|py|ipynb|rb|php|java|kt|swift|go|rs|c|h|cc|cpp|hpp|cs|sh|bat|cmd|ps1|lua|dart|pem)';
/** A path that ends so, or in a file of settings that begins with a dot, and after it the line in it that is meant, or the part. */
const NAMES_FILE = new RegExp(`^(.*[^\\\\/]\\.${FILE_END}|(?:.*[\\\\/])?\\.env(?:\\.[\\w-]+)?)(?::\\d+(?:[:-]\\d+)*|#[^\\\\/]*)?$`, 'i');
/** How a whole path on this computer begins, the one place where a colon stands. */
const DRIVE = /^(?:file:\/{3})?(?:\/?[a-z]:(?=[\\/]))?/i;
/** What no path has in it after that, and how one on another computer begins, or what a program is told beside its name. */
const NO_PATH = /[<>"|?*:\n]|^[\\/]{2}|^-/;
/** Names of what a program does that end as files do. */
const NO_FILES = /^(?:console|math|np|logger|process)\.(?:log|h|c)$/i;
/** The file that is meant by a place as it was written, without the line in it; null: it names none. */
export function fileNamed(written: string): string | null {
  const path = written.length > PLACE_MOST ? undefined : NAMES_FILE.exec(written)?.[1];
  return path === undefined || NO_PATH.test(path.replace(DRIVE, '')) || NO_FILES.test(path) ? null : path;
}
/** How a command about a file begins, or that something is told it. */
const COMMAND = /^(?:cat|cd|cp|curl|del|echo|ffmpeg|git|go|java|ls|mv|n?px|node|npm|open|php|pip3?|pnpm|pwsh|py|python3?|rm|ruby|sh|bash|start|touch|type|yarn) | -/;
/** Whether what stands in marks of code names a file and is no command about one (`node a.js`). */
export const isFileCode = (code: string): boolean => fileNamed(code) !== null && !COMMAND.test(code);

const depthOf = (nodes: readonly Inline[], depths: WeakMap<Inline, number>): number => nodes.reduce((deepest, node) => Math.max(deepest, depths.get(node) ?? 0), 0);
/** The same words with nothing in them that can be pressed: a link or a picture inside a link is only its words. */
const unlinked = (nodes: readonly Inline[]): Inline[] => nodes.flatMap((node): readonly Inline[] => (node.is === 'link' || node.is === 'file' ? node.in : node.is === 'picture' ? [{ is: 'text', text: node.name }] : 'in' in node ? [{ ...node, in: unlinked(node.in) }] : [node]));
/** Words side by side as one. */
function joined(nodes: readonly Inline[]): Inline[] {
  const out: Inline[] = [];
  let words: string[] = [];
  const settle = (): void => {
    const text = words.join('');
    words = [];
    if (text !== '') out.push({ is: 'text', text });
  };
  for (const node of nodes) {
    if (node.is === 'text') words.push(node.text);
    else {
      settle();
      out.push(node);
    }
  }
  settle();
  return out;
}

/** For each length of a run of backticks, where the runs of that length stand. */
function backticks(text: string): ReadonlyMap<number, number[]> {
  const runs = new Map<number, number[]>();
  for (const { 0: run, index } of text.matchAll(/`+/g)) {
    const found = runs.get(run.length);
    if (found === undefined) runs.set(run.length, [index]);
    else found.push(index);
  }
  for (const places of runs.values()) places.reverse();
  return runs;
}

/** `coming`: more of these words may follow, so a mark at a word's start that nothing has closed yet is taken for closed at the end. */
function inlines(text: string, coming: boolean): Inline[] {
  const out: Inline[] = [];
  const opened: Opened[] = [];
  const places: Record<Mark, number[]> = { '*': [], '**': [], _: [], __: [], '[': [], '![': [] };
  const depths = new WeakMap<Inline, number>();
  const runs = backticks(text);
  let at = 0;
  let plainFrom = 0;
  const settle = (): void => {
    if (at > plainFrom) out.push({ is: 'text', text: text.slice(plainFrom, at) });
  };
  const open = (mark: Mark, startsWord: boolean): void => {
    places[mark].push(opened.length);
    opened.push({ mark, at: out.length, startsWord });
    out.push({ is: 'text', text: mark });
  };
  /** Forgets every mark opened from `index` on: what is not closed by now stays as it was written. */
  const forget = (index: number): void => {
    while (opened.length > index) places[opened.pop()!.mark].pop();
  };
  const wrap = (from: number, made: (within: readonly Inline[]) => Inline | null): boolean => {
    const within = joined(out.slice(from + 1));
    const depth = depthOf(within, depths) + 1;
    const node = depth > DEEPEST ? null : made(within);
    if (node === null) return false;
    out.length = from;
    out.push(node);
    depths.set(node, depth);
    return true;
  };
  const close = (mark: EmphasisMark): void => {
    const index = places[mark].at(-1)!;
    const from = opened[index]!.at;
    forget(index);
    if (wrap(from, (within) => ({ is: mark.length === 2 ? 'strong' : 'em', in: within }))) return;
    // Too deep: whatever was opened around it would be deeper still.
    forget(0);
    out.push({ is: 'text', text: mark });
  };

  while (at < text.length) {
    const c = text[at]!;
    if (c === '\\' && at + 1 < text.length && ESCAPABLE.test(text[at + 1]!)) {
      settle();
      out.push({ is: 'text', text: text[at + 1]! });
      plainFrom = at += 2;
    } else if (c === '\n') {
      settle();
      out.push({ is: 'break' });
      plainFrom = at += 1;
    } else if (c === '`') {
      let end = at;
      while (text[end] === '`') end += 1;
      const later = runs.get(end - at) ?? [];
      while (later.length > 0 && later.at(-1)! < end) later.pop();
      const closed = later.at(-1);
      if (closed === undefined && !coming) at = end;
      else {
        settle();
        const inner = text.slice(end, closed ?? text.length).replace(/\n/g, ' ');
        const words = inner.startsWith(' ') && inner.endsWith(' ') && inner.trim() !== '' ? inner.slice(1, -1) : inner;
        if (words !== '') out.push({ is: 'code', text: words });
        plainFrom = at = closed === undefined ? text.length : closed + (end - at);
      }
    } else if (c === '*' || c === '_') {
      let end = at;
      while (text[end] === c) end += 1;
      const [before, after] = [text[at - 1] ?? ' ', text[end] ?? ' '];
      let left = end - at;
      // Inside a word an underline is part of a name.
      const canClose = !SPACE.test(before) && (c === '*' || !WORD.test(after));
      const canOpen = !SPACE.test(after) && (c === '*' || !WORD.test(before));
      settle();
      if (left > 3) out.push({ is: 'text', text: text.slice(at, end) });
      else {
        const [one, two] = c === '*' ? (['*', '**'] as const) : (['_', '__'] as const);
        while (left > 0 && canClose) {
          const [single, double] = [places[one].at(-1) ?? -1, left >= 2 ? (places[two].at(-1) ?? -1) : -1];
          if (single < 0 && double < 0) break;
          const mark = double > single ? two : one;
          close(mark);
          left -= mark.length;
        }
        // At the very end of words still coming, a mark is not there to be seen: what it is shows with the next ones.
        if (coming && end === text.length) left = 0;
        while (left > 0) {
          const mark = left >= 2 ? two : one;
          if (canOpen) open(mark, !WORD.test(before));
          else out.push({ is: 'text', text: mark });
          left -= mark.length;
        }
      }
      plainFrom = at = end;
    } else if (c === '[' || (c === '!' && text[at + 1] === '[')) {
      settle();
      const mark = c === '[' ? '[' : '![';
      open(mark, true);
      plainFrom = at += mark.length;
    } else if (c === ']' && (places['['].length > 0 || places['!['].length > 0)) {
      settle();
      const index = Math.max(places['['].at(-1) ?? -1, places['!['].at(-1) ?? -1);
      const { mark, at: from } = opened[index]!;
      // A film is told of by a link as well: Grok's own tool has it do so.
      if (text[at + 1] === '(') {
        const rest = text.slice(at + 1, at + 1 + PLACE_MOST);
        const [whole = '', set, bare] = PICTURE_PLACE.exec(rest) ?? [];
        const path = (set ?? bare ?? '').trim();
        // Its place is still being written.
        const begun = mark === '![' && whole === '' && coming && rest.length < PLACE_MOST && !/[\n)]/.test(rest);
        if (begun || (path !== '' && !HAS_SCHEME.test(path) && (mark === '![' || namesFilm(path)))) {
          forget(index);
          const name = inlineWords(unlinked(out.slice(from + 1))).trim();
          places[mark].length = 0;
          out.length = from;
          out.push(begun ? { is: 'text', text: name } : { is: 'picture', path, name: name === '' ? fileName(path) : name });
          plainFrom = at += begun ? text.length - at : whole.length + 1;
          continue;
        }
        const [all = '', apart, open] = mark === '[' ? (FILE_PLACE.exec(rest) ?? []) : [];
        const place = (apart ?? open ?? '').trim();
        if (fileNamed(place) !== null) {
          forget(index);
          const words = joined(unlinked(out.slice(from + 1)));
          places[mark].length = 0;
          if (!wrap(from, () => ({ is: 'file', place, in: words.length === 0 ? [{ is: 'text', text: fileName(place) }] : words }))) {
            out.length = from;
            out.push(...words);
          }
          plainFrom = at += all.length + 1;
          continue;
        }
      }
      let end = at + 1;
      let deep = 0;
      if (text[end] === '(') {
        do {
          if (text[end] === '(') deep += 1;
          else if (text[end] === ')') deep -= 1;
          end += 1;
        } while (deep > 0 && end < text.length && !/[\s<>[\]]/.test(text[end]!));
        // A title after the address is not shown; it is on the same line.
        if (deep === 1 && text[end] === ' ' && text[end + 1] === '"') {
          const title = /^ "[^"\n]*"\)/.exec(text.slice(end, end + 300));
          if (title !== null) [end, deep] = [end + title[0].length, 0];
        }
      }
      const address = deep === 0 && end > at + 1 ? text.slice(at + 2, end - 1).replace(/ ".*$/, '') : null;
      const unfinished = address === null && coming && deep > 0 && end >= text.length;
      if (address === null && !unfinished) {
        if (index === opened.length - 1) forget(index);
        plainFrom = at;
        at += 1;
      } else {
        forget(index);
        const words = joined(unlinked(out.slice(from + 1)));
        const url = address === null ? null : webAddress(address);
        // No link is inside another, nor a picture in a picture: what was opened before for one stays as it was written.
        places[mark].length = 0;
        // A picture from the net is not fetched, for its address could carry something out: it is a link. Of one that leads nowhere the app goes only the words stand there.
        const shown: readonly Inline[] = mark !== '![' ? words : words.length === 0 ? [{ is: 'text', text: tr`（圖片）` }] : url === null ? words : [{ is: 'text', text: tr`圖片：` }, ...words];
        if (url === null || !wrap(from, () => ({ is: 'link', url, in: shown.length === 0 ? [{ is: 'text', text: url }] : joined(shown) }))) {
          out.length = from;
          for (const word of shown) out.push(word);
        }
        plainFrom = at = end;
      }
    } else if ((c === 'h' || c === 'H') && !WORD.test(text[at - 1] ?? ' ') && /^https?:\/\/$/i.test(text.slice(at, at + (text[at + 4] === ':' ? 7 : 8)))) {
      let end = addressEnd(text, at);
      const unclear = hostUnclear(text.slice(at, end), text, end);
      // What ends the sentence is not part of the address; nor is a bracket that closes one before it.
      const ends = text.slice(at, end).includes('(') ? /[.,;:!?]/ : /[.,;:!?)]/;
      while (ends.test(text[end - 1]!)) end -= 1;
      const written = text.slice(at, end);
      const url = unclear ? null : webAddress(written);
      if (url === null) at = Math.max(end, at + 1);
      else {
        settle();
        out.push({ is: 'link', url, in: [{ is: 'text', text: written }] });
        plainFrom = at = end;
      }
    } else at += 1;
  }
  settle();
  if (coming) {
    for (let index = opened.length - 1; index >= 0; index -= 1) {
      const { mark, startsWord, at: from } = opened[index]!;
      if (startsWord && mark !== '[' && mark !== '![' && !wrap(from, (within) => ({ is: mark.length === 2 ? 'strong' : 'em', in: within }))) break;
    }
  }
  return joined(out);
}

// Line by line.

const FENCE = /^ {0,3}(`{3,}(?!`)|~{3,}(?!~))([^`]*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|)$/;
const RULE = /^ {0,3}(?:-[ \t]*){3,}$|^ {0,3}(?:\*[ \t]*){3,}$|^ {0,3}(?:_[ \t]*){3,}$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?: +|$)/;
const blank = (line: string): boolean => line.trim() === '';
const indentOf = (line: string): number => line.length - line.trimStart().length;
const isDivider = (line: string): boolean => /^[|:\- \t]+$/.test(line) && line.includes('-');

/** A table's row as its cells. */
function cells(line: string): string[] {
  const row = line.trim().replace(/^\|/, '');
  const found: string[] = [];
  let cell = '';
  for (let at = 0; at < row.length; at += 1) {
    if (row[at] === '\\' && row[at + 1] === '|') {
      cell += '|';
      at += 1;
    } else if (row[at] === '|') {
      found.push(cell.trim());
      cell = '';
    } else cell += row[at];
  }
  if (cell.trim() !== '') found.push(cell.trim());
  return found;
}

const beginsBlock = (line: string): boolean => FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line);

function blocks(lines: readonly string[], coming: boolean, depth: number): Block[] {
  const found: Block[] = [];
  const last = lines.length;
  /** Whether what ends before line `next` is what the words still coming go on with. */
  const open = (next: number): boolean => coming && next >= last;
  const cell = (words: string, more: boolean): Inline[] => inlines(words.replace(/<br\s?\/?>/gi, '\n'), more);
  let at = 0;
  while (at < last) {
    const line = lines[at]!;
    if (blank(line)) {
      at += 1;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence !== null) {
      const mark = fence[1]!;
      const own = indentOf(line);
      const body: string[] = [];
      at += 1;
      while (at < last && !(lines[at]!.trim().startsWith(mark) && lines[at]!.trim().replaceAll(mark[0]!, '') === '')) {
        body.push(lines[at]!.slice(Math.min(own, indentOf(lines[at]!))));
        at += 1;
      }
      at += 1;
      // The first marks of the line that will close it are not part of the code.
      if (at > last && coming && body.length > 0 && body.at(-1)!.trim() !== '' && mark.startsWith(body.at(-1)!.trim())) body.pop();
      found.push({ is: 'code', text: body.join('\n') });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading !== null) {
      at += 1;
      found.push({ is: 'heading', level: heading[1]!.length, in: inlines((heading[2] ?? '').trim().replace(/(?:^|[ \t])#+$/, ''), open(at)) });
      continue;
    }
    if (RULE.test(line)) {
      at += 1;
      found.push({ is: 'rule' });
      continue;
    }
    if (depth < DEEPEST && QUOTE.test(line)) {
      const inner: string[] = [];
      while (at < last && !blank(lines[at]!) && (QUOTE.test(lines[at]!) || !(beginsBlock(lines[at]!) || ITEM.test(lines[at]!)))) {
        inner.push(lines[at]!.replace(QUOTE, ''));
        at += 1;
      }
      found.push({ is: 'quote', in: blocks(inner, open(at), depth + 1) });
      continue;
    }
    const item = depth < DEEPEST ? ITEM.exec(line) : null;
    if (item !== null) {
      const base = item[1]!.length;
      const ordered = /\d/.test(item[2]!);
      const items: string[][] = [];
      let content = 0;
      /** How far this item's further lines stand in: as far as the first of them, and no farther than its words. */
      let shift: number | null = null;
      let fenced: string | null = null;
      let gap = false;
      while (at < last) {
        const next = lines[at]!;
        const marker = fenced === null && indentOf(next) < base + 2 ? ITEM.exec(next) : null;
        if (marker !== null && !RULE.test(next)) {
          if (/\d/.test(marker[2]!) !== ordered) break;
          content = marker[0].length;
          shift = null;
          items.push([next.slice(content)]);
          gap = false;
        } else if (blank(next)) {
          items.at(-1)!.push('');
          gap = true;
        } else if (fenced !== null || indentOf(next) >= base + 2 || !(gap || beginsBlock(next))) {
          shift ??= Math.min(content, indentOf(next));
          items.at(-1)!.push(next.slice(Math.min(shift, indentOf(next))));
          gap = false;
        } else break;
        const inner = items.at(-1)!.at(-1)!;
        const mark = FENCE.exec(inner)?.[1];
        if (fenced === null) fenced = mark ?? null;
        else if (mark !== undefined && mark.startsWith(fenced)) fenced = null;
        at += 1;
      }
      const start = ordered ? Number.parseInt(item[2]!, 10) : null;
      found.push({ is: 'list', start, items: items.map((inner, index) => blocks(inner, open(at) && index === items.length - 1, depth + 1)) });
      continue;
    }
    if (line.includes('|')) {
      const divider = lines[at + 1];
      const head = cells(line);
      // One still being written is a table from its first line on, when that begins as one does.
      const begun = open(at + 2) && line.trimStart().startsWith('|') && divider !== undefined && /^\s*(?:\|[|:\- \t]*)?$/.test(divider);
      const known = begun || (divider !== undefined && isDivider(divider) && cells(divider).length === head.length);
      if (known || (open(at + 1) && line.trimStart().startsWith('|'))) {
        const rows: Inline[][][] = [];
        at += known ? 2 : 1;
        while (at < last && !blank(lines[at]!) && lines[at]!.includes('|')) {
          at += 1;
          rows.push(cells(lines[at - 1]!).slice(0, head.length).map((words) => cell(words, open(at))));
        }
        found.push({ is: 'table', head: head.map((words) => cell(words, open(at) && rows.length === 0)), rows });
        continue;
      }
    }
    const words = [line.trim()];
    at += 1;
    while (at < last && !blank(lines[at]!) && !beginsBlock(lines[at]!) && !(depth < DEEPEST && ITEM.test(lines[at]!)) && !(lines[at]!.includes('|') && at + 1 < last && isDivider(lines[at + 1]!))) {
      words.push(lines[at]!.trim());
      at += 1;
    }
    found.push({ is: 'paragraph', in: inlines(words.join('\n'), open(at)) });
  }
  return found;
}

/** How many spaces a tab stands for. */
const TAB = 4;
/**
 * The lines with four spaces for each tab they begin with, so that how far each stands in can be counted. Inside a
 * code block a line's own tabs stay: only what the block itself stands in by is spaces there.
 */
function spaced(lines: readonly string[]): string[] {
  let fence: { readonly mark: string; readonly own: number } | null = null;
  return lines.map((line) => {
    const lead = /^[ \t]*/.exec(line)![0];
    const whole = lead.replaceAll('\t', ' '.repeat(TAB)) + line.slice(lead.length);
    const inner = whole.replace(/^(?:[ >]|[-*+] |\d{1,9}[.)] )*(?=`{3}|~{3})/, '');
    const mark = FENCE.exec(inner)?.[1];
    if (fence === null) {
      if (mark !== undefined) fence = { mark, own: whole.length - inner.length };
      return whole;
    }
    if (mark !== undefined && mark.startsWith(fence.mark) && inner.slice(mark.length).trim() === '') {
      fence = null;
      return whole;
    }
    let taken = 0;
    let width = 0;
    for (; taken < lead.length && width < fence.own; taken += 1) width += lead[taken] === '\t' ? TAB : 1;
    return ' '.repeat(width) + line.slice(taken);
  });
}

/** `text` as blocks. `coming`: it is still being written, so what is unfinished at its end is shown as what it is becoming. */
export function readMarkdown(text: string, coming: boolean = false): readonly Block[] {
  const lines = spaced(text.replace(/\r\n?/g, '\n').split('\n'));
  // What such marks alone on the last line begin is not known before the next ones: a list, a heading, bold words, a code block.
  if (coming && /^\s*(?:[-*+_`~#]{1,2}|\d{1,9}[.)])\s*$/.test(lines.at(-1)!)) lines.pop();
  return blocks(lines, coming, 0);
}

function inlineWords(nodes: readonly Inline[]): string {
  return nodes.map((node) => (node.is === 'text' || node.is === 'code' ? node.text : node.is === 'break' ? '\n' : node.is === 'picture' ? (namesFilm(node.path) ? tr`影片：${node.name}` : tr`圖片：${node.name}`) : inlineWords(node.in))).join('');
}

/** What each part of the words gives by `of`, each once, in the order they come. */
function gathered(tree: readonly Block[], of: (node: Inline) => string | null): readonly string[] {
  const among = (nodes: readonly Inline[]): readonly string[] => nodes.flatMap((node) => [of(node) ?? [], 'in' in node ? among(node.in) : []].flat());
  const all = tree.flatMap((block): readonly string[] => {
    switch (block.is) {
      case 'paragraph':
      case 'heading':
        return among(block.in);
      case 'list':
        return block.items.flatMap((item) => gathered(item, of));
      case 'quote':
        return gathered(block.in, of);
      case 'table':
        return [block.head, ...block.rows].flatMap((row) => row.flatMap(among));
      case 'code':
      case 'rule':
        return [];
    }
  });
  return [...new Set(all)];
}
/** The places of the pictures and films it shows. */
export const picturesOf = (tree: readonly Block[]): readonly string[] => gathered(tree, (node) => (node.is === 'picture' ? node.path : null));
/** The places of the files it names, in marks of code or as links, as they stand there. */
export const filesOf = (tree: readonly Block[]): readonly string[] => gathered(tree, (node) => (node.is === 'file' ? node.place : node.is === 'code' && isFileCode(node.text) ? node.text : null));

/** The words alone, for who has them read aloud. */
export function wordsOf(tree: readonly Block[]): string {
  return tree
    .map((block): string => {
      switch (block.is) {
        case 'paragraph':
        case 'heading':
          return inlineWords(block.in);
        case 'code':
          return block.text;
        case 'list':
          return block.items.map(wordsOf).join('\n');
        case 'quote':
          return wordsOf(block.in);
        case 'table':
          return [block.head, ...block.rows].map((row) => row.map(inlineWords).join(tr`，`)).join('\n');
        case 'rule':
          return '';
      }
    })
    .filter((words) => words !== '')
    .join('\n');
}
