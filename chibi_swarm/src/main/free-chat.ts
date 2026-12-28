import type { Language } from '../contracts/language.ts';
import { ownFolder, ownPlaces, type Names } from '../storage/own-documents.ts';

/** The folder for talking about nothing in particular (「先聊聊，不選資料夾」): in the person's documents, where they find what was made in it. From then on it is a project like any other. */

const NAMES: Names = { zh: '隨便聊聊', en: 'Just chatting', ja: 'おしゃべり' };

/** Where it can be, the one of each language. */
export const freeFolders = (places: readonly string[]): readonly string[] => ownPlaces(places, NAMES);

/** The folder, made where there is none in any of the languages; null where one cannot be made there. */
export const freeFolder = (places: readonly string[], language: Language): Promise<string | null> => ownFolder(places, NAMES, language);
