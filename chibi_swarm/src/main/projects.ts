import { stat } from 'node:fs/promises';
import { posix, win32 } from 'node:path';
import * as z from 'zod';
import type { RecentRow } from '../contracts/app-api.ts';
import type { HookLine } from '../contracts/hook-line.ts';
import { plainLine } from '../contracts/plain-text.ts';
import { placeOf, projectKey } from '../domain/from-hook.ts';
import { ROOMS } from '../domain/room.ts';
import { keptFile } from '../storage/kept-file.ts';
import { inTurn, pathKey } from '../storage/safe-file.ts';
import { whereReally } from '../storage/real-place.ts';
import { tr } from '../words/tr.ts';

/**
 * The person's projects: the folders they chose, each with the style of its room, in the order of the tabs. The whole
 * path of a folder is kept here, in the app's own folder, and goes no further than the main process and the chat host.
 */
const Project = z.strictObject({
  key: z.string().regex(/^[\w.:-]{1,80}$/),
  label: z.string().min(1).max(120),
  folder: z.string().min(1).max(4096),
  /** Where that folder really was when it was chosen, with every link on the way followed. Not there in what was kept before this was looked at, until it is read. */
  real: z.string().min(1).max(4096).optional(),
  style: z.string().refine((style) => Object.hasOwn(ROOMS, style), 'a style there is'),
  addedAt: z.iso.datetime({ offset: true }),
});
export type Project = Readonly<z.infer<typeof Project>>;
const Kept = z.strictObject({ v: z.literal(1), projects: z.array(Project) });

/** The order in which new projects are given a style. */
const STYLES = ['gaming', 'sea', 'zen', 'royal', 'loft', 'office'] as const;
/** The first style no project has; with all of them in use, round again from the first. */
const styleFor = (projects: readonly Project[]): string => STYLES.find((style) => !projects.some((project) => project.style === style)) ?? STYLES[projects.length % STYLES.length]!;

export const RECENT_MOST = 8;

/** The names in a path, from the last one up. */
const namesIn = (folder: string): string[] => folder.split(/[\\/]/).map((name) => plainLine(name).trim().slice(0, 120)).filter((name) => name !== '').reverse();
/** The name of the folder that `folder` is in, for telling two of one name apart. The person's home folder goes by no name: that is often their own. */
export function parentName(folder: string, home: string, platform: NodeJS.Platform): string | null {
  const { dirname } = platform === 'win32' ? win32 : posix;
  return projectKey(dirname(folder), platform) === projectKey(home, platform) ? tr`個人資料夾` : (namesIn(folder)[1] ?? null);
}

/** A folder as a project has it. */
export type Placed = Required<Pick<Project, 'key' | 'label' | 'folder' | 'real'>>;

export type Projects = {
  list(): Promise<readonly Project[]>;
  /** Null when there is no such folder. One that is a project already is given as it is. */
  add(folder: string): Promise<Project | null>;
  /** A folder as it would be a project's; null when there is no such folder. */
  look(folder: string): Promise<Placed | null>;
  /** The project of this key is at `to` now, at its place among the others and with its style. Where that is a project already, it is that one, and this one is gone. */
  move(key: string, to: Placed): Promise<readonly Project[]>;
  /** The same for a folder that `recent` told of, by its key. */
  addRecent(key: string): Promise<Project | null>;
  remove(key: string): Promise<readonly Project[]>;
  /** A style there is not changes nothing. */
  restyle(key: string, style: string): Promise<readonly Project[]>;
  /** The folders in which the tools worked lately and that are no projects yet, newest first. */
  recent(lines: readonly Pick<HookLine, 'at' | 'folder'>[]): Promise<readonly RecentRow[]>;
  /** Whether a project's folder is still the one that was chosen: `moved` when its path leads somewhere else now, or nobody can say where; `gone` when there is nothing. */
  still(project: Project): Promise<'same' | 'moved' | 'gone'>;
  /** Whether there is nothing any more where this folder was; not where its whole disk is not there. */
  gone(folder: string): Promise<boolean>;
};

