import * as z from 'zod';
import { VENDORS, type Vendor } from './activity.ts';
import { DrawingId } from './drawing.ts';
import { plainLine } from './plain-text.ts';

/**
 * The looks (「造型」) the person made for the four from pictures of their own. Only how one of them looks: its name, what
 * it says and how it moves stay its own. A look is anybody's: each of the four wears one of them, or the look it came
 * with. One picture of it standing is enough; every other is there only if the person has it.
 */
export const LOOKS_MOST = 40;
export const LOOK_NAME_MOST = 12;
/** What the person says of the character's nature (「個性」), for the one who draws what it does. */
export const LOOK_NATURE_MOST = 200;
/** A picture's file as the app keeps it, in bytes, and its longest side in dots. */
export const LOOK_BYTES_MOST = 1_000_000;
export const LOOK_SIDE_MOST = 960;

const bothWays = <const Pose extends string>(pose: Pose) => [`${pose}@dl`, `${pose}@dr`] as const;
/** A stride seen one way: one foot before the other, the feet passing, the other foot before, the feet passing again. */
const stride = <const Way extends string>(way: Way) => [`walk0@${way}`, `walk1@${way}`, `walk2@${way}`, `walk3@${way}`] as const;
/** The two forearms of one at the keys, that on the left of the picture and that on the right: down on the keys, and up. */
const hands = <const Way extends string>(way: Way) => [`handl0@${way}`, `handr0@${way}`, `handl1@${way}`, `handr1@${way}`] as const;
/** The hands of one at the keys. They lie over the desk, which hides the hands of whoever sits behind it. */
export const HAND_SLOTS = [...hands('dl'), ...hands('dr')] as const;
export type HandSlot = (typeof HAND_SLOTS)[number];
/** What there can be a picture of: the pose, and the way it faces (`dl` to the left and `dr` to the right, seen from the front; `ul` and `ur` from behind). */
export const LOOK_SLOTS = [
  ...bothWays('stand'), ...bothWays('type0'), ...HAND_SLOTS, ...bothWays('sofa'),
  'stand@ul', 'stand@ur', ...stride('dl'), ...stride('dr'), ...stride('ul'), ...stride('ur'),
  ...bothWays('raise'), ...bothWays('think'), ...bothWays('talk'), ...bothWays('yay'), ...bothWays('oops'),
  ...bothWays('sleep'), ...bothWays('cup'), ...bothWays('game'), ...bothWays('stretch'), ...bothWays('search'),
  'wavepose@dl', 'held@dl', 'dizzy@dl',
] as const;
export type LookSlot = (typeof LOOK_SLOTS)[number];
/** Every look has one of these two: whatever it has no picture of is shown by it. */
export const FIRST_SLOTS = ['stand@dl', 'stand@dr'] as const satisfies readonly LookSlot[];

/** How the person has set a picture right: how many times as large as it came, and how far to the side and down, in the points of the square the poses are drawn in. */
export const SIZE_LEAST = 0.6;
export const SIZE_MOST = 1.6;
export const ASIDE_MOST = 120;
export const Fit = z.strictObject({ size: z.number().min(SIZE_LEAST).max(SIZE_MOST), x: z.number().min(-ASIDE_MOST).max(ASIDE_MOST), y: z.number().min(-ASIDE_MOST).max(ASIDE_MOST) });
export type Fit = Readonly<z.infer<typeof Fit>>;
export const AS_IT_CAME: Fit = { size: 1, x: 0, y: 0 };

/** How a drawn picture came to be set, where that is not simply `AS_IT_CAME`: one that sits can be lower, a head can be set right, and each hand lies in its own place. By this it is known what the person has set themselves. */
const Came = Fit.optional();

/** Where the figure is in its picture, in the picture's own dots: where its weight is from side to side, its top and the soles of its feet. */
const Figure = { w: z.number().int().min(1).max(LOOK_SIDE_MOST), h: z.number().int().min(1).max(LOOK_SIDE_MOST), middle: z.number().min(0).max(LOOK_SIDE_MOST), top: z.number().min(0).max(LOOK_SIDE_MOST), bottom: z.number().min(0).max(LOOK_SIDE_MOST) };
const isInside = ({ w, h, middle, top, bottom }: { w: number; h: number; middle: number; top: number; bottom: number }): boolean => middle <= w && bottom <= h && bottom - top >= 16;

/** By what is in it, and not by a name the person gave: the same picture is one file, and another picture never comes under a name that was read before. */
export const PictureFile = z.string().regex(/^[0-9a-f]{64}$/);
export const LookPicture = z.strictObject({ file: PictureFile, ...Figure, fit: Fit, came: Came }).refine(isInside, 'the figure is in its picture');
export type LookPicture = Readonly<z.infer<typeof LookPicture>>;
/** A picture on its way in: cut out, made small and written anew by the page. */
export const NewPicture = z
  .strictObject({ bytes: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 0 && bytes.length <= LOOK_BYTES_MOST, 'a picture that is one, and not too heavy'), ...Figure, fit: Fit, came: Came })
  .refine(isInside, 'the figure is in its picture');
