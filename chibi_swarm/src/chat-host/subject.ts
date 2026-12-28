import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ToolKind } from '../contracts/activity.ts';
import type { Access } from '../contracts/board.ts';
import type { Subject } from '../contracts/chat.ts';
import { hasUnseen, plainBlock, plainLine, taskLine } from '../contracts/plain-text.ts';
import { sendsHelper, toolKindOf } from '../domain/tool-kind.ts';

export type FilePlace = { readonly path: string; readonly inProject: boolean };

/** A step up out of a folder that was named just before: where that folder is a link, the way on is another than the words say. */
const TURNS_BACK = /[^\\/.][^\\/]*[\\/]+\.\.(?:[\\/]|$)/;

/** A path as a vendor wrote it, said as the app says files, and whether what is said is all of it. */
function placed(folder: string, path: string): { readonly place: FilePlace | null; readonly whole: boolean } {
  // agy writes a drive with a slash before it (`/C:/work`), Codex sometimes with Windows' own long form (`\\?\C:\work`).
  const whole = resolve(folder, path.replace(/^\/(?=[A-Za-z]:[\\/])/, '').replace(/^\\\\\?\\(?=[A-Za-z]:\\)/, ''));
  const within = relative(folder, whole);
  if (within === '') return { place: null, whole: true };
  const inProject = !isAbsolute(within) && !/^\.\.(?:[\\/]|$)/.test(within);
  const said = inProject ? within.replaceAll('\\', '/') : whole;
  const shown = plainLine(said);
  return shown === '' || shown.length > 1000 ? { place: null, whole: false } : { place: { path: shown, inProject }, whole: shown === said && !TURNS_BACK.test(path) };
}
/**
 * A file from the project's folder when it is inside, whole when it is not. Null for the project's folder itself, which
 * is no file, and for one too long to be shown whole.
 */
export const placeOf = (folder: string, path: string): FilePlace | null => placed(folder, path).place;

/** A tool, whose it is when that is not the vendor, and the fields it is given. */
export type Uses = { readonly tool: string | null; readonly from: string | null; readonly given: unknown };
/** What of a tool call's own fields says what it is about. `more`: it is about something besides that these cannot say. */
export type About = { readonly paths?: readonly (string | null)[]; readonly command?: string | null; readonly url?: string | null; readonly more?: boolean };

/** Whether a call that changes these files names one that is no file: it does more than can be said. */
export const namesNoFile = (folder: string, paths: readonly (string | null)[]): boolean => paths.some((path) => path === null || placeOf(folder, path) === null);

const FILES_MOST = 500;

/**
 * A call's subject from its fields. Of several files one outside the project comes first: what is said must not look
 * safer than the call is. A command or an address too long to be shown whole is left out rather than cut.
 */
export function subjectOf(folder: string, about: About): Subject {
  const places = (about.paths ?? []).flatMap((path) => (path === null ? [] : [placed(folder, path)]));
  const files = [...new Map(places.flatMap(({ place }) => (place === null ? [] : [[`${place.inProject} ${place.path}`, place] as const]))).values()];
  const file = files.find((one) => !one.inProject) ?? files[0] ?? null;
  // How Windows ends a line hides nothing.
  const written = (about.command ?? '').replaceAll('\r\n', '\n');
  const command = plainBlock(written);
  const address = about.url ?? '';
  const url = plainLine(address);
  const commandFits = command.length <= 20_000;
  const urlFits = /^https?:\/\//.test(url) && url.length <= 2000;
  return {
    file,
    also: files.filter((one) => one !== file).slice(0, FILES_MOST - 1),
    partly: about.more === true || places.some((one) => !one.whole) || files.length > FILES_MOST || command !== written || hasUnseen(written) || !commandFits || url !== address || hasUnseen(address) || (address !== '' && !urlFits),
    command: command !== '' && commandFits ? command : null,
    url: urlFits ? url : null,
  };
}

/** What the helper is to do that a call of this tool sends out, by the words the model calls it by; nothing where it sends none or says nothing. */
export function sendsOf(name: string | null, words: string | null): { readonly sends?: string } {
  const sends = sendsHelper(name) ? taskLine(words) : null;
  return sends === null ? {} : { sends };
}

/** Whether nothing of a subject says what is to be done. */
const saysNothing = ({ file, command, url }: Subject): boolean => file === null && command === null && url === null;

/**
 * The folder a command runs in, as one more thing the command is about: everything it names is named from there. One
 * outside the project comes `first`, one inside it `last`; the project's own folder is none.
 */
