import type { Vendor } from './activity.ts';

/**
 * What a project brings along that acts by itself as soon as a vendor's program is started in it: commands that are
 * run, programs that are started, things that are allowed without a question. Whoever gave the person the folder can
 * have put it there, so none of it is used until the person has said so (`storage/own-settings.ts`).
 */

/** The vendors that use such things without a question of their own. The other two leave them alone until they are told in their own program that the folder is trusted. */
export const OWN_VENDORS = ['claude', 'gemini'] as const satisfies readonly Vendor[];
export type OwnVendor = (typeof OWN_VENDORS)[number];

/**
 * What it does. `runs`: these commands are run, as things happen in a conversation. `starts`: a program is started, or
 * a service on the net is connected to, that gives the model more tools. `allows`: these things are not asked about.
 * `reaches`: these folders outside the project can be looked into. `env`: these variables are set for the vendor's
 * program. `adds`: a plugin. `other`: anything else, by its name. `unread`: it cannot be made out what is in it.
 * `link`: it leads to somewhere else, and was not followed. `much`: there is more of it than is looked at.
 */
export const OWN_KINDS = ['runs', 'starts', 'allows', 'reaches', 'env', 'adds', 'other', 'unread', 'link', 'much'] as const;
export type OwnKind = (typeof OWN_KINDS)[number];

/** `words`: the commands, names or rules themselves, as they are written there. `file`: where that is, from the project's folder. */
export type OwnThing = { readonly vendor: OwnVendor; readonly kind: OwnKind; readonly words: readonly string[]; readonly file: string };

/** `asks`: nothing was said of it yet. `changed`: the person let it be used, and it is not what it was then. `left`: it is not to be used. `used`: it is. */
export type OwnState = 'none' | 'asks' | 'changed' | 'left' | 'used';

/** `more`: so many are there besides those named. `mark`: stands for all of it as it is now; null: not all of it could be looked at or shown, so it cannot be let in. */
export type OwnSettings = { readonly state: OwnState; readonly things: readonly OwnThing[]; readonly more: number; readonly mark: string | null };

/** Rules of a project's that only take something away, in Claude's own form: what it may not do, and what it is to ask about first. */
export type OwnLimits = { readonly deny: readonly string[]; readonly ask: readonly string[] };

/** What the person says of it. */
export type OwnSay = 'use' | 'leave';
