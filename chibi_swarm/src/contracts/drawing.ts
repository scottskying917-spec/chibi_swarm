import * as z from 'zod';
import type { HostRefusal } from './host.ts';

/**
 * Having a picture made by a model of the person's that makes pictures: of a character they gave, in the four's own way
 * of drawing; of one that was drawn, with something of it another way; or of a look of theirs, doing one more thing.
 */

/** Those who have a tool for it. The same as `picture` in `MAKERS` of `domain/board.ts`; a test holds them together. */
export const PAINTERS = ['gemini', 'gpt', 'grok'] as const;
export type Painter = (typeof PAINTERS)[number];
/**
 * Whom the person can have draw. `gemini-web`: Gemini on its own page on the web (「Gemini 網頁版」), whose allowance is
 * another one than that of its program. Nobody of the app's draws there: Claude uses the page for the person, in their
 * browser, or they do it themselves.
 */
export const HANDS = [...PAINTERS, 'gemini-web'] as const;
export type Hand = (typeof HANDS)[number];
/** Who that is of the four. */
export const painterIn = (hand: Hand): Painter => (hand === 'gemini-web' ? 'gemini' : hand);

/** The longest words for it, and the longest line of what is wished for besides. */
export const DRAW_WORDS_MOST = 6000;
export const DRAW_WISH_MOST = 300;
/** The longest words on what is to be another way in one that was drawn. */
export const DRAW_CHANGE_MOST = 600;
/** The heaviest picture that goes along, in bytes: the page draws both anew and makes them small. */
export const DRAW_BYTES_MOST = 8_000_000;

export const GivenPicture = z.strictObject({
  type: z.enum(['png', 'jpeg']),
  bytes: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 0 && bytes.length <= DRAW_BYTES_MOST, 'a picture that is one, and not too heavy'),
});
export type GivenPicture = Readonly<z.infer<typeof GivenPicture>>;

const Asked = { vendor: z.enum(PAINTERS), words: z.string().trim().min(1).max(DRAW_WORDS_MOST), character: GivenPicture };
/** A character drawn anew: whom to draw, how the four are drawn, and the words for it. */
export const CharacterToDraw = z.strictObject({ ...Asked, style: GivenPicture });
/** One that was drawn, with something of it another way: that one, whom it is of, and the words for it. */
export const DrawingToChange = z.strictObject({ ...Asked, drawn: GivenPicture });
/** One more thing a look does: whom to draw, the app's own picture of the pose, and the words for it. */
export const PoseToDraw = z.strictObject({ ...Asked, pose: GivenPicture });
/** A piece of furniture: whom to draw, the tiles it is to stand on, some furniture of the room it is for, and the words for it. */
export const PieceToDraw = z.strictObject({ vendor: Asked.vendor, words: Asked.words, tiles: GivenPicture, room: GivenPicture });
export const ToDraw = z.union([CharacterToDraw, DrawingToChange, PoseToDraw, PieceToDraw]);
export type ToDraw = Readonly<z.infer<typeof ToDraw>>;

/** What goes to Gemini's page: the words, the pictures in the order the words speak of them, where there are any, and which way round the picture is to be. */
export const SHAPES = ['3:4', '4:3', '1:1', '16:9'] as const;
export type Shape = (typeof SHAPES)[number];
export const PAGE_PICTURES_MOST = 2;
export const PageDrawing = z.strictObject({ words: Asked.words, pictures: z.array(GivenPicture).max(PAGE_PICTURES_MOST).readonly(), shape: z.enum(SHAPES) });
export type PageDrawing = Readonly<z.infer<typeof PageDrawing>>;
/** Gemini's page for making pictures. */
export const PAGE_ADDRESS = 'https://gemini.google.com/image';

/**
 * Why there is no picture. `no-picture`: the model came to its end without one. `none-left`: it may make no more
 * pictures for now; that is counted apart from everything else it does, and it can still talk and work. `declined`: it would not.
 */
export type NotDrawn = HostRefusal | 'refused' | 'too-long' | 'no-picture' | 'none-left' | 'declined' | 'stopped';
/** No picture, and why. `until`: when it can make some again, where it said so. */
export type NoneDrawn = { readonly why: NotDrawn; readonly until?: string };
/**
 * What more can keep Claude from having one made on the page. `no-browser`: it does not get to the person's browser.
 * `page-signed-out`: the page wants them to sign in. `page-asks`: it wants something only they can answer, such as whether
 * they are a person. `page-used-up`: it makes no more pictures for now. `page-lost`: the page was not as Claude was told, or it lost its way.
 */
export const ON_PAGE = ['no-browser', 'page-signed-out', 'page-asks', 'page-used-up', 'page-lost'] as const;
export type NotOnPage = NotDrawn | (typeof ON_PAGE)[number];
/** The picture has been downloaded there, into the person's own folder for that, or why not. */
export type OnPage = { readonly downloaded: true } | { readonly why: NotOnPage };
/** Which file of that folder: another one can have the name of one that is gone. `at`: since when it is there, in milliseconds. */
export const FileThere = z.strictObject({ name: z.string().max(300), at: z.number() });
export type FileThere = Readonly<z.infer<typeof FileThere>>;
/** A picture that came into that folder, and what is in it. */
export type CameDown = FileThere & { readonly bytes: Uint8Array<ArrayBuffer> };
/** Whether a picture's name is one that this page gives those it makes. */
export const isOfPage = (name: string): boolean => /^gemini[ _-]/i.test(name);
/** The heaviest picture from there that is kept, in bytes: as heavy as one the person may choose themselves. */
export const PICTURE_THERE_MOST = 30 * 1024 * 1024;
/** So many that the person did not want are remembered at the most while they wait for the right one. */
export const NOT_WANTED_MOST = 100;
/** The picture as the model made it, or why there is none. */
export type Drawn = { readonly bytes: Uint8Array<ArrayBuffer> } | NoneDrawn;

/**
 * What was drawn of the characters the person gave (「畫過的」), each with the picture they gave for it: both are kept, so
 * that what cost them allowance is there tomorrow as well. None ever goes by itself: with so many there is no more drawing until some
 * are deleted.
 */
export const DRAWINGS_MOST = 60;
export const DrawingId = z.string().regex(/^[\w-]{1,64}$/);
/** By what is in it, and not by a name anybody gave it. */
const PictureOnDisk = z.strictObject({ file: z.string().regex(/^[0-9a-f]{64}$/), type: z.enum(['png', 'jpeg', 'webp']), bytes: z.number().int().positive() });
export const KeptDrawing = z.strictObject({ id: DrawingId, vendor: z.enum(PAINTERS), at: z.iso.datetime({ offset: true }), drawn: PictureOnDisk, given: PictureOnDisk });
export type KeptDrawing = Readonly<z.infer<typeof KeptDrawing>>;
/** The file, as it is read. What does not read (of a later version of the app, maybe) is not shown, and stays kept. */
export const KeptDrawings = z.strictObject({ v: z.literal(1), drawings: z.array(z.unknown()).max(4 * DRAWINGS_MOST) });
export type KeptDrawings = z.infer<typeof KeptDrawings>;
/** What came of a character: the picture itself, and what it is kept as. Null: it could not be kept, and is there as long as the page is. */
export type DrawnCharacter = { readonly bytes: Uint8Array<ArrayBuffer>; readonly id: string | null } | NoneDrawn;
