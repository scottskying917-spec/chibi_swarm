/**
 * Text that came from outside the app (a vendor's program, a model, a hook) made safe to show and to keep: nothing in
 * it that makes it read as something else, no whole path of the person's disk, and no command as it was typed.
 */

/** Characters that can make text read as something else: controls, and the marks that reorder text. */
const UNSAFE = '\\u0000-\\u0008\\u000b-\\u001f\\u007f-\\u009f\\u061c\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069';
const UNSAFE_IN_BLOCK = new RegExp(`[${UNSAFE}]`, 'g');
const UNSAFE_IN_LINE = new RegExp(`[${UNSAFE}\\t\\n]`, 'g');

/** `text` without those characters: what an adapter does to anything a card will show. Tabs and line ends stay. */
export const plainBlock = (text: string): string => text.replace(UNSAFE_IN_BLOCK, '');
/** The same for text shown on one line: tabs and line ends become spaces. */
export const plainLine = (text: string): string => text.replace(/[\t\n]+/g, ' ').replace(UNSAFE_IN_LINE, '');

/**
 * Characters that nobody sees and that change no sign beside them: spaces of no width, fillers, line ends of another kind, and the tags that spell out text unseen. The joiners are not among them: emoji are made with those.
 * The selectors that say how the sign before them is drawn are, where there is no such sign: more than one in a row, or those of the Han signs behind another.
 */
const UNSEEN = /[\u00ad\u034f\u115f\u1160\u180e\u200b\u2028\u2029\u2060-\u2064\u3164\ufeff\uffa0\u{e0000}-\u{e007f}]|(?<=[\ufe00-\ufe0f\u{e0100}-\u{e01ef}])[\ufe00-\ufe0f]|(?<!\p{Ideographic})[\u{e0100}-\u{e01ef}]/u;
/** Whether there is something in `text` that cannot be seen. */
export const hasUnseen = (text: string): boolean => UNSEEN.test(text);
/** A block with nothing in it that cannot be seen: where the person says yes to a text, there is to be no more in it than they read. */
export const seenBlock = (text: string): string => plainBlock(text).replace(new RegExp(`${UNSEEN.source}|[\\u{e0100}-\\u{e01ef}]`, 'gu'), '');

/**
 * Where a whole path starts. At a drive, the home folder or a `file:` address, whatever follows: a file right there
 * (`D:\notes.txt`) is a whole path too. At a network share or the root only when a folder follows, so that a word after
 * a slash (`/compact`) or two backslashes in a pattern are not taken for one; the root counts where a word would
 * start, and after a word not written in Latin letters when a folder with a plain name follows (`查看/home/me/x`).
 * A path written from the project's folder (`src/app.ts`) starts at none of them, nor does a web address.
 */
const ANYWHERE = ['(?<![A-Za-z0-9])[A-Za-z]:[\\\\/]', '(?<![\\w~\\\\/.-])~[\\\\/]', '(?<=file:)/{2,3}(?:[A-Za-z]:[\\\\/])?'].join('|');
const BEFORE_A_FOLDER = ['\\\\\\\\', '(?<=^|[\\s"\'`(\\[{<（「『：:,，、=>])/', '(?<=[^\\u0000-\\u007f])/(?=[A-Za-z0-9._-]+/)'].join('|');
/**
 * What a folder's name is made of at its two ends, and in between: a name can have spaces inside (`Program Files`). It
 * never has a drive's colon, and no word of it is the home folder's `~`, so one path does not run on into the next.
 * Words between a path and a later slash are taken for a folder's name and go with the path: too little is shown then,
 * never a folder of the person's disk.
 */
const EDGE = '[^\\s\\\\/"\'`:*?<>|]';
const INNER = '(?!\\s~[\\\\/])[^\\\\/"\'`\\t\\n:*?<>|]';
const FOLDER = `${EDGE}(?:(?:${INNER})*${EDGE})?[\\\\/]`;
/** From its start through its folders; the last part, the file's own name, is the one group. */
const WHOLE_PATH = `(?:(?:${ANYWHERE})(?:${FOLDER})*|(?:${BEFORE_A_FOLDER})(?:${FOLDER})+)([^\\s\\\\/"'\`]*)`;
const HAS_WHOLE_PATH = new RegExp(WHOLE_PATH);
const EVERY_WHOLE_PATH = new RegExp(WHOLE_PATH, 'g');
const ADDRESS = '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+';
const HAS_ADDRESS = new RegExp(ADDRESS);
const EVERY_ADDRESS = new RegExp(ADDRESS, 'g');

/** Whether `text` holds a whole path. */
export const hasWholePath = (text: string): boolean => HAS_WHOLE_PATH.test(text);
/** Whether `text` holds a mail address. */
export const hasAddress = (text: string): boolean => HAS_ADDRESS.test(text);

/**
 * Programs a command line starts with. A sentence in plain words that happens to start with one of these, all in Latin
 * letters and in lower case, is taken for a command too: better one sentence too few than a command shown.
 */
