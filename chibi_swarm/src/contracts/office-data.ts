import * as z from 'zod';

/**
 * The office's fixed data: the kinds of furniture, each room style's own arrangement, and the four characters' ways.
 * All of it was taken as it stood from the sample the owner approved (see `src/data/README.md`); these are the forms
 * it must keep. Each of the three files says which version of its form it is in, and only this one is read: a file in
 * another form is for a step that brings it up to this one, not for guessing at.
 */
export const DATA_VERSION = 1;
const Version = z.literal(DATA_VERSION);

const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
/** A colour to paint with: `#rrggbb`, or `rgba(r,g,b,a)` for one that lets what is under it show through. */
const Paint = z.string().regex(/^(#[0-9a-fA-F]{6}|rgba\((\d{1,3},){3}(0|1|0?\.\d{1,3})\))$/);
const TwoPaints = z.tuple([Paint, Paint]);
const Name = z.string().min(1).max(40);
/** A kind of the app's own, or one that was drawn for the person (`own-pieces.ts`). */
const KindId = z.string().regex(/^(?:[a-z]{2,16}|own_[0-9a-f]{12})$/);
const PoseId = z.string().regex(/^[a-z]+\d?$/);
/** A wall: `x0` runs along the left of the picture, `y0` along the right. */
const Wall = z.enum(['x0', 'y0']);
const tiles = z.number().int().positive().max(15);
/** A tile, by its place along x or y. */
const TileAt = z.number().int().nonnegative().max(14);
const Share = z.number().positive().max(1);

/**
 * A kind of furniture. It is one of four sorts: a thing on a wall (`wall`), a thing on a table (`top`), a rug drawn by
 * the program (`floor`), or a thing that stands on the floor. `footprint` is the tiles it takes along x and y before it
 * is turned; `width` how wide its picture is drawn; `drop` how far the picture reaches below the tile's front corner.
 */
export const FurnitureKind = z
  .strictObject({
    name: Name,
    /** Where the editor lists it. */
    group: Name,
    footprint: z.tuple([tiles, tiles]).optional(),
    width: z.number().positive().optional(),
    drop: z.number().nonnegative().optional(),
    /** The height of its top, for a thing other things can be put on. */
    surface: z.number().positive().optional(),
    /** The height of its seat, for a thing to sit on. */
    seat: z.number().nonnegative().optional(),
    /** The side its front is on before it is turned. */
    face: z.enum(['x', 'y']).optional(),
    /** How far toward its front the sitter sits: `push` for a chair drawn up to a desk, `lean` otherwise. */
    push: z.number().optional(),
    lean: z.number().optional(),
    /** A seat to work at: a character's own place. */
    work: z.boolean().optional(),
    /** Stands with its back to a wall in a room's own arrangement. The editor does not insist. */
    wallBack: z.boolean().optional(),
    back: z.number().optional(),
    /** The sitter's back is to the viewer. */
    away: z.boolean().optional(),
    /** Seats one on each of its tiles. */
    open: z.boolean().optional(),
    /** Stands on the edge between tiles and is walked round, as a partition. */
    edge: z.boolean().optional(),
    top: z.boolean().optional(),
    wall: z.strictObject({ length: z.number().positive().max(15), height: z.number().nonnegative(), /** The wall its picture was drawn for; on the other it is flipped. */ native: Wall.optional() }).optional(),
    floor: z.strictObject({ colors: z.tuple([Color, Color]) }).optional(),
    /** What its screen is for: a television, an arcade, a sonar, a clock, a scroll. What it shows at a moment is `screens.ts`' to say. */
    screen: z.enum(['race', 'shoot', 'sonar', 'clock', 'scroll']).optional(),
    glow: Color.optional(),
  })
  .superRefine((kind, ctx) => {
    const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
    const sorts = [kind.wall !== undefined, kind.top === true, kind.floor !== undefined].filter(Boolean).length;
    if (sorts > 1) wrong('a kind is on a wall, on a table or a rug: one of them at most');
    if ((kind.footprint !== undefined) !== (kind.wall === undefined && kind.top !== true)) wrong('what is on the floor has a footprint, and nothing else has');
    if ((kind.width !== undefined) === (kind.floor !== undefined)) wrong('everything but a rug has a picture, so a width');
    if (kind.seat !== undefined && kind.face === undefined) wrong('a seat faces some way');
    if (kind.work === true && kind.seat === undefined) wrong('a place to work at is a seat');
  });
export type FurnitureKind = z.infer<typeof FurnitureKind>;

export const Furniture = z.strictObject({
  version: Version,
  /** A room is `columns` by `rows` tiles. A tile is drawn `2 × tile` wide and `2 × rise` high; a wall `wallHeight` high. */
  grid: z.strictObject({ columns: tiles, rows: tiles, tile: z.number().positive(), rise: z.number().positive(), wallHeight: z.number().positive() }),
  kinds: z.record(KindId, FurnitureKind),
});
export type Furniture = z.infer<typeof Furniture>;

const PieceId = z.number().int().positive();
const PIECE = { id: PieceId, kind: KindId, /** Turned a quarter: its footprint and its facing swap; its picture is flipped. */ turned: z.boolean() };
/** One thing in a room: standing on (or lying on) the floor at a tile; on a wall, `at` tiles from the corner; or on another piece's top. */
export const Piece = z.union([
  z.strictObject({ ...PIECE, x: z.number().int().nonnegative(), y: z.number().int().nonnegative() }),
  z.strictObject({ ...PIECE, wall: Wall, at: z.number().nonnegative(), height: z.number().nonnegative() }),
  z.strictObject({ ...PIECE, on: PieceId, dx: z.number().nonnegative(), dy: z.number().nonnegative() }),
]);
export type Piece = z.infer<typeof Piece>;

/** The colours an empty room is drawn in. Of two, the first is for the left of the picture. */
export const Palette = z.strictObject({
  wall: TwoPaints,
  /** The top of the walls, their two cut ends, and the two sides of the slab the floor lies on. */
  top: Paint,
  ends: TwoPaints,
  sides: TwoPaints,
  /** The floor's tiles, two colours turn about, and the line between them. A room without it draws a floor of its own. */
  floor: z.tuple([Paint, Paint, Paint]).optional(),
  /** The lines down each wall. */
  groove: TwoPaints.optional(),
  /** The skirting of each wall, and the line along its top. */
  base: z.tuple([Paint, Paint, Paint]).optional(),
  /** What is behind the room. */
  sky: Paint.optional(),
});
export type Palette = z.infer<typeof Palette>;

/** The name of a colour or of a size, out of the app's own lists of them. */
const ChoiceName = z.string().regex(/^[a-z]{2,16}$/);
/**
 * What the person chose for a room in place of the style's own: the colours of its walls and of its floor
 * (`room-colours.ts`), and its size (`ROOM_SIZES`), each by its name. What is the style's own is left out.
 */
export const RoomChoices = z.strictObject({ wall: ChoiceName.optional(), floor: ChoiceName.optional(), size: ChoiceName.optional() });
export type RoomChoices = Readonly<z.infer<typeof RoomChoices>>;

/**
 * A room style: its name, the letter its pictures' names begin with, how it is drawn empty, the kinds it has its own
 * form of, and its own arrangement.
 */
export const RoomTemplate = z
  .strictObject({
    name: Name,
    art: z.string().regex(/^([a-z]:)?$/),
    ink: Color,
    /** How the empty room is drawn: the plain office, the gaming room's way (all from its colours), or with the floor and walls of one of the four rooms that have their own. */
    shell: z.enum(['plain', 'club', 'royal', 'sea', 'zen', 'loft']),
    /** A dark room: what is written over it is light. */
    dark: z.boolean(),
    /** Null for the plain office, which is drawn in the app's own plain colours. */
    palette: Palette.nullable(),
    /** The tiles a character walks to, to wave the person over: the first that is free. */
    calls: z.array(z.tuple([TileAt, TileAt])).min(1).max(8),
    /** The hands the app draws on this room's clock, the radius as a share of the clock's width; null where the clock's picture has its own, or shows figures. */
    dial: z.strictObject({ color: Color, highlight: Color.optional(), tip: Color.optional(), hub: Color.optional(), second: Color.optional(), radius: Share }).nullable(),
    /** The fire the app draws in this room's fireplace: where in the picture, as shares of its width and height. */
    fire: z.strictObject({ x: Share, y: Share, w: Share, h: Share }).nullable(),
    /** Kinds this style does not offer: what it does not want, and what is another style's own. */
    without: z.array(KindId),
    changes: z.record(KindId, FurnitureKind),
    pieces: z.array(Piece).min(1).max(400),
    /** For a room the person arranged. The data of a style has none of them. */
    ...RoomChoices.shape,
  })
  .superRefine((room, ctx) => {
    const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
    if ((room.shell === 'plain') !== (room.palette === null)) wrong('every room but the plain office has its colours');
    if (room.shell === 'club' && (room.palette?.floor === undefined || room.palette.groove === undefined || room.palette.base === undefined)) wrong('the gaming room is drawn from its colours alone: floor, grooves and skirting too');
    for (const kind of Object.keys(room.changes)) if (room.without.includes(kind)) wrong(`${kind}: a room has no form of its own of what it does not offer`);
  });
export type RoomTemplate = z.infer<typeof RoomTemplate>;
export const Rooms = z.strictObject({ version: Version, rooms: z.record(z.string().regex(/^[a-z]{2,16}$/), RoomTemplate) });

const Seconds = z.number().positive();
const Point = z.tuple([z.number(), z.number()]);
const Said = z.string().min(1).max(40);

/** How one character moves and talks. The four say the same things, each in its own way. */
export const Character = z.strictObject({
  /** The character in a few words, as the owner put it. */
  nature: Said,
  /** Walking: tiles a second, how far a cycle carries, how high it hops, how much it sways and leans, how long a foot stays down. */
  gait: z.strictObject({ speed: z.number().positive(), stride: z.number().positive(), hop: z.number().nonnegative(), sway: z.number().nonnegative(), lean: z.number(), dwell: z.number().nonnegative() }),
  /** Waving: seconds a swing, swings before a rest, the rest, the arm's middle angle and how wide it goes, where the arm turns and where the palm is in the picture, and whether the arm is drawn over the body. */
  wave: z.strictObject({ swing: Seconds, times: z.number().int().positive(), rest: Seconds, middle: z.number(), wide: z.number().positive(), pivot: Point, palm: Point, inFront: z.boolean() }),
  /** Typing: keys a second and which hand each one is (`L`, `R`, `B` both, `-` neither); `rush` is keys a second when concentrating. */
  typing: z.strictObject({ rate: z.number().positive(), pattern: z.string().regex(/^[LRB-]+$/), rush: z.number().positive() }),
  /** Picked up: after how many seconds it changes to its second look, or null for kicking all the while. */
  held: Seconds.nullable(),
  /** After a failure: each pose and how long, the last one (null) until something else happens. */
  oops: z
    .array(z.strictObject({ pose: PoseId, seconds: Seconds.nullable() }))
    .min(1)
    .refine((steps) => steps.every((step, i) => (step.seconds === null) === (i === steps.length - 1)), 'only the last pose lasts until something else happens'),
  talk: z.record(z.string().regex(/^[a-z]+$/), Said),
  lines: z.record(z.string().regex(/^[a-zA-Z]+$/), Said),
  glyphs: z.array(z.string().min(1).max(2)).min(1),
});
export type Character = z.infer<typeof Character>;

export const Characters = z.strictObject({
  version: Version,
  characters: z.strictObject({ claude: Character, gpt: Character, gemini: Character, grok: Character }),
  poses: z.strictObject({
    /** The side of the square every pose is drawn in. */
    cell: z.number().positive(),
    /** For a pose, the poses to draw in its place when nothing wanted has a picture, the nearest first. */
    instead: z.record(PoseId, z.array(PoseId).min(1)),
    /** For an action with no picture of its own yet, the pose whose picture it shows: wanted right after its own. */
    borrows: z.record(PoseId, z.array(PoseId).min(1)),
  }),
});
export type Characters = z.infer<typeof Characters>;
