import 'pixi.js/unsafe-eval';
import { Application, Container, FillGradient, Graphics, ImageSource, Matrix, Rectangle, Sprite, Texture, UPDATE_PRIORITY } from 'pixi.js';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { parseAssetManifest } from '../contracts/asset-manifest.ts';
import type { Piece, RoomTemplate } from '../contracts/office-data.ts';
import { membersOver } from '../domain/body-course.ts';
import { atTheirPlaces, bodyClock, picturesFor, showing, stanceOf, type Member } from '../domain/cast.ts';
import { MOODS, type Mood } from '../domain/character.ts';
import { FIGURE_HEIGHT, figureView, hopAt, inPlaceOf, poseArtIn, squareOf, type FigureView, type Placed } from '../domain/figure-view.ts';
import { seatAt } from '../domain/floor-path.ts';
import { DROP_BELOW, heldAt, NO_SHAKE, NO_SWING, PICK_UP_AFTER, pulled, shaken, swung, type Shake, type Swing } from '../domain/held.ts';
import { inCloud, openBox, openedBy, openFridgeIn } from '../domain/leisure-signs.ts';
import type { Alone, Together } from '../domain/leisure-things.ts';
import { refusalWords } from '../domain/leisure-words.ts';
import { allMinis, dealt, minisIn } from '../domain/mini-looks.ts';
import { letMiniDown, MINI_DROP, MINI_HANGS, MINI_SIZE, miniLands, miniNow, minisFrom, pickedMini, underMini, type Mini, type MiniNow, type Minis } from '../domain/minis.ts';
import { helperWords } from '../domain/mini-words.ts';
import { seenOf } from '../domain/heads.ts';
import { bubbled, tagFor, type Face } from '../domain/name-tags.ts';
import { artOf, builtIn, fileIn, lookPicture, ownKey, wardrobeOf, type Dressed, type Wardrobe } from '../domain/looks.ts';
import type { DeskView } from '../domain/office.ts';
import { roomWith, type StyledRoom } from '../domain/own-room.ts';
import { DEFAULT_ROOM, gridOf, isOwnKind, kindsIn, onFloor, pictureOf, ROOMS, SEATING } from '../domain/room.ts';
import { floorOf, roomLights, type LightShape } from '../domain/room-lights.ts';
import { dialAt, handsAt, hearthOf, TONGUES, tongueAt } from '../domain/room-live.ts';
import { beginDay, carried, crewOf, dizzied, doesNow, helpersOf, letGo, memberIn, movedTo, nextChange, pickedUp, placedAt, viewsAt, withLeisure, wouldLand, type Day, type LiveDesks } from '../domain/room-day.ts';
import { fits, footOf, heldAt as pieceHeldAt, isFull, newOf, outlineOf, withNew, withPiece } from '../domain/room-edit.ts';
import { readySpots } from '../domain/mini-place.ts';
import { backInto, pieceAt } from '../domain/room-pick.ts';
import { roomPicture, roomPictures, type Layer } from '../domain/room-picture.ts';
import { bringIn, FITTED, fitRoom, GLIDE_MS, glideAt, lookKept, lookStep, paintOf, panAround, skyOf, viewRoom, wheelTurn, ZOOMS, type Look, type Shape } from '../domain/room-shell.ts';
import { BELOW } from '../domain/room-scene.ts';
import { boxOf, floorAt, iso } from '../domain/room-view.ts';
import { glassOver, screenIn, screenPictures, type Screen } from '../domain/screen-glass.ts';
import { ALONE, screenLights, screensAt, thrownAfter, type Showing, type Thrown } from '../domain/screens.ts';
import { closeOn } from '../domain/talk-places.ts';
import { begunAgain } from '../domain/leisure.ts';
import { drawsAt, isAway } from './decor-clock.ts';
import { leisureLink } from './leisure-link.ts';
import { createLeisureSigns } from './leisure-signs.ts';
import { drawShine, parcel } from './rooms/parcel.ts';
import { createChanges, createPictureStore, type Asked, type Wants } from './picture-store.ts';
import { between, poseAt, type PartNow } from '../minis/engine/mini.js';
import { miniArts, miniFigure, type MiniFigure } from './mini-figures.ts';
import { minis as chosen } from './minis.ts';
import { createWalkFilms } from './walk-films.ts';
import { keepOpen } from './kept-open.ts';
import { hasStride, isStride, openStride, type StrideFigure } from './stride-figure.ts';
import { strideAt, VIEW_FACING, type View } from '../domain/poses.ts';
import { openPainter } from '../maker/painter.ts';
import type { Look as Worn } from '../contracts/looks.ts';
import { createRoomTags, type TagOnScreen } from './room-tags.ts';
import { drawGrid, drawMark, type Mark } from './rooms/arrange-marks.ts';
import { hearPieces } from './rooms/own-images.ts';
import { arrangeStage, type ArrangeTold } from './rooms/room-arrange.ts';
import { piecePhoto, roomOfOne, roomPhoto } from './rooms/room-photo.ts';
import { drawScreen, screenView, type ScreenView } from './rooms/screen-view.ts';

/**
 * The room on the screen. Everything it draws is worked out by the pure functions of `src/domain` (what there is to
 * draw and in which order, where a figure's pictures land at a moment); this file only keeps a PixiJS thing for each
 * and moves it there. The rules it keeps (plan section 12):
 * - A picture is drawn only while the picture store says its owner shows it. The room's pictures and each figure's
 *   are asked for as whole sets. A change of room is taken up in one frame, the room and everyone in it, when every
 *   picture of every set is in memory; in a room that stays, each of the four changes what it does by itself, in one
 *   frame, when its own pictures are. Until then the frame before is kept: never a blank, never half a figure.
 * - A picture is let go only after a frame has been drawn without it.
 * - What is asked for and what is on the stage are kept apart: an ask is worked out from the latest one before it,
 *   whether or not that one is on the stage yet, so that asks that follow each other add up.
 * - What the four do comes from the room's day (`src/domain/room-day.ts`), on the one clock the stage draws by. The
 *   day is carried on only at the moments it says it changes, and when the person changes it.
 * - One of the four that is away from its place (in the person's hand, or on a course of its own: coming down,
 *   walking, waving) is drawn where it is at the very moment of each frame, and the room's order with it. What it
 *   will show on the next legs of its course is asked for ahead, so that it is in memory when it gets there.
 * - The four go about in their free time by a chance taken from a number of the day's own, which is made up here as the
 *   day begins. Asked for less motion they stay at their places. An isolated run has them stay there too, unless it
 *   gives a number itself: what it sees is then the same every time.
 * - A meeting is looked at from near by, once, and the room goes back to how it was looked at when that is over. The
 *   person's own way of looking at it comes before that.
 * - While the person arranges the room the hand takes hold of its pieces and not of the four, who stay in their
 *   chairs and go along with them. A room of the same style with other pieces in it is no other room: only what is
 *   different is made anew.
 */

/**
 * What the page around the stage is told of the room's day: the day, what each desk shows at the moment it was last
 * carried to, how many helpers each of the four has, and the four as their name tags in the room last told of them
 * (`cast`: as they are seen drawn, which is behind the day while new pictures are read), so that whatever else says
 * what one of them does says what its tag says.
 */
export type DaySeen = { readonly day: Day; readonly views: Readonly<Record<Vendor, DeskView>>; readonly helpers: Readonly<Record<Vendor, number>>; readonly cast: readonly Member[] };
/** One of room-day's changes of a day, made at a moment in a room. */
type DayChange = (room: RoomTemplate, day: Day, now: number) => Day;
let seen: DaySeen | null = null;
let changeDay: (to: DayChange) => void = () => {};
let beginAgain: () => void = () => {};
const watchers = new Set<() => void>();
const pickers = new Set<(vendor: Vendor) => void>();
const tappers = new Set<(vendor: Vendor) => () => void>();
/** The room's day for the page around the stage (the try-out panel): read it, be told when it changes, change it. */
export const roomDay = {
  /** Null until the room has started. The same object until the day is carried on. */
  seen: (): DaySeen | null => seen,
  watch(told: () => void): () => void {
    watchers.add(told);
    return () => void watchers.delete(told);
  },
  /** Changes the day at this moment, by one of room-day's functions. Before the room has started nothing happens. */
  change: (to: DayChange): void => changeDay(to),
  /** Begins the day again at this moment: nothing played, nothing heard, the four at rest with no helpers. */
  again: (): void => beginAgain(),
  /** Told which of the four the person clicked in the room (pressed and let go without carrying it off). */
  picked(told: (vendor: Vendor) => void): () => void {
    pickers.add(told);
    return () => void pickers.delete(told);
  },
  /**
   * Asked, when the person presses on the bubble over one's head, what a click on it does: that is done when the press
   * is let go there without moving on. So it can be about what the bubble said when it was pressed.
   */
  tapped(told: (vendor: Vendor) => () => void): () => void {
    tappers.add(told);
    return () => void tappers.delete(told);
  },
};

/**
 * How the room is looked at: the step of the zoom, whether it can be looked at nearer or farther, and whether all of it is
 * in sight. `own`: the step the person has it at, which is another while the room has only come near for a meeting by itself.
 */
export type ViewSeen = { readonly zoom: number; readonly own: number; readonly nearer: boolean; readonly farther: boolean; readonly fitted: boolean };
const viewOf = ({ zoom, kept }: Look, own: number = zoom): ViewSeen => {
  const fitted = zoom === ZOOMS[0] && kept === 1;
  return { zoom, own, nearer: zoom < ZOOMS[ZOOMS.length - 1]!, farther: !fitted, fitted };
};
let look: Look = FITTED;
/** How near the room is looked at when it is first drawn. */
let nearAtFirst = 1;
let view: ViewSeen = viewOf(look);
let lookAs: (to: 1 | -1 | 'fitted', around?: readonly [number, number]) => void = () => {};
let keepSize: () => void = () => {};
const viewers = new Set<() => void>();
/**
 * How the room is looked at, for the page around the stage: read it, be told when it changes, go nearer, farther, or
 * back to fitted. `keep`: its place on the page is about to be made narrower or wider for the chat, and the room is to
 * stay as large as it is. Before the room has started nothing happens.
 */
export const roomView = {
  /** The same object until the view changes. */
  seen: (): ViewSeen => view,
  watch(told: () => void): () => void {
    viewers.add(told);
    return () => void viewers.delete(told);
  },
  nearer: (): void => lookAs(1),
  farther: (): void => lookAs(-1),
  fit: (): void => lookAs('fitted'),
  /** The step of the zoom the first room is to begin with: to be said before it starts. One there is no such step for is none. */
  beginAt(zoom: number): void {
    nearAtFirst = ZOOMS.includes(zoom) ? zoom : 1;
    look = { zoom: nearAtFirst, kept: 1 };
    view = viewOf(look);
  },
  keep: (): void => keepSize(),
};

/** The room the stage is to begin with, or is at or on its way to; and what takes it to another, once it has started. */
let placed: StyledRoom = roomWith(DEFAULT_ROOM, null);
let placedLive: LiveDesks | null = null;
let goTo: { prepare(to: StyledRoom, live: LiveDesks | null): Promise<void>; show(to: StyledRoom, live: LiveDesks | null): Promise<void> } | null = null;
/** Which room the four are in, for the page around the stage. */
let sayThere: () => void = () => undefined;
export const roomPlace = {
  room: (): RoomTemplate => placed.room,
  /** Resolves once the first room is on the stage with everyone in it, or is known not to come. */
  there: new Promise<void>((resolve) => (sayThere = resolve)),
  /**
   * Reads all the pictures of this room, with the four in it at what `live` has them do, and leaves the
   * stage as it is. After it the change itself (`show`) takes no time at all: the room, everyone in it and the page
   * around it change in one and the same frame.
   */
  prepare: async (to: StyledRoom, live: LiveDesks | null): Promise<void> => goTo?.prepare(to, live),
  /**
   * This room, with the four at their places in it from the start, showing `live`. It resolves once that
   * room and everyone in it are on the stage, or cannot be: the stage then stays as it was. Before the stage has
   * started the room it begins with is this one, and there is nothing to wait for.
   */
  async show(to: StyledRoom, live: LiveDesks | null): Promise<void> {
    [placed, placedLive] = [to, live];
    await goTo?.show(placed, live);
  },
};

/** The looks the four are to be in: a change of them is taken up as a change of room is, at one stroke. */
let dressedAs: Dressed = {};
let dressTo: ((to: Dressed) => Promise<void>) | null = null;
let readAgain: (() => Promise<void>) | null = null;
let filmAgain: () => void = () => {};
/** Whether the pictures of a look are those the maker of now draws: only then it can go over into one that is drawn now. */
let isOfNow: (look: Worn) => boolean = () => false;
export const roomLooks = {
  /** It resolves once they are in them on the stage; before the stage has started they begin in them, and there is nothing to wait for. */
  async dress(to: Dressed): Promise<void> {
    dressedAs = to;
    await dressTo?.(to);
  },
  /** The person has put a picture in: any that could not be read before may be there again. */
  async lookAgain(): Promise<void> {
    await readAgain?.();
  },
  /** Says which looks are as the maker of now draws them, and, each time that has changed, that it has. */
  drawnNow(isNow: (look: Worn) => boolean): void {
    isOfNow = isNow;
    filmAgain();
  },
};

/**
 * What drawing the room may cost: `effects`, whether what is only there to look nice moves; `saver`, half the frames
 * and no finer than the screen's plain points; `covered`, nothing by itself, for the room is behind something else: only
 * the one frame after somebody takes up something new, which is what lets the pictures of before go from memory.
 */
export type RoomCosts = { readonly effects: boolean; readonly saver: boolean; readonly covered: boolean };
let costs: RoomCosts = { effects: true, saver: false, covered: false };
let costsChanged: () => void = () => {};
/** How long the room keeps its size once its place is about to change, and from each change on: longer than the chat glides, and than a busy computer needs to begin it. */
const KEEP_MS = 600;
const KEEP_ON_MS = 200;
export function setRoomCosts(to: RoomCosts): void {
  if (to.effects === costs.effects && to.saver === costs.saver && to.covered === costs.covered) return;
  costs = to;
  costsChanged();
}

/** What the page says about its room, for a test or a person at the console. Nothing reads it back. */
export type RoomReport = {
  /** `ready` once the room and everyone in it are in a drawn frame; `failed` when a picture cannot be read, or the room did not start. */
  phase: 'loading' | 'ready' | 'failed';
  /** The room's style, as the room data names it. */
  style: string;
  /** The name of everything drawn, the first drawn first. */
  drawn: string[];
  /** The pictures each of the four is drawn with in the last frame: its body first, then its hands. */
  figures: Partial<Record<Vendor, string[]>>;
  /** How far into its stride (0 to 1) each of those is that the last frame drew walking from the parts of its pictures, and which parts those are. */
  strides: Partial<Record<Vendor, { of: string; at: number }>>;
  /** The subagents of each of the four in the last frame: what each does, which look it has, the point of the floor it is at, or over, and where the top of its head is in points of the room. */
  minis: Partial<Record<Vendor, readonly { key: string; look: string; act: MiniNow['act']; at: MiniNow['at']; facing: MiniNow['facing']; head: readonly [number, number] }[]>>;
  /** Where each of the four is in the last frame, in points of the room (the point its pictures are measured from), and what its body is doing. */
  places: Partial<Record<Vendor, { x: number; y: number; doing: Member['doing']['is'] }>>;
  /** Frames drawn, and in how many of them a picture was wanted that is not in memory. That is never, if all is well. */
  frames: number;
  faults: number;
  /** How often the stage was drawn at all, by a frame of the room's or by itself (its size or its fineness changed). */
  draws: number;
  pictures: { inMemory: number; reading: number; waiting: number };
  /** How large a point of the room is drawn, and where the far corner of its floor is in the window. */
  fit: { scale: number; x: number; y: number };
  /** The step of the zoom the room is looked at with, or is on its way to being looked at with; and how many times larger than that it stands, having kept its size beside the chat. */
  zoom: number;
  kept: number;
  /** Whether the room is still gliding to that zoom: `fit` is then somewhere on the way. */
  gliding: boolean;
  /** The middle of the parcel that shines, in points of the room. None: there is none. */
  parcel?: readonly [number, number];
  error?: string;
};

/** What an isolated run may ask for: another room, and what the work of each of the four is at (null: nothing to do). */
export type RoomAsk = { style?: string; showing?: Partial<Record<Vendor, Mood | null>> };

