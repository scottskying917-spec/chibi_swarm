import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, mkdir, open, readdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Vendor } from '../contracts/activity.ts';
import { AS_IT_CAME, FIRST_SLOTS, KeptLook, KeptLooks, LOOK_SLOTS, LookPicture as OnePicture, LOOKS_MOST, PictureFile, type Fit, type GivenLook, type Look, type LookPicture, type LookPictures, type LookSlot, type LookTaken, type NewPicture, type Worn } from '../contracts/looks.ts';
import { freeLookName, slotsOf, standsIn } from '../domain/looks.ts';
import { pictureSaid } from '../domain/picture-size.ts';
import { keptFile } from '../storage/kept-file.ts';
import { backupName, inTurn, isMissing, isUnread, pathKey, patiently, readSafely, writeAll } from '../storage/safe-file.ts';

/**
 * The looks the person made for the four, and who wears which: one file that tells of them, and a folder with their
 * pictures. Only pictures and numbers are ever taken in. A picture's file is called by what is in it, so that nothing
 * the person or a page says is ever part of a path.
 */
export type Looks = {
  /** Reads what is kept: before that there is nothing. */
  load(): Promise<void>;
  looks(): readonly Look[];
  worn(): Worn;
  /** A look as it is this moment, with all of its pictures: what is changed later changes nothing of it. Null when it is gone. `bytesOf`: what is in a picture's file; null when that is gone, or is not what it was. */
  whole(id: string): Promise<{ readonly look: Look; bytesOf(file: string): Promise<Uint8Array | null>; /** How many more it has, of which this app has no picture. */ readonly lacks: number } | null>;
  /** A new look with its first picture, worn at once by `vendor`; `drawing`: what it was made of. Gives its id; null when there are as many as there can be, or the picture is none. */
  make(name: string, slot: LookSlot, picture: NewPicture, vendor: Vendor, drawing?: string): Promise<string | null>;
  /** What was put together in the maker, with every picture of it, as a new look or in the place of all there was of one (`id`). Gives its id; null when it could not be: nothing is changed then. */
  save(what: { readonly id: string | null; readonly was?: Look['made']; readonly name: string; readonly how: string; readonly pictures: Readonly<Partial<Record<LookSlot, NewPicture>>>; readonly vendor: Vendor | null }): Promise<string | null>;
  /** The pictures of one that was put together just so (`how`), drawn anew: but for those that are not the maker's any more, and where the person set one right it stays so. False too when it is put together another way by now. */
  redraw(id: string, how: string, pictures: Readonly<Partial<Record<LookSlot, NewPicture>>>): Promise<boolean>;
  /** Takes in one the person was given, whole or not at all, under a name none has yet. Nobody wears it. */
  takeIn(look: GivenLook): Promise<LookTaken>;
  /** Puts pictures in, in the place of those that are there: all of them or none. This and the ones below: false when that could not be done. */
  put(id: string, pictures: Readonly<Partial<Record<LookSlot, NewPicture>>>): Promise<boolean>;
  fit(id: string, slot: LookSlot, fit: Fit): Promise<boolean>;
  /** Takes a picture out: not the last there is of it standing. */
  takeOut(id: string, slot: LookSlot): Promise<boolean>;
  rename(id: string, name: string): Promise<boolean>;
  /** What the person says of its nature: nothing at all takes it away. */
  nature(id: string, nature: string): Promise<boolean>;
  /** Whoever wears it has the look it came with again. */
  remove(id: string): Promise<boolean>;
  /** Null: the look it came with. */
  wear(vendor: Vendor, id: string | null): Promise<boolean>;
};

export const pictureName = (file: string): string => `${file}.webp`;
/** What the file held when it could not be read is kept beside it, under this, before anything is written over it. */
export const unreadName = (file: string): string => `${file}.unread`;
/** Every picture's file named in a text. */
const namesIn = (text: string): Set<string> => new Set(text.match(/[0-9a-f]{64}/g));
/** What a picture's file is called by. */
const nameOf = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
/** Without the drawing it was made of, once the picture in `slot` is another one, or none. */
const drawnNoMore = ({ from, ...look }: Look, slot: LookSlot): Look => (from === undefined || from.slot === slot ? look : { ...look, from });
/** The same look, with another picture in `slot` than what it came to have there: not the drawing's, nor the maker's. */
const changedIn = (look: Look, slot: LookSlot): Look => {
  const now = drawnNoMore(look, slot);
  return now.made === undefined || now.made.but.includes(slot) ? now : { ...now, made: { ...now.made, but: [...now.made.but, slot] } };
};

