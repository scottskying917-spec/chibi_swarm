import { win32 } from 'node:path';
import type { Vendor } from '../contracts/activity.ts';
import { signInNext } from '../domain/setup-talk.ts';
import { valueOf } from './places.ts';
import type { Follows } from './newest.ts';
import type { BroughtBy, Program } from './programs.ts';
import { startWords } from './terminal.ts';
import { tr } from '../words/tr.ts';

/**
 * What a terminal is to do so that a vendor's own program is put on this computer, or someone signs in to it. The
 * words are the vendors' own, from their pages (looked at 2026-12-23), and fixed: nothing of what the page asks gets
 * into them. The person can see all of it happen, and signs in at the vendor's own page; the app sees nothing of that.
 */
type Way = {
  readonly name: string;
  readonly program?: string;
  readonly from: string;
  readonly signIn: readonly string[];
  /** Another way of signing in to it: by a code the terminal shows, for where the first does not get through. */
  readonly byCode?: readonly string[];
  /** Where its program asks whether the person has signed in, when that is not where they do: a network can let one through and not the other. */
  readonly asks?: string;
};
const WAYS: Readonly<Record<Vendor, Way>> = {
  // What it is called is said with what its own program is called, where the two are not the same.
  claude: { name: 'Claude', from: 'https://claude.ai/install.ps1', signIn: ['auth', 'login'] },
  gpt: { name: 'GPT', program: 'Codex', from: 'https://chatgpt.com/codex/install.ps1', signIn: ['login'] },
  gemini: { name: 'Gemini', program: 'Antigravity', from: 'https://antigravity.google/cli/install.ps1', signIn: ['login'] },
  // Its sign-in goes through Cursor from its version 2 on.
  grok: { name: 'Grok', from: 'https://x.ai/cli/unified/install.ps1', signIn: ['login'], byCode: ['login', '--device-auth'], asks: 'api2.cursor.sh' },
};

const nameOf = (vendor: Vendor): string => {
  const { name, program } = WAYS[vendor];
  return program === undefined ? name : tr`${name}（${program}）`;
};