declare global {
  interface Window {
    __chibiRoom?: RoomReport;
    /** An isolated run only: stops the room's own clock, draws the one frame of this moment (milliseconds), and reports it. */
    __chibiRoomAt?: (now: number) => RoomReport;
    /** An isolated run only: changes the room or what the four are doing, and reports once the change is in a drawn frame. */
    __chibiRoomShow?: (ask: RoomAsk) => Promise<RoomReport>;
    /** An isolated run only: the four have a free time of their own from now on, its chance taken from this number; null: they stay at their places, as such a run begins. */
    __chibiRoomLife?: (seed: number | null) => void;
    /** An isolated run only, and set by the run itself: every picture read arrives this many milliseconds late, or when the run's own function lets it. */
    __chibiRoomLate?: number | ((picture: string) => Promise<void>);
    /**
     * An isolated run only: what was on the stage in each frame drawn, noted whenever it is not what the frame before
     * had. Each thing by its name, the first drawn first, with the pictures it is drawn with. Read off the stage
     * itself, not off what the room meant to draw.
     */
    __chibiRoomSeen?: string[][];
    /** An isolated run only, and set by the run itself: false stops the noting above. A run that measures memory is not to weigh its own notes, which only grow. */
    __chibiRoomNotes?: boolean;
  }
}

type Stage = { attach(host: HTMLElement): void; detach(host: HTMLElement): void };
type Scene = StyledRoom & { readonly cast: readonly Member[]; /** The looks they are in. */ readonly dressed: Dressed };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const ownerOf = (vendor: Vendor): string => `figure:${vendor}`;
const ROOM = 'room';
/** Who holds the pictures of a room that is read ahead of its being shown. */
const NEXT = 'next room';
/** How strongly the mark of the piece that is picked is seen through what stands on it or in front of it. */
const MARK_THROUGH = 0.55;
/** Who holds the pictures of a room a small picture is made of; each has a number of its own. */
const PHOTO_OF = 'photo of room ';
/** How wide the small copy is, in dots, by which it is told whether a picture shows anything at a point. */
const SOLID_WIDTH = 96;
/** Who leads the four as a day begins, in the try-out until its panel makes another the leader. In a project the lead comes with its live desks, from the board. */
const LEAD: Vendor = 'claude';
/** One who sits is this much lower than one who stands, in points of the room (measured on the chairs of the gaming room). */
const SEATED_LOWER = 18;
/** The head of one in the room, its hair and ears with it, in room points: how far it reaches to each side of the figure's middle, and down from its top to the chin. */
const FACE = { half: 48, tall: 86 };
/** How far from the edge of the view the four are kept, in window points. */
const BESIDE_FOUR = 10;
/** The page is told of the room every so many frames (about once a second on most screens); a test is told of every frame. */
const TOLD_EVERY = 60;
/** How fine the canvas is: as fine as the screen it is on, two dots to a point at the most. */
const fineness = (): number => Math.min(costs.saver ? 1 : 2, window.devicePixelRatio);
/** The pictures a thing on the stage is drawn with just now, read off the stage. */
function picturesIn(node: Container): string[] {
  if (!node.visible) return [];
  if (isStride(node)) return [node.label];
  if (node instanceof Sprite) return [node.texture.destroyed ? '(let go)' : String(node.texture.label)];
  return node.children.flatMap(picturesIn);
}

function drawShapes(graphics: Graphics, shapes: readonly Shape[]): void {
  for (const shape of shapes) {
    const { color, alpha } = paintOf(shape.paint);
    graphics.poly(shape.points, shape.is === 'fill' || shape.closed);
    if (shape.is === 'fill') graphics.fill({ color, alpha });
    else graphics.stroke({ width: shape.width, color, alpha, join: 'round', cap: 'butt' });
  }
}

/** A sprite whose picture, `w` by `h`, lands where `to` takes the unit square, from the point its holder stands at. */
function place(sprite: Sprite, texture: Texture, { to }: Placed): void {
  sprite.texture = texture;
  sprite.setFromMatrix(new Matrix(to[0] / texture.width, to[1] / texture.width, to[2] / texture.height, to[3] / texture.height, to[4], to[5]));
  sprite.visible = true;
}

/** One of the four on the stage: its pictures in one holder, cut off by a mask where a chair's back covers it. */
type FigureNode = { root: Container; body: Container; sprites: Sprite[]; mask: Graphics; clip: string };
type HandsNode = { root: Container; sprites: Sprite[] };
/** One in the person's hand is over everything, the helpers of the others included; its own helpers in front are over it. */
const IN_HAND = 2_000_000;
/** A helper picked up is taken by where it was pressed: in so many milliseconds the pointer has it by the top of its head. */
const MINI_TAKEN_MS = 130;
/** The small drawings over the four in their free time are over everything of the room, and under what floats before it. */
const SIGNS_IN_FRONT = 900_000;
/** A sleeve in the cloud, on a page that knows no colours of the four (the room alone). */
const SLEEVE = '#7a8699';
/** A subagent on the stage: its parts, what it was seen doing last and since when, and how it stood when it began that. */
type MiniNode = MiniFigure & { act: MiniNow['act'] | null; view: View | null; parts: readonly PartNow[]; from: readonly PartNow[] | null; since: number };
/** How long one takes from one thing it does to the next. */
const MINI_TURNS_MS = 170;
/** The room's lights on the stage: those on the floor, cut off at its edge, under those on the walls; each kept by its name. */
type LightsNode = { onFloor: Container; onWalls: Container; made: Map<string, Container> };
/** What a glow is drawn with is no picture of the app's: it is named so where the stage is read off. */
const GLOW = '(light)';

/** White that fades evenly to nothing along `fade`, on a picture of this size: a light is this, tinted and stretched. */
function fadeTexture(width: number, height: number, along: (context: OffscreenCanvasRenderingContext2D) => CanvasGradient): Texture {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d')!;
  const fade = along(context);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = fade;
  context.fillRect(0, 0, width, height);
  return new Texture({ source: new ImageSource({ resource: canvas.transferToImageBitmap(), alphaMode: 'premultiply-alpha-on-upload', scaleMode: 'linear' }), label: GLOW });
}

/** A shape of the room's own (see `LightShape`), in white where it takes its light's colour. */
function shapeOf(shape: LightShape, beam: Texture): Container {
  const white = 0xffffff;
  switch (shape) {
    case 'beam': {
      // One of its own size is one point: the light's own place stretches that over the floor.
      const sprite = new Sprite(beam);
      sprite.scale.set(1 / beam.width, 1 / beam.height);
      const root = new Container();
      root.addChild(sprite);
      return root;
    }
    case 'mote':
      return new Graphics().circle(0, 0, 1.4).fill(white);
    case 'petal':
      return new Graphics().ellipse(0, 0, 3, 1.8).fill(white);
    case 'ripple':
      return new Graphics().ellipse(0, 0, 34, 26).stroke({ width: 3, color: white });
    case 'fish':
      return new Graphics().ellipse(0, 0, 4.5, 2.6).poly([-3.5, 0, -7.5, -3, -7.5, 3]).fill(white).rect(1.3, -1, 1.4, 1.4).fill(0x1d334a);
    case 'jelly': {
      const jelly = new Graphics().moveTo(-7, 0).arc(0, 0, 7, Math.PI, 0).closePath().fill(white);
      for (const side of [-4, 0, 4]) {
        jelly.moveTo(side, 0);
        for (let k = 1; k <= 4; k++) jelly.lineTo(side + Math.sin(k + side / 4) * 1.6, k * 3.2);
      }
      return jelly.stroke({ width: 1.2, color: white, alpha: 0.85 });
    }
    case 'bubble':
      return new Graphics().circle(0, 0, 1).stroke({ width: 0.55, color: white });
  }
}

