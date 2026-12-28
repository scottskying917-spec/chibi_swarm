import * as z from 'zod';
import { Piece, RoomChoices } from './office-data.ts';
import { plainLine } from './plain-text.ts';

/**
 * The rooms as the person arranged them: a project's own arrangement of each style, and the arrangements they saved
 * under a name (「模板」) to use elsewhere. Using one makes a copy: nothing that was arranged by it changes with it.
 */
export const ROOM_PIECES_MOST = 400;
export const TEMPLATES_MOST = 60;
/** How long a name of a saved arrangement can be. */
export const TEMPLATE_NAME_MOST = 24;

export const StyleName = z.string().regex(/^[\w-]{1,40}$/);
/** One room as the person arranged it: its pieces, and what they chose for its walls, its floor and its size. */
export const Arrangement = z.strictObject({ pieces: z.array(Piece).max(ROOM_PIECES_MOST).readonly(), ...RoomChoices.shape });
export type Arrangement = RoomChoices & { readonly pieces: readonly Piece[] };
/** By the style: how the person arranged it. A style that is as it came is not there. */
export const Arrangements = z.record(StyleName, Arrangement).refine((own) => Object.keys(own).length <= 40, 'no more styles than there could be');
export type Arrangements = Readonly<Record<string, Arrangement>>;

export const TemplateName = z
  .string()
  .min(1)
  .max(TEMPLATE_NAME_MOST)
  .refine((text) => plainLine(text).trim() === text, 'one plain line');
export const TemplateId = z.string().regex(/^[\w-]{1,64}$/);
/** What a saved arrangement looks like, small: the page's own drawing of it. */
export const RoomPhoto = z
  .string()
  .max(120_000)
  .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/);

export type SavedRoom = Arrangement & { readonly id: string; readonly name: string; readonly style: string; readonly picture: string; readonly savedAt: string };

/**
 * The two files, as they are read. The pieces are looked at one by one when they are used: a room with one piece in it
 * that nobody knows is still the person's room, without that piece. So is a style there is not (yet, or any more): what
 * is kept of it stays kept. The name of a colour or a size nobody knows is the style's own, and loses nothing else.
 */
const any = z.unknown().optional();
const Loose = { pieces: z.array(z.unknown()).max(2 * ROOM_PIECES_MOST), wall: any, floor: any, size: any };
/** Of a list, those that read: one that does not is no reason to lose the others. */
const those = <T>(one: z.ZodType<T>) =>
  z.array(z.unknown()).transform((all) =>
    all.flatMap((each) => {
      const { success, data } = one.safeParse(each);
      return success ? [data] : [];
    }),
  );
export const KeptRooms = z.strictObject({ v: z.literal(1), kept: those(z.strictObject({ project: z.string().min(1).max(80), style: StyleName, ...Loose })) });
export type KeptRooms = z.infer<typeof KeptRooms>;
export const KeptTemplates = z.strictObject({
  v: z.literal(1),
  templates: those(z.strictObject({ id: TemplateId, name: TemplateName, style: StyleName, ...Loose, picture: RoomPhoto, savedAt: z.iso.datetime({ offset: true }) })),
});
export type KeptTemplates = z.infer<typeof KeptTemplates>;
