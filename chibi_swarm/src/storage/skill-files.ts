import { createHash } from 'node:crypto';
import type { Stats } from 'node:fs';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import type { SkillAct, SkillFor, SkillWrong } from '../contracts/skill.ts';
import { fieldsOf, headOf } from '../domain/paper-head.ts';

/**
 * Reads a skill the person chose, whole and once: what is shown to them is what is put there. It is somebody else's
 * folder, so nothing of it is followed or run. A skill is a folder with a `SKILL.md`, or that one file alone.
 */

const FILES_MOST = 500;
const BYTES_MOST = 30 * 1024 * 1024;
const DEEP_MOST = 12;
/** A text that is longer is no skill: every one of the four would cut it. */
export const SKILL_TEXT_MOST = 1024 * 1024;
export const SKILL_TEXT = 'SKILL.md';
/** The shelves, from the project's folder or the person's own. */
export const SKILL_SHELVES: Readonly<Record<SkillFor, readonly string[]>> = { all: ['.claude/skills', '.agents/skills'], claude: ['.claude/skills'], others: ['.agents/skills'] };

const isText = (name: string): boolean => name.toLowerCase() === SKILL_TEXT.toLowerCase();
const TEXTS: ReadonlySet<string> = new Set(['.md', '.markdown', '.txt']);
const PACKED: ReadonlySet<string> = new Set(['.zip', '.skill', '.7z', '.rar', '.tar', '.gz', '.tgz']);
const RUN_BY_NAME: ReadonlySet<string> = new Set(
  '.exe .com .scr .msi .dll .bat .cmd .ps1 .psm1 .vbs .vbe .wsf .hta .lnk .reg .sh .bash .zsh .fish .py .pyw .pyz .js .mjs .cjs .jse .ts .mts .cts .rb .pl .php .lua .go .rs .swift .jar .r .awk .applescript .ipynb'.split(' '),
);

/** `mark`: what Windows wrote down of where it came from, by which it warns before a program from the net is run. */
export type SkillFile = { readonly at: string; readonly bytes: Uint8Array; readonly mark: Uint8Array | null };
export type SkillRead = { readonly base: string; readonly text: string; readonly files: readonly SkillFile[]; readonly programs: readonly string[]; readonly left: number; readonly beside: readonly string[] };

class Wrong extends Error {
  readonly why: SkillWrong;
  constructor(why: SkillWrong) {
    super(why);
    this.why = why;
  }
}

const markOf = (path: string): Promise<Uint8Array | null> => (process.platform === 'win32' ? readFile(`${path}:Zone.Identifier`).catch(() => null) : Promise.resolve(null));
const canRun = (name: string, bytes: Uint8Array): boolean => {
  const begins = Buffer.from(bytes.subarray(0, 4)).toString('latin1');
  return RUN_BY_NAME.has(extname(name).toLowerCase()) || begins.startsWith('#!') || begins.startsWith('MZ') || begins === '\x7fELF';
};
const textOf = (bytes: Uint8Array): string => {
  if (bytes.length > SKILL_TEXT_MOST) throw new Wrong('much');
  return new TextDecoder('utf-8').decode(bytes);
};

/** What is in a folder. Hidden things and links are only counted: a hidden folder can make a program take the whole for something that acts by itself, and a link leads to what the person never saw. */
async function namesIn(folder: string): Promise<{ readonly files: readonly string[]; readonly folders: readonly string[]; readonly left: number }> {
  const all = await readdir(folder, { withFileTypes: true });
  // A link is neither a file nor a folder here.
  const open = all.filter((one) => !one.name.startsWith('.'));
  const named = (is: (one: (typeof open)[number]) => boolean): readonly string[] => open.filter(is).map((one) => one.name).sort((a, b) => (a < b ? -1 : 1));
  const [files, folders] = [named((one) => one.isFile()), named((one) => one.isDirectory())];
  return { files, folders, left: all.length - files.length - folders.length };
}

