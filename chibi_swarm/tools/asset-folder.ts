/**
 * The assets folder as one thing: `manifest.json` and exactly the pictures it lists.
 * What the sample page becomes (`buildAssets`), whether a folder on disk is such a thing (`folderProblems`),
 * and how a new one takes the place of an old one without anything being deleted or written over (`replaceFolder`).
 */
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { parseAssetManifest, type AssetManifest } from '../src/contracts/asset-manifest.ts';

export const MANIFEST = 'manifest.json';
const MARK = 'const ART = ';
const VIEWS = ['dl', 'dr', 'ul', 'ur'];
/** Names Windows keeps for devices: a file may not be called one, whatever its extension. */
const DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;
/** What this tool works out itself: a page that brings its own is refused, so the manifest can only say what was written. */
const WORKED_OUT = ['file', 'bytes', 'sha256'];

export const sha256 = (data: Buffer | string): string => createHash('sha256').update(data).digest('hex');

/** A set of pictures ready to be written: every file, and the manifest text that lists them. */
export type AssetSet = { manifest: AssetManifest; manifestText: string; files: [file: string, data: Buffer][]; bytes: number; characters: string[] };

/** The JSON text of the page's ART object: from the marker to the brace that closes it, skipping braces inside strings. */
function artJson(html: string): string {
  const start = html.indexOf(MARK);
  if (start < 0) throw new Error(`the page has no "${MARK}"`);
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start + MARK.length; i < html.length; i++) {
    const c = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return html.slice(start + MARK.length, i + 1);
  }
  throw new Error('the ART object never closes');
}

/**
 * The sample's four kinds of key, and the file each becomes:
 * `<character>-<pose>@<view>`, `sym-<character>-<mood>-<n>`, `<style>:<furniture>`,
 * and a name alone, which is a character's one-picture version or a piece of furniture in the base style.
 */
function fileFor(key: string, characters: ReadonlySet<string>): string {
  const pose = /^([a-z]+)-([a-z0-9]+)@([a-z]+)$/.exec(key);
  if (pose) {
    if (!VIEWS.includes(pose[3]!)) throw new Error(`${key}: "${pose[3]}" is not one of the views ${VIEWS.join(', ')}`);
    return `characters/${pose[1]}/${pose[2]}.${pose[3]}.webp`;
  }
  const symbol = /^sym-([a-z]+-[a-z]+-\d+)$/.exec(key);
  if (symbol) return `symbols/${symbol[1]}.webp`;
  const styled = /^([a-z]):([a-z0-9]+)$/.exec(key);
  if (styled) return `furniture/${styled[1]}/${styled[2]}.webp`;
  if (/^[a-z0-9]+$/.test(key)) return characters.has(key) ? `characters/${key}/single.webp` : `furniture/base/${key}.webp`;
  throw new Error(`${key}: not one of the four kinds of key this tool knows`);
}