export function runsIn(folder: string, from: string | null): { readonly first: readonly string[]; readonly last: readonly string[] } {
  const { place, whole } = from === null ? { place: null, whole: true } : placed(folder, from);
  if (from === null || (place === null && whole)) return { first: [], last: [] };
  return place?.inProject === true ? { first: [], last: [from] } : { first: [from], last: [] };
}

/**
 * What a request is about when the tool itself has to say it: one of someone else's, whose fields can mean anything, or
 * one of the vendor's own that says nothing in the fields the app knows. Told is its name and all it is given; what
 * cannot be told whole is `partly` told, and then nobody can allow it. Nothing given is told as that; not a word on
 * what is given (`undefined`) is not.
 */
export function subjectUsing({ tool, from, given }: Uses): Subject {
  const said = given === null || (typeof given === 'object' && Object.keys(given).length === 0) ? '' : typeof given === 'string' ? given : (JSON.stringify(given, null, 2) ?? '');
  const fits = (name: string): boolean => name !== '' && name.length <= 200 && plainLine(name) === name && !hasUnseen(name);
  const whole = given !== undefined && tool !== null && fits(tool) && (from === null || fits(from)) && said.length <= 20_000 && plainBlock(said) === said && !hasUnseen(said);
  return { file: null, also: [], partly: !whole, command: null, url: null, ...(whole && { uses: { tool, from, given: said } }) };
}
/** The subject of a request as the person is shown it: with the tool named where its fields said nothing. */
export const subjectAsked = (subject: Subject, uses: Uses): Subject => (uses.from !== null || (saysNothing(subject) && !subject.partly) ? subjectUsing(uses) : subject);

/**
 * What becomes of a request to allow something without the person: with `write` they are asked. Otherwise nobody is:
 * reading inside the project and looking things up are allowed, and all else is refused, as is what cannot be told. One
 * that draws has nothing to look up; and one that only sees has all it needs in the message.
 */
export function answerAlone(access: Access | 'draw' | 'page' | 'see', kind: ToolKind, subject: Subject): 'ask' | 'allow' | 'refuse' {
  if (access === 'write') return 'ask';
  if (subject.partly || access === 'page' || access === 'see') return 'refuse';
  if (kind === 'web') return access !== 'draw' && subject.command === null && subject.file === null ? 'allow' : 'refuse';
  return (kind === 'read' || kind === 'search') && subject.command === null && subject.file?.inProject === true ? 'allow' : 'refuse';
}

/** The file an address is of, wherever it lies; null when it is of none. */
function fileAt(address: string): string | null {
  try {
    return fileURLToPath(address);
  } catch {
    return null;
  }
}
/**
 * Whether every file that is named in what a tool is given lies in this folder, and nothing on the net is. What it is
 * told in words can say anything.
 */
export function staysIn(folder: string, given: unknown, name: string = ''): boolean {
  if (typeof given === 'string') {
    if (/^(?:prompt|title|description|summary)$/i.test(name)) return true;
    const said = given.trim();
    const path = /^file:/i.test(said) ? fileAt(said) : said;
    if (path === null || /^[a-z][a-z0-9+.-]+:[\\/]/i.test(path)) return false;
    return !/[\\/]|^[A-Za-z]:|^~/.test(path) || (!path.startsWith('~') && (placeOf(folder, path)?.inProject ?? false) && !TURNS_BACK.test(path));
  }
  if (Array.isArray(given)) return given.every((one) => staysIn(folder, one, name));
  return typeof given !== 'object' || given === null || Object.entries(given).every(([key, one]) => staysIn(folder, one, key));
}

/** The name a tool can be said by: null when it is not a plain one. */
export const toolName = (name: string | null): string | null => (name !== null && /^[\w.:-]{1,120}$/.test(name) ? name : null);

/** What a tool does, by its name. Of another tool server's whose name cannot be said nothing is known: it must not pass for one of the vendor's own. */
export const kindOf = (name: string | null): ToolKind => (name?.startsWith('mcp__') === true && toolName(name) === null ? 'other' : toolKindOf(name));

/** A model as the screen can offer it; none when its id is not a plain one. */
export function modelOf(id: string | null, label: string | null): readonly { readonly id: string; readonly label: string }[] {
  if (id === null || !/^[\w.:-]{1,64}$/.test(id)) return [];
  return [{ id, label: plainLine(label ?? '').trim().slice(0, 80) || id }];
}
