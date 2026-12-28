/**
 * `npm run pack` empties release/<version>/win-unpacked before it fills it again. With the packaged app open from there it gets
 * half way and stops, and the app that is open has lost its files: so it does not begin then.
 */
import { closeSync, existsSync, openSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string };
const exe = resolve(root, 'release', version, 'win-unpacked', 'Chibi Swarm.exe');
if (existsSync(exe)) {
  try {
    // Windows opens the file of a running program for no writing.
    closeSync(openSync(exe, 'r+'));
  } catch (error) {
    console.error(`Chibi Swarm is open from ${exe} (${(error as NodeJS.ErrnoException).code}). Close it, or pack to another folder: npx electron-builder --dir -c.directories.output=release/<name>`);
    process.exit(1);
  }
}
