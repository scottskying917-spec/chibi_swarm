/**
 * The drawing program, as far as the app uses it. It is plain JavaScript, made outside the app and taken in as it is
 * (`tools/take-maker.mjs`); these lines are written here, by hand. How an object is written is told where it is made.
 */

/** An object of the wardrobe. `name` and `names` are in Chinese, as it was made: what the app says is in `names.ts`. */
export type Item = {
  readonly kind: string;
  readonly id: string;
  readonly name?: string;
  /** Its own colours, and what each of them is for. */
  readonly colours?: readonly string[];
  readonly names?: readonly string[];
  /** `hair`: that colour is the hair's as long as the person takes no other. */
  readonly follow?: readonly (string | null | undefined)[];
  /** It is worn on one side only. */
  readonly side?: boolean;
  /** It is made of hair. */
  readonly hair?: boolean;
  /** A dress: nothing is worn below it. */
  readonly skirt?: object;
  /** It has a collar of its own. */
  readonly collar?: number | boolean;
  readonly sleeves?: { /** Where it ends: 2 at the wrist. */ readonly to?: number };
  /** In place of which thing it can be held. */
  readonly sort?: string;
};

/** What is drawn. Whatever is left out is drawn as it comes. */
export type Drawable = {
  readonly skin?: string;
  readonly eyes?: object | undefined;
  readonly blush?: object | undefined;
  readonly brow?: object | undefined;
  readonly hair?: object;
  readonly top?: { readonly id: string } | null;
  readonly [part: string]: unknown;
};

/** An arm, by its joints: the program's own way to write one. */
export type Arm = object;
export type Options = {
  readonly pose?: string;
  readonly view?: 'dl' | 'dr' | 'ul' | 'ur';
  readonly gesture?: number | undefined;
  readonly face?: string | undefined;
  readonly thing?: string | false | undefined;
  /** 0 to 1: the eyes shut. */
  readonly blink?: number;
  /** 0: the mouth is as the face has it, a half: closed for a moment, 1: wide open. */
  readonly talk?: number;
  /** -1 to 1: hair and skirt swing. */
  readonly sway?: number;
  /** 0 to 1: the trunk rises. */
  readonly breath?: number;
  /** In degrees, and in dots. */
  readonly tilt?: number;
  readonly nod?: number;
  /** The z's of one asleep rise with it. */
  readonly t?: number;
  /** That hand is off the keys; `tapBy`: 0 to 1, how far. */
  readonly tap?: 'far' | 'near';
  readonly tapBy?: number;
  /** -1 to 1: a hand that waves is on the one side or on the other. */
  readonly wag?: number;
  /** 0 to 4: anywhere in a walk, of which `walk0` to `walk3` are the four steps. In place of `pose`. */
  readonly stride?: number;
  /** Nothing but arms and hands. */
  readonly only?: 'arms';
  readonly mark?: string;
  /** The marks beside the head. */
  readonly marks?: boolean;
  /** So many times 440 by 482 dots; and how many times as fine it is drawn before it is made small. */
  readonly size?: number;
  readonly quality?: number;
  /** False: the tiny holes stay, and it is done in half the time. */
  readonly tidy?: boolean;
  /** The fine drawing is given too. */
  readonly large?: boolean;
  readonly arms?: { readonly far?: Arm | null; readonly near?: Arm | null };
};
/** Only the helpers draw, and theirs are canvases without a page (`no-page.ts`). */
export type Figure = OffscreenCanvas & { readonly middle: number; readonly ground: number; readonly top: number; readonly eyes: readonly (readonly [number, number])[]; readonly large?: OffscreenCanvas };
export function figure(look: Drawable, options?: Options): Figure;

/** The room round a figure in its picture. */
export const ROOM: { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly middle: number; readonly ground: number };

export const KINDS: Readonly<Record<string, string>>;
export function get(kind: string, id: string | undefined): Item | undefined;
/** Those that can be chosen, in the order they are shown in. */
export function items(kind: string): readonly (Item & { readonly name: string })[];
export function poses(): readonly { readonly id: string; readonly name: string; readonly sits?: boolean }[];
export function faces(): readonly { readonly id: string; readonly name: string }[];
/** `thing`: the sort of thing that is held in it. */
export function gestures(pose: string): readonly { readonly id: number; readonly name: string; readonly thing: string | null }[];
/** What can be held in a pose: in one gesture, or in any of them. */
export function things(pose: string, gesture?: number): readonly (Item & { readonly name: string })[];
export const parts: { readonly brows: readonly { readonly id: string; readonly name: string }[]; readonly lids: readonly { readonly id: string; readonly name: string }[] };
/** What a pose comes to for a look. */
export function act(look: Drawable, options?: Options): { readonly pose: string; readonly G: object; readonly face: { readonly id?: string }; readonly thing: Item | null };
