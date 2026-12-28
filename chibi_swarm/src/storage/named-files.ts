import { lstat, readdir, readFile, readlink } from 'node:fs/promises';
import type { Stats } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';

/**
 * The files of a project that a command names, wherever it names them: a yes to `node check.js` is one to what is in
 * `check.js` that day. The command is not understood, only taken apart, so that rather one file too many is found than
 * one too few; what a script calls up in its turn is not looked for.
 */

const WORDS_MOST = 2000;
/** So many words are looked for in so many folders, all in all. */
const TRIES_MOST = 20_000;
const LINKS_MOST = 20;
const PACKAGE_MOST = 1024 * 1024;
/** How Git's own shell says a whole path here. */
const BASH_DRIVE = /^\/([A-Za-z])\//;
/** What can be left out of a program's name. */
const ENDINGS = ['.js', '.cjs', '.mjs', '.jsx', '.ts', '.cts', '.mts', '.tsx', '.py', '.pyw', '.rb', '.pl', '.php', '.sh', '.ps1', '.cmd', '.bat', '.com', '.exe', '.vbs', '.jar'];
/** What a program writes to as it works, or a person does: another each time, and seldom run. */
const DATA = /\.(?:log|mdx?|txt|[ct]sv|jsonl|ndjson|db3?|sqlite3?|out|err|pid|lock|tmp|bak)$/i;
/** What is run of a folder that is named in place of a program. */
const OF_A_FOLDER = ['index', '__main__'];
/** Programs that are given another to run: what comes after can be its name without the ending, or its folder. */
const RUNNER = /^(?:.*[\\/])?(?:node|bun|deno|tsx|ts-node|py|pythonw?[\d.]*|uv|ruby|perl|php|java)(?:\.exe)?$/i;
/** These run any file that is named after them. */
const SHELL = /^(?:.*[\\/])?(?:bash|sh|zsh|dash|ksh|fish|pwsh|powershell)(?:\.exe)?$/i;
/** What only hands on, where a program stands: that comes after it. */
const HANDS_ON = /^(?:.*[\\/])?(?:cmd|call|start|source|\.|env|exec|nohup|time|sudo)(?:\.exe)?$/i;
/** What only writes, to all that is named after it. */
const WRITES = /^(?:.*[\\/])?(?:tee|touch|add-content|set-content|out-file)(?:\.exe)?$/i;
/** Programs that run what `package.json` says. */
const BY_PACKAGE = /^(?:.*[\\/])?(?:npm|pnpm|yarn|bun)(?:\.cmd|\.exe)?$/i;
/** What is written to is not run, and is another each time. (An arrow in a line of code is no such thing.) */
const WRITTEN_TO = /(?<![=\-\d])\d?>>?\s*(?:"[^"\s;|&<>][^"\n;|&<>]*"[^\s;|&<>()"']*|'[^'\s;|&<>][^'\n;|&<>]*'[^\s;|&<>()"']*|[^\s;|&<>()"']+)/g;
/** Stands for a folder where it stands before a path: the project's own, for the most part. */
const VARIABLE = /\$\{[^{}]*\}|\$(?:env:)?\w+|%\w+%/gi;

/** `commands`: what is run. `texts`: whatever else is said in the settings, where a program can be named too, as in a variable that has it loaded. */
export type Said = { readonly commands: readonly string[]; readonly texts: readonly string[] };
/**
 * `isGiven`: to a program that runs it, so that its ending can be left out, or it can be a folder. `counts`: which files
 * it can be. Any that stands where a program does; in the rest of a command any that is no mere data; elsewhere, and
 * where a command only writes, programs.
 */
type Use = { readonly isGiven: boolean; readonly counts: 'any' | 'no data' | 'programs' };
const MOST_FIRST: readonly Use['counts'][] = ['any', 'no data', 'programs'];

