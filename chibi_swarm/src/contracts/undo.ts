/**
 * Putting the files a turn has changed back to how they were before it (「回到改之前」), and again to how they were
 * after. The app keeps what is in a project's files itself, on this computer alone (`storage/undo-store.ts`): the four
 * vendors each have a way of their own or none, and what a command changed is in no vendor's.
 */

/** So many of the files a turn changed are named, and can be put back: those the models said they changed come first. */
export const FILES_LISTED = 300;

/**
 * Who changed a file, as far as is known. `they`: a call of this turn was said to have changed it. `other`: one of
 * another conversation was, while this turn was under way. `also`: it changed in that time, by a command, or by the
 * person themselves, or by another program: nobody can say.
 */
export const CHANGED_BY = ['they', 'other', 'also'] as const;
export type ChangedBy = (typeof CHANGED_BY)[number];

/**
 * Whether what was there before a turn was kept. `late`: that took too long, and the message was not to wait for it.
 * `many`, `heavy`: the project has too many files, or too much in them. `space`: the disk has no room for it.
 */
export const KEPT_BEFORE = ['yes', 'late', 'many', 'heavy', 'space', 'trouble'] as const;
export type KeptBefore = (typeof KEPT_BEFORE)[number];
/** The same as the record has it. `original`: it is kept, with the conversation this one was branched from: what a turn did there is only taken back there. */
export const KEPT_ON_RECORD = [...KEPT_BEFORE, 'original'] as const;
export type KeptOnRecord = (typeof KEPT_ON_RECORD)[number];

/** How a file is at this moment: as the turn left it, as it was before the turn, or neither: it was changed again since, and is as whoever did that left it. */
export type FileState = 'changed' | 'back' | 'later';
/**
 * Why a file cannot be put back or was not. `big`, `cloud`, `unread`: what was in it was not kept, for it was too much,
 * was not on this computer, or could not be read. `lost`: it was, and is not there any more. `blocked`: something else
 * is in its place, or a link is on the way to it. `busy`: another program has it open. `read-only`: it is not to be
 * changed. `later`: it is not as the person was shown it any more.
 */
export type FileTrouble = 'big' | 'cloud' | 'unread' | 'lost' | 'blocked' | 'busy' | 'read-only' | 'later' | 'space' | 'unknown';

/** `no`: why it cannot be put back; null: it can. `is`: stands for what is in its place at this moment. */
export type FileNow = { readonly path: string; readonly state: FileState; readonly no: FileTrouble | null; readonly is: string };
export type Way = 'back' | 'forth';
/** A file the person has ticked, and how it was when they were shown it (`is` of `FileNow`): as another one it is left alone. */
export type Ticked = { readonly path: string; readonly is: string };
/** What came of it: those that are as was wanted now, those that could not be done, and how each of the turn's files is. */
export type Went = { readonly done: readonly string[]; readonly not: readonly { readonly path: string; readonly why: FileTrouble }[]; readonly files: readonly FileNow[] };