/** The pictures embedded in the sample page `html`, as the files and the manifest they become. Throws on a page it cannot take whole. */
export function buildAssets(html: string, page: string): AssetSet {
  const json = artJson(html);
  const art: unknown = JSON.parse(json);
  if (typeof art !== 'object' || art === null || Array.isArray(art)) throw new Error('ART is not an object of pictures');
  const keys = Object.keys(art).sort();
  if (keys.length === 0) throw new Error('the page has no pictures: an empty set never takes the place of a full one');
  const characters = new Set(keys.flatMap((key) => /^([a-z]+)-[a-z0-9]+@/.exec(key)?.[1] ?? []));

  const images: Record<string, unknown> = {};
  const takenBy = new Map<string, string>();
  const files: [string, Buffer][] = [];
  let bytes = 0;
  for (const key of keys) {
    const entry: unknown = (art as Record<string, unknown>)[key];
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) throw new Error(`${key}: not a picture`);
    const { url, W, H, ...numbers } = entry as Record<string, unknown>;
    const brought = WORKED_OUT.filter((name) => name in numbers);
    if (brought.length) throw new Error(`${key}: the page gives ${brought.join(', ')}, which this tool works out itself`);
    const match = /^data:image\/webp;base64,(.+)$/.exec(typeof url === 'string' ? url : '');
    if (!match) throw new Error(`${key}: not an embedded WebP`);
    const data = Buffer.from(match[1]!, 'base64');
    if (data.subarray(0, 4).toString('latin1') !== 'RIFF' || data.subarray(8, 12).toString('latin1') !== 'WEBP') throw new Error(`${key}: the bytes are not a WebP file`);
    if ((W !== undefined && W !== numbers.w) || (H !== undefined && H !== numbers.h)) throw new Error(`${key}: W/H differ from w/h`);
    if (!Number.isInteger(numbers.w) || !Number.isInteger(numbers.h)) throw new Error(`${key}: w and h must be whole numbers of pixels`);

    const file = fileFor(key, characters);
    if (file.split('/').some((segment) => DEVICE.test(segment.split('.')[0]!))) throw new Error(`${key}: "${file}" uses a name Windows keeps for a device`);
    /** Windows file names ignore case, so two keys must not differ by case alone. */
    const folded = file.toLowerCase();
    if (takenBy.has(folded)) throw new Error(`${key} and ${takenBy.get(folded)} would share ${file}`);
    takenBy.set(folded, key);

    images[key] = { ...numbers, file, bytes: data.length, sha256: sha256(data) };
    files.push([file, data]);
    bytes += data.length;
  }

  /** The same check the app makes when it reads the manifest: a picture the app would refuse is never written. */
  let manifest: AssetManifest;
  try {
    manifest = parseAssetManifest({ version: 1, source: { page, artSha256: sha256(json) }, images });
  } catch (error) {
    throw new Error(`the page's pictures do not make a manifest the app accepts: ${error instanceof Error ? error.message : String(error)}`);
  }
  const lines = keys.map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(manifest.images[key])}`);
  const manifestText = `{\n "version": 1,\n "source": ${JSON.stringify(manifest.source)},\n "images": {\n${lines.join(',\n')}\n }\n}\n`;
  return { manifest, manifestText, files, bytes, characters: [...characters].sort() };
}

/** What is at `path`: nothing, a plain folder, or something this tool leaves alone (a file, a link, a junction). Any other trouble reading it is not "nothing": it stops the run. */
function kindOf(path: string): 'absent' | 'folder' | 'other' {
  try {
    const stat = lstatSync(path);
    return stat.isDirectory() && !stat.isSymbolicLink() ? 'folder' : 'other';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'absent';
    throw error;
  }
}

/**
 * What in `dir` is not as an assets folder must be: a plain folder holding the manifest and exactly the pictures it
 * lists, each as it was written. Empty when the folder is right. `ignore` names files that belong to something else
 * (a built page's own files). The build asks this before and after it copies the folder, so nothing else is shipped.
 */
export function folderProblems(dir: string, ignore: (file: string) => boolean = () => false): string[] {
  const kind = kindOf(dir);
  if (kind !== 'folder') return [kind === 'absent' ? 'the folder is not there' : 'not a plain folder: a file or a link stands where the folder should be'];
  const there = new Map(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => !entry.isDirectory())
      .map((entry) => [relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'), entry.isFile()] as const)
      .filter(([file]) => !ignore(file)),
  );
  let manifest: AssetManifest;
  try {
    if (there.get(MANIFEST) !== true) throw new Error('no manifest');
    manifest = parseAssetManifest(JSON.parse(readFileSync(join(dir, MANIFEST), 'utf8')));
  } catch {
    return [`${MANIFEST}: missing, or not a manifest of this app's`, ...[...there.keys()].filter((file) => file !== MANIFEST).sort().map((file) => `not listed: ${file}`)];
  }
  const images = Object.values(manifest.images);
  const problems: string[] = [];
  if (images.length === 0) problems.push(`${MANIFEST}: lists no pictures`);
  const listed = new Map<string, { sha256: string; bytes: number }>();
  for (const image of images) {
    if (listed.has(image.file)) problems.push(`listed twice: ${image.file}`);
    else if (ignore(image.file)) problems.push(`listed, and yet not a picture's place: ${image.file}`);
    else listed.set(image.file, image);
  }
  for (const [file, isFile] of there) {
    if (file === MANIFEST) continue;
    const record = listed.get(file);
    if (!record) problems.push(`not listed: ${file}`);
    else if (!isFile) problems.push(`changed: ${file}`);
    else {
      const data = readFileSync(join(dir, file));
      if (data.length !== record.bytes || sha256(data) !== record.sha256) problems.push(`changed: ${file}`);
    }
  }
  for (const file of listed.keys()) if (!there.has(file)) problems.push(`missing: ${file}`);
  return problems.sort();
}