async function readFolder(root: string): Promise<SkillRead> {
  let [bytes, left] = [0, 0];
  const files: SkillFile[] = [];
  const read = async (folder: string, inside: string, deep: number): Promise<void> => {
    const names = await namesIn(folder);
    left += names.left;
    for (const name of names.files) {
      // One inside another would be read too, and the person had not been shown it.
      if (inside !== '' && isText(name)) throw new Wrong('many');
      const path = join(folder, name);
      bytes += (await lstat(path)).size;
      if (bytes > BYTES_MOST || files.length >= FILES_MOST) throw new Wrong('much');
      files.push({ at: `${inside}${name}`, bytes: await readFile(path), mark: await markOf(path) });
    }
    for (const name of names.folders) {
      if (deep >= DEEP_MOST) throw new Wrong('much');
      await read(join(folder, name), `${inside}${name}/`, deep + 1);
    }
  };
  await read(root, '', 0);
  const text = files.find((one) => isText(one.at))!;
  const rest = files.filter((one) => one !== text);
  return { base: basename(root), text: textOf(text.bytes), files: rest, programs: rest.filter((one) => canRun(one.at, one.bytes)).map((one) => one.at), left, beside: [] };
}

async function readAlone(path: string): Promise<SkillRead> {
  const [ending, name] = [extname(path).toLowerCase(), basename(path)];
  if (PACKED.has(ending)) throw new Wrong('packed');
  if (!TEXTS.has(ending)) throw new Wrong('other');
  if ((await lstat(path)).size > SKILL_TEXT_MOST) throw new Wrong('much');
  const text = textOf(await readFile(path));
  if (text.trim() === '') throw new Wrong('none');
  const near = isText(name) ? await namesIn(dirname(path)).catch(() => null) : null;
  const beside = near === null ? [] : [...near.folders, ...near.files.filter((one) => !isText(one))].filter((one) => text.includes(one)).slice(0, 5);
  return { base: isText(name) ? basename(dirname(path)) : name.slice(0, name.length - ending.length), text, files: [], programs: [], left: 0, beside };
}

/** The skill at this place: a folder with one in it, or in the one folder in it that has one, or a text. */
export async function readSkill(path: string): Promise<SkillRead | SkillWrong> {
  const holds = async (folder: string): Promise<boolean> => (await namesIn(folder)).files.some(isText);
  try {
    const about: Stats = await lstat(path);
    // A link is neither.
    if (!about.isDirectory()) return about.isFile() ? await readAlone(path) : 'none';
    if (await holds(path)) return await readFolder(path);
    const inside: string[] = [];
    // Unpacked, one often lies in a folder in a folder.
    for (const name of (await namesIn(path)).folders.slice(0, FILES_MOST)) if (await holds(join(path, name)).catch(() => false)) inside.push(join(path, name));
    if (inside.length !== 1) return inside.length === 0 ? 'none' : 'many';
    return await readFolder(inside[0]!);
  } catch (error) {
    return error instanceof Wrong ? error.why : 'unread';
  }
}

const RESERVED = /^(?:con|prn|aux|nul|com\d|lpt\d)$/;
/** What its folder is called: small letters, digits and `-` as the four want it, and letters of other languages as they are. */
export function folderName(name: string): string {
  const plain = name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .slice(0, 64)
    .replace(/^-+|-+$/g, '');
  return plain === '' || RESERVED.test(plain) ? `skill-${plain}`.replace(/-$/, '') : plain;
}

