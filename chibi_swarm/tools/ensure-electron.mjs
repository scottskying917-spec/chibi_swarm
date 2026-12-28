#!/usr/bin/env node
// Runs after `npm install`. Electron fetches its program the first time it is asked for, and ten tests asking at once
// trip over each other, so it is fetched here. An install without the development packages has no Electron: nothing to do.
// Nor where nothing starts it, and that is said (the checks on GitHub).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const install = join(root, 'node_modules', 'electron', 'install.js');
if (existsSync(install) && !process.env.ELECTRON_SKIP_BINARY_DOWNLOAD) {
  const ran = spawnSync(process.execPath, [install], { encoding: 'utf8' });
  // What the installer says is shown without where this machine keeps the project: the project's folder as ".", any other full path left out.
  const plain = (text) => text.replaceAll(root, '.').replaceAll(root.replaceAll('\\', '/'), '.').replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\s'"]*/g, '<a path>');
  if (ran.stdout) process.stdout.write(plain(ran.stdout));
  if (ran.stderr) process.stderr.write(plain(ran.stderr));
  if (ran.error) console.error(`electron's installer did not start: ${ran.error.code ?? 'error'}`);
  process.exit(ran.status ?? 1);
}