export function createLooks({ file, folder, now, newId }: { file: string; folder: string; now(): number; newId(): string }): Looks {
  const nothing: KeptLooks = { v: 1, looks: [], worn: {} };
  const kept = keptFile<KeptLooks>(file, KeptLooks, nothing);
  let [looks, worn]: [readonly Look[], Worn] = [[], {}];
  /** Those of the file this app cannot read: they are written back as they were. */
  let strange: readonly unknown[] = [];
  /** The pictures of a look that cannot be read, or whose file is not there: written back with it, but for where there is another picture now. */
  const aside = new Map<string, Readonly<Record<string, unknown>>>();
  /** How one was put together, where that cannot be read (of a later version of the app, maybe): the same. */
  const madeAside = new Map<string, unknown>();
  const asKept = (look: Look) => ({ ...look, ...(look.made === undefined && madeAside.has(look.id) && { made: madeAside.get(look.id) }), pictures: { ...aside.get(look.id), ...look.pictures } });
  /** Every picture's file these name, with what is put aside of them. */
  const filesOf = (some: readonly Look[]): Set<string> => namesIn(JSON.stringify(some.map((look) => [look.pictures, aside.get(look.id)])));
  /** Pictures no look has any more and the spare copy of the list still names: without them the looks in it would be of no use. They go once it names them no longer. */
  const spared = new Set<string>();
  /** Every picture's file the spare copy names; null when nobody can say just now. */
  const inSpare = (): Promise<ReadonlySet<string> | null> => patiently(() => readFile(backupName(file), 'utf8')).then(namesIn, (error: unknown) => (isMissing(error) ? new Set() : null));

  /** One change at a time, each made to what the one before it left. What could not be written is not so. */
  const change = <T>(make: () => Promise<{ looks?: readonly Look[]; worn?: Worn; /** Pictures that are to go at once. */ gone?: ReadonlySet<string>; gives: T }>): Promise<T> =>
    inTurn(`looks:${pathKey(file)}`, async () => {
      // Could the list not be read as the app began, it is now: what is changed is changed in what it holds.
      if (isUnread(file)) await read();
      const next = await make();
      if (next.looks === undefined && next.worn === undefined) return next.gives;
      const all = { looks: next.looks ?? looks, worn: next.worn ?? worn };
      await kept.write({ v: 1, looks: [...strange, ...all.looks.map(asKept)], worn: { ...all.worn } });
      for (const name of filesOf(looks)) spared.add(name);
      ({ looks, worn } = all);
      // Never one that something the app cannot read still names.
      const [wanted, others] = [filesOf(looks), JSON.stringify(strange)];
      for (const name of spared) if (wanted.has(name) || others.includes(name)) spared.delete(name);
      const spare = spared.size === 0 ? null : await inSpare();
      for (const name of spared) {
        if (next.gone?.has(name) !== true && spare?.has(name) !== false) continue;
        spared.delete(name);
        await rm(join(folder, pictureName(name)), { force: true, maxRetries: 3 }).catch(() => {});
      }
      return next.gives;
    });
  const changed = (id: string, how: (look: Look) => Look | null | Promise<Look | null>): Promise<boolean> =>
    change(async () => {
      const was = looks.find((look) => look.id === id);
      const now = was === undefined ? null : await how(was);
      return now === null ? { gives: false } : { looks: looks.map((look) => (look.id === id ? now : look)), gives: true };
    });

  const bytesIn = async (picture: string): Promise<Uint8Array | null> => {
    const bytes = await readFile(join(folder, pictureName(picture))).catch(() => null);
    return bytes !== null && nameOf(bytes) === picture ? bytes : null;
  };

  /** Writes a picture's file, unless the very same is there. Null when what came is no picture of the size it is said to have. */
  async function keep({ bytes, ...rest }: NewPicture): Promise<LookPicture | null> {
    const said = pictureSaid(bytes);
    if (said === null || said.type !== 'webp' || said.width !== rest.w || said.height !== rest.h) return null;
    const name = nameOf(bytes);
    const path = join(folder, pictureName(name));
    // One cut short when the machine lost its power has the right size and nothing in it: it is what is in it that counts.
    if (!(await readFile(path).catch(() => null))?.equals(bytes)) {
      await mkdir(folder, { recursive: true });
      const written = await open(`${path}.new`, 'w');
      try {
        await writeAll(written, bytes, 0);
        await written.sync();
      } finally {
        await written.close();
      }
      await patiently(() => rename(`${path}.new`, path));
    }
    return { file: name, ...rest };
  }

  /** Writes the files of all these pictures; null when one of them is no picture. */
  async function keepAll(come: Readonly<Partial<Record<LookSlot, NewPicture>>>): Promise<LookPictures | null> {
    const pictures: Partial<Record<LookSlot, LookPicture>> = {};
    for (const slot of slotsOf(come)) {
      const picture = come[slot];
      if (picture === undefined) continue;
      const its = await keep(picture);
      if (its === null) return null;
      pictures[slot] = its;
    }
    return pictures;
  }

  async function read(): Promise<void> {
    const found = await readSafely(file, (text) => KeptLooks.parse(JSON.parse(text)));
    const list = found?.value ?? nothing;
    // There, and no list: what it held is put by before the next change is written over it.
    if (found?.from !== 'file' && !isUnread(file)) await copyFile(file, unreadName(file), constants.COPYFILE_EXCL).catch(() => {});
    const there = new Set((await readdir(folder).catch(() => [])).map((name) => name.toLowerCase()));
    const [sound, odd]: [Look[], unknown[]] = [[], []];
    let unknown = false;
    aside.clear();
    madeAside.clear();
    for (const one of list.looks) {
      const { success, data } = KeptLook.safeParse(one);
      if (!success) {
        odd.push(one);
        continue;
      }
      const [pictures, others]: [Partial<Record<LookSlot, LookPicture>>, Record<string, unknown>] = [{}, {}];
      for (const [slot, its] of Object.entries(data.pictures)) {
        const picture = OnePicture.safeParse(its);
        if (!picture.success || !(LOOK_SLOTS as readonly string[]).includes(slot)) unknown = true;
        else if (there.has(pictureName(picture.data.file))) {
          pictures[slot as LookSlot] = picture.data;
          continue;
        }
        others[slot] = its;
      }
      // Without any of it standing a look cannot be shown: it waits in the file.
      if (!standsIn(pictures)) odd.push(one);
      else {
        sound.push({ ...data, pictures });
        aside.set(data.id, others);
        const { made } = one as { readonly made?: unknown };
        if (made !== undefined && data.made === undefined) madeAside.set(data.id, made);
      }
    }
    [looks, strange] = [sound, odd];
    worn = Object.fromEntries(Object.entries(list.worn).filter(([, id]) => sound.some((look) => look.id === id)));
    // What still lies there and belongs to no look goes when the app begins. Only when the file itself was read and all
    // of it understood, now and ever before: else a picture might be wanted by what was not.
    const putBy = await readFile(unreadName(file)).then(() => true, (error: NodeJS.ErrnoException) => error.code !== 'ENOENT');
    if (found?.from !== 'file' || odd.length > 0 || unknown || putBy) return;
    const spare = await inSpare();
    if (spare === null) return;
    const wanted = new Set(sound.flatMap((look) => Object.values(look.pictures).map((picture) => pictureName(picture!.file))));
    spared.clear();
    for (const name of there) {
      const own = name.replace(/\.webp(\.new)?$/, '');
      if (own === name || !PictureFile.safeParse(own).success || wanted.has(name)) continue;
      if (name === pictureName(own) && spare.has(own)) spared.add(own);
      else await rm(join(folder, name), { force: true }).catch(() => {});
    }
  }

  return {
    load: read,
    looks: () => looks,
    worn: () => worn,
    whole: (id) =>
      inTurn(`looks:${pathKey(file)}`, async () => {
        const look = looks.find((one) => one.id === id);
        if (look === undefined) return null;
        const all = new Map<string, Uint8Array | null>();
        for (const picture of Object.values(look.pictures)) all.set(picture!.file, await bytesIn(picture!.file));
        return { look, bytesOf: async (picture) => all.get(picture) ?? null, lacks: Object.keys(aside.get(id) ?? {}).filter((slot) => !Object.hasOwn(look.pictures, slot)).length };
      }),
    make: (name, slot, picture, vendor, drawing) =>
      change<string | null>(async () => {
        if (looks.length >= LOOKS_MOST || !(FIRST_SLOTS as readonly LookSlot[]).includes(slot)) return { gives: null };
        const its = await keep(picture);
        if (its === null) return { gives: null };
        const look: Look = { id: newId(), name, pictures: { [slot]: its }, savedAt: new Date(now()).toISOString(), ...(drawing !== undefined && { from: { drawing, slot: slot as (typeof FIRST_SLOTS)[number] } }) };
        return { looks: [...looks, look], worn: { ...worn, [vendor]: look.id }, gives: look.id };
      }),
    save: ({ id, was: begun, name, how, pictures: come, vendor }) =>
      change<string | null>(async () => {
        const there = looks.find((look) => look.id === id);
        if (id !== null && there === undefined) return { gives: null };
        // Another by now than the person began with, for the list could not be read then: theirs comes beside it, and neither is lost.
        const isOther = begun !== undefined && (there?.made?.how !== begun.how || there.made.but.some((slot) => !begun.but.includes(slot)));
        const was = isOther ? undefined : there;
        if (was === undefined && looks.length >= LOOKS_MOST) return { gives: null };
        const pictures = standsIn(come) ? await keepAll(come) : null;
        if (pictures === null) return { gives: null };
        const [{ from: _, ...rest }, made]: [Look, Look['made']] = [was ?? { id: newId(), name, pictures, savedAt: new Date(now()).toISOString() }, { how, but: [] }];
        const look: Look = { ...rest, name, pictures, made };
        return { looks: was === undefined ? [...looks, look] : looks.map((one) => (one === was ? look : one)), ...(vendor !== null && { worn: { ...worn, [vendor]: look.id } }), gives: look.id };
      }),
    redraw: (id, how, come) =>
      changed(id, async (look) => {
        const { made } = look;
        const slots = slotsOf(come).filter((slot) => !made?.but.includes(slot));
        if (made?.how !== how) return null;
        const pictures = await keepAll(Object.fromEntries(slots.map((slot) => [slot, come[slot]])));
        if (pictures === null) return null;
        const asSet = Object.fromEntries(
          slots.map((slot) => {
            const [was, now] = [look.pictures[slot], pictures[slot]!];
            return [slot, was === undefined || isDeepStrictEqual(was.fit, was.came ?? AS_IT_CAME) ? now : { ...now, fit: was.fit }];
          }),
        );
        return { ...look, pictures: { ...look.pictures, ...asSet } };
      }),
    takeIn: ({ pictures: given, name, ...rest }) =>
      change<LookTaken>(async () => {
        if (looks.length >= LOOKS_MOST) return { gives: 'too-many' };
        const pictures = await keepAll(given);
        if (pictures === null || !standsIn(pictures)) return { gives: 'not-one' };
        const look: Look = { ...rest, id: newId(), name: freeLookName(name, new Set(looks.map((one) => one.name))), pictures, savedAt: new Date(now()).toISOString() };
        return { looks: [...looks, look], gives: { id: look.id, name: look.name } };
      }),
    put: (id, come) =>
      changed(id, async (look) => {
        const slots = slotsOf(come);
        const pictures = await keepAll(come);
        return pictures === null || slots.length === 0 ? null : { ...slots.reduce(changedIn, look), pictures: { ...look.pictures, ...pictures } };
      }),
    fit: (id, slot, fit) =>
      changed(id, (look) => {
        const picture = look.pictures[slot];
        return picture === undefined ? null : { ...look, pictures: { ...look.pictures, [slot]: { ...picture, fit } } };
      }),
    takeOut: (id, slot) =>
      changed(id, (look) => {
        const { [slot]: out, ...pictures } = look.pictures;
        return out === undefined || !standsIn(pictures) ? null : { ...changedIn(look, slot), pictures };
      }),
    rename: (id, name) => changed(id, (look) => ({ ...look, name })),
    nature: (id, said) => changed(id, ({ nature: _, ...look }) => (said === '' ? look : { ...look, nature: said })),
    remove: (id) =>
      change(async () => {
        const its = looks.filter((look) => look.id === id);
        if (its.length === 0) return { gives: false };
        // What of it was not understood goes with it, and its pictures at once: the person has it deleted whole.
        return { gone: filesOf(its), looks: looks.filter((look) => look.id !== id), worn: Object.fromEntries(Object.entries(worn).filter(([, one]) => one !== id)), gives: true };
      }),
    wear: (vendor, id) =>
      change(async () => {
        if (id !== null && !looks.some((look) => look.id === id)) return { gives: false };
        const { [vendor]: _before, ...others } = worn;
        return { worn: id === null ? others : { ...others, [vendor]: id }, gives: true };
      }),
  };
}