export type NewPicture = Readonly<z.infer<typeof NewPicture>>;

export const LookId = z.string().regex(/^[\w-]{1,64}$/);
export const LookName = z
  .string()
  .min(1)
  .max(LOOK_NAME_MOST)
  .refine((text) => plainLine(text).trim() === text, 'one plain line');
export const Slot = z.enum(LOOK_SLOTS);

/** One line; nothing at all takes it away. */
export const LookNature = z
  .string()
  .max(LOOK_NATURE_MOST)
  .refine((text) => plainLine(text).trim() === text, 'one plain line');

/**
 * How a look was put together in the maker (「捏角色」), so that it can be changed there again: as the maker wrote it (`how`,
 * which it holds to its own rules when it reads it), and the pictures that are not its own any more (`but`).
 */
export const MADE_MOST = 20_000;
export const MadeOf = z.strictObject({ how: z.string().min(2).max(MADE_MOST), but: z.array(Slot).max(LOOK_SLOTS.length) });
export type MadeOf = Readonly<z.infer<typeof MadeOf>>;

/**
 * A look in one file (`.chibi`), as the person gives it to somebody else: how it looks, and nothing of whose it was. Who
 * adds anything to it, a new slot too, raises `v`: of a file with a higher one an older app takes what it knows, while
 * one with its own number is taken whole or not at all.
 */
export const LOOK_FILE_VERSION = 4;
/** In bytes. A look with every picture as heavy as it can be is under it. */
export const LOOK_FILE_MOST = 72 * 1024 * 1024;
const InFile = { ...Figure, webp: z.string().max(4 * Math.ceil(LOOK_BYTES_MOST / 3)) };
const PictureInFile = z.strictObject({ ...InFile, fit: Fit, came: Came });
export type PictureInFile = Readonly<z.infer<typeof PictureInFile>>;
export const LookFile = z.strictObject({ kind: z.literal('chibi-look'), v: z.literal([1, 2, 3, LOOK_FILE_VERSION]), name: LookName, nature: LookNature.optional(), made: MadeOf.optional(), pictures: z.partialRecord(Slot, PictureInFile) });
export type LookFile = z.infer<typeof LookFile>;
/** One of a later version, and a picture of it: what is not known here is left out. */
export const LaterLookFile = z.object({ kind: z.literal('chibi-look'), v: z.number().int().gt(LOOK_FILE_VERSION), name: LookName, nature: LookNature.optional().catch(undefined), made: MadeOf.optional().catch(undefined), pictures: z.record(z.string(), z.unknown()) });
export const PictureOfLater = z.object({ ...InFile, fit: z.object(Fit.shape), came: z.object(Fit.shape).optional().catch(undefined) });
/** What was in such a file, on its way in. */
export type GivenLook = { readonly name: string; readonly nature?: string; readonly made?: MadeOf; readonly pictures: Readonly<Partial<Record<LookSlot, NewPicture>>> };
/** What came of giving one, and of taking one in; `name`: as it is called here. */
export type LookGiven = { readonly without: number } | 'cancelled' | 'failed';
export type LookTaken = { readonly id: string; readonly name: string } | 'cancelled' | 'not-one' | 'too-many' | 'failed';

export type LookPictures = Readonly<Partial<Record<LookSlot, LookPicture>>>;
/** The drawing a look's picture was made of, and which picture that is, as long as it is that one. */
const From = z.strictObject({ drawing: DrawingId, slot: z.enum(FIRST_SLOTS) });
/** `nature`: there if the person said anything of it. `from`: there if it was made of a drawing: whoever draws more of it is shown that one, much finer than what the room shows, but for the poses that face the other way. `made`: there if it was put together in the maker. */
export type Look = { readonly id: string; readonly name: string; readonly pictures: LookPictures; readonly savedAt: string; readonly nature?: string | undefined; readonly from?: Readonly<z.infer<typeof From>> | undefined; readonly made?: MadeOf | undefined };
/** A look as it is read from the file: its pictures are read one by one after it. */
export const KeptLook = z.strictObject({ id: LookId, name: LookName, pictures: z.record(z.string(), z.unknown()), savedAt: z.iso.datetime({ offset: true }), nature: LookNature.optional(), from: From.optional(), made: MadeOf.optional().catch(undefined) });

/** Which look each of the four wears, by the look's id. One that wears none has the look it came with. */
export type Worn = Readonly<Partial<Record<Vendor, string>>>;
/** The file, as it is read. The looks are read one by one, and so are the pictures of each: what does not read (of a later version of the app, maybe) is not shown, and stays kept. */
export const KeptLooks = z.strictObject({ v: z.literal(1), looks: z.array(z.unknown()).max(4 * LOOKS_MOST), worn: z.partialRecord(z.enum(VENDORS), LookId) });
export type KeptLooks = z.infer<typeof KeptLooks>;