/**
 * Which files of a built page (`built`) are the page's own, and so not among the room's pictures: the page, the
 * scripts and styles the bundler writes into `assets/`, and the pictures that are part of the page itself, which the
 * bundler copies there from `pictures` under their name and a mark of their content. Such a picture is the page's own
 * only when it is, byte for byte, the one of that name in `pictures`: any other `.webp` there is not let through.
 * The same holds for the types the page carries: a `.ttf` or `.woff2` is the page's own only when it is, byte for
 * byte, the one of that name in `fonts` (none is, when no such folder is given); and for the pieces of music, `.ogg`, in `music`.
 * `parts` is a second folder of such pictures: the parts the four are drawn from as they walk.
 */
export function pagesOwn(built: string, pictures: string, fonts?: string, music?: string, parts?: string): (file: string) => boolean {
  const sameAs = (file: string, source: string): boolean => {
    try {
      return sha256(readFileSync(join(built, file))) === sha256(readFileSync(source));
    } catch {
      return false;
    }
  };
  return (file) => {
    if (file === 'index.html' || /^assets\/[^/]+\.(js|css)$/.test(file)) return true;
    const named = /^assets\/([a-z0-9]+(?:-[a-z0-9]+)*)-[A-Za-z0-9_-]{8}\.webp$/.exec(file);
    if (named !== null) return [pictures, parts].some((folder) => folder !== undefined && sameAs(file, join(folder, `${named[1]}.webp`)));
    const type = /^assets\/([A-Za-z0-9]+(?:[-.][A-Za-z0-9]+)*)-[A-Za-z0-9_-]{8}\.(ttf|woff2|ogg)$/.exec(file);
    const from = type?.[2] === 'ogg' ? music : fonts;
    return type !== null && from !== undefined && sameAs(file, join(from, `${type[1]}.${type[2]}`));
  };
}

/** The record, kept in version control beside the folder, of the one manifest the app is built with. */
export type Pin = { manifestSha256: string; pictures: number };
export const pinOf = (manifestText: string): Pin => ({ manifestSha256: sha256(manifestText), pictures: Object.keys(parseAssetManifest(JSON.parse(manifestText)).images).length });
export const pinText = (pin: Pin): string => `${JSON.stringify(pin, null, 1)}\n`;

/**
 * Whether the manifest in `dir` is the pinned one. `folderProblems` takes the manifest's word for what the pictures
 * are; this is what notices a manifest changed by hand (a placement number, a size, a picture taken off the list).
 */
export function pinProblems(dir: string, pinFile: string): string[] {
  let pin: Pin;
  try {
    const read = JSON.parse(readFileSync(pinFile, 'utf8')) as Partial<Pin>;
    if (typeof read.manifestSha256 !== 'string' || typeof read.pictures !== 'number') throw new Error('not a pin');
    pin = { manifestSha256: read.manifestSha256, pictures: read.pictures };
  } catch {
    return ['the pin is missing or unreadable: run the extract tool, which writes it'];
  }
  let text: string;
  try {
    text = readFileSync(join(dir, MANIFEST), 'utf8');
  } catch {
    return [`${MANIFEST}: missing`];
  }
  return sha256(text) === pin.manifestSha256 ? [] : [`${MANIFEST}: not the pinned one (${pin.pictures} pictures): it was changed outside the extract tool`];
}

