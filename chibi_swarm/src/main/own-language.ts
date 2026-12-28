import { app } from 'electron';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isLanguage, LANGUAGE_ENV, type Language } from '../contracts/language.ts';
import { languageFor, speak } from '../words/tr.ts';
import { placesOf } from './places.ts';

/**
 * Settles which language the app speaks, before anything else of it is loaded: the main process's first import. The one
 * in the person's settings; the one it always spoke, where they have settings from before there were others; and where
 * they have none, as at the first start, the one their Windows is in. (An isolated run is told, and else speaks Chinese.)
 */
function own(): Language {
  const dataDir = process.env.CHIBI_SWARM_DATA_DIR;
  const { settings } = placesOf({ env: process.env, home: homedir(), platform: process.platform, dataDir });
  // The copy beside it is what the settings are read from where they are damaged themselves.
  for (const file of [settings, `${settings}.bak`]) {
    try {
      const { language } = JSON.parse(readFileSync(file, 'utf8')) as { readonly language?: unknown };
      return isLanguage(language) ? language : 'zh';
    } catch {
      // Not there, or not to be read.
    }
  }
  const told = process.env[LANGUAGE_ENV];
  if (dataDir) return isLanguage(told) ? told : 'zh';
  return languageFor(app.getPreferredSystemLanguages()[0] ?? '');
}

export const BEGUN_IN = own();
speak(BEGUN_IN);