async function startRoom(): Promise<Stage> {
  const isolated = new URLSearchParams(location.search).has('isolated');
  const app = new Application();
  // The room's own loop, not started until the room is on the page; the canvas no finer than two dots to a point.
  await app.init({ background: skyOf(placed.room), autoDensity: true, resolution: fineness(), antialias: true, autoStart: false, sharedTicker: false });
  const images = { ...parseAssetManifest(await (await fetch('./manifest.json')).json()).images };
  // Furniture that is drawn for the person is there from the moment it is told of.
  hearPieces((pieces) => Object.assign(images, pieces));
  const own = builtIn(poseArtIn(images));
  /** The pictures of looks that could not be read, by their files: a look is drawn as if it had never had them. */
  const gone = new Set<string>();
  const wardrobes = new WeakMap<object, Wardrobe>();
  /** What one of the four is drawn from in these looks. A look of which nothing can be shown is the one it came with. */
  const wardrobe = (vendor: Vendor, dressed: Dressed): Wardrobe => {
    const look = dressed[vendor];
    if (look === undefined) return own;
    let its = wardrobes.get(look);
    if (its === undefined) wardrobes.set(look, (its = wardrobeOf(look, gone) ?? own));
    return its;
  };
  /** How one of the four is seen at a moment, by the pictures that are really drawn. */
  const figureIn = (member: Member, dressed: Dressed, now: number): FigureView | null => {
    const { art, key, shows } = wardrobe(member.vendor, dressed);
    const view = figureView(member.vendor, stanceOf(member, now), art, shows);
    const named = (placed: Placed): Placed => ({ picture: key(placed.picture), to: placed.to });
    return view === null || shows === own.shows ? view : { ...view, sprites: view.sprites.map(named), hands: view.hands.map(named) };
  };
  /** The pictures it goes through while it does the same. */
  const seenThrough = (member: Member, dressed: Dressed): string[] => {
    const { art, key, shows } = wardrobe(member.vendor, dressed);
    return picturesFor(member, (picture) => art(picture) !== undefined, shows).map(key);
  };
  const screens = screenPictures(ROOMS, (picture) => Object.hasOwn(images, picture));
  /** Where the screen is on each of those that were read. */
  const glasses = new Map<string, Screen>();

  // Pictures are drawn much smaller than they are: smaller copies are made of each, so that they stay smooth.
  const asTexture = (resource: ImageBitmap, label: string): Texture =>
    new Texture({ source: new ImageSource({ resource, alphaMode: 'premultiply-alpha-on-upload', autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' }), label });
  // Pictures are read on the page's own thread and closed by hand: see `stage.ts` for what was measured.
  const store = createPictureStore<Texture>({
    async load(key, signal) {
      const file = fileIn(key);
      if (file !== null) {
        try {
          const response = await fetch(lookPicture(file), { signal });
          if (!response.ok) throw new Error('picture not served');
          return asTexture(await createImageBitmap(await response.blob()), key);
        } catch (error) {
          if (!signal.aborted) gone.add(file);
          throw error;
        }
      }
      const image = images[key];
      if (image === undefined) throw new Error('no such picture');
      const response = await fetch(`./${image.file}`, { signal });
      if (isOwnKind(key)) {
        // The file of a piece that was drawn for the person may be gone or damaged: the rest of the room is shown all the same.
        const own = response.ok ? await createImageBitmap(await response.blob()).catch(() => null) : null;
        if (own?.width === image.w && own.height === image.h) return asTexture(own, key);
        own?.close();
        signal.throwIfAborted();
        return asTexture(await createImageBitmap(new ImageData(image.w, image.h)), key);
      }
      if (!response.ok) throw new Error('picture not served');
      let bitmap = await createImageBitmap(await response.blob());
      // From here on the decoded picture is this function's to close, until a texture has it.
      try {
        if (bitmap.width !== image.w || bitmap.height !== image.h) throw new Error('picture of another size than the list says');
        if (screens.has(key)) {
          // The green of its screen is turned to glass on a canvas of the picture's own size, which then is the picture.
          const canvas = new OffscreenCanvas(image.w, image.h);
          const context = canvas.getContext('2d', { willReadFrequently: true })!;
          context.drawImage(bitmap, 0, 0);
          const dots = context.getImageData(0, 0, image.w, image.h);
          const glass = glasses.has(key) ? null : screenIn(dots.data, image.w, image.h);
          if (glass !== null) glasses.set(key, glass);
          glassOver(dots.data, image.w);
          context.putImageData(dots, 0, 0);
          const glassed = canvas.transferToImageBitmap();
          bitmap.close();
          bitmap = glassed;
        }
        const late = isolated ? window.__chibiRoomLate : undefined;
        if (typeof late === 'function') await late(key);
        else if (late !== undefined && late > 0) await new Promise((resolve) => setTimeout(resolve, late));
        return asTexture(bitmap, key);
      } catch (error) {
        bitmap.close();
        throw error;
      }
    },
    close(texture) {
      const decoded: unknown = texture.source.resource;
      texture.destroy(true);
      // The stage goes on drawing by the list it has laid out for itself, and that can still name this picture: one who
      // changes into a picture another is drawn with already (two in the same look) is only pointed at it, with no new list.
      app.stage.renderGroup.structureDidChange = true;
      if (decoded instanceof ImageBitmap) decoded.close();
    },
  });

  /** How those walk that were put together in the maker: every step on one picture, and a texture for each that shows its part of it. */
  /** Pictures of a walk that nobody walks by any more. They may still be on the stage: they go after a frame has been drawn without them. */
  const leaving: (() => void)[] = [];
  const walks = createWalkFilms<Texture>({
    newPainter: () => openPainter({ count: 1 }),
    async open({ bytes, steps, across, w, h }, view) {
      const resource = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
      const source = new ImageSource({ resource, alphaMode: 'premultiply-alpha-on-upload', autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' });
      const textures = Array.from({ length: steps }, (_, i) => new Texture({ source, frame: new Rectangle((i % across) * w, Math.floor(i / across) * h, w, h), label: `walk:${view}:${i}` }));
      return {
        steps: textures,
        close: () =>
          void leaving.push(() => {
            for (const texture of textures) texture.destroy();
            source.destroy();
            resource.close();
            app.stage.renderGroup.structureDidChange = true;
          }),
      };
    },
  });
  /** What is drawn of one that walks, in the place of the picture there is of that step; null while it walks by its pictures. */
  function stepOf(member: Member, dressed: Dressed, { sprites: [shown] }: FigureView, now: number): { readonly placed: Placed; readonly texture: Texture } | null {
    const look = dressed[member.vendor];
    if (member.doing.is !== 'walking' || look === undefined || shown === undefined) return null;
    for (const [slot, picture] of Object.entries(look.pictures)) {
      if (!slot.startsWith('walk') || ownKey(picture.file) !== shown.picture) continue;
      const film = walks.at(look, slot.slice(slot.indexOf('@') + 1) as View, strideAt(member.vendor, bodyClock(member, now)), performance.now());
      return film === null ? null : { placed: inPlaceOf(shown, artOf(slot, picture), String(film.picture.label), film.art), texture: film.picture };
    }
    return null;
  }

  /** How the four walk in the looks they came with: drawn from parts, one for each of them and the way it goes. */
  const strides = keepOpen<StrideFigure>();
  /** Whoever's look it is of the four that is drawn walking here, and which way: only as a picture that came with the app. */
  const walkingIn = (picture: string): { readonly character: Vendor; readonly view: View } | null => {
    const [, character, view] = /^([a-z]+)-walk\d@([a-z]{2})$/.exec(picture) ?? [];
    return character !== undefined && hasStride(character as Vendor, view as View) ? { character: character as Vendor, view: view as View } : null;
  };
  /** The one of the four drawn from parts, if it walks in a picture that came with the app; on its way to being read if it is not. */
  function strideIn(vendor: Vendor, picture: string): StrideFigure | null {
    const its = walkingIn(picture);
    if (its === null || costs.saver) return null;
    const name = `${vendor}:${its.character}@${its.view}`;
    const figure = strides.of(name, performance.now(), () => openStride(its.character, its.view));
    if (figure === null || !figure.root.destroyed) return figure;
    // It went with the stage it was on.
    strides.drop(name);
    return null;
  }
  /** Draws one that walks from its parts, in the place of the picture there is of that step (null: there is none). Says whether it did. */
  function strode(member: Member, { body, sprites }: FigureNode, shown: Placed | null, now: number): boolean {
    const figure = member.doing.is === 'walking' && shown !== null ? strideIn(member.vendor, shown.picture) : null;
    delete report.strides[member.vendor];
    for (const child of body.children) if (isStride(child) && child !== figure?.root) child.visible = false;
    if (figure === null) return false;
    for (const sprite of sprites) sprite.visible = false;
    if (figure.root.parent !== body) body.addChild(figure.root);
    figure.root.visible = true;
    const gone = bodyClock(member, now);
    const at = strideAt(member.vendor, gone) / 4;
    figure.put(squareOf(shown!, own.art(shown!.picture)!), at, hopAt(member.vendor, gone));
    report.strides[member.vendor] = { of: figure.root.label, at };
    return true;
  }

  const world = new Container();
  world.sortableChildren = true;
  app.stage.addChild(world);
  /** Strongest in its middle, nothing at its rim; and strongest along its top, nothing at its foot. */
  const glow = fadeTexture(256, 256, (context) => context.createRadialGradient(128, 128, 0, 128, 128, 128));
  const beam = fadeTexture(4, 128, (context) => context.createLinearGradient(0, 0, 0, 128));
  /** Asked for by the person at the machine, or by the app's own settings: what moves by itself then stays as it is at the first moment. */
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = (): boolean => still.matches || !costs.effects;

  /** What an isolated run has the free time of the four take its chance from. */
  let givenSeed: number | null = null;
  /** What a free time that begins now takes its chance from: a number nobody can tell beforehand, or null for none of it. */
  const seedNow = (): number | null => (calm() || arranging !== null ? null : isolated ? givenSeed : crypto.getRandomValues(new Uint32Array(1))[0]!);

  /**
   * The room is being arranged by hand: `base` is it as the page has it, `picked` the piece that is marked, and `hand`
   * the one that is held, from where the press began: how far from its foot it is held, where it would go, and whether
   * it can. One that comes out of the list (`was` null) is held by a pointer that is not the stage's. `blank`: where
   * a press on nothing began.
   */
  type Hand = { readonly pointer: number; readonly from: readonly [number, number]; readonly off: readonly [number, number]; readonly was: Piece | null; readonly now: Piece; readonly can: boolean; readonly moved: boolean };
  let arranging: { told: ArrangeTold; base: StyledRoom; picked: number | null; hand: Hand | null; blank: readonly [number, number] | null } | null = null;

  /** The one clock of the room and of all that happens in it: whole milliseconds since 1970, never going back. */
  let clock: () => number = () => Math.floor(performance.timeOrigin + performance.now());
  /** What the four do and why, as it is at the moment it was last carried to; `due` is the next moment it changes by itself. */
  let day = placedAt(placed.room, beginDay(placed.room, LEAD, clock(), seedNow()), placedLive, clock());
  let due: number | null = null;
  /** The room whose places the four of the day sit at. */
  let seatedIn = placed.room;
  /** The moment the day was last carried to. A run may set the clock back to draw an earlier moment; the day is only ever carried forward. */
  let carriedTo = 0;
  const dayNow = (): number => Math.max(clock(), carriedTo);
  const sceneOf = ({ style, room }: StyledRoom): Scene => ({ style, room, cast: day.directed.cast, dressed: dressedAs });
  /** What the person has the subagents look like, those of them who are in the room, and what that was worked out from. */
  let chosenMinis = chosen.now();
  let minisAre: Minis | null = null;
  let minisAs = '';
  /** Something else than the day may have changed who of them is there. */
  let minisDue = true;
  chosen.watch(() => void ([chosenMinis, minisDue] = [chosen.now(), true]));
  /** Which looks come in first: others each time the app is opened. */
  const luck = isolated ? 0 : crypto.getRandomValues(new Uint32Array(1))[0]!;
  /** The subagents as the last frame had them. */
  let little: readonly { readonly mini: Mini; readonly is: MiniNow }[] = [];
  const arts = miniArts();
  /** The latest scene asked for: the next ask is worked out from it. */
  let wanted: Scene = sceneOf(placed);
  /** The name tags over the four, while the room is on the page. */
  let tags: ReturnType<typeof createRoomTags> | null = null;
  /** The scene on the stage: null until a whole one is. */
  let shown: Scene | null = null;
  /** The room whose things are on the stage. */
  let staged: StyledRoom | null = null;
  let layers: readonly Layer[] = [];
  /** What is on the stage for each thing to draw, by its name. */
  const nodes = new Map<string, Container>();
  /** What each of those that stay as they are was made from, written out. */
  const madeFrom = new Map<string, string>();
  const figures = new Map<string, FigureNode>();
  const hands = new Map<string, HandsNode>();
  const minis = new Map<string, MiniNode>();
  let lights: LightsNode | null = null;
  /** What moves on a piece's picture, by the piece's name: draws it as it is at a moment. */
  const lively = new Map<string, (now: number) => void>();
  /** What is on the screens of the pieces, by the names of their pictures, and which of them throw their light on the floor. */
  const screenViews = new Map<string, { readonly id: number; readonly alone: Showing; readonly view: ScreenView }>();
  let thrown: { readonly by: Thrown; readonly at: number } = { by: new Map(), at: 0 };
  /** The four as the last frame drew them: one away from its place where it was at that moment. Null until a frame is drawn. */
  let drawn: readonly Member[] | null = null;
  /** Whether the last frame drew anyone elsewhere than the scene has it. */
  let astir = false;
  let photos = 0;
  /** Where the pointer takes hold of each of the four, as the last frame drew it. */
  const holds = new Map<Vendor, { at: readonly [number, number]; view: FigureView }>();
  /** The one the pointer is pressed on, and once it has carried it off, the one in the person's hand: where the pointer is in points of the room, how it swings and how hard it is shaken. */
  let press: { vendor: Vendor; pointer: number; x: number; y: number } | null = null;
  let holding: { vendor: Vendor; x: number; y: number; swing: Swing; shake: Shake; at: number } | null = null;
  /**
   * The same of a helper: the one the pointer is pressed on, and the one in the person's hand. `off`: how far the top of its
   * head was from the pointer when it was taken. `lands`: where it would come down, for the point its feet were at.
   */
  let miniPress: { key: string; pointer: number; x: number; y: number } | null = null;
  let miniHeld: { key: string; x: number; y: number; off: readonly [number, number]; since: number; swing: Swing; at: number } | null = null;
  /** How often each was picked up before the last time: by that it finds other words each time. */
  const lifted = new Map<Vendor, number>();
  /** The bubble the pointer is pressed on, where the press began, in window points, and what a click there does. */
  let tap: { vendor: Vendor; pointer: number; x: number; y: number; does: readonly (() => void)[] } | null = null;
  /** How far the room is moved from the middle of the stage, in window points; and the press that is moving it, on the floor of a room looked at nearer: where it began and how far the room was moved then. */
  let pan: readonly [number, number] = [0, 0];
  /**
   * How many times as large as fitted the room is drawn just now, and its bubbles; and the glide that is taking them to
   * the look asked for: from what they were drawn as and moved by when the glide began, around which point, and when
   * (the machine's own time, not the room's clock: the room glides as the person turns the wheel, whatever the day does).
   * `to`: where the room is moved to by its end, for a glide that goes to a place of the room and not around a point.
   */
  let drawnAs = 1;
  let bubblesAs = 1;
  let glide: { drawnAs: number; bubblesAs: number; pan: readonly [number, number]; around: readonly [number, number]; to: readonly [number, number] | null; began: number } | null = null;
  /** The meeting the room is looked at from near by for, in which room, and how it was looked at before: null once the person looks at it their own way. */
  let closeTo: { talk: string; room: RoomTemplate; before: { look: Look; pan: readonly [number, number] } | null } | null = null;
  /** The meetings the room was brought near for: each of them once. */
  const nearedFor = new Set<string>();
  /** The size the room keeps while its place on the page changes, in window points to a point of the room, and until when. */
  let keeping: { scale: number; until: number } | null = null;
  /** Where the pointer was last seen over the stage, in window points. */
  let pointer: readonly [number, number] | null = null;
  /** Where the pointer is while it is over the stage, in points of the canvas; and the one of the four it was last seen on. */
  let hover: readonly [number, number] | null = null;
  let hovered: Vendor | null = null;
  /** The helper it was last seen on, by its name. */
  let hoveredMini: string | null = null;
  /** What is left over of the wheel's turns since the last step of the zoom. */
  let wheeled = 0;
  /** The four as the name tags last told of them, and what those tags said, to know when that changes. */
  let tagged: readonly Member[] | null = null;
  let taggedAs = '';
  let panning: { pointer: number; x: number; y: number; from: readonly [number, number] } | null = null;
  /** Nothing is pressed and nobody is in the hand, as far as the stage goes: the day is told by whoever calls this. */
  function forget(): void {
    press = null;
    holding = null;
    miniPress = null;
    // However it ends that a helper is in the hand, it comes down where it is.
    if (miniHeld !== null) {
      const [{ key, swing }, now] = [miniHeld, clock()];
      const feet = miniFeet(now);
      miniHeld = null;
      if (minisAre !== null) minisAre = letMiniDown(minisAre, key, feet, swing.angle, fourAt(), now, calm());
    }
    tap = null;
    panning = null;
    app.canvas.style.cursor = '';
  }
  /** Where the feet of the helper in the hand are, on the floor's own measure: it hangs from the pointer by the top of its head. */
  function miniFeet(now: number): readonly [number, number] {
    if (miniHeld === null) return [0, 0];
    const { x, y, off, since } = miniHeld;
    const left = calm() ? 0 : 1 - Math.min(1, Math.max(0, now - since) / MINI_TAKEN_MS);
    return [x + off[0] * left ** 2, y + off[1] * left ** 2 + MINI_HANGS - BELOW];
  }
  /** Where the four are on the floor just now. */
  const fourAt = (): readonly (readonly [number, number])[] => (drawn ?? shown?.cast ?? []).map(({ x, y }) => [x, y] as const);
  /** The press is over, however it ended. Set where the pointer is listened to. */
  let dropped: (click: boolean) => void = () => {};
  /** Under one in the hand: the tile it would come down on, and its shadow on the floor. */
  const marker = new Graphics();
  marker.label = 'marker';
  /** The small drawings over the four in their free time, and the fridge one of them has opened, in place of the closed one. */
  const signs = createLeisureSigns(world, SIGNS_IN_FRONT);
  const vendorColour = (vendor: Vendor): string => getComputedStyle(document.documentElement).getPropertyValue(`--vendor-${vendor}`).trim() || SLEEVE;
  const vendorColours = { claude: vendorColour('claude'), gpt: vendorColour('gpt'), gemini: vendorColour('gemini'), grok: vendorColour('grok') };
  const fridge = new Sprite();
  fridge.label = 'open fridge';
  /** While the room is arranged: the lines between the tiles, and what the picked piece takes up. */
  const [grid, markUnder, markOver] = [new Graphics(), new Graphics(), new Graphics()];
  markOver.alpha = MARK_THROUGH;
  let gridAs = '';
  [grid.label, markUnder.label, markOver.label] = ['grid', 'mark under', 'mark over'];
  /** The light behind the parcel that shines, and its sparks. */
  const [shine, sparks] = [new Graphics(), new Graphics()];
  [shine.label, sparks.label] = ['parcel light', 'parcel sparks'];
  const report: RoomReport = { kept: 1, phase: 'loading', style: placed.style, drawn: [], figures: {}, strides: {}, minis: {}, places: {}, frames: 0, faults: 0, draws: 0, pictures: store.counts(), fit: { scale: 1, x: 0, y: 0 }, zoom: 1, gliding: false };
  // Counted where the stage is really drawn, whoever asked for it; a test is told of every time.
  app.renderer.runners.postrender.add({
    postrender: () => {
      report.draws += 1;
      if (isolated) publish();
    },
  });
  const publish = (): RoomReport => {
    if (report.phase !== 'loading') sayThere();
    return (window.__chibiRoom = { ...report, drawn: [...report.drawn], figures: { ...report.figures }, minis: { ...report.minis }, places: { ...report.places }, pictures: store.counts(), fit: { ...report.fit } });
  };

  /** The room whose size the view goes by: the one on the stage, before that the one that is to come. */
  const stagedRoom = (): RoomTemplate => (staged ?? wanted).room;
  function layout(): void {
    const looked = viewRoom({ x: 0, y: 0, w: app.screen.width, h: app.screen.height }, drawnAs, pan, gridOf(stagedRoom()));
    pan = looked.pan;
    report.fit = { scale: looked.scale, x: looked.x, y: looked.y };
    report.zoom = look.zoom;
    report.kept = look.kept;
    report.gliding = glide !== null;
    world.scale.set(report.fit.scale);
    world.position.set(report.fit.x, report.fit.y);
    // The view changed under a press that is still on: one in the hand stays under the pointer, and a drag of the floor goes on from here.
    if (pointer !== null && holding !== null) {
      const edge = app.canvas.getBoundingClientRect();
      holding = { ...holding, x: (pointer[0] - edge.left - report.fit.x) / report.fit.scale, y: (pointer[1] - edge.top - report.fit.y) / report.fit.scale };
    }
    if (pointer !== null && miniHeld !== null) {
      const edge = app.canvas.getBoundingClientRect();
      miniHeld = { ...miniHeld, x: (pointer[0] - edge.left - report.fit.x) / report.fit.scale, y: (pointer[1] - edge.top - report.fit.y) / report.fit.scale };
    }
    if (pointer !== null && panning !== null) panning = { ...panning, x: pointer[0], y: pointer[1], from: pan };
    label();
    markPicked();
    // Told at once: the stage draws itself again when its size changes, with or without a frame of the room's own.
    publish();
  }

  /**
   * What each of the four on the stage says of itself, and over the heads of those who want the person, are at work
   * or nap, a bubble or the "Z" of a nap. A tag says what its figure is seen doing: the work it is drawn at, and at
   * rest what its desk shows waiting for the person, so that a tag never runs ahead of a figure whose pictures are
   * still being read.
   */
  function label(quietly = false): void {
    if (tags === null || seen === null || shown === null) return;
    const { scale, x, y } = report.fit;
    const over: TagOnScreen[] = [];
    const faces: Face[] = [];
    const members: Member[] = [];
    let said = '';
    // The one in the hand, or pressed, or under a pointer that is not moving the floor (on it or on its bubble): the room says who it is and what it does.
    const on = pointedAt();
    const small = miniPress !== null || miniHeld !== null;
    const pointed = arranging !== null || small ? null : (holding?.vendor ?? press?.vendor ?? tap?.vendor ?? (panning === null ? on.who : null));
    hovered = pointed;
    // One in the hand has nothing over its head.
    hoveredMini = arranging !== null || miniHeld !== null || press !== null || holding !== null || tap !== null || panning !== null ? null : (miniPress?.key ?? on.mini);
    labelMini();
    for (const layer of layers) {
      const member = layer.is === 'figure' ? (drawn ?? shown.cast).find((one) => one.vendor === layer.who) : undefined;
      if (layer.is !== 'figure' || member === undefined) continue;
      const { doing } = member;
      const sits = doing.is === 'seated' || (doing.is === 'dizzy' && doing.on !== null);
      const head = layer.at[1] - FIGURE_HEIGHT + (sits ? SEATED_LOWER : 0);
      const told = tagFor(member, seen.views[layer.who]);
      members.push(member);
      said += `${layer.who}:${doing.is}:${doing.is === 'seated' ? (doing.work?.mood ?? '') : ''}:${told.tag.doing}:${told.tag.tone}:${told.napping};`;
      const [tx, top, feet] = [x + layer.at[0] * scale, y + head * scale, y + layer.at[1] * scale];
      // A face that stays where it is keeps the bubbles of the others off it; one walking by or in the hand would only push them about.
      const moving = doing.is === 'walking' || doing.is === 'held' || doing.is === 'falling';
      if (!moving) faces.push({ id: layer.who, left: tx - FACE.half * scale, right: tx + FACE.half * scale, top, bottom: top + FACE.tall * scale });
      // One who works, rests, walks or is carried has nothing over its head, unless the pointer is on it or it is in the hand.
      if (arranging !== null || (!bubbled(told.tag) && !told.napping && layer.who !== pointed)) continue;
      // One that a room looked at nearer has moved out of sight (not even the top of its head is in it) has no bubble: it would be pushed in at the edge, over somebody else.
      // The one the pointer is on is in sight where the pointer is, whatever its middle: its label is kept inside the view.
      if (layer.who !== pointed && (tx < 0 || tx > app.screen.width || feet < 0 || top > app.screen.height)) continue;
      over.push({ vendor: layer.who, ...told, x: tx, y: top, pointed: layer.who === pointed ? seenOf(member, seen.views[layer.who], lifted.get(layer.who)) : null, inHand: layer.who === (holding?.vendor ?? press?.vendor ?? null), moving });
    }
    tags.show(over, bubblesAs, faces);
    // A bubble may have come or gone under a pointer that stays still: its hand comes and goes with it.
    const its = pointedAt();
    if (arranging === null && idle() && its.bubble !== (app.canvas.style.cursor === 'pointer')) app.canvas.style.cursor = cursorOn(its);
    // The page around the stage is told of the four as their tags tell of them, when that changes.
    if (said === taggedAs) return;
    [tagged, taggedAs] = [members, said];
    seen = { ...seen, cast: members };
    if (!quietly) for (const told of watchers) told();
  }
  /** Whose helper the pointer is on and what it is to do, over its head. */
  function labelMini(): void {
    const mini = hoveredMini === null ? undefined : little.find(({ mini: { key } }) => key === hoveredMini)?.mini;
    const node = mini === undefined ? undefined : minis.get(`mini:${mini.key}`);
    if (mini === undefined || node === undefined) {
      tags?.helper(null);
      return;
    }
    const { scale, x, y } = report.fit;
    tags?.helper({ vendor: mini.vendor, ...helperWords(mini.vendor, mini.does), x: x + node.root.x * scale, y: y + (node.root.y - node.over()) * scale });
  }
  const space = () => ({ x: 0, y: 0, w: app.screen.width, h: app.screen.height });
  // From where the look that was asked for has it, not from where a glide has got to: that is over with the first change of size.
  keepSize = () => void (keeping = { scale: fitRoom(space(), gridOf(stagedRoom())).scale * look.zoom * look.kept, until: performance.now() + KEEP_MS });
  app.renderer.on('resize', () => {
    // A stage that changes size while the room glides: the glide was worked out for the size it had, so it is over at once.
    arrived();
    const now = performance.now();
    // Near a meeting the room stays on it, as near as the new size lets all of it be seen.
    if (closeTo?.before != null) {
      nearIn();
      return;
    }
    if (keeping !== null && now < keeping.until) {
      // The chat glides open or shut over many frames, each with a size of its own.
      keeping = { ...keeping, until: Math.max(keeping.until, now + KEEP_ON_MS) };
      look = lookKept(look, keeping.scale, space(), gridOf(stagedRoom()));
      drawnAs = look.zoom * look.kept;
      const seenNow = viewOf(look);
      // Whoever watches is told when that shows in more than its size.
      if (seenNow.fitted !== view.fitted) {
        view = seenNow;
        for (const told of viewers) told();
      }
      layout();
      // Of a room that was wholly in sight the four stay in sight, as far as there is room for them: it makes way as the chat comes.
      const by = look.kept > 1 && look.zoom === ZOOMS[0] ? fourBrought() : 0;
      if (by === 0) return;
      pan = [pan[0] + by, pan[1]];
    } else keeping = null;
    layout();
  });
  /** How far to the side the room has to go for all of the four to be in sight. */
  function fourBrought(): number {
    const at = layers.flatMap((layer) => (layer.is === 'figure' ? [report.fit.x + layer.at[0] * report.fit.scale] : []));
    const beside = FACE.half * report.fit.scale + BESIDE_FOUR;
    return at.length === 0 ? 0 : bringIn(Math.min(...at) - beside, Math.max(...at) + beside, app.screen.width);
  }
  // The page begins as it was left, and any room after that fitted, whatever the one before it was looked at as.
  look = { zoom: nearAtFirst, kept: 1 };
  view = viewOf(look);
  [drawnAs, bubblesAs, nearAtFirst] = [look.zoom, look.zoom, 1];
  /**
   * The room as the glide has it at `now` (the machine's time): drawn as large as the glide says, with what was at
   * the glide's point still there, as far as the room can be moved. Worked out from where the glide began every
   * time, so that it ends exactly where one step with no glide would. True while the glide goes on.
   */
  function glided(now: number): boolean {
    if (glide === null) return false;
    const part = (now - glide.began) / GLIDE_MS;
    drawnAs = glideAt(glide.drawnAs, look.zoom * look.kept, part);
    bubblesAs = glideAt(glide.bubblesAs, bubbleSize(), part);
    if (glide.to === null) pan = panAround(glide.pan, glide.around, glide.drawnAs, drawnAs);
    else {
      // It sets off and comes to rest as the size does (`glideAt`).
      const by = 1 - (1 - Math.min(1, part)) ** 3;
      pan = [glide.pan[0] + (glide.to[0] - glide.pan[0]) * by, glide.pan[1] + (glide.to[1] - glide.pan[1]) * by];
    }
    if (part >= 1) glide = null;
    // The bubbles too: as much larger as the room, where the heads now are (`layout` labels).
    layout();
    return glide !== null;
  }
  /** A glide that is under way is over at once: the room is as the look asked for has it. */
  function arrived(): void {
    if (glide !== null) glided(glide.began + GLIDE_MS);
  }
  lookAs = (to, around = [0, 0]) => {
    const next = to === 'fitted' ? FITTED : lookStep(look, to);
    if (next.zoom === look.zoom && next.kept === look.kept) return;
    // The person has a wish of their own now.
    ownLook();
    glideTo(next, around, null);
  };
  /** The person looks at the room their own way: near a meeting too, and after it. */
  function ownLook(): void {
    if (closeTo?.before == null) return;
    closeTo = { ...closeTo, before: null };
    // As near as it is now is how the person has it from here on.
    view = viewOf(look);
    for (const told of viewers) told();
  }
  /** How large the bubbles are: as the room is looked at, but no larger than they were when it only came near for a meeting, so that what the four say there leaves the four in sight. */
  function bubbleSize(): number {
    return closeTo?.before?.look.zoom ?? look.zoom;
  }
  /** The room glides to be looked at as `next`: around the point `around`, or to where `to` moves it. */
  function glideTo(next: Look, around: readonly [number, number], to: readonly [number, number] | null): void {
    keeping = null;
    // What was at `around` stays there (the middle, unless the wheel says where the pointer is), from how the room is
    // drawn this moment: a turn of the wheel while it still glides goes on from where it has got to.
    const began = performance.now();
    glide = { drawnAs, bubblesAs, pan, around, to, began };
    [look, view] = [next, viewOf(next, closeTo?.before?.look.zoom)];
    // With no loop to glide in (the page is out of sight, or a test holds the clock), or for a person who asked for
    // less movement, the room is there at once; seen at once, too. So it is while the floor is dragged: the hand has
    // the room, and a glide would take it back from the hand at every frame.
    if (!app.ticker.started || calm() || panning !== null) {
      arrived();
      if (!app.ticker.started) app.render();
    } else glided(began);
    for (const told of viewers) told();
  }
  /** The room is near the meeting at once, for the size the stage has now. */
  function nearIn(): void {
    const { zoom, pan: to } = closeOn(seatedIn, space(), bubbleSize());
    [look, keeping] = [{ zoom, kept: 1 }, null];
    [drawnAs, bubblesAs, pan] = [zoom, bubbleSize(), to];
    const seenNow = viewOf(look, closeTo?.before?.look.zoom);
    const changed = seenNow.zoom !== view.zoom;
    if (changed) view = seenNow;
    layout();
    if (changed) for (const told of viewers) told();
  }
  /**
   * Looks at a meeting that has begun in the room on show from near by, and goes back to how the room was looked at
   * when there is none any more. Once for each meeting, and never against the person's own way of looking.
   */
  function lookToMeeting(): void {
    // Off the page the stage has no size to be near in: it is looked at when it is put there.
    if (tags === null) return;
    const meeting = day.live?.talk?.meeting === true && day.gathering !== null ? day.gathering.talk : null;
    const same = closeTo !== null && closeTo.talk === meeting;
    // The same meeting, in a room of another style: its places are elsewhere.
    if (same && (closeTo!.room === seatedIn || closeTo!.before === null)) return;
    if (meeting !== null && (same || !nearedFor.has(meeting))) {
      nearedFor.add(meeting);
      closeTo = { talk: meeting, room: seatedIn, before: closeTo?.before ?? { look, pan } };
      const { zoom, pan: to } = closeOn(seatedIn, space(), bubbleSize());
      glideTo({ zoom, kept: 1 }, [0, 0], to);
      return;
    }
    const before = closeTo?.before ?? null;
    closeTo = null;
    if (before !== null) glideTo(before.look, [0, 0], before.pan);
  }

  function clear(): void {
    signs.clear();
    shutFridge();
    for (const node of nodes.values()) node.destroy({ children: true });
    nodes.clear();
    madeFrom.clear();
    figures.clear();
    hands.clear();
    minis.clear();
    lights = null;
    lively.clear();
    screenViews.clear();
    thrown = { by: new Map(), at: 0 };
    holds.clear();
    drawn = null;
  }

  type OnPicture = Extract<Layer, { is: 'picture' }>;
  /** The hands of the clock on this picture, which go by the person's own time. */
  function dialOf(layer: OnPicture): Container {
    const { dial } = (shown ?? wanted).room;
    const root = new Container();
    root.setFromMatrix(new Matrix(...dialAt(layer.box, layer.flipped)));
    // What is drawn on the dial is drawn in its own units: a width in points is this much of one.
    const point = (2 * 0.894) / layer.box.w;
    const made: Graphics[] = [];
    const hub = new Graphics().circle(0, 0, 1.8 * point).fill(dial!.hub ?? dial!.color);
    const tip = dial!.tip === undefined ? null : new Graphics().circle(0, 0, 1.4 * point).fill(dial!.tip);
    const hands = new Container();
    root.addChild(hands, ...(tip === null ? [] : [tip]), hub);
    lively.set(layer.key, (now) => {
      const at = handsAt(dial!, now, calm());
      at.forEach(({ turn, length, width, colour }, i) => {
        made[i] ??= hands.addChild(new Graphics().moveTo(0, 0).lineTo(0, -length).stroke({ width: width * point, color: colour, cap: 'round' }));
        made[i].rotation = turn * 2 * Math.PI;
      });
      // The hand of the seconds is the last: it is not there while nothing is to move.
      made.forEach((hand, i) => (hand.visible = i < at.length));
      const minute = at[1]!;
      tip?.position.set(Math.sin(minute.turn * 2 * Math.PI) * minute.length, -Math.cos(minute.turn * 2 * Math.PI) * minute.length);
    });
    return root;
  }
  /** The fire in the fireplace on this picture: a glow, and before it four tongues that shoot up by turns. */
  function fireOf(layer: OnPicture): Container {
    const { x, y, w, h } = hearthOf((shown ?? wanted).room.fire!, layer.box, layer.flipped);
    const root = new Container();
    const heat = root.addChild(new Sprite(glow));
    heat.anchor.set(0.5);
    heat.position.set(x, y - h * 0.3);
    heat.setSize(1.6 * w);
    heat.tint = '#FFC85A';
    heat.alpha = 0.55;
    const tongues = TONGUES.map(({ beside, size, foot, tip }) => {
      const [wide, high] = [w * 0.36 * size, h * size];
      const colours = new FillGradient({ type: 'linear', start: { x: 0, y: 1 }, end: { x: 0, y: 0 }, colorStops: [{ offset: 0, color: foot }, { offset: 1, color: tip }], textureSpace: 'local' });
      const node = root.addChild(new Graphics().moveTo(-wide / 2, 0).quadraticCurveTo(-wide * 0.6, -high * 0.55, 0, -high).quadraticCurveTo(wide * 0.6, -high * 0.55, wide / 2, 0).closePath().fill(colours));
      return { node, beside, wide, high };
    });
    lively.set(layer.key, (now) => {
      for (const { node, beside, wide, high } of tongues) {
        const at = tongueAt(beside, calm() ? 0 : now / 1000);
        node.setFromMatrix(new Matrix(1, 0, (-wide * at.lean) / high, at.high, x + beside * w, y));
      }
    });
    return root;
  }

  /** The kind of screen the piece of this picture has, and the number it goes by in its room. */
  const screenedBy = (room: RoomTemplate, { key }: OnPicture): { id: number; alone: Showing } | null => {
    const piece = room.pieces.find(({ id }) => key === `piece:${id}`);
    const screen = piece === undefined ? undefined : kindsIn(room)[piece.kind]!.screen;
    return screen === undefined ? null : { id: piece!.id, alone: { show: ALONE[screen], ended: null } };
  };
  /** What is on the screen of this picture; null for a picture on which none was found: its glass stays dark. */
  function screenOf(layer: OnPicture): Sprite | null {
    const glass = glasses.get(layer.picture);
    const its = screenedBy(stagedRoom(), layer);
    if (glass === undefined || its === null) return null;
    const view = screenView(glass, layer, its.alone.show);
    screenViews.set(layer.key, { ...its, view });
    return view.node;
  }
  /** Every screen of the room as it is at this moment, for those who are drawn in this frame. */
  function screensOn(cast: readonly Member[], now: number): void {
    if (screenViews.size === 0 || shown === null) return;
    const showing = screensAt(shown.room, cast);
    for (const { id, alone, view } of screenViews.values()) view.draw(showing.get(id) ?? alone, now, calm());
    thrown = { by: thrownAfter(thrown.by, showing, calm() ? Infinity : Math.max(0, now - thrown.at)), at: now };
  }

  /** Makes the stage's thing for one thing to draw. What is drawn from colours or a piece's picture is made once and stays as it is while the room does. */
  function make(layer: Layer): Container {
    if (layer.is === 'shapes') {
      const graphics = new Graphics();
      drawShapes(graphics, layer.shapes);
      return graphics;
    }
    if (layer.is === 'oval') {
      const { color, alpha } = paintOf(layer.paint);
      return new Graphics().ellipse(0, 0, layer.rx, layer.ry).fill({ color, alpha });
    }
    if (layer.is === 'picture') {
      const texture = store.get(layer.picture)!;
      const { x, y, w, h } = layer.box;
      const sprite = new Sprite(texture);
      // Flipped, it is drawn from its right edge leftwards.
      sprite.setFromMatrix(new Matrix((layer.flipped ? -w : w) / texture.width, 0, 0, h / texture.height, layer.flipped ? x + w : x, y));
      const on = layer.live === undefined ? null : layer.live === 'screen' ? screenOf(layer) : layer.live === 'dial' ? dialOf(layer) : fireOf(layer);
      if (on === null) return sprite;
      const root = new Container();
      root.addChild(sprite, on);
      return root;
    }
    if (layer.is === 'mini') {
      const figure = miniFigure();
      minis.set(layer.key, { ...figure, act: null, view: null, parts: [], from: null, since: 0 });
      return figure.root;
    }
    const root = new Container();
    if (layer.is === 'lights') {
      const [onFloor, onWalls] = [new Container(), new Container()];
      const edge = new Graphics().poly(floorOf(gridOf(stagedRoom()))).fill(0xffffff);
      onFloor.mask = edge;
      root.addChild(onFloor, edge, onWalls);
      lights = { onFloor, onWalls, made: new Map() };
      return root;
    }
    if (layer.is === 'hands') {
      hands.set(layer.key, { root, sprites: [] });
      return root;
    }
    const body = new Container();
    const mask = new Graphics();
    root.addChild(body, mask);
    figures.set(layer.key, { root, body, sprites: [], mask, clip: '' });
    return root;
  }

  /**
   * Puts on the stage what the scene's list names, in its order, and takes off what it no longer names. Until a whole
   * scene is shown that is the room asked for as it is drawn from colours alone: nobody sits on a chair that is not
   * there, and the shadows wait with the pieces that throw them.
   */
  function arrange(cast?: readonly Member[]): void {
    const scene = shown ?? wanted;
    const others = staged !== null && staged.room !== scene.room;
    if (staged?.style !== scene.style) {
      clear();
      report.figures = {};
      report.minis = {};
    }
    app.renderer.background.color = skyOf(scene.room);
    if (staged?.style !== scene.style || staged.room.dark !== scene.room.dark) tags?.room(scene.style, scene.room.dark);
    const sizeAnew = staged !== null && staged.room.size !== scene.room.size;
    staged = scene;
    layers = shown === null ? roomPicture(scene.room, [], images).filter((layer) => layer.is === 'shapes' && layer.key !== 'shadows') : roomPicture(scene.room, cast ?? scene.cast, images, little.map(({ mini, is }) => ({ key: mini.key, at: is.at, ...overAll(is) })));
    // The scene's own places are the last word until a frame draws someone elsewhere.
    if (cast === undefined) drawn = null;
    const named = new Set(layers.map((layer) => layer.key));
    // Other pieces in the same room, or the same ones elsewhere: what was drawn from what is no longer so is made anew.
    if (others) for (const layer of layers) if (madeFrom.has(layer.key) && madeFrom.get(layer.key) !== written(layer)) named.delete(layer.key);
    for (const [key, node] of nodes) {
      if (named.has(key)) continue;
      node.destroy({ children: true });
      nodes.delete(key);
      madeFrom.delete(key);
      lively.delete(key);
      screenViews.delete(key);
      figures.delete(key);
      hands.delete(key);
      minis.delete(key);
      if (key === 'lights') lights = null;
    }
    const overEverything = new Set(little.flatMap(({ mini, is }) => (overAll(is).drawn === undefined ? [] : [mini.key])));
    layers.forEach((layer, at) => {
      let node = nodes.get(layer.key);
      if (node === undefined) {
        node = make(layer);
        node.label = layer.key;
        nodes.set(layer.key, node);
        if (layer.is === 'shapes' || layer.is === 'picture' || layer.is === 'lights') madeFrom.set(layer.key, written(layer));
        world.addChild(node);
      }
      node.zIndex = (layer.is === 'figure' && holding?.vendor === layer.who && at === layers.length - 1) || (layer.is === 'mini' && overEverything.has(layer.who)) ? IN_HAND : at;
      if (layer.is === 'oval') node.position.set(layer.x, layer.y);
      else if (layer.is === 'figure' || layer.is === 'hands' || layer.is === 'mini') node.position.set(layer.at[0], layer.at[1]);
    });
    report.drawn = layers.map((layer) => layer.key);
    report.style = scene.style;
    // Larger or smaller, the room is fitted into its place anew.
    if (sizeAnew) return layout();
    label();
    markPicked();
  }
  /** What a thing on the stage is made from, written out to be told apart from another. The lights follow the pieces, all of them, and the size of the room. */
  const written = (layer: Layer): string => (layer.is === 'lights' ? JSON.stringify([stagedRoom().size, stagedRoom().pieces]) : JSON.stringify(layer));

  /** The room as it is being arranged: the tiles' lines, the mark round the piece that is picked, and one that cannot be where it is held seen through. */
  function markPicked(): void {
    const room = shown?.room;
    if (arranging === null || room === undefined) {
      for (const one of [grid, markUnder, markOver]) if (one.parent !== null) world.removeChild(one);
      return;
    }
    const point = 1 / report.fit.scale;
    if (grid.parent === null) world.addChild(grid, markUnder, markOver);
    const lines = `${room.size} ${room.dark} ${point}`;
    if (lines !== gridAs) drawGrid(grid, gridOf(room), room.dark, point);
    gridAs = lines;
    const over = layers.findIndex((layer) => layer.key !== 'shell' && layer.key !== 'lights' && !layer.key.startsWith('rug:'));
    grid.zIndex = (over === -1 ? layers.length : over) - 0.5;
    markOver.zIndex = SIGNS_IN_FRONT;
    const { hand } = arranging;
    const held = hand?.moved === true;
    const picked = held ? hand.now.id : arranging.picked;
    for (const piece of room.pieces) {
      const node = nodes.get(`piece:${piece.id}`) ?? nodes.get(`rug:${piece.id}`);
      if (node !== undefined) node.alpha = held && !hand.can && (piece.id === picked || ('on' in piece && piece.on === picked)) ? 0.6 : 1;
    }
    const piece = room.pieces.find((one) => one.id === picked);
    if (piece === undefined) {
      markUnder.clear();
      markOver.clear();
      arrangeStage.saw({ at: null, held });
      return;
    }
    const { corners, left, right, top, bottom } = reachOf(room, piece);
    const mark: Mark = !held ? 'picked' : hand.can ? 'fits' : 'not';
    for (const one of [markUnder, markOver]) drawMark(one, corners, mark, point);
    // It stands in its mark, which is seen through whatever is in front of it. A rug covers all of its own: there it lies on it.
    const node = nodes.get(`piece:${piece.id}`);
    markUnder.zIndex = node !== undefined ? node.zIndex - 0.25 : (nodes.get(`rug:${piece.id}`)?.zIndex ?? 0) + 0.25;
    const { x, y, scale } = report.fit;
    arrangeStage.saw({ at: { x: x + ((left + right) / 2) * scale, top: y + top * scale, bottom: y + bottom * scale }, held });
  }

  /** The parcel that shines, if one is to: the first there is in the room. */
  function parcelNow(): Extract<Layer, { is: 'picture' }> | null {
    if (!parcel.isShining() || arranging !== null || shown === null) return null;
    const piece = shown.room.pieces.find(({ kind }) => kind === 'parcel');
    const layer = piece === undefined ? undefined : layers.find(({ key }) => key === `piece:${piece.id}`);
    return layer?.is === 'picture' ? layer : null;
  }
  function shineOn(now: number): void {
    const layer = parcelNow();
    const node = layer === null ? undefined : nodes.get(layer.key);
    if (layer === null || node === undefined) {
      delete report.parcel;
      for (const one of [shine, sparks]) if (one.parent !== null) world.removeChild(one);
      return;
    }
    if (shine.parent === null) world.addChild(shine, sparks);
    [shine.zIndex, sparks.zIndex] = [node.zIndex - 0.25, node.zIndex + 0.25];
    drawShine(shine, sparks, layer.box, now, calm());
    report.parcel = [layer.box.x + layer.box.w / 2, layer.box.y + layer.box.h / 2];
  }
  /** Whether a point of the room is on the parcel that shines, and nothing stands before it there. */
  function onParcel(x: number, y: number): boolean {
    const layer = parcelNow();
    return layer !== null && `piece:${pieceUnder(x, y)}` === layer.key;
  }
  parcel.watch(() => {
    shineOn(clock());
    if (!app.ticker.started) app.render();
  });
  /** What a piece takes up, going round it once, and how far that and its picture reach, in points of the room. */
  function reachOf(room: RoomTemplate, piece: Piece): { corners: readonly number[]; left: number; right: number; top: number; bottom: number } {
    const layer = layers.find(({ key }) => key === `piece:${piece.id}`);
    const box = layer?.is === 'picture' ? layer.box : null;
    const corners = outlineOf(room, piece, box);
    const [xs, ys] = [corners.filter((_, i) => i % 2 === 0), corners.filter((_, i) => i % 2 === 1)];
    const [left, right] = [Math.min(...xs, box?.x ?? Infinity), Math.max(...xs, box === null ? -Infinity : box.x + box.w)];
    const [top, bottom] = [Math.min(...ys, box?.y ?? Infinity), Math.max(...ys, box === null ? -Infinity : box.y + box.h)];
    return { corners, left, right, top, bottom };
  }
  /** Picked by the keyboard, a piece may be out of sight of a room that is looked at nearer: the room is moved for it to be seen. One a pointer picked never is. */
  function pickedInSight(): void {
    if (arranging === null || arranging.hand !== null || shown === null) return;
    arrived();
    const piece = shown.room.pieces.find(({ id }) => id === arranging!.picked);
    if (piece === undefined) return;
    const reach = reachOf(shown.room, piece);
    const { x, y, scale } = report.fit;
    const [left, right, top, bottom] = [x + reach.left * scale, x + reach.right * scale, y + reach.top * scale, y + reach.bottom * scale];
    const { width, height } = app.screen;
    if (right > 0 && left < width && bottom > 0 && top < height) return;
    pan = [pan[0] + bringIn(left - BESIDE_FOUR, right + BESIDE_FOUR, width), pan[1] + bringIn(top - BESIDE_FOUR, bottom + BESIDE_FOUR, height)];
    layout();
  }

  /** The pictures in memory for what is placed, or null when one of them is not the owner's to draw. */
  function texturesOf(placed: readonly Placed[], allowed: ReadonlySet<string>): Texture[] | null {
    const textures: Texture[] = [];
    for (const { picture } of placed) {
      const texture = allowed.has(picture) ? store.get(picture) : undefined;
      if (texture === undefined) return null;
      textures.push(texture);
    }
    return textures;
  }

  /** As many sprites in `holder` as there are pictures, each on its picture and in its place. */
  function pose(holder: Container, sprites: Sprite[], placed: readonly Placed[], textures: readonly Texture[]): void {
    while (sprites.length < placed.length) sprites.push(holder.addChild(new Sprite()));
    sprites.forEach((sprite, i) => {
      if (i < placed.length) place(sprite, textures[i]!, placed[i]!);
      else sprite.visible = false;
    });
  }

  /**
   * Who of the subagents comes, stays and goes from `now` on: worked out anew when the four have another number of
   * them, when one of the four works at another place, and when the person has them look otherwise or not come at all.
   * While the room is arranged there are none, and after that they are at their places at once.
   */
  function crowd(now: number): void {
    const { shown: comes } = chosenMinis;
    const counts = helpersOf(day);
    const looks = dealt(minisIn(chosenMinis), luck).map(({ id }) => id);
    // Where each works: the seat it is on, or the one that is its own.
    const own = atTheirPlaces(seatedIn, day.lead, now);
    const placeOf = (vendor: Vendor): readonly [number, number] => {
      const its = day.directed.cast.find((one) => one.vendor === vendor && one.seat !== null) ?? own.find((one) => one.vendor === vendor);
      return its === undefined ? [0, 0] : [its.x, its.y];
    };
    const at = Object.fromEntries(VENDORS.map((vendor) => [vendor, placeOf(vendor)])) as Record<Vendor, readonly [number, number]>;
    const crew = crewOf(day);
    const as = JSON.stringify([comes && arranging === null, counts, crew, looks, at]);
    minisDue = false;
    if (as === minisAs && (minisAre === null || minisAre.room === seatedIn)) return;
    minisAs = as;
    if (comes && arranging === null && VENDORS.every((vendor) => counts[vendor] === 0)) {
      const room = seatedIn;
      requestIdleCallback(() => room === seatedIn && readySpots(room, at));
    }
    minisAre = comes && arranging === null ? minisFrom(minisAre, { room: seatedIn, at, counts, crew, looks, calm: calm() }, now) : null;
  }
  /** Where the subagents are at this moment, those of `cast` being where it says. Says whether the room is to be put in order anew for it. */
  function crowdMoved(cast: readonly Member[], now: number): boolean {
    const before = little;
    little = (minisAre?.room === shown?.room ? (minisAre?.all ?? []) : []).flatMap((mini) => {
      const lead = cast.find((one) => one.vendor === mini.vendor);
      const is = miniNow(mini, lead === undefined ? mini.at : [lead.x, lead.y], now, miniHeld?.key === mini.key ? underMini(miniFeet(now)) : undefined);
      return is === null ? [] : [{ mini, is }];
    });
    // One in the hand is over everything wherever it is: that alone puts nothing in another order.
    const asBefore = ({ mini, is }: (typeof little)[number], i: number): boolean => {
      const was = before[i]!;
      return mini.key === was.mini.key && overAll(is).drawn === overAll(was.is).drawn && (is.act === 'held' && is.falls === undefined ? true : is.at[0] === was.is.at[0] && is.at[1] === was.is.at[1]);
    };
    return little.length !== before.length || !little.every(asBefore);
  }
  /** Whether a helper is drawn over everything: in the hand, and as long as it still goes up after it was let go. */
  const overAll = ({ act, falls }: MiniNow): { readonly drawn?: 'last' | 'held' } => (act !== 'held' ? {} : falls === undefined ? { drawn: 'held' } : falls.over ? { drawn: 'last' } : {});
  /** Every subagent as it is at this moment: until its parts are drawn as they are to be seen now, as it was seen last. */
  function drawMinis(now: number): void {
    const looks = allMinis(chosenMinis);
    report.minis = {};
    for (const { mini, is } of little) {
      const node = minis.get(`mini:${mini.key}`);
      if (node === undefined) continue;
      const view = VIEW_FACING[is.facing];
      const { art, isSeen } = node.wears(arts, (looks.find(({ id }) => id === mini.look) ?? looks[0]!).wear, view, performance.now());
      node.root.visible = isSeen;
      node.root.alpha = is.there;
      const [fx, fy] = is.falls?.feet ?? (is.act === 'held' ? miniFeet(now) : iso(...is.at));
      const stand = (): void => node.stand([fx, fy + BELOW], is.falls?.turn ?? (is.act === 'held' ? (miniHeld?.swing.angle ?? 0) : 0), is.flat ?? 0);
      stand();
      report.minis[mini.vendor] = [...(report.minis[mini.vendor] ?? []), { key: mini.key, look: mini.look, act: is.act, at: is.at, facing: is.facing, head: [node.root.x, node.root.y] }];
      const ground = nodes.get(`ground:mini:${mini.key}`);
      if (ground !== undefined) ground.alpha = isSeen ? is.there : 0;
      if (art === null) continue;
      if (node.act !== is.act || node.view !== view) Object.assign(node, { act: is.act, view, from: node.view === view && !calm() ? node.parts : null, since: now });
      const pose = poseAt({ act: is.act, view, t: calm() ? 0 : is.t, stride: is.steps });
      const turned = (now - node.since) / MINI_TURNS_MS;
      if (node.from === null || turned < 0 || turned >= 1) [node.parts, node.from] = [pose, null];
      else node.parts = between(node.from, pose, turned);
      node.put(art, node.parts, MINI_SIZE);
      stand();
    }
  }

  /** Every light as it is at this moment: where it is, how large, its colour and how strong. One that is not there now is hidden. */
  function light(now: number): void {
    for (const draw of lively.values()) draw(now);
    if (lights === null || shown === null) return;
    const there = new Set<string>();
    for (const one of [...roomLights(shown.room, images, calm() ? null : now / 1000), ...screenLights(shown.room, thrown.by, calm() ? 0 : now / 1000)]) {
      there.add(one.key);
      let node = lights.made.get(one.key);
      if (node === undefined) {
        node = one.is === 'line' ? new Graphics().poly(one.points, false).stroke({ width: one.width, color: 0xffffff, join: 'round', cap: 'butt' }) : one.is === 'glow' ? new Sprite(glow) : shapeOf(one.shape, beam);
        if (node instanceof Sprite) node.anchor.set(0.5);
        (one.is !== 'line' && one.floor ? lights.onFloor : lights.onWalls).addChild(node);
        // Added to what is under it, or drawn over it.
        if (one.is === 'line' ? one.added : one.is === 'glow' && one.over !== true) node.blendMode = 'add';
        lights.made.set(one.key, node);
      }
      if (one.is === 'glow') {
        node.position.set(one.x, one.y);
        node.setSize(2 * one.rx, 2 * one.ry);
      } else if (one.is === 'shape') node.setFromMatrix(new Matrix(...one.at));
      node.tint = one.colour;
      node.alpha = one.alpha;
      node.visible = true;
    }
    for (const [key, node] of lights.made) if (!there.has(key)) node.visible = false;
  }

  /** The fridge is off the stage: it holds no picture that may be let go. */
  function shutFridge(): void {
    if (fridge.parent === null) return;
    world.removeChild(fridge);
    fridge.texture = Texture.EMPTY;
  }
  /** While one of the four gets itself a drink out of a fridge there is a picture of open, that is what is seen of it. */
  function openFridge(now: number): void {
    for (const layer of layers) if (layer.is === 'picture') nodes.get(layer.key)!.visible = true;
    if (shown === null || shown.room !== seatedIn) return shutFridge();
    const picture = openFridgeIn(shown.room.art);
    for (const vendor of SEATING) {
      const course = day.bodies[vendor]?.course;
      const texture = course !== undefined && store.shown(ownerOf(vendor)).has(picture) ? store.get(picture) : undefined;
      const piece = texture === undefined ? null : openedBy(shown.room, course!, now);
      const layer = piece === null ? undefined : layers.find(({ key }) => key === `piece:${piece}`);
      if (texture === undefined || layer?.is !== 'picture') continue;
      const { x, y, w, h } = openBox(layer.box, layer.flipped);
      const closed = nodes.get(layer.key)!;
      fridge.texture = texture;
      fridge.setFromMatrix(new Matrix((layer.flipped ? -w : w) / texture.width, 0, 0, h / texture.height, layer.flipped ? x + w : x, y));
      fridge.zIndex = closed.zIndex;
      closed.visible = false;
      if (fridge.parent === null) world.addChild(fridge);
      return;
    }
    shutFridge();
  }

  /** One of the scene as it is at this moment: in the hand where the pointer has it, on a course where the course has it by now. */
  function liveOf(member: Member, now: number): Member {
    if (shown === null || shown.room !== seatedIn) return member;
    if (holding !== null && holding.vendor === member.vendor && member.doing.is === 'held') {
      const { over } = heldAt(holding.x, holding.y);
      return { ...member, x: over[0], y: over[1], z: DROP_BELOW, swing: holding.swing.angle };
    }
    return memberIn(day, member, now);
  }

  /**
   * The point of the floor one in the hand is over, for a pointer at (x, y) in points of the room. Over the top of a
   * seat it is that seat's tile: a seat's top is drawn higher than the floor it stands on (the sample's `cellAt`).
   */
  function aboveOf(x: number, y: number): readonly [number, number] {
    const { spot, over } = heldAt(x, y);
    const { room } = shown ?? wanted;
    const kinds = kindsIn(room);
    const seatUnder = (at: readonly [number, number]): number | undefined => seatAt(kinds, room.pieces, Math.floor(at[0]), Math.floor(at[1]))?.id;
    if (seatUnder(over) !== undefined) return over;
    for (const piece of room.pieces) {
      const height = onFloor(piece) ? kinds[piece.kind]?.seat : undefined;
      if (height === undefined) continue;
      const lifted = floorAt(spot[0], spot[1] + DROP_BELOW + height);
      if (seatUnder(lifted) === piece.id) return lifted;
    }
    return over;
  }

  /** Under one in the hand: the tile it would come down on, blue where it can and red where something stands, and its shadow. */
  function mark(): void {
    marker.clear();
    // Nobody is in the hand any more when the day says so (it began again, or the room changed), whatever the pointer does.
    if (holding !== null && day.directed.cast.find((one) => one.vendor === holding!.vendor)?.doing.is !== 'held') forget();
    if (miniHeld !== null && minisAre?.all.some(({ key, hand }) => key === miniHeld!.key && hand !== null) !== true) forget();
    if (miniHeld !== null && minisAre !== null && shown !== null) {
      markMini(minisAre);
      return;
    }
    // On the stage only while someone is in the hand.
    if (holding === null || shown === null) {
      if (marker.parent !== null) world.removeChild(marker);
      return;
    }
    if (marker.parent === null) world.addChild(marker);
    const kinds = kindsIn(shown.room);
    const above = aboveOf(holding.x, holding.y);
    const [tx, ty] = [Math.floor(above[0]), Math.floor(above[1])];
    const { columns, rows } = gridOf(shown.room);
    if (tx >= 0 && ty >= 0 && tx < columns && ty < rows) {
      const seat = seatAt(kinds, shown.room.pieces, tx, ty);
      // Blue where it would come down right there; red where it cannot, or where another is, and it would come down beside.
      const landing = wouldLand(shown.room, day, holding.vendor, above);
      const free = landing.tile[0] === tx && landing.tile[1] === ty && landing.seat?.id === seat?.id;
      const z = seat === null ? 0 : kinds[seat.kind]!.seat!;
      const corners = [iso(tx, ty, z), iso(tx + 1, ty, z), iso(tx + 1, ty + 1, z), iso(tx, ty + 1, z)].flat();
      marker.poly(corners).fill({ color: free ? 0x3c82d2 : 0xc83c32, alpha: free ? 0.28 : 0.3 }).stroke({ width: 2.5, color: free ? 0x2a68a8 : 0xb93a32 });
    }
    const { spot, over } = heldAt(holding.x, holding.y);
    if (overFloor(over)) marker.ellipse(spot[0], spot[1] + DROP_BELOW, 26, 12).fill({ color: 0x2d415f, alpha: 0.22 });
    // Just under the one in the hand, which is drawn over everything else of the room.
    marker.zIndex = IN_HAND - 0.75;
  }

  /** Whether there is floor under it for a shadow to fall on: there is none beside the room. */
  const overFloor = ([x, y]: readonly [number, number]): boolean => {
    const { columns, rows } = gridOf((shown ?? wanted).room);
    return x >= 0 && y >= 0 && x < columns && y < rows;
  };
  /** The same under a helper: its shadow, and a ring where it would come down, which changes as the others walk about. */
  function markMini(all: Minis): void {
    if (miniHeld === null) return;
    const feet = miniFeet(clock());
    if (marker.parent === null) world.addChild(marker);
    const [x, y] = iso(...miniLands(all, miniHeld.key, feet, fourAt(), clock()));
    marker.ellipse(x, y, 20, 10).fill({ color: 0x3c82d2, alpha: 0.28 }).stroke({ width: 2, color: 0x2a68a8 });
    if (overFloor(underMini(feet))) marker.ellipse(feet[0], feet[1] + MINI_DROP, 15, 7).fill({ color: 0x2d415f, alpha: 0.22 });
    marker.zIndex = IN_HAND - 0.75;
  }

  /**
   * Moves every figure to where it is at this moment. A figure is drawn whole or left as it was: its body and its
   * hands change together, and only when every picture of both is its own to draw.
   */
  function update(now: number): void {
    if (shown === null) return;
    light(now);
    if (holding !== null) holding = { ...holding, swing: swung(holding.swing, Math.max(0, now - holding.at) / 1000), at: now };
    if (miniHeld !== null) miniHeld = { ...miniHeld, swing: swung(miniHeld.swing, Math.max(0, now - miniHeld.at) / 1000), at: now };
    const scene = shown;
    // Each as it is at this moment, when all its pictures are its own to draw; else as the last frame had it; else as the scene has it.
    // One the day has moved on (it sat down, or was picked up as it walked) while its new pictures are still read is no
    // longer on the course the scene knows it by: it stays as the last frame had it, not where that leg began.
    const looks = scene.cast.map((member) => {
      const allowed = store.shown(ownerOf(member.vendor));
      const live = liveOf(member, now);
      const before = drawn?.find((one) => one.vendor === member.vendor);
      const stale = live === member && before !== undefined && day.directed.cast.find((one) => one.vendor === member.vendor) !== member;
      for (const one of stale ? [before, member] : live === member ? [member] : [live, before, member]) {
        if (one === undefined) continue;
        const view = figureIn(one, scene.dressed, now);
        const body = view === null ? null : texturesOf(view.sprites, allowed);
        const inHand = view === null ? null : texturesOf(view.hands, allowed);
        if (view !== null && body !== null && inHand !== null) return { member: one, view, body, inHand };
      }
      return null;
    });
    const cast = scene.cast.map((member, i) => looks[i]?.member ?? drawn?.find((one) => one.vendor === member.vendor) ?? member);
    const moved = cast.some((member, i) => member !== scene.cast[i]);
    screensOn(cast, now);
    if (moved || astir) {
      // Before the room is put in order: the tags are placed with it, by where everyone is in this frame.
      drawn = moved ? cast : null;
    }
    if (minisDue) crowd(now);
    if (crowdMoved(cast, now) || moved || astir) arrange(cast);
    astir = moved;
    mark();
    let fault = false;
    for (const look of looks) {
      if (look === null) {
        fault = true;
        continue;
      }
      const { member, view, body, inHand } = look;
      const [figure, itsHands] = [figures.get(ownerOf(member.vendor)), hands.get(`hands:${member.vendor}`)];
      if (figure === undefined) continue;
      holds.set(member.vendor, { at: [figure.root.x, figure.root.y], view });
      report.places[member.vendor] = { x: figure.root.x, y: figure.root.y, doing: member.doing.is };
      const step = stepOf(member, scene.dressed, view, now);
      const [placed, textures] = step === null ? [view.sprites, body] : [[step.placed], [step.texture]];
      if (!strode(member, figure, step === null ? (view.sprites[0] ?? null) : null, now)) pose(figure.body, figure.sprites, placed, textures);
      const clip = view.clip === null ? '' : `${view.clip.x},${view.clip.y},${view.clip.w},${view.clip.h}`;
      if (clip !== figure.clip) {
        figure.clip = clip;
        figure.mask.clear();
        if (view.clip !== null) figure.mask.rect(view.clip.x, view.clip.y, view.clip.w, view.clip.h).fill(0xffffff);
        figure.body.mask = view.clip === null ? null : figure.mask;
      }
      if (itsHands !== undefined) pose(itsHands.root, itsHands.sprites, view.hands, inHand);
      report.figures[member.vendor] = [...placed, ...(itsHands === undefined ? [] : view.hands)].map(({ picture }) => picture);
    }
    if (fault) report.faults += 1;
    // Two who are in the cloud are not seen, nor their shadows on the floor.
    for (const member of cast) {
      for (const part of ['ground', 'figure', 'hands']) {
        const node = nodes.get(`${part}:${member.vendor}`);
        if (node !== undefined) node.visible = !inCloud(member);
      }
    }
    drawMinis(now);
    openFridge(now);
    const onStage = cast.flatMap((member) => {
      const figure = figures.get(ownerOf(member.vendor));
      return figure === undefined ? [] : [{ member, x: figure.root.x, y: figure.root.y }];
    });
    signs.draw({ cast: onStage, now, ink: scene.room.ink, colours: vendorColours, floor: layers.findIndex(({ key }) => key === 'shadows') + 0.5, still: calm() });
    shineOn(now);
    // Everyone is now where this frame draws them: a pointer that stays still may be on somebody else, or on nobody.
    if (hover !== null && idle()) {
      const on = pointedAt();
      if (on.who !== hovered || on.mini !== hoveredMini) label(true);
    }
    // The label of a helper goes along with it.
    if (hoveredMini !== null) labelMini();
  }

  let last = '';
  function afterFrame(): void {
    report.frames += 1;
    if (isolated && window.__chibiRoomNotes !== false) {
      // Noted before anything is let go: a picture let go too early is then seen as such.
      const onStage = [...world.children].sort((a, b) => a.zIndex - b.zIndex).map((node) => `${node.label}=${picturesIn(node).join('+')}`);
      if (onStage.join('|') !== last) (window.__chibiRoomSeen ??= []).push(onStage);
      last = onStage.join('|');
    }
    store.afterFrame();
    for (const go of leaving.splice(0)) go();
    walks.rest(performance.now());
    strides.rest(performance.now());
    arts.rest(performance.now());
    // Now and then, so that the report on the page is not far behind; a test is told of every frame.
    if (isolated || report.frames % TOLD_EVERY === 0) publish();
  }
  // The stage's own drawing of a frame comes between the two (PixiJS draws at a priority of its own, below the ordinary).
  // Sixty frames a second: one who walks, and the room as it glides, move smoothly, and a faster screen would only cost
  // more. PixiJS's own limit leaves out every second picture of a screen of 60, so the ticker is asked here.
  const tick = app.ticker.update.bind(app.ticker);
  let left = false;
  app.ticker.update = (now = performance.now()) => {
    if (!drawsAt(now)) return;
    left = costs.saver && !isAway() && !left; // It is as slow as that already while the person is away.
    if (!left) tick(now);
  };
  app.ticker.add(
    () => {
      glided(performance.now());
      const now = clock();
      carry(now);
      update(now);
    },
    undefined,
    UPDATE_PRIORITY.NORMAL,
  );
  app.ticker.add(afterFrame, undefined, UPDATE_PRIORITY.UTILITY);

  /** Draws the one frame of a moment now, outside the stage's own loop. With the window hidden the stage is only put in order, and drawn once when it is seen again. */
  function frame(now: number): void {
    update(now);
    if (document.hidden) refit = true;
    else app.render();
    afterFrame();
  }

  /** The day is `next` from `now` on: the page around the stage and the name tags are told. */
  function settle(next: Day, now: number): void {
    day = next;
    carriedTo = now;
    due = nextChange(day, now);
    seen = { day, views: viewsAt(day, now), helpers: helpersOf(day), cast: tagged ?? day.directed.cast };
    crowd(now);
    label(true);
    leisureLink.room(seatedIn.art, doesLeisure);
    for (const told of watchers) told();
    lookToMeeting();
  }

  /** One of the four does something of its free time at once, as the person who tries it out asked; says why when it cannot. */
  function doesLeisure(vendor: Vendor, thing: Alone | Together): string | null {
    let words: string | null = null;
    changeDay((room, before, now) => {
      const { day: after, why } = doesNow(room, before, vendor, thing, now);
      if (why !== null) words = refusalWords(why, kindsIn(room));
      return after;
    });
    return words;
  }

  /** The day is `next` from `now` on, and those of the four who do something else now take it up. */
  function take(next: Day, now: number): void {
    const moved = next.directed.cast !== day.directed.cast;
    settle(next, now);
    if (moved) void show({ ...wanted, cast: day.directed.cast }).catch(lost);
  }

  /** Carries the day on to `now`, if this is a moment it changes by itself. */
  function carry(now: number): void {
    if (due !== null && now >= due) take(carried(seatedIn, day, carriedTo, now), now);
  }

  /** The four of the day sit at their places in `room` from now on, each at what it was at. Says whether they were anywhere else. */
  function seat(room: RoomTemplate): boolean {
    if (seatedIn === room) return false;
    seatedIn = room;
    // Nobody stays in the hand across a change of room, and the pointer no longer looks as if it held one.
    forget();
    settle(movedTo(room, day, dayNow()), dayNow());
    return true;
  }

  /** Whether one of the four can be drawn whole at this moment with the pictures asked for it, all of them in memory. */
  function drawable(member: Member, wants: Wants, dressed: Dressed, now: number): boolean {
    const view = figureIn(member, dressed, now);
    const its = new Set(wants.find(([owner]) => owner === ownerOf(member.vendor))?.[1]);
    return view !== null && [...view.sprites, ...view.hands].every(({ picture }) => its.has(picture) && store.get(picture) !== undefined);
  }

  /**
   * Every picture one of the four must have in memory for what it does now and what comes right after. In the hand,
   * also what it shows the moment it is let go. On a course, also the two legs after the one it is on: it gets there
   * by the clock, whether or not its pictures have been read.
   */
  function wantedFor(member: Member, dressed: Dressed, of: Day = day): string[] {
    const all = new Set(seenThrough(member, dressed));
    const look = dressed[member.vendor];
    const walksBy = (one: Member): void => {
      if (one.doing.is !== 'walking') return;
      if (look !== undefined) walks.soon(look, VIEW_FACING[one.facing], performance.now());
      for (const picture of seenThrough(one, dressed)) strideIn(one.vendor, picture);
    };
    walksBy(member);
    const also = (one: Member): void => {
      walksBy(one);
      for (const picture of seenThrough(one, dressed)) all.add(picture);
    };
    if (member.doing.is === 'held') {
      const { dizzy } = member.doing;
      also({ ...member, facing: 'y+', turning: null, doing: { is: 'falling', dizzy } });
      also({ ...member, facing: 'y+', turning: null, doing: { is: 'standing', posed: true } });
      also({ ...member, facing: 'y+', turning: null, doing: { is: 'standing', posed: false } });
      if (dizzy) also({ ...member, facing: 'y+', turning: null, doing: { is: 'dizzy', on: null } });
    }
    // Crying in its seat over an allowance used up, it sleeps there the moment the person has seen it: that picture too,
    // so that the bubble, the plate and the figure change together.
    if (member.doing.is === 'seated' && member.doing.act === 'cry') also({ ...member, doing: { ...member.doing, act: 'sleep' } });
    // Waiting on its feet, it strikes its pose before it moves on: both ways of standing.
    const bothWays = (one: Member): void => {
      if (one.doing.is === 'standing') for (const posed of [true, false]) also({ ...one, doing: { is: 'standing', posed } });
    };
    bothWays(member);
    const body = of.bodies[member.vendor];
    // On its way to a drink, and until it has had it: the open fridge of a room that has a picture of one.
    const life = body?.course.life;
    if (life?.thing === 'cup' && Object.hasOwn(images, openFridgeIn(life.room))) all.add(openFridgeIn(life.room));
    if (body !== undefined && body.member === member) {
      const { ends } = body.course;
      const until = ends[Math.min(body.leg + 1, ends.length - 1)]!;
      for (const one of membersOver(body.course))
        if (one.since >= member.since && one.since <= until) {
          also(one);
          bothWays(one);
        }
    }
    return [...all];
  }

  const change = createChanges(store);
  /** Each of the four changes what it does by changes of its own, numbered: only its latest is taken up, and a change of room counts as one for all four. */
  const changeOf = Object.fromEntries(SEATING.map((vendor) => [vendor, createChanges(store)])) as Record<Vendor, ReturnType<typeof createChanges<Texture>>>;
  const askedOf = Object.fromEntries(SEATING.map((vendor) => [vendor, 0])) as Record<Vendor, number>;
  /** How many changes of room are on their way. */
  let moving = 0;
  /** The scene the room begins with: what it goes back to when nothing whole has been shown yet and what was asked for cannot be. */
  const first = wanted;
  /** Every ask has a number: only the latest one says what is wanted next. */
  let asked = 0;
  const lost = (error: unknown): void => {
    report.phase = 'failed';
    report.error = messageOf(error);
    publish();
  };
  /**
   * One of the four takes up what it is to do: its pictures become what it shows at one stroke, and it is on the
   * stage so in the frame drawn in that very turn (another of the four may change in the same instant, and neither
   * draws the other with pictures that are no longer its own). A later ask of the same one overtakes this; a picture
   * that cannot be read leaves it as it is.
   */
  async function takeUp(member: Member): Promise<Asked> {
    const { vendor } = member;
    const mine = ++askedOf[vendor];
    const { dressed } = shown!;
    const missed = gone.size;
    const wants: Wants = [[ownerOf(vendor), wantedFor(member, dressed)]];
    let now = clock();
    const came = await changeOf[vendor](
      wants,
      // No longer its latest ask: the later one, or the change of room that came meanwhile, says what it does.
      () => mine === askedOf[vendor] && drawable(member, wants, dressed, (now = clock())),
      () => {
        shown = { ...shown!, cast: shown!.cast.map((one) => (one.vendor === vendor ? member : one)) };
        // This one is as the scene has it now. The others stay where the last frame drew them: one of them may be
        // waiting for pictures of its own, away from where the scene has it.
        const kept = drawn?.map((one) => (one.vendor === vendor ? member : one));
        if (kept === undefined) arrange();
        else {
          drawn = kept;
          arrange(kept);
        }
        frame(now);
      },
    );
    if (came === 'shown') return 'shown';
    if (mine !== askedOf[vendor]) return 'overtaken';
    // A picture of its look is not there any more: once more without it, and so does everyone in the same look.
    if (gone.size > missed) return show(dressedAnew()).then(() => 'overtaken');
    // It stays as it is on the stage, and what is asked of it next starts from that.
    wanted = { ...wanted, cast: wanted.cast.map((one) => (one.vendor === vendor ? (shown!.cast.find((was) => was.vendor === vendor) ?? one) : one)) };
    return came;
  }

  /**
   * What is wanted, in the same looks looked over anew: by the pictures of them there are now. Until it is on the stage
   * everyone is drawn from what they had, of which every picture is still in memory.
   */
  function dressedAnew(): Scene {
    const dressed: Dressed = Object.fromEntries(Object.entries(wanted.dressed).map(([vendor, look]) => [vendor, { ...look }]));
    if (dressedAs === wanted.dressed) dressedAs = dressed;
    return { ...wanted, dressed };
  }

  /**
   * Takes up another scene. In the room that is on the stage, with no other room on its way, each of the four whose
   * doing is new takes it up by itself. Otherwise the room's pictures and those of everyone in it become what is
   * shown at one stroke, and the scene is on the stage in the frame drawn right then. A later ask overtakes this
   * one; a picture that cannot be read leaves the stage as it is.
   */
  async function show(next: Scene): Promise<RoomReport> {
    const before = wanted;
    wanted = next;
    if (shown !== null && next.room === shown.room && next.dressed === shown.dressed && moving === 0) {
      const came = await Promise.all(next.cast.filter((member) => !before.cast.includes(member)).map(takeUp));
      if (came.includes('failed')) {
        report.phase = 'failed';
        report.error = 'a picture of the room could not be read';
      } else if (!came.includes('overtaken')) {
        report.phase = 'ready';
        delete report.error;
      }
      return publish();
    }
    const mine = ++asked;
    for (const vendor of SEATING) askedOf[vendor] += 1;
    const wants: Wants = [[ROOM, roomPictures(next.room, images)], ...next.cast.map((member) => [ownerOf(member.vendor), wantedFor(member, next.dressed)] as const)];
    const missed = gone.size;
    // The moment the scene is looked over at is the moment it is drawn at: what was found whole is what is drawn.
    let now = clock();
    moving += 1;
    const came = await change(
      wants,
      () => next.cast.every((member) => drawable(member, wants, next.dressed, (now = clock()))),
      () => {
        for (const vendor of SEATING) if (!next.cast.some((member) => member.vendor === vendor)) store.drop(ownerOf(vendor));
        shown = next;
        arrange();
        frame(now);
      },
    ).finally(() => (moving -= 1));
    // Overtaken, also in the instant between its pictures failing and this being told of it: the later ask says what is wanted.
    if (came === 'overtaken' || (came === 'failed' && mine !== asked)) return publish();
    // A picture of somebody's look is not there any more: once more, without it.
    if (came === 'failed' && gone.size > missed) return show(dressedAnew());
    if (came === 'failed') {
      report.phase = 'failed';
      report.error = 'a picture of the room could not be read';
      // The stage stays as it is, and what is asked for next starts from what is on it.
      if (shown !== null) wanted = shown;
      else {
        // Nothing whole has been on it yet: the room goes back to the scene it began with, unless that is the one that cannot be.
        wanted = first;
        if (next !== first) void show(first).catch(lost);
      }
      // The four of the day go back with it: they do not keep the places of a room that never came. What they were
      // told meanwhile is taken up in the room that stays. Only then: a change of theirs that failed is not tried again.
      if (seat(wanted.room) && shown !== null) void show({ ...wanted, cast: day.directed.cast }).catch(lost);
      return publish();
    }
    report.phase = 'ready';
    delete report.error;
    return publish();
  }

  /** The room's own loop runs while the room is on the page, the page can be seen, and no test has stopped the clock. */
  let attached = false;
  let stopped = false;
  /** While the room could not be seen the screen became finer or coarser, or a change of pictures went undrawn: drawn when it can be seen again. */
  let refit = false;
  /** The canvas as fine as the screen is now, drawn again at once; nothing is drawn while nobody can see it. */
  function refine(): void {
    refit = !attached || document.hidden || costs.covered;
    if (refit) return;
    app.renderer.resolution = fineness();
    app.render();
  }
  const run = (): void => {
    if (attached && !stopped && !document.hidden && !costs.covered) app.ticker.start();
    else app.ticker.stop();
    if (refit) refine();
  };
  document.addEventListener('visibilitychange', run);
  let finest = fineness();
  /** Those who are in the room are drawn walking; while memory is saved nobody is. */
  const film = (): void => walks.dress(costs.saver ? [] : Object.values(wanted.dressed).filter((look) => look !== undefined && isOfNow(look)));
  filmAgain = film;
  costsChanged = () => {
    film();
    if (finest !== fineness()) refit = true;
    finest = fineness();
    run();
    lifeChanged();
  };
  /** Asked for less motion the four stay at their places from now on; when that is over they have a free time again. */
  const lifeChanged = (): void => {
    if ((seedNow() === null) !== (day.leisure.seed === null)) changeDay((room, before, now) => withLeisure(room, before, seedNow(), now));
  };
  still.addEventListener('change', lifeChanged);
  costsChanged();
  // The window may be moved to a finer or a coarser screen, or be zoomed: the canvas follows.
  const follow = (): void =>
    matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        refine();
        follow();
      },
      { once: true },
    );
  follow();

  /** Where the pointer is, in points of the room. */
  const pointAt = (event: Pick<PointerEvent, 'clientX' | 'clientY'>): [number, number] => {
    const edge = app.canvas.getBoundingClientRect();
    return [(event.clientX - edge.left - report.fit.x) / report.fit.scale, (event.clientY - edge.top - report.fit.y) / report.fit.scale];
  };
  /** Where the pointer is, in points of the canvas. */
  const hoverAt = (event: PointerEvent): [number, number] => {
    const edge = app.canvas.getBoundingClientRect();
    return [event.clientX - edge.left, event.clientY - edge.top];
  };
  /** Which of the four the point (x, y) of the room is on: the nearest to the viewer first. Nobody while the room is changing. */
  function under(x: number, y: number): Vendor | null {
    if (shown === null || shown.room !== seatedIn) return null;
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i]!;
      const hold = layer.is === 'figure' ? holds.get(layer.who) : undefined;
      if (layer.is !== 'figure' || hold === undefined) continue;
      const { box, cut } = hold.view;
      const [fx, fy] = [x - hold.at[0], y - hold.at[1]];
      if (fx >= box.x && fx <= box.x + box.w && fy >= box.y && fy <= box.y + box.h && (cut === null || fy <= cut)) return layer.who;
    }
    return null;
  }
  /** What a picture shows and what it leaves open, looked at on a small copy of it, once for each picture. */
  const solids = new Map<string, { w: number; h: number; solid: Uint8Array }>();
  function showsAt(picture: string, u: number, v: number): boolean {
    let small = solids.get(picture);
    if (small === undefined) {
      const source: unknown = store.get(picture)?.source.resource;
      if (!(source instanceof ImageBitmap)) return false;
      const [w, h] = [SOLID_WIDTH, Math.max(1, Math.round((SOLID_WIDTH * source.height) / source.width))];
      const context = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
      context.drawImage(source, 0, 0, w, h);
      const dots = context.getImageData(0, 0, w, h).data;
      small = { w, h, solid: Uint8Array.from({ length: w * h }, (_, i) => (dots[4 * i + 3]! > 40 ? 1 : 0)) };
      solids.set(picture, small);
    }
    const [x, y] = [Math.floor(u * small.w), Math.floor(v * small.h)];
    // A dot to each side too: a lamp's pole is not to be missed by a hair.
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (x + dx >= 0 && x + dx < small.w && small.solid[(y + dy) * small.w + x + dx] === 1) return true;
    return false;
  }
  /** The piece at a point of the room, one of the four counting for its chair. Null while another room is on its way. */
  function pieceUnder(x: number, y: number): number | null {
    if (shown === null || shown.room !== seatedIn) return null;
    const { cast, room } = shown;
    const sitter = (who: Vendor): number | null => {
      const seat = cast.find(({ vendor }) => vendor === who)?.seat ?? null;
      return seat !== null && figureShows(who, x, y) ? seat : null;
    };
    return pieceAt(room, layers, [x, y], showsAt, sitter);
  }
  /** Whether one of the four, as it was drawn last, shows at a point of the room: itself, not the frame of its pictures. */
  function figureShows(who: Vendor, x: number, y: number): boolean {
    const hold = holds.get(who);
    return (
      hold !== undefined &&
      hold.view.sprites.some(({ picture, to }) => {
        const at = backInto(to, [x - hold.at[0], y - hold.at[1]]);
        return at !== null && at[0] >= 0 && at[0] < 1 && at[1] >= 0 && at[1] < 1 && showsAt(picture, ...at);
      })
    );
  }
  /** The helper seen at a point of the room, by its name: the nearest to the viewer, if neither a piece of furniture nor one of the four is seen before it there. */
  function miniUnder(x: number, y: number): string | null {
    if (shown === null || shown.room !== seatedIn || arranging !== null) return null;
    const at = layers.findLastIndex((layer) => layer.is === 'mini' && minis.get(layer.key)?.isAt(x, y) === true);
    const mini = layers[at];
    if (mini?.is !== 'mini') return null;
    for (const layer of layers.slice(at + 1)) {
      if (layer.is === 'figure' && figureShows(layer.who, x, y)) return null;
      if (layer.is !== 'picture') continue;
      const { box, picture, flipped } = layer;
      const [u, v] = [(x - box.x) / box.w, (y - box.y) / box.h];
      if (u >= 0 && u < 1 && v >= 0 && v < 1 && showsAt(picture, flipped ? 1 - u : u, v)) return null;
    }
    return mini.who;
  }
  /** Whom the pointer is on: the one a bubble is over, which lies over everything, else a helper, else one of the four. */
  function pointedAt(): { who: Vendor | null; bubble: boolean; mini: string | null } {
    if (hover === null) return { who: null, bubble: false, mini: null };
    const bubble = tags?.at(...hover) ?? null;
    if (bubble !== null) return { who: bubble, bubble: true, mini: null };
    const at = [(hover[0] - report.fit.x) / report.fit.scale, (hover[1] - report.fit.y) / report.fit.scale] as const;
    const mini = miniUnder(...at);
    return { who: mini === null ? under(...at) : null, bubble: false, mini };
  }
  /** The room as the hand has it for now: the page is told once the piece is let go. */
  function tryOut(to: StyledRoom): void {
    seatedIn = to.room;
    settle(movedTo(to.room, day, dayNow()), dayNow());
    void show(sceneOf(to)).catch(lost);
  }
  /** Takes hold of the piece the press is on, or of the floor of a room looked at nearer. */
  function arrangePress(event: PointerEvent): void {
    const at = pointAt(event);
    const { base, told } = arranging!;
    const id = pieceUnder(...at);
    const piece = base.room.pieces.find((one) => one.id === id);
    if (piece !== undefined) {
      const foot = footOf(base.room, piece);
      arranging = { ...arranging!, blank: null, hand: { pointer: event.pointerId, from: [event.clientX, event.clientY], off: [foot[0] - at[0], foot[1] - at[1]], was: piece, now: piece, can: true, moved: false } };
      told.picked(piece.id);
      return;
    }
    arranging = { ...arranging!, blank: [event.clientX, event.clientY] };
    if (view.fitted) return;
    arrived();
    panning = { pointer: event.pointerId, x: event.clientX, y: event.clientY, from: pan };
    app.canvas.style.cursor = 'move';
  }
  /** The piece in the hand goes where the pointer has it, tile by tile. True while there is one. */
  function arrangeMove(event: PointerEvent): boolean {
    const { hand, base } = arranging!;
    if (hand === null) return false;
    if (hand.was === null) return true;
    if (event.pointerId !== hand.pointer) return true;
    if ((event.buttons & 1) === 0) {
      arrangeDrop(true);
      return true;
    }
    if (!hand.moved && Math.hypot(event.clientX - hand.from[0], event.clientY - hand.from[1]) < PICK_UP_AFTER) return true;
    const [x, y] = pointAt(event);
    const now = pieceHeldAt(base.room, hand.was, [x + hand.off[0], y + hand.off[1]]);
    app.canvas.style.cursor = 'grabbing';
    if (hand.moved && JSON.stringify(now) === JSON.stringify(hand.now)) return true;
    arranging = { ...arranging!, hand: { ...hand, now, can: fits(base.room, now), moved: true } };
    tryOut({ style: base.style, room: { ...base.room, pieces: withPiece(base.room.pieces, now) } });
    return true;
  }
  /** A new piece of this kind with the middle of its picture at this point of the room, or as near to that as it can be. */
  function broughtTo(room: RoomTemplate, kind: string, at: readonly [number, number]): Piece {
    const kinds = kindsIn(room);
    const piece = pieceHeldAt(room, newOf(room, kind), at);
    const picture = pictureOf(room, kind, (name) => Object.hasOwn(images, name));
    if (picture === null) return piece;
    const { x, y, w, h } = boxOf(kinds, room.pieces, piece, images[picture]!);
    const foot = footOf(room, piece);
    return pieceHeldAt(room, piece, [at[0] + foot[0] - x - w / 2, at[1] + foot[1] - y - h / 2]);
  }
  /** The piece is let go: where it can be it stays, and the page is told; else, or when `back`, it is where it was. */
  function arrangeDrop(back: boolean): void {
    if (arranging === null || arranging.hand === null) return;
    const { hand, base, told } = arranging;
    arranging = { ...arranging, hand: null };
    app.canvas.style.cursor = '';
    if (!hand.moved) return;
    if (!back && hand.can && JSON.stringify(hand.now) !== JSON.stringify(hand.was)) (hand.was === null ? told.brought : told.put)(hand.now, base.style);
    else tryOut(base);
    markPicked();
  }
  /** A small picture made from the pictures of this room, which are read for it and let go after it. */
  async function photoOf(room: RoomTemplate, make: typeof roomPhoto): Promise<string | null> {
    const owner = `${PHOTO_OF}${++photos}`;
    try {
      if ((await store.hold(owner, roomPictures(room, images))) !== 'shown') return null;
      return await make(room, images, (picture) => {
        const source: unknown = store.get(picture)?.source.resource;
        return source instanceof ImageBitmap ? source : null;
      }, (context, layer) => {
        const [glass, its] = [glasses.get(layer.picture), screenedBy(room, layer)];
        if (glass !== undefined && its !== null) drawScreen(context, glass, layer, its.alone.show);
      });
    } finally {
      store.drop(owner);
    }
  }
  arrangeStage.is({
    begin(told) {
      dropped(false);
      forget();
      arranging = { told, base: placed, picked: null, hand: null, blank: null };
      minisDue = true;
      label();
      markPicked();
    },
    end() {
      arrangeDrop(true);
      arranging = null;
      minisDue = true;
      label();
      markPicked();
    },
    pick(id) {
      if (arranging === null || arranging.picked === id) return;
      arranging = { ...arranging, picked: id };
      markPicked();
      pickedInSight();
      if (!app.ticker.started) app.render();
    },
    cancel() {
      if (arranging?.hand?.moved !== true) return false;
      arrangeDrop(true);
      return true;
    },
    carry(kind, at) {
      if (arranging === null) return false;
      const edge = app.canvas.getBoundingClientRect();
      if (at[0] < edge.left || at[0] >= edge.right || at[1] < edge.top || at[1] >= edge.bottom) {
        arrangeDrop(true);
        return false;
      }
      const { base, hand } = arranging;
      const now = broughtTo(base.room, kind, pointAt({ clientX: at[0], clientY: at[1] }));
      if (hand?.moved === true && JSON.stringify(now) === JSON.stringify(hand.now)) return true;
      arranging = { ...arranging, blank: null, hand: { pointer: NaN, from: at, off: [0, 0], was: null, now, can: !isFull(base.room) && fits(base.room, now), moved: true } };
      tryOut({ style: base.style, room: { ...base.room, pieces: withNew(base.room, now) } });
      return true;
    },
    letGo: (drops) => arrangeDrop(!drops),
    middle: () => [(app.screen.width / 2 - report.fit.x) / report.fit.scale, (app.screen.height / 2 - report.fit.y) / report.fit.scale],
    photo: (room) => photoOf(room, roomPhoto),
    async card(room, kind) {
      const one = roomOfOne(room, kind);
      return one === null ? null : photoOf(one, piecePhoto);
    },
  });
  /** Whether nothing is pressed, in the hand, or being moved. */
  function idle(): boolean {
    return press === null && holding === null && miniPress === null && miniHeld === null && tap === null && panning === null;
  }
  /** What the pointer looks like there. */
  function cursorOn(on: { who: Vendor | null; bubble: boolean; mini: string | null }): string {
    const isParcel = on.who === null && on.mini === null && hover !== null && onParcel((hover[0] - report.fit.x) / report.fit.scale, (hover[1] - report.fit.y) / report.fit.scale);
    return on.bubble || isParcel ? 'pointer' : on.who !== null || on.mini !== null ? 'grab' : view.fitted ? '' : 'move';
  }
  // The person's hand: a press on one of the four that moves on picks it up; it hangs from the pointer, swings, gets
  // dizzy when shaken hard, and comes down where it is let go. A press let go where it began is a click on it. A bubble
  // lies over the four and the floor: a press on it is a click on the bubble, or, moved on, moves the room as the floor does.
  app.canvas.style.touchAction = 'none';
  app.canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || arranging?.hand?.was === null) return;
    // A press while another is still on: that one's end was never seen.
    dropped(false);
    pointer = [event.clientX, event.clientY];
    hover = hoverAt(event);
    const { who: vendor, bubble, mini } = pointedAt();
    if (vendor === null && mini === null && onParcel(...pointAt(event))) {
      parcel.open();
      return;
    }
    // A press beside the four moves a room that is looked at nearer; fitted, there is nowhere to move it to.
    if (arranging === null && vendor === null && mini === null && view.fitted) return;
    // Captured, the pointer is followed outside the canvas too. A pointer the browser will not capture still presses.
    if (app.canvas.hasPointerCapture(event.pointerId) === false) {
      try {
        app.canvas.setPointerCapture(event.pointerId);
      } catch {
        // Not an active pointer of the browser's: nothing to follow outside.
      }
    }
    if (arranging !== null) {
      // The hand that takes hold of a chair is not to take the keyboard away from the page's own keys.
      arrangePress(event);
    } else if (vendor !== null && bubble) {
      tap = { vendor, pointer: event.pointerId, x: event.clientX, y: event.clientY, does: [...tappers].map((told) => told(vendor)) };
      label(true);
    } else if (mini !== null) {
      miniPress = { key: mini, pointer: event.pointerId, x: event.clientX, y: event.clientY };
      label(true);
    } else if (vendor === null) {
      // The room is moved by hand from where its glide was taking it.
      arrived();
      panning = { pointer: event.pointerId, x: event.clientX, y: event.clientY, from: pan };
      app.canvas.style.cursor = 'move';
    } else {
      press = { vendor, pointer: event.pointerId, x: event.clientX, y: event.clientY };
      // The one pressed says who it is from this moment, not from the pointer's first move.
      label(true);
    }
  });
  app.canvas.addEventListener('pointermove', (event) => {
    pointer = [event.clientX, event.clientY];
    hover = hoverAt(event);
    const [x, y] = pointAt(event);
    if (arranging !== null && arrangeMove(event)) return;
    if (tap !== null) {
      if (event.pointerId !== tap.pointer) return;
      // The button came up where the stage could not see it.
      if ((event.buttons & 1) === 0) {
        dropped(false);
        return;
      }
      if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < PICK_UP_AFTER) return;
      const from = tap;
      forget();
      if (!view.fitted) {
        arrived();
        panning = { pointer: from.pointer, x: from.x, y: from.y, from: pan };
        app.canvas.style.cursor = 'move';
      }
    }
    if (panning !== null) {
      if (event.pointerId !== panning.pointer) return;
      // The button came up where the stage could not see it: the room stays where it was moved to.
      if ((event.buttons & 1) === 0) {
        forget();
        return;
      }
      ownLook();
      pan = [panning.from[0] + event.clientX - panning.x, panning.from[1] + event.clientY - panning.y];
      layout();
      if (!app.ticker.started) app.render();
      return;
    }
    if (arranging !== null) {
      app.canvas.style.cursor = pieceUnder(x, y) !== null ? 'grab' : view.fitted ? '' : 'move';
      return;
    }
    if (miniPress !== null) {
      if (event.pointerId !== miniPress.pointer) return;
      if ((event.buttons & 1) === 0) dropped(false);
      else if (miniHeld !== null) miniHeld = { ...miniHeld, x, y, swing: pulled(miniHeld.swing, x - miniHeld.x) };
      else if (Math.hypot(event.clientX - miniPress.x, event.clientY - miniPress.y) >= PICK_UP_AFTER) takeMini(miniPress.key, x, y);
      return;
    }
    if (press === null) {
      const on = pointedAt();
      app.canvas.style.cursor = cursorOn(on);
      // Said at once, also while the stage's own loop stands still.
      if (on.who !== hovered || on.mini !== hoveredMini) label(true);
      return;
    }
    if (event.pointerId !== press.pointer) return;
    // The button is no longer down: it came up where the stage could not see it (over another window).
    if ((event.buttons & 1) === 0) {
      dropped(false);
      return;
    }
    const { vendor } = press;
    if (holding === null) {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < PICK_UP_AFTER) return;
      holding = { vendor, x, y, swing: NO_SWING, shake: shaken(NO_SHAKE, event.clientX, clock(), report.fit.scale), at: clock() };
      app.canvas.style.cursor = 'grabbing';
      lifted.set(vendor, (lifted.get(vendor) ?? -1) + 1);
      changeDay((room, was, now) => pickedUp(room, was, vendor, now));
      return;
    }
    const shake = shaken(holding.shake, event.clientX, clock(), report.fit.scale);
    const dizzy = shake.dizzy && !holding.shake.dizzy;
    holding = { ...holding, x, y, swing: pulled(holding.swing, x - holding.x), shake };
    if (dizzy) changeDay((room, was, now) => dizzied(room, was, vendor, now));
  });
  /** The helper of this name is in the hand from now on, the pointer being at a point of the room. */
  function takeMini(key: string, x: number, y: number): void {
    const [its, node] = [little.find(({ mini }) => mini.key === key), minis.get(`mini:${key}`)];
    // It has left meanwhile.
    if (its === undefined || node === undefined || minisAre === null) return forget();
    const now = clock();
    minisAre = pickedMini(minisAre, key, its.is.facing, now);
    miniHeld = { key, x, y, off: [node.root.x - x, node.root.y - y], since: now, swing: NO_SWING, at: now };
    app.canvas.style.cursor = 'grabbing';
    label(true);
  }
  // The press is over: one in the hand comes down where it is; a press that never moved is a click when the button came up.
  dropped = (click) => {
    // A helper only comes down; a click on it does nothing.
    if (miniPress !== null) {
      forget();
      label(true);
      return;
    }
    // A drag of the floor ends where it is, and the pointer is on whoever is under it there.
    if (panning !== null) {
      forget();
      label(true);
    }
    if (tap !== null) {
      const { does } = tap;
      forget();
      label(true);
      if (click) for (const one of does) one();
      return;
    }
    if (press === null) return;
    const [{ vendor }, held] = [press, holding];
    forget();
    // No longer pressed: the label is that of whoever the pointer is on now.
    label(true);
    if (held !== null) {
      const above = aboveOf(held.x, held.y);
      changeDay((room, was, now) => letGo(room, was, vendor, above, now));
    } else if (click) for (const told of pickers) told(vendor);
  };
  const release = (event: PointerEvent): void => {
    if (arranging !== null) {
      const { hand, blank, told } = arranging;
      if (hand !== null && event.pointerId === hand.pointer) arrangeDrop(event.type !== 'pointerup');
      // A press on nothing, let go where it was: nothing is picked any more.
      if (blank !== null) {
        arranging = { ...arranging, blank: null };
        if (event.type === 'pointerup' && Math.hypot(event.clientX - blank[0], event.clientY - blank[1]) < PICK_UP_AFTER) told.picked(null);
      }
    }
    if (panning !== null && event.pointerId === panning.pointer) dropped(false);
    const pressed = press ?? tap ?? miniPress;
    if (pressed === null || event.pointerId !== pressed.pointer) return;
    // Let go farther away than a click may go, with no move seen on the way there: that is no click either.
    dropped(event.type === 'pointerup' && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < PICK_UP_AFTER);
  };
  // The button may never be seen to come up: the pointer is taken away, or the window is put away. (Left for another
  // window that does not hide this one, the press ends at the next move seen with the button up, or the next press.)
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) app.canvas.addEventListener(kind, release);
  // The pointer has left the stage, or the window is no longer the one in use: it is on nobody.
  const unpointed = (): void => {
    hover = null;
    if ((hovered !== null || hoveredMini !== null) && holding === null && press === null && tap === null && miniPress === null) label(true);
  };
  app.canvas.addEventListener('pointerleave', unpointed);
  window.addEventListener('blur', unpointed);
  // The wheel looks nearer (turned away from the person) or farther, a step of the zoom at a time, at what the pointer is on.
  app.canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      // A wheel that tells of lines or pages, not pixels: each as a whole notch.
      const turned = wheelTurn(wheeled, event.deltaMode === 0 ? event.deltaY : Math.sign(event.deltaY) * 100);
      wheeled = turned.carried;
      if (turned.step === 0) return;
      const edge = app.canvas.getBoundingClientRect();
      lookAs(turned.step, [event.clientX - edge.left - app.screen.width / 2, event.clientY - edge.top - app.screen.height / 2]);
    },
    { passive: false },
  );
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    arrangeDrop(true);
    dropped(false);
    unpointed();
  });

  if (isolated) {
    window.__chibiRoomAt = (now) => {
      stopped = true;
      run();
      clock = () => now;
      carry(now);
      frame(now);
      return publish();
    };
    window.__chibiRoomLife = (seed) => {
      givenSeed = seed;
      // From one number to another: what the first began is over before the next begins.
      changeDay((room, before, now) => withLeisure(room, withLeisure(room, before, null, now), seedNow(), now));
    };
    // What a run asks the four to show here stands until the day next changes what they do.
    window.__chibiRoomShow = (ask) => {
      const other = ask.style !== undefined && ask.style !== wanted.style && Object.hasOwn(ROOMS, ask.style) ? roomWith(ask.style, null) : null;
      seat((other ?? wanted).room);
      const base = other === null ? wanted : sceneOf(other);
      const cast = base.cast.map((member) => {
        const mood = ask.showing?.[member.vendor];
        return mood === undefined || (mood !== null && !MOODS.includes(mood)) ? member : showing(base.room, member, mood, clock());
      });
      return show({ ...base, cast });
    };
  }

  settle(day, clock());
  changeDay = (to) => {
    const now = dayNow();
    // First what came due by itself up to this moment, change by change; then what is asked.
    take(to(seatedIn, carried(seatedIn, day, carriedTo, now), now), now);
  };
  goTo = {
    async prepare({ room }, live) {
      const next = placedAt(room, day, live, dayNow());
      await store.hold(NEXT, [...new Set([...roomPictures(room, images), ...next.directed.cast.flatMap((member) => wantedFor(member, dressedAs, next))])]);
    },
    async show(to, live) {
      // The four are at their places in it anew, also in the same room for another project: nobody walks there from the last one's.
      forget();
      minisAre = null;
      minisAs = '';
      if (arranging !== null) arranging = { ...arranging, base: to, hand: null };
      seatedIn = to.room;
      // The free time that stood still while the room was arranged begins anew.
      const seed = seedNow();
      const from = (seed === null) === (day.leisure.seed === null) ? day : { ...day, leisure: begunAgain(day.leisure, seed) };
      settle(placedAt(seatedIn, from, live, dayNow()), dayNow());
      await show(sceneOf(to)).catch(lost);
      store.drop(NEXT);
    },
  };
  dressTo = async (to) => {
    if (to !== wanted.dressed) await show({ ...wanted, cast: day.directed.cast, dressed: to }).catch(lost);
    film();
  };
  readAgain = async () => {
    if (gone.size === 0) return;
    for (const file of gone) store.again(ownKey(file));
    gone.clear();
    await show({ ...dressedAnew(), cast: day.directed.cast }).catch(lost);
  };
  // Asked for while the stage was starting.
  if (dressedAs !== wanted.dressed) wanted = { ...wanted, dressed: dressedAs };
  if (placed.room !== wanted.room || placedLive !== day.live) void goTo.show(placed, placedLive);
  beginAgain = () => {
    // Nobody stays in the hand when the day begins again.
    forget();
    take(beginDay(seatedIn, LEAD, dayNow(), seedNow()), dayNow());
  };
  // What the stage is in may change size while the window does not (the panel beside it opens or folds away).
  const sized = new ResizeObserver(() => app.queueResize());

  let begun = false;
  return {
    attach(host) {
      host.appendChild(app.canvas);
      // From now on the stage is as large as what it is in, and is drawn again whenever that changes size.
      app.resizeTo = host;
      sized.observe(host);
      tags = createRoomTags(host, wanted.style, wanted.room.dark);
      layout();
      // The room waits for the stage to be on the page: only then does it have its size.
      if (!begun) {
        begun = true;
        // Before the pictures are in: the empty room and its rugs, drawn from colours.
        arrange();
        void show(wanted).catch(lost);
      }
      lookToMeeting();
      attached = true;
      run();
    },
    detach(host) {
      dropped(false);
      attached = false;
      run();
      sized.unobserve(host);
      tags?.remove();
      tags = null;
      // Off the page the stage follows the size of nothing, and a window that changes size draws nothing.
      app.resizeTo = null as unknown as HTMLElement;
      if (app.canvas.parentElement === host) app.canvas.remove();
    },
  };
}

/** One PixiJS application for the window's whole life: the page may mount the host more than once, the room starts once. */
let stage: Promise<Stage> | undefined;

/** Puts the room inside `host`. The returned function takes it out again; the room itself lives on. */
export function mountRoom(host: HTMLElement): () => void {
  if (!stage) {
    window.__chibiRoom = { kept: 1, phase: 'loading', style: placed.style, drawn: [], figures: {}, strides: {}, minis: {}, places: {}, frames: 0, faults: 0, draws: 0, pictures: { inMemory: 0, reading: 0, waiting: 0 }, fit: { scale: 1, x: 0, y: 0 }, zoom: 1, gliding: false };
    stage = startRoom();
    stage.catch((error: unknown) => {
      window.__chibiRoom = { ...window.__chibiRoom!, phase: 'failed', error: messageOf(error) };
      sayThere();
    });
  }
  const started = stage;
  let mounted = true;
  void started.then(
    (s) => {
      if (mounted) s.attach(host);
    },
    () => {},
  );
  return () => {
    mounted = false;
    void started.then(
      (s) => s.detach(host),
      () => {},
    );
  };
}
