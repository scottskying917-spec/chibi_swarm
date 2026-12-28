import { createHash } from 'node:crypto';
import { lstat, open, readdir } from 'node:fs/promises';
import { basename, dirname, join, sep } from 'node:path';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { PAPER_MOST, type Paper, type PaperText } from '../contracts/app-api.ts';
import { headOf } from '../domain/paper-head.ts';
import { isInside, whereReally } from '../storage/real-place.ts';
import { printOf, SKILL_SHELVES, stampOf } from '../storage/skill-files.ts';

/**
 * The files of rules and the skills that the four read by themselves whenever they work, here as in a terminal: for the
 * person to look at, and of the skills which can be taken away. Which one reads what is as their own documentation has it. What comes with a
 * plugin, and rules deeper in a project than its own folder, are not among them.
 */

type Root = 'home' | 'project';
type Source = { readonly root: Root; readonly at: string; readonly readBy: readonly Vendor[] };
const from = (root: Root, readBy: readonly Vendor[], ...at: readonly string[]): readonly Source[] => at.map((one) => ({ root, at: one, readBy }));

/** One file each. */
const RULE_FILES: readonly Source[] = [
  ...from('project', ['claude', 'grok'], 'CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md'),
  ...from('project', ['gpt', 'gemini', 'grok'], 'AGENTS.md'),
  ...from('project', ['gemini'], 'GEMINI.md'),
  ...from('home', ['claude', 'grok'], '.claude/CLAUDE.md'),
  ...from('home', ['gpt'], '.codex/AGENTS.md'),
  ...from('home', ['gemini'], '.gemini/GEMINI.md'),
  ...from('home', ['grok'], '.grok/AGENTS.md'),
];
/** Folders of which every `.md` file is a set of rules. */
const RULE_FOLDERS: readonly Source[] = [
  ...from('project', ['claude', 'grok'], '.claude/rules'),
  ...from('project', ['grok'], '.grok/rules'),
  ...from('home', ['claude', 'grok'], '.claude/rules'),
  ...from('home', ['grok'], '.grok/rules'),
];
/** Folders with a folder for each skill, and in that a `SKILL.md`. */
const SKILL_FOLDERS: readonly Source[] = [
  ...from('project', ['claude', 'grok'], '.claude/skills'),
  ...from('project', ['gpt', 'gemini', 'grok'], '.agents/skills'),
  ...from('project', ['gpt'], '.codex/skills'),
  ...from('project', ['grok'], '.grok/skills'),
  ...from('home', ['claude', 'grok'], '.claude/skills'),
  ...from('home', ['gpt', 'gemini', 'grok'], '.agents/skills'),
  ...from('home', ['gpt'], '.codex/skills'),
  ...from('home', ['gemini'], '.gemini/config/skills', '.gemini/skills', '.gemini/antigravity-cli/skills'),
  ...from('home', ['grok'], '.grok/skills'),
];
/** How the way to those of them ends that are one program's own. */
const OTHERS: readonly string[] = [...new Set(SKILL_FOLDERS.map(({ at }) => at).filter((at) => !SKILL_SHELVES.all.includes(at)))].map((at) => join(sep, at).toLowerCase());
/** Whether the app may take away what lies on this shelf: one that leads by a link out of its project, or to where one program keeps its own, is not to be touched from here. */
async function isOurs(root: string, shelf: string, everywhere: boolean): Promise<boolean> {
  const really = (await whereReally(join(root, shelf))).toLowerCase();
  return !OTHERS.some((at) => really.endsWith(at)) && (everywhere || (await isInside(root, join(root, shelf))));
}
/** So many of one folder are looked at, and so much of each is read to know its name and what it is for. */
const FOLDER_MOST = 200;
const HEAD_BYTES = 4096;

/** The first `most` bytes of a file as text, and whether there is more of it; null when it is no file that can be read. */
async function readFirst(path: string, most: number): Promise<PaperText | null> {
  const file = await open(path, 'r').catch(() => null);
  if (file === null) return null;
  try {
    const about = await file.stat();
    if (!about.isFile()) return null;
    const bytes = Buffer.alloc(Math.min(most, about.size));
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    // A character cut in two at the end is left out.
    const text = new TextDecoder('utf-8').decode(bytes.subarray(0, bytesRead), { stream: true });
    return { text, cut: about.size > bytesRead };
  } catch {
    return null;
  } finally {
    await file.close().catch(() => undefined);
  }
}

async function namesIn(folder: string, wanted: (name: string) => boolean): Promise<readonly string[]> {
  const names = await readdir(folder).catch(() => []);
  return names.filter(wanted).sort((a, b) => a.localeCompare(b)).slice(0, FOLDER_MOST);
}

