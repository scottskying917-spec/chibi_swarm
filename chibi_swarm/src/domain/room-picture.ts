import { liveOn, type Live } from './room-live.ts';
import type { Vendor } from '../contracts/activity.ts';
import type { AssetImage } from '../contracts/asset-manifest.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import { presentOf, type Member } from './cast.ts';
import { kindsIn, onFloor, pictureOf, type OnFloor } from './room.ts';
import { sceneOrder } from './room-scene.ts';
import { GROUND, MINI_GROUND, rugShapes, shadowShape } from './room-shapes.ts';
import { roomShell, type Shape } from './room-shell.ts';
import { boxOf, iso, type Box } from './room-view.ts';

/**
 * A room as a list of things to draw, the first drawn first: the empty room, the rugs, the room's lights where it
 * has them, what hangs on the walls, the shadows, then everything that stands, each with whoever sits on it and whatever is on it. Each has a name of its
 * own that stays the same from one moment to the next, so that what draws can keep what it made for it. Nothing here
 * draws, and nothing here moves: how a figure looks at a moment is `figureView`'s to say.
 */
export type Layer =
  | { key: string; is: 'shapes'; shapes: readonly Shape[] }
  /** The shadow under one who stands. */
  | { key: string; is: 'oval'; x: number; y: number; rx: number; ry: number; paint: string }
  /** The lights of a club room, on its floor and walls: what they are at a moment is `clubLights`' to say. */
  | { key: 'lights'; is: 'lights' }
  /** A piece's picture in its frame; `flipped`, it is drawn left to right. */
  /** `live`: something that moves is drawn on it (see `room-live.ts`). */
  | { key: string; is: 'picture'; picture: string; box: Box; flipped: boolean; live?: Live }
  /** One of the four, or its hands on a keyboard: `at` is the point its pictures are measured from. */
  | { key: string; is: 'figure' | 'hands'; who: Vendor; at: [number, number] }
  /** A subagent, by its name: `at` is where its feet are. */
  | { key: string; is: 'mini'; who: string; at: [number, number] };

/** A subagent in the room, and the point of the floor it stands on, or is over. `drawn`: `last` over everything, its shadow where it will stand; `held`: the same, and with no shadow, for whoever holds it says where that is. */
export type MiniThere = { readonly key: string; readonly at: readonly [x: number, y: number]; readonly drawn?: 'last' | 'held' };

type Images = Readonly<Record<string, AssetImage>>;
const among = (images: Images) => (picture: string): boolean => Object.hasOwn(images, picture);

/** The pictures of a room's pieces: all of them are wanted in memory before the room is shown. */
export function roomPictures(room: RoomTemplate, images: Images): string[] {
  const pictures = room.pieces.flatMap((piece) => pictureOf(room, piece.kind, among(images)) ?? []);
  return [...new Set(pictures)];
}

/**
 * The room and those in it. A piece with
 * no picture is left out. One held up by the pointer is not in the room's order: it comes last, drawn over
 * everything, at the point its place and height put it (whoever holds it says where that is).
 */
export function roomPicture(room: RoomTemplate, cast: readonly Member[], images: Images, minis: readonly MiniThere[] = []): Layer[] {
  const kinds = kindsIn(room);
  const layers: Layer[] = [{ key: 'shell', is: 'shapes', shapes: roomShell(room) }];
  const little = new Map<string, MiniThere>(minis.map((mini) => [`mini:${mini.key}`, mini]));
  const order = sceneOrder<string>(kinds, room.pieces, [...cast.map(presentOf), ...minis.map(({ key, at: [x, y], drawn }) => ({ who: `mini:${key}`, x, y, z: 0, seat: null, held: drawn === 'held', hands: false }))]);
  // The shadows come one after the other in the order: they are one thing to draw.
  const shadows = order.flatMap((drawn) => (drawn.is === 'shadow' ? [shadowShape(drawn.under)] : []));
  let shadowed = false;
  // The lights lie over the rugs and under everything else.
  let lit = room.shell === 'plain';
  const light = (): void => {
    if (!lit) layers.push({ key: 'lights', is: 'lights' });
    lit = true;
  };
  for (const drawn of order) {
    const rug = drawn.is === 'piece' && onFloor(drawn.piece) && kinds[drawn.piece.kind]!.floor !== undefined;
    if (!rug) light();
    if (drawn.is === 'shadow') {
      if (!shadowed) layers.push({ key: 'shadows', is: 'shapes', shapes: shadows });
      shadowed = true;
    } else if (drawn.is === 'ground') layers.push({ key: `ground:${drawn.who}`, is: 'oval', x: drawn.at[0], y: drawn.at[1], ...(little.has(drawn.who) ? MINI_GROUND : GROUND) });
    else if (drawn.is === 'person' && little.get(drawn.who)?.drawn === 'last') continue;
    else if (drawn.is === 'person') layers.push(little.has(drawn.who) ? { key: drawn.who, is: 'mini', who: drawn.who.slice('mini:'.length), at: drawn.at } : { key: `figure:${drawn.who}`, is: 'figure', who: drawn.who as Vendor, at: drawn.at });
    else if (drawn.is === 'hands') layers.push({ key: `hands:${drawn.who}`, is: 'hands', who: drawn.who as Vendor, at: drawn.at });
    else if (rug) layers.push({ key: `rug:${drawn.piece.id}`, is: 'shapes', shapes: rugShapes(kinds, drawn.piece as OnFloor) });
    else {
      const picture = pictureOf(room, drawn.piece.kind, among(images));
      const live = liveOn(room, drawn.piece.kind);
      if (picture !== null) layers.push({ key: `piece:${drawn.piece.id}`, is: 'picture', picture, box: boxOf(kinds, room.pieces, drawn.piece, images[picture]!), flipped: drawn.piece.turned, ...(live && { live }) });
    }
  }
  light();
  for (const { key, at, drawn } of minis) if (drawn !== undefined) layers.push({ key: `mini:${key}`, is: 'mini', who: key, at: iso(...at) });
  for (const member of cast) if (member.doing.is === 'held') layers.push({ key: `figure:${member.vendor}`, is: 'figure', who: member.vendor, at: iso(member.x, member.y, member.z) });
  return layers;
}
