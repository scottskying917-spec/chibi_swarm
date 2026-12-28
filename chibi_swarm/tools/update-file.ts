/**
 * Writes `latest.json` beside the program that installs this version (`npm run installer`): by it the app that is in
 * use learns of this one, and whether what it fetched is this one (src/main/updates.ts). Both go on the download page.
 * What is new is in `news.json`, a few lines for the person who reads them in the app.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Newest, NewsElsewhere, setupName } from '../src/contracts/update.ts';

type Written = { readonly version: string; readonly news: readonly string[]; /** The same in the app's other languages. */ readonly elsewhere?: NewsElsewhere };
export function newestOf(version: string, program: Uint8Array, written: Written): Newest {
  if (written.version !== version) throw new Error(`news.json tells of ${written.version}, and this is ${version}`);
  return Newest.parse({ v: 1, version, size: program.byteLength, sha512: createHash('sha512').update(program).digest('hex'), news: written.news, ...(written.elsewhere !== undefined && { elsewhere: NewsElsewhere.parse(written.elsewhere) }) });
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '..');
  const read = (file: string): unknown => JSON.parse(readFileSync(resolve(root, file), 'utf8'));
  const { version } = read('package.json') as { version: string };
  const folder = resolve(root, 'release', version);
  const newest = newestOf(version, readFileSync(resolve(folder, setupName(version))), read('news.json') as Written);
  writeFileSync(resolve(folder, 'latest.json'), `${JSON.stringify(newest, null, 2)}\n`);
  console.log(`release/${version}/latest.json: ${newest.size} bytes, ${newest.news.length} lines of news`);
}
