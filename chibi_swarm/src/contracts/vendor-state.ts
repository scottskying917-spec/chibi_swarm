import * as z from 'zod';
import { VENDORS } from './activity.ts';
import { EFFORTS } from './board.ts';
import { VERSION } from './update.ts';

/**
 * What the app knows of each of the four vendors' own programs on this computer: whether it is there, whether someone
 * is signed in, which models it offers, and how much of the allowance is left. No account, no address, no path and no
 * key: there is no field for them.
 */
const Time = z.iso.datetime({ offset: true });

/** `label`: the model's name as people say it. `efforts`: how hard it can be asked to think, least first; none when it has no such setting. */
export const ModelChoice = z.strictObject({ id: z.string().regex(/^[\w.:-]{1,64}$/), label: z.string().min(1).max(80), efforts: z.array(z.enum(EFFORTS)).max(EFFORTS.length) });
export type ModelChoice = z.infer<typeof ModelChoice>;

/** `unknown`: it could not be told, which is said as that and never taken for signed out. */
export const VendorState = z.strictObject({
  vendor: z.enum(VENDORS),
  installed: z.boolean(),
  signedIn: z.enum(['yes', 'no', 'unknown']),
  /** Someone was signed in here before, and just now its program could not get an answer from its own service: as where a network keeps it out. */
  cutOff: z.literal(true).optional(),
  /** Someone was signed in here before, and nobody is any more: it ran out, or they signed out. */
  lapsed: z.literal(true).optional(),
  /** Until when who is signed in stays so, where the vendor says. */
  until: Time.optional(),
  version: z.string().max(40).nullable(),
  /** The newest one there is of its program, where that is newer than the one that is here. */
  newer: z.string().regex(VERSION).optional(),
  /** Its program is just making way for a newer one: until that is over it is given nothing to do. */
  updating: z.literal(true).optional(),
  models: z.array(ModelChoice).max(60),
  /** Null: not looked at yet. */
  checkedAt: Time.nullable(),
});
export type VendorState = z.infer<typeof VendorState>;

/** One allowance of a vendor's: of five hours, of a week, of a month, or one with a name of its own. `left`: percent. */
export const AllowanceWindow = z.strictObject({ id: z.enum(['5h', 'week', 'month', 'other']), label: z.string().min(1).max(40), left: z.number().min(0).max(100), resetsAt: Time.nullable() });
export type AllowanceWindow = z.infer<typeof AllowanceWindow>;

/**
 * What is left of a vendor's allowance. `known`: `left` is the least left of its windows, and `at` when it was learned.
 * `stale`: it was known, that was long ago, and asking again has not worked. The rest say why there is no number;
 * `cut-off`: its program got no answer from its own service.
 */
export const Allowance = z
  .strictObject({
    vendor: z.enum(VENDORS),
    state: z.enum(['checking', 'known', 'stale', 'unknown', 'cut-off', 'not-installed', 'signed-out']),
    left: z.number().min(0).max(100).nullable(),
    windows: z.array(AllowanceWindow).max(8),
    at: Time.nullable(),
  })
  .refine((one) => (one.left !== null) === (one.state === 'known' || one.state === 'stale'), 'a number goes with what is known, and only with that');
export type Allowance = z.infer<typeof Allowance>;
