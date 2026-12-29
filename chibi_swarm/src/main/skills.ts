import { createHash } from 'node:crypto';
import { mkdir, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PAPER_MOST } from '../contracts/app-api.ts';
import type { SkillFor, SkillLook, SkillPut } from '../contracts/skill.ts';
import { headOf } from '../domain/paper-head.ts';
import type { SkillToCheck } from '../domain/skill-check.ts';
import { isInside, kindAt } from '../storage/real-place.ts';
import { inTurn, patiently } from '../storage/safe-file.ts';
import { actsOf, folderName, readSkill, SKILL_SHELVES, SKILL_TEXT, withHead, type SkillRead } from '../storage/skill-files.ts';

/**
 * Puts a skill the person chose where the four read theirs, and takes one away again. What was looked at is kept here
 * until then, so that nothing can be changed between the look and the yes. Nothing is ever written over or deleted:
 * what has to make way goes to the bin.
 */

export type SkillPutAsk = {
  readonly id: string;
  readonly for: SkillFor;
  /** The folder it is put under, and whether that is the person's own: theirs may lead where they like. */
  readonly root: string;
  readonly everywhere: boolean;
  /** What it is for, where it does not say so. */
  readonly does: string;
  /** In the place of one of that name. */
  readonly instead: boolean;
};
export type Skills = {
  look(path: string): Promise<SkillLook>;
  put(ask: SkillPutAsk): Promise<SkillPut>;
  /** All that would be put there, to be read through first; null: it is not known any more. */
  toCheck(id: string): SkillToCheck | null;
  /** Takes these folders away, each to the bin; they are asked for when nothing else is under way. False: there are none, or one of them is still there. */
  take(folders: () => Promise<readonly string[]>): Promise<boolean>;
};
/** `trash`: puts a folder in the bin; false where that could not be done, and then it is still there. */
export type SkillsDeps = { newId(): string; trash(path: string): Promise<boolean> };

export function createSkills({ newId, trash }: SkillsDeps): Skills {
  /** What was looked at last: the page shows one at a time. */
  let looked: { readonly id: string; readonly read: SkillRead } | null = null;

  async function write(folder: string, { text, files }: SkillRead, named: string, does: string): Promise<void> {
    await mkdir(folder);
    await writeFile(join(folder, SKILL_TEXT), withHead(text, named, does), { flag: 'wx' });
    for (const { at, bytes, mark } of files) {
      const path = join(folder, ...at.split('/'));
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes, { flag: 'wx' });
      // Where that cannot be kept, on a disk of another kind, the rest of it is there all the same.
      if (mark !== null) await writeFile(`${path}:Zone.Identifier`, mark).catch(() => undefined);
    }
  }

  /** Takes away what was written there by `write`, and only that: what somebody else has put in there since stays. */
  async function unwrite(folder: string, { files }: SkillRead): Promise<void> {
    const names = files.map(({ at }) => at.split('/'));
    for (const name of [[SKILL_TEXT], ...names]) await patiently(() => unlink(join(folder, ...name))).catch(() => undefined);
    const inside = new Set(names.flatMap((name) => name.slice(0, -1).map((_, deep) => join(folder, ...name.slice(0, deep + 1)))));
    for (const one of [...[...inside].sort((a, b) => b.length - a.length), folder]) await patiently(() => rmdir(one)).catch(() => undefined);
  }

  async function put({ id, for: whom, root, everywhere, does, instead }: SkillPutAsk): Promise<SkillPut> {
    if (looked === null || looked.id !== id) return 'gone';
    const { read } = looked;
    const named = headOf(read.text).name ?? read.base;
    const name = folderName(named);
    // Beside the shelf's own ones, under a name that no program takes for a skill's.
    const mark = createHash('sha256').update(newId()).digest('hex').slice(0, 8);
    const places = SKILL_SHELVES[whom].map((one) => {
      const shelf = join(root, one);
      return { shelf, at: join(shelf, name), new: join(shelf, `.${name}.${mark}`), old: join(shelf, `.${name}.${mark}.old`, name) };
    });
    if (!everywhere) for (const { shelf } of places) if (!(await isInside(root, shelf))) return 'outside';
    const there = await Promise.all(places.map(({ at }) => kindAt(at)));
    if (there.includes('link')) return 'linked';
    const before = places.filter((_, which) => there[which] !== 'none');
    if (!instead && before.length > 0) return 'there';
    /** How what was moved goes back, the last first. */
    const back: (() => Promise<void>)[] = [];
    const move = async (from: string, to: string): Promise<void> => {
      await patiently(() => rename(from, to));
      back.unshift(() => patiently(() => rename(to, from)));
    };
    try {
      for (const place of places) {
        await mkdir(place.shelf, { recursive: true });
        await write(place.new, read, named, does);
      }
      // All of it is in its place, on each shelf, before anything goes to the bin: until then every step can be taken back.
      for (const place of before) {
        await mkdir(dirname(place.old));
        await move(place.at, place.old);
      }
      for (const place of places) await move(place.new, place.at);
      let gone = 0;
      for (const place of before) if (await trash(place.old)) gone++;
      if (gone === 0 && before.length > 0) throw new Error('no bin');
      return gone < before.length ? 'kept' : 'done';
    } catch (error) {
      let isBack = true;
      for (const step of back) await step().catch(() => (isBack = false));
      if (!isBack) return 'half';
      throw error;
    } finally {
      // Its own, and only what is left of it: one that is in its place has another name by now, and a folder that still holds an older one stays.
      for (const place of places) {
        await unwrite(place.new, read);
        await rmdir(dirname(place.old)).catch(() => undefined);
      }
    }
  }

  return {
    async look(path) {
      const read = await readSkill(path);
      if (typeof read === 'string') return { wrong: read };
      const { name, does } = headOf(read.text);
      const id = newId();
      looked = { id, read };
      const shown = Buffer.from(read.text, 'utf8');
      return {
        seen: {
          id,
          name: name ?? read.base,
          does,
          text: { text: new TextDecoder('utf-8').decode(shown.subarray(0, PAPER_MOST), { stream: true }), cut: shown.length > PAPER_MOST },
          files: read.files.length,
          programs: read.programs,
          acts: actsOf(read.text),
          left: read.left,
          beside: read.beside,
        },
      };
    },
    toCheck(id) {
      if (looked === null || looked.id !== id) return null;
      const { text, files, programs } = looked.read;
      return { text, files: files.map(({ at, bytes }) => ({ at, bytes, runs: programs.includes(at) })) };
    },
    put: (ask) => inTurn('skills', () => put(ask).catch((): SkillPut => 'failed')),
    take: (folders) =>
      inTurn('skills', async () => {
        const those = await folders();
        let isDone = those.length > 0;
        for (const folder of those) {
          const kind = await kindAt(folder).catch(() => 'other' as const);
          if (kind === 'none') continue;
          // A link is somebody else's doing: what it leads to is not to go with it.
          if (kind !== 'folder' || !(await trash(folder))) isDone = false;
        }
        return isDone;
      }),
  };
}
