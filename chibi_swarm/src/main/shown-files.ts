import type { AppAsk, AppReply } from '../contracts/app-api.ts';
import type { FileLook } from '../contracts/file-look.ts';
import type { HostLink } from './host-link.ts';
import type { Project } from './projects.ts';
import { whereReally } from '../storage/real-place.ts';
import { fileThere, lookAt } from '../storage/shown-file.ts';

/**
 * The files of a project that a conversation tells of, looked at in the app or shown in their folder. The page says
 * which conversation and the place as it is written there, and gets what there is to see: it is not told where that
 * lies, and none is read that the conversation does not tell of.
 */

export type ShownFilesDeps = {
  /** Shows a file where it lies. */
  showFile(path: string): void;
  /** Holds a PDF for the page to show, and gives the address it finds it at. */
  holdPdf(bytes: Uint8Array<ArrayBuffer>): string;
};
type Ask = Extract<AppAsk, { type: 'file-look' | 'file-show' }>;
type Reply = { readonly ok: true; readonly value: FileLook | null } | Exclude<AppReply<Ask['type']>, { ok: true }>;

const GONE = { ok: false, why: 'gone' } as const;

/** `project`: the one the conversation belongs to; undefined: there is none any more. `still`: whether its folder is the one that was chosen. */
export async function answerFile(ask: Ask, project: Project | undefined, still: (project: Project) => Promise<'same' | 'moved' | 'gone'>, host: Pick<HostLink, 'ask'>, deps: ShownFilesDeps): Promise<Reply> {
  if (project === undefined) return GONE;
  // What is read is in this one, also where the folder's name leads somewhere else before that is done.
  const real = project.real ?? (await whereReally(project.folder).catch(() => null));
  if (real === null || (await still(project)) !== 'same') return GONE;
  const told = await host.ask({ type: 'tells-of-file', chat: ask.chat, place: ask.place });
  if (!told.ok) return told;
  if (!told.value) return { ok: false, why: 'refused' };
  if (ask.type === 'file-show') {
    const there = await fileThere(project.folder, ask.place, real);
    if (there.is !== 'file' && there.is !== 'folder') return GONE;
    deps.showFile(there.whole);
    return { ok: true, value: null };
  }
  const read = await lookAt(project.folder, ask.place, real);
  if (read === null) return GONE;
  if (read.is !== 'pdf') return { ok: true, value: read };
  const { bytes, ...pdf } = read;
  return { ok: true, value: { ...pdf, at: deps.holdPdf(bytes) } };
}