export type Papers = {
  /** All there are for this project's folder, and for every project; only the latter without a folder. */
  list(folder: string | null): Promise<readonly Paper[]>;
  /** What is in one of those that were listed; null when it cannot be read any more. */
  read(id: string): Promise<PaperText | null>;
  /** Where one of those that were listed is. Never told to the page. */
  pathOf(id: string): string | null;
  /** The folders of a skill that was listed as one the app can take away: one on each shelf it is on. None when one of them is not any more what was listed. */
  foldersOf(id: string): Promise<readonly string[]>;
};

export function createPapers(home: string): Papers {
  /** Where the listed ones are. The page has only their ids: it can have nothing read that was not listed. */
  const places = new Map<string, string>();
  /** Of each skill that can be taken away all the places where the very same one is: shown once, and taken away as one. */
  const same = new Map<string, readonly { readonly folder: string; readonly stamp: string | null }[]>();

  type Found = { readonly paper: Paper; readonly path: string; readonly is: string };
  /** The same skill on two shelves, for those who read different ones, is one to the person: the same to the last file, or they are two. */
  async function together(all: readonly Found[]): Promise<readonly Paper[]> {
    const alike = new Map<string, number>();
    for (const { is } of all) alike.set(is, (alike.get(is) ?? 0) + 1);
    const groups = new Map<string, readonly Found[]>();
    for (const one of all) {
      const print = alike.get(one.is) === 1 ? '' : ((await printOf(dirname(one.path))) ?? one.paper.id);
      groups.set(`${one.is} ${print}`, [...(groups.get(`${one.is} ${print}`) ?? []), one]);
    }
    return Promise.all(
      [...groups.values()].map(async (group) => {
        const { paper } = group[0]!;
        if (paper.removable) same.set(paper.id, await Promise.all(group.map(async ({ path }) => ({ folder: dirname(path), stamp: await stampOf(dirname(path)) }))));
        else same.delete(paper.id);
        return { ...paper, readBy: VENDORS.filter((vendor) => group.some((one) => one.paper.readBy.includes(vendor))) };
      }),
    );
  }

  return {
    async list(folder) {
      const whole = ({ root }: Source): string | null => (root === 'home' ? home : folder);
      const found = async (kind: Paper['kind'], source: Source, inside: string): Promise<Found | null> => {
        const root = whole(source);
        if (root === null) return null;
        const path = join(root, inside);
        const first = await readFirst(path, HEAD_BYTES);
        if (first === null) return null;
        const id = createHash('sha256').update(path).digest('hex').slice(0, 32);
        places.set(id, path);
        const head = kind === 'skill' ? headOf(first.text) : { name: null, does: null };
        const everywhere = source.root === 'home';
        const own = basename(kind === 'skill' ? dirname(path) : path);
        // On the shelves the app itself puts them on, and nowhere else: what lies with one program's own things, or is a link there, was put there by something else, which looks after it.
        const removable =
          kind === 'skill' &&
          SKILL_SHELVES.all.includes(source.at) &&
          (await lstat(dirname(path)).then((one) => one.isDirectory(), () => false)) &&
          (await isOurs(root, source.at, everywhere).catch(() => false));
        const paper: Paper = { id, kind, name: head.name ?? own, does: head.does, readBy: source.readBy, everywhere, place: `${everywhere ? '~/' : ''}${inside}`, removable };
        return { paper, path, is: kind === 'rule' ? id : JSON.stringify([everywhere, removable, own, first.cut, createHash('sha256').update(first.text).digest('hex')]) };
      };
      const all = await Promise.all([
        ...RULE_FILES.map(async (source) => [await found('rule', source, source.at)]),
        ...RULE_FOLDERS.map(async (source) => {
          const root = whole(source);
          const names = root === null ? [] : await namesIn(join(root, source.at), (name) => /\.md$/i.test(name));
          return Promise.all(names.map((name) => found('rule', source, `${source.at}/${name}`)));
        }),
        ...SKILL_FOLDERS.map(async (source) => {
          const root = whole(source);
          // One that begins with a dot is the program's own.
          const names = root === null ? [] : await namesIn(join(root, source.at), (name) => !name.startsWith('.'));
          return Promise.all(names.map((name) => found('skill', source, `${source.at}/${name}/SKILL.md`)));
        }),
      ]);
      // Where the project is the person's own folder, one file is both the project's and everybody's: told once.
      const seen = new Set<string>();
      return together(all.flat().filter((one): one is Found => one !== null && !seen.has(one.paper.id) && seen.add(one.paper.id) !== undefined));
    },
    async read(id) {
      const path = places.get(id);
      return path === undefined ? null : readFirst(path, PAPER_MOST);
    },
    pathOf: (id) => places.get(id) ?? null,
    async foldersOf(id) {
      const listed = same.get(id) ?? [];
      const now = await Promise.all(listed.map(({ folder }) => stampOf(folder)));
      return listed.every(({ stamp }, which) => now[which] === null || now[which] === stamp) ? listed.map(({ folder }) => folder) : [];
    },
  };
}
