/**
 * The drawing of the subagents, as far as the app uses it: plain JavaScript, made outside the app and taken in as it is
 * (`tools/take-minis.mjs`); these lines are written here, by hand. One of them is a paper doll: each part is drawn once
 * with its own line, and a pose says where every part is at a moment. All in points, one standing 300 high.
 */
export type MiniView = 'dl' | 'dr' | 'ul' | 'ur';
export type MiniAct = 'walk' | 'scold' | 'proud' | 'stand' | 'held';
export type MiniPart = 'legL' | 'legR' | 'body' | 'armL' | 'armR' | 'hipL' | 'hipR' | 'point' | 'pointOver' | 'upper' | 'lower' | 'under' | 'tailL' | 'tailR' | 'braidL' | 'braidR' | 'sideL' | 'sideR' | 'highL' | 'highR' | 'pony' | 'mane' | 'plait' | 'head' | 'eyes' | 'mouth' | 'drop';

/** One that can be chosen, with its own colours and what each is for. The names are in Chinese: the app has its own (`names.ts`). */
type Choice = { readonly id: string; readonly name: string; readonly colours: readonly string[]; readonly names: readonly string[] };
export const WARDROBE: {
  readonly hair: readonly { readonly id: string; readonly name: string }[];
  readonly tint: readonly { readonly id: string; readonly name: string; readonly colour: string }[];
  readonly head: readonly Choice[];
  readonly outfit: readonly Choice[];
};
export const VIEWS: readonly MiniView[];
export const ACTS: readonly MiniAct[];

/** What one wears, in words. Whatever is unknown or left out is drawn as the owner's first one has it. */
export type MiniWear = {
  readonly hair: string;
  /** `#rrggbb`. */
  readonly tint: string;
  readonly head: { readonly id: string; readonly colours?: readonly string[] | undefined } | null;
  readonly outfit: { readonly id: string; readonly colours?: readonly string[] | undefined };
};

/** The parts it has seen that way: how large each is drawn, the point of it that it turns about, and how many drawings there are of it. */
export function partsOf(look: MiniWear, view: MiniView): readonly { readonly part: MiniPart; readonly w: number; readonly h: number; readonly px: number; readonly py: number; readonly frames: number }[];
export function drawPart(pen: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, look: MiniWear, view: MiniView, part: MiniPart, frame?: number): void;

/** Where a part's own point goes, from the middle of the feet, how far it is turned about it (radians) and how large it is. */
export type PartNow = { readonly part: MiniPart; readonly frame: number; readonly x: number; readonly y: number; readonly turn: number; readonly sx: number; readonly sy: number };
/** Every part at a moment, the farthest first: `t` in milliseconds into what it does, `stride` 4 for two steps. It names those too that a look has not got, and some twice. Held up (`held`) it hangs from the top of its head, 282 over the middle of its feet, and is only seen from the front. */
export function poseAt(pose: { readonly act: MiniAct; readonly view: MiniView; readonly t?: number; readonly stride?: number; /** Another drawing of the mouth than what it does has. */ readonly mouth?: number }): readonly PartNow[];
/** From one pose into another without a jump, `k` from 0 to 1: both seen the same way. */
export function between(from: readonly PartNow[], to: readonly PartNow[], k: number): readonly PartNow[];
/** The whole of it, put together from its parts: the middle of its feet at 0,0, `size` high. For a picture that stands still. */
export function draw(pen: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, look: MiniWear, pose: { readonly act?: MiniAct; readonly view?: MiniView; readonly t?: number; readonly stride?: number; readonly mouth?: number }, size?: number): void;
/** How many points a unit of the drawing is. */
export const S: number;
/** How far it goes, to the right and down, while `stride` goes on by 1. */
export const STEP: Readonly<Record<MiniView, readonly [x: number, y: number]>>;
export const SMILE: number;
export const TALK: number;
