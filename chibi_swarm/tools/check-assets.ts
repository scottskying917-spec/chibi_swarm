#!/usr/bin/env node
/**
 * Stops a build when the pictures are not exactly the pinned set.
 *
 *   node tools/check-assets.ts            before the build: `assets/` holds the pinned manifest and exactly the pictures it lists
 *   node tools/check-assets.ts --built    after it: so does what the build copied into `dist/renderer`
 *
 * The build copies the whole folder into the app, so a note, a backup or a changed picture left there would be
 * shipped; the second check covers anything that got in between the first one and the copying.
 */
import { resolve } from 'node:path';
import { folderProblems, pagesOwn, pinProblems } from './asset-folder.ts';
import { plainError } from './plain.ts';

const root = resolve(import.meta.dirname, '..');
/** In the built page, its own files: the page, what the bundler writes, the pictures of the circles of the allowance bars and of the parts the four walk by, its types and its music, each exactly as it is in the source. */
const builtPagesOwn = pagesOwn(resolve(root, 'dist/renderer'), resolve(root, 'src/renderer/frame/quota'), resolve(root, 'src/renderer/fonts'), resolve(root, 'src/renderer/music'), resolve(root, 'src/strides/parts'));

try {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--built')) throw new Error('usage: node tools/check-assets.ts [--built]');
  const built = args[0] === '--built';
  const dir = resolve(root, built ? 'dist/renderer' : 'assets');
  const where = built ? 'dist/renderer' : 'assets/';
  const wrong = [...folderProblems(dir, built ? builtPagesOwn : undefined), ...pinProblems(dir, resolve(root, 'assets.pin.json'))];
  if (wrong.length) {
    console.error(`${where} is not exactly the pinned pictures (${wrong.length}): ${wrong.slice(0, 10).join('; ')}${wrong.length > 10 ? '; ...' : ''}`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(plainError(root, error));
  process.exitCode = 1;
}
