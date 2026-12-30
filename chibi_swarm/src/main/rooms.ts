import { KeptRooms, KeptTemplates, TEMPLATES_MOST, type Arrangement, type Arrangements, type SavedRoom } from '../contracts/rooms.ts';
import { ROOMS } from '../domain/room.ts';
import { soundIn } from '../domain/sound-room.ts';
import { keptFile } from '../storage/kept-file.ts';
import { inTurn, isUnread, pathKey } from '../storage/safe-file.ts';

/**
 * The rooms as the person arranged them, kept in two files of the app's own. A project's arrangements are not with the
 * list of the projects: an app of before this would take that whole list for broken. They outlive the project's tab, so
 * that a project that comes back has its room again.
 */
export type Rooms = {
  /** Reads both files: before that, and where nothing reads, there is nothing. */
  load(): Promise<void>;
  /** By the project's key. A project whose rooms are all as they came has none. */
  arranged(): Readonly<Record<string, Arrangements>>;
  templates(): readonly SavedRoom[];
  /** A project's own arrangements are these from now on, and no others. */
  keep(project: string, own: Arrangements): Promise<void>;
  /** What was arranged for one project is another's from now on. Where both were arranged in a style, `first` says whose it is in from here on. */
  move(from: string, to: string, first: 'from' | 'to'): Promise<void>;
  /** Saves an arrangement under a new id, or in the place of the one with this id. Gives its id; null when that one is gone, or there are as many as there can be. */
  save(room: Pick<SavedRoom, 'name' | 'style' | 'picture'> & Arrangement, id: string | null): Promise<string | null>;
  /** Whether that one is kept for sure: the file is read anew where it could not be, and while it cannot be, nobody knows. */
  has(id: string): Promise<boolean>;
  /** False when it is gone. */
  rename(id: string, name: string): Promise<boolean>;
  remove(id: string): Promise<void>;
  /** Looks at what is kept once more: there is furniture that was not there before, or some is there no longer. */
  again(): void;
};

/** So many arrangements of projects are kept: past that the ones that were changed longest ago go. */
const ARRANGED_MOST = 600;

/** Of what was kept of a room, the pieces the person was not shown for want of their pictures: what they change then takes none of them away. */
function unseenIn(before: KeptRooms['kept'][number] | undefined, pieces: readonly { readonly id: number }[], isMissing: (kind: string) => boolean): object[] {
  let id = Math.max(0, ...pieces.map((piece) => piece.id));
  return (before?.pieces ?? []).flatMap((one) => (typeof one === 'object' && one !== null && 'kind' in one && typeof one.kind === 'string' && isMissing(one.kind) ? [{ ...one, id: ++id }] : []));
}

export function createRooms({ rooms, templates, now, newId, isMissing = () => false }: { rooms: string; templates: string; now(): number; newId(): string; isMissing?(kind: string): boolean }): Rooms {
  const roomsFile = keptFile<KeptRooms>(rooms, KeptRooms, { v: 1, kept: [] });
  const templatesFile = keptFile<KeptTemplates>(templates, KeptTemplates, { v: 1, templates: [] });
  let [kept, saved]: [KeptRooms['kept'], KeptTemplates['templates']] = [[], []];
  let [arranged, told]: [Record<string, Arrangements>, readonly SavedRoom[]] = [{}, []];

  const tellRooms = (): void => {
    arranged = {};
    for (const { project, style, ...own } of kept) {
      const sound = soundIn(style, own);
      if (sound !== null) arranged[project] = { ...arranged[project], [style]: sound };
    }
  };
  const tellTemplates = (): void => {
    told = saved.flatMap((one) => {
      const { id, name, style, picture, savedAt, ...own } = one;
      const sound = soundIn(style, own);
      return sound === null ? [] : [{ id, name, style, picture, savedAt, ...sound }];
    });
  };
  const readTemplates = async (): Promise<void> => {
    ({ templates: saved } = await templatesFile.read());
    tellTemplates();
  };
  /**
   * One change at a time, each made to what the one before it left. What could not be written is not so. Where the file
   * could not be read as the app began, nothing is written until the app begins anew: what the page then says of a
   * project's rooms was made without those that are in it.
   */
  const changeRooms = (make: () => KeptRooms['kept']): Promise<void> =>
    inTurn(`rooms:${pathKey(rooms)}`, async () => {
      const next = make();
      await roomsFile.write({ v: 1, kept: next });
      kept = next;
      tellRooms();
    });
  const changeTemplates = <T>(make: () => { next: KeptTemplates['templates'] | null; gives: T }): Promise<T> =>
    inTurn(`rooms:${pathKey(templates)}`, async () => {
      // Could it not be read as the app began, it is now: one more is one more beside those that are in it.
      if (isUnread(templates)) await readTemplates();
      const { next, gives } = make();
      if (next === null) return gives;
      await templatesFile.write({ v: 1, templates: next });
      saved = next;
      tellTemplates();
      return gives;
    });

  return {
    async load() {
      const [{ kept: found }] = await Promise.all([roomsFile.read(), readTemplates()]);
      kept = found;
      tellRooms();
    },
    again() {
      tellRooms();
      tellTemplates();
    },
    arranged: () => arranged,
    templates: () => told,
    keep: (project, own) =>
      changeRooms(() => {
        const others = kept.filter((one) => one.project !== project || !Object.hasOwn(ROOMS, one.style));
        const its = Object.entries(own).flatMap(([style, room]) => {
          const sound = soundIn(style, room);
          if (sound === null) return [];
          const before = kept.find((one) => one.project === project && one.style === style);
          return [{ project, style, ...sound, pieces: [...sound.pieces, ...unseenIn(before, sound.pieces, isMissing)] }];
        });
        return [...others, ...its].slice(-ARRANGED_MOST);
      }),
    move: (from, to, first) =>
      changeRooms(() => {
        const [wins, gives] = first === 'from' ? [from, to] : [to, from];
        const won = new Set(kept.flatMap((one) => (one.project === wins ? [one.style] : [])));
        return kept.flatMap((one) => (one.project === gives && won.has(one.style) ? [] : [one.project === from ? { ...one, project: to } : one]));
      }),
    save: ({ name, style, picture, ...own }, id) =>
      changeTemplates<string | null>(() => {
        const sound = soundIn(style, own);
        if (sound === null) return { next: null, gives: null };
        const one = { id: id ?? newId(), name, style, ...sound, pieces: [...sound.pieces], picture, savedAt: new Date(now()).toISOString() };
        if (id !== null) return saved.some((was) => was.id === id) ? { next: saved.map((was) => (was.id === id ? one : was)), gives: id } : { next: null, gives: null };
        return saved.length >= TEMPLATES_MOST ? { next: null, gives: null } : { next: [...saved, one], gives: one.id };
      }),
    has: (id) => changeTemplates(() => ({ next: null, gives: !isUnread(templates) && saved.some((one) => one.id === id) })),
    rename: (id, name) => changeTemplates(() => (saved.some((one) => one.id === id) ? { next: saved.map((one) => (one.id === id ? { ...one, name } : one)), gives: true } : { next: null, gives: false })),
    remove: (id) => changeTemplates(() => ({ next: saved.filter((one) => one.id !== id), gives: undefined })),
  };
}
