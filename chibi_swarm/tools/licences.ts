#!/usr/bin/env node
/**
 * Writes the licences of all that other people made and that goes along in the app, into one file that is packed beside it.
 *
 *   node tools/licences.ts            after `vite build`, which leaves the list of what it put in the page
 *
 * The page has more in it than `package.json` names, for its packages bring others along: so the list is Vite's own.
 * What the main process uses is what `dependencies` names; the terminal's package has two more things of others' in it.
 * The list is taken out of `dist`: it goes into the app once, where a person can open it.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import * as z from 'zod';

export type Licence = { readonly name: string; readonly version: string; readonly identifier: string; readonly text: string };
const Listed = z.array(z.object({ name: z.string().min(1), version: z.string().min(1), identifier: z.string().min(1), text: z.string().trim().min(1) }));

const HEAD = `Chibi Swarm 用到的別人的作品，和它們的授權條款。
Third-party software in Chibi Swarm, and the terms it is passed on under.

字型的授權是旁邊的兩個檔案（檔名有 OFL）。
Electron 和 Chromium 的在程式所在的資料夾：LICENSE.electron.txt、LICENSES.chromium.html。
`;

/** The file: each once, by name. Throws when there is one without its terms: it may not be passed on so. */
export function licencesText(all: readonly Licence[]): string {
  const each = new Map(Listed.parse(all).map((one) => [`${one.name} ${one.version}`, one]));
  const parts = [...each].sort(([a], [b]) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1)).map(([name, { identifier, text }]) => `${'='.repeat(78)}\n${name}（${identifier}）\n${'='.repeat(78)}\n\n${text}\n`);
  // The first thing Windows' own editor looks at, to know the letters for what they are.
  return `\ufeff${[HEAD, ...parts].join('\n')}`.replace(/\r?\n/g, '\r\n');
}

/** What the main process uses, by `package.json`, and what is in the terminal's package. */
export function besideThePage(root: string, packages = join(root, 'node_modules')): readonly Licence[] {
  const read = (path: string): string => readFileSync(path, 'utf8');
  const { dependencies } = z.object({ dependencies: z.record(z.string(), z.string()) }).parse(JSON.parse(read(join(root, 'package.json'))));
  const own = Object.keys(dependencies).map((name) => {
    const { version, license } = z.object({ version: z.string(), license: z.string() }).parse(JSON.parse(read(join(packages, name, 'package.json'))));
    return { name, version, identifier: license, text: read(join(packages, name, 'LICENSE')) };
  });
  return [
    ...own,
    { name: 'winpty', version: '（node-pty 附的）', identifier: 'MIT', text: read(join(packages, 'node-pty', 'deps', 'winpty', 'LICENSE')) },
    { name: 'ConPTY（Windows Terminal）', version: '（node-pty 附的）', identifier: 'MIT', text: read(join(root, 'tools', 'licences', 'conpty-MIT.txt')) },
  ];
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '..');
  const listed = join(root, 'dist', 'renderer', 'licences.json');
  const to = join(root, 'release', 'licences', 'third-party-licenses.txt');
  const text = licencesText([...Listed.parse(JSON.parse(readFileSync(listed, 'utf8'))), ...besideThePage(root)]);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, text);
  rmSync(listed);
}