/** Whether `out` already is exactly `set`: then there is nothing to do, and nothing is touched. Trouble reading it, other than a manifest that is not there, stops the run. */
function holds(out: string, set: AssetSet): boolean {
  let text: string;
  try {
    text = readFileSync(join(out, MANIFEST), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
  return text === set.manifestText && folderProblems(out).length === 0;
}

/** The one step that moves a folder. A test passes its own to break it part of the way. */
export type Steps = { rename(from: string, to: string): void };

/**
 * Takes back what this run wrote into its staging folder, and nothing else: each file it wrote, then each folder it
 * made if that is empty by then. Anything another program put there stays, with the folders that hold it.
 * False when the staging folder is still there afterwards. Never throws: it runs while another error is on its way out.
 */
function takeBack(staging: string, written: readonly string[]): boolean {
  const folders = new Set<string>();
  for (const file of written) {
    try {
      unlinkSync(join(staging, file));
    } catch {}
    for (let dir = dirname(file); dir !== '.'; dir = dirname(dir)) folders.add(dir);
  }
  for (const dir of [...folders].sort((a, b) => b.length - a.length)) {
    try {
      rmdirSync(join(staging, dir));
    } catch {}
  }
  try {
    rmdirSync(staging);
    return true;
  } catch {
    return false;
  }
}

/**
 * Puts `set` at `out`, and never deletes or writes over anything that was there.
 * The new folder is written whole beside `out` and read back first. Then the folder at `out`, the tool's or not,
 * is moved aside whole into a new `<out>.old-…` folder, and the new one is moved into its place.
 * A stop at any point leaves the earlier folder complete, at `out` or in that `.old-` folder. `kept` is where it went.
 *
 * What it will not touch: a file or a link standing at `out` (it stops); anything another program puts into the
 * folders it is working with (they are left, with what they hold); a place another run of this tool is working on
 * (`<out>.lock` says so, and is removed when the run ends).
 */
export function replaceFolder(out: string, set: AssetSet, steps: Steps = { rename: renameSync }): { changed: false } | { changed: true; kept?: string } {
  mkdirSync(dirname(out), { recursive: true });
  const name = basename(out);
  if (kindOf(out) === 'other') throw new Error(`what stands at ${name} is not a plain folder (a file, or a link to somewhere else): this tool leaves it alone`);
  const lock = `${out}.lock`;
  try {
    mkdirSync(lock);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    throw new Error(`${name}.lock is there: another run is at work on this folder, or one was cut short. Remove ${name}.lock yourself once you are sure none is running`);
  }
  try {
    return replaceLocked(out, set, steps);
  } finally {
    try {
      rmdirSync(lock);
    } catch {}
  }
}

function replaceLocked(out: string, set: AssetSet, steps: Steps): { changed: false } | { changed: true; kept?: string } {
  const name = basename(out);
  /** Made new by this call. Only what this call writes into it is this call's to remove. */
  const staging = mkdtempSync(`${out}.new-`);
  const written: string[] = [];
  /** Ends a failed run: takes back what was written, and says so when the staging folder had to be left. */
  const failed = (error: unknown): never => {
    if (takeBack(staging, written)) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${message}. ${basename(staging)} was left where it is: it holds something this run did not write`, { cause: error });
  };

  let kept: string | undefined;
  try {
    for (const [file, data] of [...set.files, [MANIFEST, Buffer.from(set.manifestText)] as const]) {
      mkdirSync(dirname(join(staging, file)), { recursive: true });
      writeFileSync(join(staging, file), data, { flag: 'wx' });
      written.push(file);
    }
    const wrong = folderProblems(staging);
    if (wrong.length) throw new Error(`what was just written does not read back right (${wrong.length}): ${wrong.slice(0, 5).join('; ')}`);

    if (kindOf(out) === 'folder') {
      if (holds(out, set)) {
        takeBack(staging, written);
        return { changed: false };
      }
      const aside = mkdtempSync(`${out}.old-`);
      kept = join(aside, name);
      try {
        steps.rename(out, kept);
      } catch (error) {
        kept = undefined;
        try {
          rmdirSync(aside);
        } catch {}
        throw error;
      }
    }
  } catch (error) {
    return failed(error);
  }

  try {
    steps.rename(staging, out);
  } catch (error) {
    if (kept === undefined) return failed(error);
    const where = `${basename(dirname(kept))}/${name}`;
    // Moved back only into an empty place: whatever has appeared at `out` since is not this run's to move or replace.
    let back = false;
    try {
      if (kindOf(out) === 'absent') {
        steps.rename(kept, out);
        back = true;
      }
    } catch {}
    if (!back) return failed(new Error(`the new pictures could not be moved into place, and the folder that was there could not be moved back: it is whole in ${where}, beside where it was`, { cause: error }));
    try {
      rmdirSync(dirname(kept));
    } catch {}
    return failed(error);
  }
  // The staging folder is the assets folder now: nothing of this run's is left to take back.
  return { changed: true, kept };
}