export function createProjects({ file, home, platform, now }: { file: string; home: string; platform: NodeJS.Platform; now(): number }): Projects {
  const kept = keptFile(file, Kept, { v: 1, projects: [] });
  const { isAbsolute, parse } = platform === 'win32' ? win32 : posix;
  /** The folders last told of, by their keys: the page knows no more of them than that. */
  let told = new Map<string, string>();

  const read = async (): Promise<readonly Project[]> => (await kept.read()).projects;
  /** One change at a time, each made to what the one before it left. */
  const change = (make: (projects: readonly Project[]) => readonly Project[]): Promise<readonly Project[]> =>
    inTurn(`projects:${pathKey(file)}`, async () => {
      const before = await read();
      const after = make(before);
      if (after !== before) await kept.write({ v: 1, projects: [...after] });
      return after;
    });
  const list = async (): Promise<readonly Project[]> => {
    const projects = await read();
    const reals = new Map<string, string>();
    for (const { key, folder, real } of projects) {
      const place = real === undefined ? await whereReally(folder).catch(() => null) : null;
      if (place !== null) reals.set(key, place);
    }
    if (reals.size === 0) return projects;
    const filled = (before: readonly Project[]) => before.map((project) => (project.real === undefined && reals.has(project.key) ? { ...project, real: reals.get(project.key)! } : project));
    return change(filled).catch(() => filled(projects));
  };

  const isThere = async (folder: string): Promise<boolean> => isAbsolute(folder) && (await stat(folder).then((found) => found.isDirectory(), () => false));
  const look = async (folder: string): Promise<Placed | null> => {
    const [label] = namesIn(folder);
    const real = (await isThere(folder)) ? await whereReally(folder).catch(() => null) : null;
    return real === null || label === undefined ? null : { key: projectKey(folder, platform), label, folder, real };
  };
  /** Where a folder really is now: null when there is nothing, undefined when nobody can say. */
  const placeNow = (folder: string): Promise<string | null | undefined> => whereReally(folder).catch((error: NodeJS.ErrnoException) => (error.code === 'ENOENT' || error.code === 'ENOTDIR' ? null : undefined));
  const addOne = async (folder: string): Promise<Project | null> => {
    const found = await look(folder);
    if (found === null) return null;
    const projects = await change((before) => (before.some((project) => project.key === found.key) ? before : [...before, { ...found, style: styleFor(before), addedAt: new Date(now()).toISOString() }]));
    return projects.find((project) => project.key === found.key)!;
  };
  /** In the order they were chosen, however long each takes to look at. */
  const add = (folder: string): Promise<Project | null> => inTurn(`project-add:${pathKey(file)}`, () => addOne(folder));

  return {
    list,
    add,
    look,
    move: (key, to) =>
      change((before) => {
        const isOn = to.key !== key && before.some((project) => project.key === to.key);
        return isOn ? before.filter((project) => project.key !== key) : before.map((project) => (project.key === key ? { ...project, ...to } : project));
      }),
    addRecent: async (key) => (told.has(key) ? add(told.get(key)!) : null),
    remove: (key) => change((before) => before.filter((project) => project.key !== key)),
    restyle: (key, style) => change((before) => (Object.hasOwn(ROOMS, style) ? before.map((project) => (project.key === key ? { ...project, style } : project)) : before)),
    async recent(lines) {
      const mine = await list();
      const own = new Set(mine.map((project) => project.key));
      const found = new Map<string, { label: string; folder: string }>();
      for (const { folder } of [...lines].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
        if (folder === null || !isAbsolute(folder)) continue;
        const { key } = placeOf(folder, mine, platform) ?? { key: null };
        const [label] = namesIn(folder);
        if (key !== null && label !== undefined && !own.has(key) && !found.has(key)) found.set(key, { label, folder });
      }
      // One that was given another name or taken away since cannot be added.
      const there = await Promise.all([...found].map(async (row) => ((await isThere(row[1].folder)) ? [row] : [])));
      const rows = new Map(there.flat().slice(0, RECENT_MOST));
      told = new Map([...rows].map(([key, { folder }]) => [key, folder]));
      return [...rows].map(([key, { label, folder }]) => ({ key, label, parent: [...rows].some(([other, row]) => other !== key && row.label === label) ? parentName(folder, home, platform) : null }));
    },
    async still({ key, folder, real: chosen }) {
      // One whose folder was not there when the list was read has no place to compare with yet.
      const real = chosen ?? (await list()).find((project) => project.key === key)?.real;
      const place = await placeNow(folder);
      if (place === null) return 'gone';
      if (place === undefined || real === undefined || projectKey(place, platform) !== projectKey(real, platform)) return 'moved';
      // A file can lie there by now, under the name the folder had.
      return (await isThere(folder)) ? 'same' : 'gone';
    },
    gone: async (folder) => (await placeNow(folder)) === null && (await isThere(parse(folder).root)),
  };
}