/** What of it acts by itself in the program of one of the four: commands in its text are run by Claude's before a model has read it, and what stands under `hooks` whenever something happens. */
export function actsOf(text: string): readonly SkillAct[] {
  const { fields, body, head } = fieldsOf(text);
  const allowed = (fields['allowed-tools'] ?? '').replace(/^\[|\]$/g, '').split(/,(?![^(]*\))|\s+-\s+|^-\s+/).map((one) => one.trim()).filter((one) => one !== '');
  const inline = [...body.matchAll(/(?<!`)!`([^`\n]+)`/g)].map((one) => one[1]!.trim());
  const blocks = [...body.matchAll(/^[ \t]*(?:```+|~~~+)!.*\r?\n([\s\S]*?)^[ \t]*(?:```+|~~~+)/gm)].map((one) => one[1]!.trim());
  // Whole, as it stands there: what is run can be written in many ways.
  const hooks = [...head.matchAll(/^hooks[ \t]*:.*(?:\n(?![\w-]+[ \t]*:).*)*/gim)].map((one) => one[0].trim());
  const runs = [...inline, ...blocks, ...hooks].filter((one) => one !== '');
  return [...(runs.length === 0 ? [] : [{ kind: 'runs' as const, words: runs }]), ...(allowed.length === 0 ? [] : [{ kind: 'allows' as const, words: allowed }])];
}

/** The text as it is put there: with a name and with what it is for at its top, as GPT and Gemini leave one without them alone. Nothing else of it is touched. */
export function withHead(text: string, name: string, does: string): string {
  const told = headOf(text);
  const lines = [...(told.name === null ? [`name: ${JSON.stringify(name)}`] : []), ...(told.does === null ? [`description: ${JSON.stringify(does)}`] : [])];
  if (lines.length === 0) return text;
  // By the same lines as `fieldsOf` finds it.
  const all = text.replace(/^\uFEFF/, '').split(/(?<=\n)/);
  const closed = all[0]!.trim() === '---' ? all.findIndex((line, at) => at > 0 && line.trim() === '---') : -1;
  if (closed === -1) return `---\n${lines.join('\n')}\n---\n\n${all.join('')}`;
  const end = all[0]!.endsWith('\r\n') ? '\r\n' : '\n';
  // One that is there and says nothing would stand there twice.
  const kept = all.slice(1, closed).filter((line) => !((told.name === null && /^name\s*:/i.test(line)) || (told.does === null && /^description\s*:/i.test(line))));
  return `---${end}${lines.join(end)}${end}${kept.join('')}${all.slice(closed).join('')}`;
}

/** By which two folders are known to hold the very same, and all that is in them; null when that cannot be told of this one. */
export async function printOf(root: string): Promise<string | null> {
  const print = createHash('sha256');
  let [bytes, files] = [0, 0];
  const add = async (folder: string, inside: string, deep: number): Promise<void> => {
    for (const one of (await readdir(folder, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = join(folder, one.name);
      if (++files > FILES_MOST || deep > DEEP_MOST) throw new Wrong('much');
      if (one.isDirectory()) await add(path, `${inside}${one.name}/`, deep + 1);
      else if (!one.isFile()) throw new Wrong('other');
      else {
        bytes += (await lstat(path)).size;
        if (bytes > BYTES_MOST) throw new Wrong('much');
        print.update(JSON.stringify([`${inside}${one.name}`, createHash('sha256').update(await readFile(path)).digest('hex')]));
      }
    }
  };
  return add(root, '', 0).then(() => print.digest('hex'), () => null);
}

/** So many things of a folder are looked at to know it again. */
const STAMP_MOST = 5000;
/** By which a skill's folder is known again: another one put in its place, or anything in it changed, is another. Null when it is not there. */
export async function stampOf(root: string): Promise<string | null> {
  if ((await lstat(root).catch(() => null)) === null) return null;
  const stamp = createHash('sha256');
  let count = 0;
  const add = async (folder: string): Promise<void> => {
    for (const one of (await readdir(folder, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (++count > STAMP_MOST) return;
      const path = join(folder, one.name);
      const about = await lstat(path, { bigint: true });
      stamp.update(JSON.stringify([path, String(about.ino), String(about.size), String(about.mtimeNs)]));
      if (about.isDirectory()) await add(path);
    }
  };
  await add(root).catch(() => stamp.update('not all of it'));
  return stamp.digest('hex');
}