/** Where each vendor's own installer puts its program. */
export function installedAt(vendor: Vendor, env: Readonly<Record<string, string | undefined>>, home: string): string {
  const local = valueOf(env, 'LOCALAPPDATA') || win32.join(home, 'AppData', 'Local');
  return {
    claude: win32.join(home, '.local', 'bin', 'claude.exe'),
    gpt: win32.join(local, 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe'),
    gemini: win32.join(local, 'agy', 'bin', 'agy.exe'),
    grok: win32.join(home, '.grok', 'bin', 'grok.exe'),
  }[vendor];
}

/** Within quotes of PowerShell's, which takes a curly one for the same: each is written twice there. */
const quoted = (words: string): string => `'${words.replaceAll(/['‘’‚‛]/g, "''")}'`;
const say = (words: string): string => `Write-Host ${quoted(words)}`;
/** Says so when this computer cannot get to `host`: the browser then says that all is done, and the program waits for ever (12/23). Without a program to ask with, nothing is said. */
const reaches = (host: string): string =>
  `try { if ((& (Join-Path $env:SystemRoot 'System32\\curl.exe') -s -o NUL -m 8 -w '%{http_code}' 'https://${host}/') -eq '000') { Write-Host -ForegroundColor Yellow ${quoted(tr`這台電腦的網路連不到 ${host}。登入好了沒是從那裡得知的，連不到的話，瀏覽器說好了這裡也不會知道。可以改用手機熱點再登入一次，或請公司的網管放行這個網址。`)} } } catch { }`;
/** The program's own word for signing in, and what is said around it. */
const signIn = (vendor: Vendor, words: string, args: readonly string[] = WAYS[vendor].signIn): string[] => [
  ...(WAYS[vendor].asks === undefined ? [] : [reaches(WAYS[vendor].asks)]),
  args === WAYS[vendor].byCode ? say(tr`下面會出現一個網址和一組代碼。用瀏覽器打開網址，確認是同一組代碼再登入 ${nameOf(vendor)}。`) : say(tr`瀏覽器會打開 ${nameOf(vendor)} 的登入頁，請在那裡登入。`),
  `${words} ${args.join(' ')}`,
  say(''),
  `if ($LASTEXITCODE -eq 0) { ${say(tr`登入好了。`)} } else { ${say(tr`看起來沒有登入成功，原因在上面。`)} }`,
];
/** The programs write in UTF-8, which a console takes for the system's own letters unless it is told. */
const READABLE = 'try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }';

/** Null when the program's path is none a line of PowerShell can carry, or when it has no way of signing in by a code and that is asked for. */
export function signInScript(vendor: Vendor, program: Program, byCode = false): string | null {
  const words = startWords(program);
  const args = byCode ? WAYS[vendor].byCode : WAYS[vendor].signIn;
  return words === null || args === undefined ? null : [READABLE, ...signIn(vendor, words, args)].join('; ');
}

/** Puts the program there and goes on to signing in. The installer runs in a PowerShell of its own: one that gives up ends that one, and not the one that then says so. */
export function installScript(vendor: Vendor, file: string): string | null {
  const words = startWords({ file, before: [] });
  if (words === null) return null;
  const { from } = WAYS[vendor];
  const there = words.replace(/^& /, '');
  return [
    READABLE,
    say(tr`正在從 ${new URL(from).hostname} 下載並安裝 ${nameOf(vendor)}，請等一下。`),
    // Codex's installer asks at its end whether to start it right away: here it is signed in to instead.
    ...(vendor === 'gpt' ? ["$env:CODEX_NON_INTERACTIVE = '1'"] : []),
    `& (Join-Path $PSHOME 'powershell.exe') -NoProfile -Command 'irm ${from} | iex'`,
    `if (Test-Path -LiteralPath ${there}) { ${[say(signInNext()), ...signIn(vendor, words)].join('; ')} } else { ${say(tr`沒有裝好，原因在上面。`)} }`,
  ].join('; ');
}

/** What winget knows the two by that it has. */
const IN_WINGET: Readonly<Partial<Record<Vendor, string>>> = { claude: 'Anthropic.ClaudeCode', gpt: 'OpenAI.Codex' };
/** What puts a newer one of a program in its place, by what has put it there. */
function newerWords(vendor: Vendor, program: Program, from: BroughtBy, follows: Follows): string | null {
  if (from.by === 'npm') return startWords({ file: from.npm, before: ['install', '-g', '--prefix', from.prefix, `${from.pack}@${vendor === 'claude' ? follows : 'latest'}`] });
  if (from.by === 'winget') return `& (Join-Path $env:LOCALAPPDATA 'Microsoft\\WindowsApps\\winget.exe') upgrade --id ${IN_WINGET[vendor]} --exact`;
  const words = startWords(program);
  return words === null ? null : `${words} update`;
}
/** Puts the newest one of a program in its place. Null when a path in it is none a line of PowerShell can carry. */
export function updateScript(vendor: Vendor, program: Program, from: BroughtBy, follows: Follows): string | null {
  const words = newerWords(vendor, program, from, follows);
  if (words === null) return null;
  // npm is a batch file and begins `node` by its name alone: that is not to be one that happens to lie in the folder this runs in.
  return [READABLE, "$env:NoDefaultCurrentDirectoryInExePath = '1'", say(tr`正在更新 ${nameOf(vendor)}，請等一下。`), words, say(''), `if ($LASTEXITCODE -eq 0) { ${say(tr`更新跑完了。`)} } else { ${say(tr`看起來沒有更新成功，原因在上面。`)} }`].join('; ');
}

/** What does such a script in a terminal, and ends when it is done: Windows' own PowerShell, by its whole path. Null on another system. */
export function scriptProgram(script: string, env: Readonly<Record<string, string | undefined>>, platform: NodeJS.Platform): Program | null {
  if (platform !== 'win32') return null;
  const shell = win32.join(valueOf(env, 'SYSTEMROOT') || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return { file: shell, before: ['-NoLogo', '-NoProfile', '-Command', script] };
}
