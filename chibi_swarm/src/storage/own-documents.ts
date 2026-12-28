import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { LANGUAGES, type Language } from '../contracts/language.ts';
import { kindAt } from './real-place.ts';

/**
 * The app's folder in the person's documents, and those in it: where they find what was made for them. Windows can keep
 * a program from putting anything into the documents (its guard against programs that lock files up): it is then in the
 * next of the `places`, the person's own folder.
 */

/** What one of them is called, by the language the app speaks when it is made. The names stay as they are: a folder goes by what it was called then. */
export type Names = Readonly<Record<Language, string>>;
const OWN = 'Chibi Swarm';

/** Where it can be, the one of each language. */
export const ownPlaces = (places: readonly string[], names: Names): readonly string[] => [...new Set(places.flatMap((place) => LANGUAGES.map((language) => join(place, OWN, names[language]))))];

/** Makes a folder where there is nothing. False: something else is there, as a link that leads elsewhere. */
export async function standsAt(folder: string): Promise<boolean> {
  if ((await kindAt(folder)) === 'none') await mkdir(folder, { recursive: true });
  return (await kindAt(folder)) === 'folder';
}

/** The folder, made in the first of the places that lets it be made where there is none in any of them and in any of the languages; null where none does. No link is followed out of them. */
export async function ownFolder(places: readonly string[], names: Names, language: Language): Promise<string | null> {
  for (const place of places) {
    if ((await kindAt(join(place, OWN))) !== 'folder') continue;
    for (const folder of [join(place, OWN, names[language]), ...ownPlaces([place], names)]) if ((await kindAt(folder)) === 'folder') return folder;
  }
  for (const place of places) {
    const mine = join(place, OWN, names[language]);
    if ((await standsAt(join(place, OWN)).catch(() => false)) && (await standsAt(mine).catch(() => false))) return mine;
  }
  return null;
}
