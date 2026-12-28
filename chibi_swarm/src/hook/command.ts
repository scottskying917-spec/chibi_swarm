import type { Vendor } from '../contracts/activity.ts';

/**
 * What a command line does, as far as the office wants to know: whether it has another vendor's program do something,
 * and whether it tests, builds or checks. The command itself is looked at here and written down nowhere.
 */

/** One command of a line: its words, with their quotes taken off, and what stands between it and the next. */
type Simple = { readonly words: readonly string[]; readonly then: string };

/**
 * A command line as the commands it is made of. A quoted text stays one word, so that `agy -p "ask grok -p"` does not
 * run Grok; inside double quotes a backslash only guards a quote or another backslash, as in a path of Windows.
 */
export function commandsIn(line: string): Simple[] {
  const all: Simple[] = [];
  let words: string[] = [];
  let word: string | null = null;
  const endWord = (): void => {
    if (word !== null) words.push(word);
    word = null;
  };
  for (let i = 0; i < line.length; i++) {
    const at = line[i]!;
    if (';&|\n'.includes(at)) {
      endWord();
      const then = line.startsWith('&&', i) || line.startsWith('||', i) ? line.slice(i, i + 2) : at;
      i += then.length - 1;
      // `2>&1` joins nothing.
      if (then === '&' && /[<>]/.test(line[i - 1] ?? '')) {
        word = `${words.pop() ?? ''}&`;
        continue;
      }
      if (words.length > 0) all.push({ words, then });
      words = [];
    } else if (/\s/.test(at)) endWord();
    else if (at === "'") {
      const close = line.indexOf("'", i + 1);
      word = (word ?? '') + line.slice(i + 1, close < 0 ? undefined : close);
      i = close < 0 ? line.length : close;
    } else if (at === '"') {
      let inside = '';
      for (i++; i < line.length && line[i] !== '"'; i++) inside += line[i] === '\\' && /["\\]/.test(line[i + 1] ?? '') ? line[++i] : line[i];
      word = (word ?? '') + inside;
    } else word = (word ?? '') + at;
  }
  endWord();
  if (words.length > 0) all.push({ words, then: '' });
  return all;
}

/** Words that only run the command after them. */
const BEFORE: ReadonlySet<string> = new Set(['env', 'npx', 'time', 'nohup', 'exec', 'command', 'sudo', 'call', 'start', '&']);

/** The program a command runs, by its bare name, and what it is given. */
export function programOf(words: readonly string[]): { name: string; args: readonly string[] } {
  let i = 0;
  const skips = (): number => (words[i] === 'timeout' ? (/^\d/.test(words[i + 1] ?? '') ? 2 : 1) : /^[A-Za-z_]\w*=/.test(words[i]!) || BEFORE.has(words[i]!) ? 1 : 0);
  for (let skip = skips(); skip > 0 && i + skip < words.length; skip = skips()) i += skip;
  const name = (words[i]!.split(/[\\/]/).at(-1) ?? '').toLowerCase().replace(/\.(?:exe|cmd|ps1|bat)$/, '');
  return { name, args: words.slice(i + 1) };
}

const isOneQuestion = (arg: string): boolean => /^(?:-p|--print)(?:=|$)/.test(arg);
/** The vendors' programs, and how a command has one do something instead of only opening it or asking after its allowance. */
const PROGRAMS: Readonly<Record<string, { vendor: Vendor; works(args: readonly string[]): boolean }>> = {
  claude: { vendor: 'claude', works: (args) => args.some(isOneQuestion) },
  codex: { vendor: 'gpt', works: (args) => args.some((arg) => arg === 'exec' || arg === 'e' || arg === 'review') },
  agy: { vendor: 'gemini', works: (args) => args.some(isOneQuestion) },
  grok: { vendor: 'grok', works: (args) => args.some(isOneQuestion) },
};

/** The model a command names, when what it names has the look of a model's name and of nothing else. */
function modelIn(args: readonly string[]): string | null {
  const at = args.findIndex((arg) => arg === '--model' || arg === '-m' || arg.startsWith('--model='));
  const named = at < 0 ? '' : args[at]!.startsWith('--model=') ? args[at]!.slice('--model='.length) : (args[at + 1] ?? '');
  return /^(?:gemini|claude|gpt|grok|o\d)[a-z\d.-]{0,44}$|^(?:opus|sonnet|haiku|fable)$/i.test(named) ? named : null;
}

/** The other vendor's program that a command of `own` has do something, with the model it names. */
export function handsTo(line: string, own: Vendor): { vendor: Vendor; model: string | null } | null {
  for (const { words } of commandsIn(line)) {
    const { name, args } = programOf(words);
    const program = Object.hasOwn(PROGRAMS, name) ? PROGRAMS[name]! : null;
    if (program !== null && program.vendor !== own && program.works(args)) return { vendor: program.vendor, model: modelIn(args) };
  }
  return null;
}

const CHECKERS: ReadonlySet<string> = new Set(['vitest', 'jest', 'playwright', 'pytest', 'tsc', 'eslint', 'mocha']);
const CHECKING = /^(?:test|t|e2e|lint|build|verify|typecheck|check)(?::|$)/;
const PACKAGES: ReadonlySet<string> = new Set(['npm', 'pnpm', 'yarn', 'bun']);

function checks(words: readonly string[]): boolean {
  const { name, args } = programOf(words);
  if (CHECKERS.has(name)) return true;
  if (PACKAGES.has(name)) return CHECKING.test((args[0] === 'run' || args[0] === 'run-script' ? args[1] : args[0]) ?? '');
  if (name === 'cargo' || name === 'go') return ['test', 'build', 'check', 'vet', 'clippy'].includes(args[0] ?? '');
  if (name === 'dotnet') return args[0] === 'test' || args[0] === 'build';
  if (/^(?:node|python3?|py)$/.test(name)) return args.some((arg) => /verify/i.test(arg) || CHECKERS.has((arg.split(/[\\/]/).at(-1) ?? '').replace(/\.[cm]?js$/, ''))) || (args[0] === '-m' && CHECKERS.has(args[1] ?? ''));
  return false;
}

/**
 * Whether a command tests, builds or checks, and whether its ending well means that the check did. It does only where
 * nothing else can have had the last word: a line of commands joined by `&&` alone, or with the check at its very end.
 */
export function checkIn(line: string): { verifies: boolean; proves: boolean } {
  const all = commandsIn(line);
  const which = all.map(({ words }) => checks(words));
  const last = which.lastIndexOf(true);
  if (last < 0) return { verifies: false, proves: false };
  const sure = (from: number): boolean => all.slice(from, -1).every(({ then }) => then === '&&') && (all.at(-1)!.then === '' || /^[;\n]$/.test(all.at(-1)!.then));
  return { verifies: true, proves: sure(which.indexOf(true)) };
}

/** Whether what came back says that an allowance is used up or that too much was asked at once. */
export const saysLimit = (text: string): boolean => /\b429\b|rate[ _-]?limit|too many requests|resource[ _]exhausted|quota exceeded|usage limit/i.test(text);