const PROGRAMS =
  'git|gh|npm|npx|pnpm|yarn|bun|node|deno|tsc|vitest|jest|eslint|prettier|python3?|pip3?|uv|cargo|go|make|cmake|java|mvn|gradle|dotnet|ruby|php|docker|kubectl|terraform|aws|gcloud|az|psql|mysql|sqlite3|' +
  'cd|ls|dir|cat|type|rm|del|cp|copy|mv|move|mkdir|rmdir|echo|touch|chmod|chown|kill|ps|tail|head|grep|rg|sed|awk|find|which|where|export|set|start|sudo|apt|brew|choco|winget|curl|wget|ssh|scp|tar|zip|unzip|' +
  'bash|sh|zsh|pwsh|powershell|cmd|agy|grok|codex|claude';
const STARTS_WITH_A_PROGRAM = new RegExp(`^(?:[$>]\\s+)?(?:${PROGRAMS})(?:\\.exe)?(?:\\s|$)`);
/** What joins, feeds or redirects commands, and an option as a command line writes one (`-m`, `--short`). */
const SHELL_MARKS = /&&|\|\||\s\|\s|\$\(|\$\{|`|\s\d?>{1,2}\s|(?:^|\s)--?[A-Za-z][\w-]*(?:[=\s]|$)/;

/**
 * Whether `text` reads as a command and not as a sentence about one. A tool's own description of what it does is
 * usually a sentence, and nothing makes it one: when it is the command itself, it is not shown.
 */
export const looksLikeCommand = (text: string): boolean => SHELL_MARKS.test(text) || (STARTS_WITH_A_PROGRAM.test(text.trim()) && /^[\u0020-\u007e]*$/.test(text));

/**
 * One line that says what is being done, from a sentence a tool's hook or a model wrote: on one line, with every whole
 * path cut down to the file's own name and every mail address taken out, and no longer than `max`. Null when nothing
 * is left to say, or when what was written is a command.
 */
export function plainSentence(text: string, max: number): string | null {
  let line = plainLine(text);
  // Taking one out can leave what stood around it reading as another: until none is left.
  for (let round = 0; round < 8 && (hasWholePath(line) || hasAddress(line)); round++) line = line.replace(EVERY_WHOLE_PATH, (_, name: string) => name || '…').replace(EVERY_ADDRESS, '…');
  if (hasWholePath(line) || hasAddress(line)) return null;
  let cut = '';
  // By whole characters, so that none is cut in half.
  for (const character of line.trim()) {
    if (cut.length + character.length > max) break;
    cut += character;
  }
  cut = cut.trimEnd();
  return cut === '' || looksLikeCommand(cut) ? null : cut;
}

/** How long the few words may be that say what a helper is to do, and how long a text is no longer taken for them at all: to look through a long one takes ever longer. */
export const TASK_MOST = 60;
const NO_TASK = 400;
/** A file or a folder by its way from the project's own: two folders deep, or one and a file with an ending. (`HTML/CSS` is neither.) The last part is the group. */
const EVERY_WAY = /(?:[\w.@-]+[\\/]){2,}([\w.@-]*)|[\w.@-]+[\\/]([\w@-][\w.@-]*\.[A-Za-z]\w{0,7})(?!\w)/g;
/** What begins as keys do, and what is a long run of letters and digits together, as no word is. */
const EVERY_KEY = /(?<!\w)(?:sk-|gh[pousr]_|github_pat_|glpat-|xox[a-z]-|AKIA|AIza)[\w-]{8,}|(?<![\w-])(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{24,}/g;
/**
 * What a helper is to do, from the few words of the model that sent it: a plain sentence besides which no file is told of
 * by more than its own name, and in which nothing is left that looks like a key.
 */
export function taskLine(text: string | null): string | null {
  if (text === null || text.length > NO_TASK) return null;
  // Keys first: cut to its length, one would no longer look like one.
  return plainSentence(plainLine(text).replace(/\s+/g, ' ').replace(EVERY_KEY, '…').replace(EVERY_WAY, (_, deep: string | undefined, file: string | undefined) => deep || file || '…'), TASK_MOST);
}

/** FNV-1a, 64 bits, as sixteen hex digits: the same for the same text, with nothing of the text left in it. */
export function markOf(text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const unit of new TextEncoder().encode(text)) hash = BigInt.asUintN(64, (hash ^ BigInt(unit)) * 0x100000001b3n);
  return hash.toString(16).padStart(16, '0');
}

/** What an id in an event is made of: letters, digits and a few marks. No path, no address and no sentence fits in it. */
export const PLAIN_ID = /^[\w.:#>-]{1,300}$/;
/**
 * A vendor's id as the app keeps it: itself when it is short and plain, else a short stand-in that is the same for the
 * same id. Nothing for none.
 */
export const plainId = (id: string | null): string | null => (id === null || id === '' ? null : /^[\w.:-]{1,100}$/.test(id) ? id : `#${markOf(id)}`);
