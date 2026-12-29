import type { Vendor } from './activity.ts';
import type { PaperText } from './app-api.ts';
import type { NotDressed } from './dressing.ts';

/**
 * A skill the person has from somewhere and wants the four to know: looked at first, and put where they read theirs
 * when the person says so (`storage/skill-files.ts`, `main/skills.ts`).
 */

/**
 * Who is to know it. There are two shelves, and no more, that a program of the four reads by its own documentation and
 * was seen to read (2026-12-27): Claude's own, and one that GPT and Gemini have in common. Grok reads both.
 */
export const SKILL_FOR = ['all', 'claude', 'others'] as const;
export type SkillFor = (typeof SKILL_FOR)[number];
export const SKILL_READERS: Readonly<Record<SkillFor, readonly Vendor[]>> = { all: ['claude', 'gpt', 'gemini', 'grok'], claude: ['claude', 'grok'], others: ['gpt', 'gemini', 'grok'] };

/** What in a skill acts without a model or the person having a say. `runs`: these commands are run. `allows`: these things are done without a question. */
export type SkillAct = { readonly kind: 'runs' | 'allows'; readonly words: readonly string[] };

/**
 * A skill as it was read, and as it will be put there: nothing is read again in between. `does` null: it does not say
 * what it is for, and the person has to. `files`: how many it has besides its text; `programs`: the names of those of
 * them that can be run. `left`: so many things in its folder are not taken along (hidden ones, and links to elsewhere).
 * `beside`: what its text names and lies beside it, where the text alone was chosen.
 */
export type SkillSeen = {
  readonly id: string;
  readonly name: string;
  readonly does: string | null;
  readonly text: PaperText;
  readonly files: number;
  readonly programs: readonly string[];
  readonly acts: readonly SkillAct[];
  readonly left: number;
  readonly beside: readonly string[];
};
/** Why what was chosen is none. `none`: there is no skill in it. `many`: there are several. `much`: it is too big for one. `packed`: it has to be unpacked first. `other`: a file that is no plain text. `unread`: it cannot be read. */
export type SkillWrong = 'none' | 'many' | 'much' | 'packed' | 'other' | 'unread';
export type SkillLook = { readonly seen: SkillSeen } | { readonly wrong: SkillWrong };

/**
 * What came of putting it there. `kept`: it is there, and one that had to make way could not go to the bin: it lies in a
 * folder of its own beside it, under a name that begins with a dot. `half`: it could not be put there, nor all that had
 * made way be put back: that lies in such a folder too. With all the others nothing was changed. `there`: one of that name is there already. `linked`: that
 * one is only a link to somewhere else, and is left alone. `outside`: the project's folder for skills leads out of the
 * project. `gone`: it is not known any more what was looked at. `failed`: it could not be written.
 */
export type SkillPut = 'done' | 'kept' | 'half' | 'there' | 'linked' | 'outside' | 'gone' | 'failed';

/**
 * What came of having one of the four read a skill through first (`domain/skill-check.ts`). `whole`: all of it was read.
 * `nobody`: none of them can. It is a hint: nothing goes by it by itself.
 */
export type SkillCheck = { readonly vendor: Vendor; readonly verdict: 'danger' | 'careful' | 'fine'; readonly does: string; readonly points: readonly string[]; readonly whole: boolean } | { readonly vendor: Vendor | null; readonly why: NotDressed | 'nobody' | 'gone' };

/** What the person says a skill is for, where it does not say so itself: no longer than all of the four take. */
export const SKILL_DOES_MOST = 300;