/** Every word that could be a path, and whether what a `package.json` says is run. */
function wordsOf({ commands, texts }: Said): { readonly words: ReadonlyMap<string, Use>; readonly byPackage: boolean } {
  const words = new Map<string, Use>();
  let byPackage = false;
  const add = (word: string, isGiven: boolean, counts: Use['counts']): void => {
    const path = word.trim();
    if (path === '' || path.length >= 1000) return;
    const known = words.get(path);
    words.set(path, { isGiven: isGiven || known?.isGiven === true, counts: MOST_FIRST[Math.min(MOST_FIRST.indexOf(counts), MOST_FIRST.indexOf(known?.counts ?? 'programs'))]! });
  };
  for (const [said, isCommand] of [...commands.map((one) => [one, true] as const), ...texts.map((one) => [one, false] as const)]) {
    const plain = said.replace(WRITTEN_TO, ' ').replace(VARIABLE, '');
    for (const part of plain.split(/[;|&\n]+/)) {
      let isGiven = false;
      let isProgram = isCommand;
      let rest: Use['counts'] = isCommand ? 'no data' : 'programs';
      for (const word of part.split(/["'`\s<>(){}=,]+/)) {
        if (word === '') continue;
        const isOption = word.startsWith('-');
        add(word, isGiven, isProgram && !isOption ? 'any' : rest);
        // Python's way of naming a program in a folder.
        if (isGiven && /^\w+(?:\.\w+)+$/.test(word)) add(word.replaceAll('.', '/'), true, 'no data');
        if (isCommand && BY_PACKAGE.test(word)) byPackage = true;
        if (isProgram && WRITES.test(word)) rest = 'programs';
        if (isCommand && RUNNER.test(word)) [isGiven, isProgram] = [true, true];
        else if (isCommand && SHELL.test(word)) isProgram = true;
        else if (!isOption && !HANDS_ON.test(word)) isProgram = false;
      }
    }
    // What stands between two quotes in one piece: a folder's name can have a space in it, or a sign.
    for (const word of plain.split(/["'`]/)) if (/[\s<>(){}=,;|&]/.test(word.trim())) add(word, false, isCommand ? 'no data' : 'programs');
  }
  return { words, byPackage };
}

/** Something in the project, by the way to it once the links on that way are followed. */
type Place = { readonly is: 'there'; readonly way: string; readonly stats: Stats } | { readonly is: 'nothing' } | { readonly is: 'closed' } | { readonly is: 'link'; readonly way: string; readonly to: string };
const isOutside = (way: string): boolean => way === '..' || /^\.\.[\\/]/.test(way) || isAbsolute(way);

export type NamedFile = { readonly way: string; readonly path: string; readonly size: number };
/** `link`: it leads out of the project, and is not followed. `much`: more is named than is looked for, at no place of its own. */
export type NotNamed = { readonly is: 'link' | 'unread' | 'much'; readonly path: string | null; readonly to: string };

/** `root`: the project's real place. `folders`: from where a path in the commands can be meant. `scripts`: what a `package.json` says is run by a name, where one is asked to run something. */
export async function namedIn(root: string, said: Said, folders: readonly string[]): Promise<{ readonly files: readonly NamedFile[]; readonly scripts: readonly (readonly [string, string])[]; readonly not: readonly NotNamed[] }> {
  const files = new Map<string, NamedFile>();
  const not = new Map<string, NotNamed>();
  const refuse = (is: NotNamed['is'], way: string, to = ''): void => void not.set(way, { is, path: is === 'much' ? null : join(root, way), to });

  /** A link is followed where it stays in the project, as those do that a package manager lays. */
  async function find(way: string, links = 0): Promise<Place> {
    const parts = way.split(/[\\/]/).filter((part) => part !== '' && part !== '.');
    let stats: Stats | null = null;
    for (let n = 0; n <= parts.length; n++) {
      const here = join(...['', ...parts.slice(0, n)]);
      try {
        stats = await lstat(join(root, here));
      } catch (error) {
        return { is: ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '') ? 'nothing' : 'closed' };
      }
      if (n === 0 || !stats.isSymbolicLink()) continue;
      const to = await readlink(join(root, here)).then((said) => resolve(dirname(join(root, here)), said), () => null);
      if (to === null || links >= LINKS_MOST || isOutside(relative(root, to))) return { is: 'link', way: here, to: to ?? '' };
      return find(join(relative(root, to), ...parts.slice(n)), links + 1);
    }
    return { is: 'there', way: parts.join('/'), stats: stats! };
  }
  const found = new Map<string, Promise<Place>>();
  const place = (way: string): Promise<Place> => {
    const known = found.get(way) ?? find(way);
    found.set(way, known);
    return known;
  };
  /** What is in a folder, by its name in small letters. */
  const listed = new Map<string, Promise<ReadonlyMap<string, string>>>();
  const namesIn = (way: string): Promise<ReadonlyMap<string, string>> => {
    const known =
      listed.get(way) ??
      readdir(join(root, way)).then(
        (names) => new Map(names.map((name) => [name.toLowerCase(), name])),
        () => {
          refuse('unread', way);
          return new Map();
        },
      );
    listed.set(way, known);
    return known;
  };

  /** What a folder's `package.json` says, when there is one that can be read. */
  async function packageOf(way: string): Promise<Record<string, unknown>> {
    const name = (await namesIn(way)).get('package.json');
    const at = name === undefined ? null : await place(join(way, name));
    if (at?.is !== 'there' || !at.stats.isFile() || at.stats.size > PACKAGE_MOST) return {};
    const what: unknown = await readFile(join(root, at.way), 'utf8').then((text) => JSON.parse(text.replace(/^\ufeff/, '')) as unknown).catch(() => null);
    return typeof what === 'object' && what !== null ? (what as Record<string, unknown>) : {};
  }

  const from = [...folders];
  /** One thing in the project, by its whole name; given to a program that runs it, what is run of a folder counts. */
  async function take(way: string, { isGiven, counts }: Use): Promise<void> {
    if (isOutside(way)) return;
    const at = await place(way);
    if (at.is === 'link') return refuse('link', at.way, at.to);
    if (at.is === 'closed') return refuse('unread', way);
    if (at.is === 'nothing') return;
    const path = join(root, at.way);
    if (at.stats.isFile()) {
      const last = at.way.toLowerCase();
      if (counts !== 'programs' || ENDINGS.some((ending) => last.endsWith(ending))) files.set(at.way, { way: at.way, path, size: at.stats.size });
      return;
    }
    if (!at.stats.isDirectory()) return;
    // A command can go to a folder first, and name its files from there.
    if (at.way !== '' && !from.includes(path)) from.push(path);
    if (!isGiven) return;
    const names = await namesIn(at.way);
    const { main } = await packageOf(at.way);
    if (typeof main === 'string') for (const ending of ['', ...ENDINGS, ...ENDINGS.map((one) => `/index${one}`)]) await take(join(at.way, main + ending), { isGiven: false, counts });
    for (const name of OF_A_FOLDER.flatMap((stem) => ENDINGS.map((ending) => names.get(stem + ending)))) if (name !== undefined) await take(join(at.way, name), { isGiven: false, counts });
  }

  const { words, byPackage } = wordsOf(said);
  if (words.size > WORDS_MOST) refuse('much', '');
  else
    for (let n = 0; n < from.length; n++) {
      if (n * words.size > TRIES_MOST) {
        refuse('much', '');
        break;
      }
      for (const [word, use] of words) {
        if (use.counts === 'no data' && DATA.test(word)) continue;
        const isWhole = /^[A-Za-z]:/.test(word);
        const inside = word.replace(/^[\\/]+/, '');
        // What begins with a slash can be a whole path, or have had a variable before it.
        for (const path of [...(isAbsolute(word) ? [resolve(word)] : []), ...(BASH_DRIVE.test(word) ? [resolve(word.replace(BASH_DRIVE, '$1:/'))] : []), ...(isWhole || inside === '' ? [] : [resolve(from[n]!, inside)])]) {
          const way = relative(root, path);
          if (isOutside(way)) continue;
          if (way === '') {
            if (use.isGiven) await take('', use);
            continue;
          }
          const folder = await place(dirname(way));
          if (folder.is === 'link') refuse('link', folder.way, folder.to);
          if (folder.is === 'closed') refuse('unread', dirname(way));
          if (folder.is !== 'there' || !folder.stats.isDirectory()) continue;
          const names = await namesIn(folder.way);
          const name = basename(way).toLowerCase();
          const hits = [names.get(name), ...(use.isGiven || /[\\/]/.test(word) ? ENDINGS.map((ending) => names.get(name + ending)) : [])];
          for (const hit of hits) if (hit !== undefined) await take(join(folder.way, hit), use);
        }
      }
    }
  const scripts: (readonly [string, string])[] = [];
  if (byPackage && !not.has(''))
    for (const folder of from) {
      const way = relative(root, folder);
      if (isOutside(way)) continue;
      const { scripts: named } = await packageOf(way);
      if (named !== undefined) scripts.push([way, JSON.stringify(named)]);
    }
  return { files: [...files.values()].sort((a, b) => (a.way < b.way ? -1 : 1)), scripts, not: [...not.values()] };
}
