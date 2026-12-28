import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import type { Facing } from './figure-view.ts';
import { findPathRound, openFloor, seatAt, tileOf, type Tile } from './floor-path.ts';
import { spotOf } from './room-scene.ts';
import { beforeDoor } from './room-settle.ts';
import { blockedAt, footprintOf, FURNITURE, gridOf, kindsIn, onFloor, type OnWall } from './room.ts';
import { floorAt } from './room-view.ts';

/**
 * Where the subagents of the four stand, and by which way they come in and go out: close around each one who sent some,
 * as many to its left as to its right, and the ways from the door of the room to them.
 */

/** A point of the floor, in tiles. */
export type Point = readonly [x: number, y: number];
export type MiniSpot = { readonly at: Point; readonly facing: Facing };

/** One of the four and how many places are wanted around it: none for one that is only there. `has`: where those of its own stand who stay. */
export type Around = { readonly vendor: Vendor; readonly at: Point; readonly count: number; readonly has?: readonly Point[] };

/** What makes a place worse, in tiles farther away. Farther than this it no longer seems to be with the one it scolds: each tile beyond it counts three times. */
const WITH = 2.3;
/** One tile of a way round a partition: whoever is behind one is not with the one before it, however near. */
const ROUND = 3;
/** To be seen from behind: a face tells more than a back. */
const FROM_BEHIND = 2.6;
/** To be nearer to another of the four than to its own. */
const WITH_ANOTHER = 1;
/** To be straight before or behind the one it scolds, on neither side of it: so near to its middle, in points of the picture. */
const MIDDLE = { half: 24, costs: 0.8 };
/** A face that is not to be seen, its own or that of another it stands before, and a body: a part of it for a part. (The faces of the four are above all of them: whoever stands before one of the four is too low to cover any of it.) */
const NO_FACE = 14;
const NO_BODY = 1.5;
/** Two closer to each other than this many tiles stand in each other's way, the closer the more. */
const ELBOWS = { apart: 0.7, costs: 6 };
/** There is room at a place as near as this, with no way round to it, where no more than such a part of a face is hidden. As long as there is on both sides, one side has no more than one more than the other. */
const ROOM = { far: 3.6, round: 0.5, hidden: 0.25 };
/** Nowhere where there is room does it cost more than this to stand, others and what is before it left out. */
const NEAR_MOST = ROOM.far + 2 * (ROOM.far - WITH) + ROUND * ROOM.round + FROM_BEHIND + WITH_ANOTHER + MIDDLE.costs;

/** What there is to be seen of one, as points of its picture: so far to the side of its middle, so high over the floor. */
type SeenAt = readonly { readonly aside: number; readonly up: number }[];
const points = (asides: readonly number[], ups: readonly number[]): SeenAt => asides.flatMap((aside) => ups.map((up) => ({ aside, up })));
/** The face of a little one, or the back of its head, and what is below it. */
const FACE_HALF = 18;
const FACE = points([-FACE_HALF, 0, FACE_HALF], [34, 48, 62]);
const BODY = points([-13, 0, 13], [8, 20]);
const partOf = (seen: SeenAt, hidden: (at: SeenAt[number]) => number): number => seen.reduce((sum, at) => sum + hidden(at), 0) / seen.length;
/** What one covers: its head so far to each side of its middle, from so high up to its top, and what is below. */
type Shape = { readonly head: number; readonly chin: number; readonly top: number; readonly body: number };
const LITTLE: Shape = { head: 31, chin: 22, top: 84, body: 16 };
const LEAD: Shape = { head: 52, chin: 66, top: 146, body: 38 };
const covers = ({ head, chin, top, body }: Shape, aside: number, up: number): boolean => up >= 0 && up < top && Math.abs(aside) < (up < chin ? body : head);

/** How far from the edge of a tile one stands at the least where it cannot stand on the edge itself: half as wide as it is. */
const HALF = 0.28;
/** The places on a tile, along x and along y: also on the edge to the one before it, where that is free too. */
const ON_TILE = [0, HALF, 0.5, 1 - HALF] as const;
/** No two are closer than this, however many there are; and farther apart than that, in tiles, none of them hides anything of the other. */
const LEAST = 0.2;
const MEET = 1.5;

const same = ([ax, ay]: Tile, [bx, by]: Tile): boolean => ax === bx && ay === by;
const middleOf = ([x, y]: Tile): Point => [x + 0.5, y + 0.5];
/** Asked for so often that `Math.hypot`, which is slower, is not used. */
const between = (a: Point, b: Point): number => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);

/** The way one at `from` turns to look at `to`: along the longer of the two ways there, and toward the viewer when they are as long. */
export function toward([x, y]: Point, [tx, ty]: Point): Facing {
  const [gx, gy] = [tx - x, ty - y];
  const alongX = Math.abs(gx) > Math.abs(gy) + 1e-6 || (Math.abs(Math.abs(gx) - Math.abs(gy)) <= 1e-6 && gx > 0);
  if (alongX) return gx > 0 ? 'x+' : 'x-';
  return gy >= 0 ? 'y+' : 'y-';
}
const facesViewer = (facing: Facing): boolean => facing === 'x+' || facing === 'y+';

/** About how high the things are that are neither as high as one who stands nor as low as a cup. */
const HIGH: Readonly<Record<string, number>> = { monitor: 83, lamp: 74, parcel: 65 };
/** And a cup, a plant in a small pot, a few books. */
const SMALL = 40;
/** A cupboard, a plant in a large pot, which is narrower than a tile; and a partition, which stands on the edge of its tiles. */
const TALL = 130;
const NARROW = 100;
const PARTITION = 80;
/** Through glass and between bars one is still seen, if not as well: so much of it counts as hidden. Not through the paper of the tatami room, whose partitions are higher too. */
const THROUGH = 0.25;
const PAPER = { art: 'j:', high: 98 };
/** Over what is no higher than this one is still with whoever is on the other side of it: a desk, a chair. */
const LOW = 75;
/**
 * What stands in the room, for one who looks at what is behind it: how high it reaches on each tile; what is narrower,
 * as the things on the tables, each where it is; and the partitions, each from one point of the floor to another.
 */
type Stands = {
  readonly high: (x: number, y: number) => number;
  /** Whether what stands on a tile is too high to be with whoever is on the other side of it. */
  readonly shuts: (x: number, y: number) => boolean;
  readonly things: readonly { readonly at: Point; readonly top: number; readonly half: number }[];
  readonly partitions: readonly (readonly [from: Point, to: Point])[];
  readonly partition: { readonly high: number; readonly hides: number };
};
/** One number for a tile, also for one beside the floor. */
const numberOf = (x: number, y: number): number => (y + 100) * 1000 + x + 100;
function whatStands(room: RoomTemplate): Stands {
  const kinds = kindsIn(room);
  const tops = new Map<number, number>();
  const hosts = new Map(room.pieces.filter(onFloor).map((piece) => [piece.id, piece]));
  const shut = new Set<number>();
  const partitions: (readonly [Point, Point])[] = [];
  const things = room.pieces.flatMap((piece) => {
    const [kind, host] = [kinds[piece.kind], 'on' in piece ? hosts.get(piece.on) : undefined];
    if (!('on' in piece) || kind === undefined || host === undefined) return [];
    const top = (kinds[host.kind]?.surface ?? 0) + (HIGH[piece.kind] ?? SMALL);
    return [{ at: [host.x + piece.dx, host.y + piece.dy] as const, top, half: (kind.width ?? 0) / 2 }];
  });
  for (const piece of hosts.values()) {
    const kind = kinds[piece.kind];
    if (kind === undefined || kind.floor !== undefined) continue;
    const [w, d] = footprintOf(kind, piece.turned);
    const high = kind.surface ?? (kind.seat !== undefined ? kind.seat + 45 : (HIGH[piece.kind] ?? (kind.top === true ? SMALL : TALL)));
    const width = kind.width ?? NARROW;
    const isNarrow = kind.surface === undefined && kind.seat === undefined && width < NARROW && w === 1 && d === 1;
    if (kind.edge === true) partitions.push([[piece.x, piece.y], piece.turned ? [piece.x, piece.y + d] : [piece.x + w, piece.y]]);
    else if (isNarrow) things.push({ at: middleOf([piece.x, piece.y]), top: high, half: width / 2 });
    for (let x = piece.x; x < piece.x + w; x++) {
      for (let y = piece.y; y < piece.y + d; y++) {
        if (kind.edge === true || high > LOW) shut.add(numberOf(x, y));
        if (kind.edge !== true && !isNarrow) tops.set(numberOf(x, y), high);
      }
    }
  }
  return { high: (x, y) => tops.get(numberOf(Math.floor(x), Math.floor(y))) ?? 0, shuts: (x, y) => shut.has(numberOf(x, y)), things, partitions, partition: room.art === PAPER.art ? { high: PAPER.high, hides: 1 } : { high: PARTITION, hides: THROUGH } };
}
/** How far a point of the floor is from another on the picture: to its right, and below it. */
const onPicture = (at: Point, from: Point): readonly [right: number, below: number] => [rightOf(at, from), belowOf(at, from)];
const { tile: WIDE, rise: RISE } = FURNITURE.grid;
const rightOf = (at: Point, from: Point): number => (at[0] - at[1]) * WIDE - (from[0] - from[1]) * WIDE;
const belowOf = (at: Point, from: Point): number => (at[0] + at[1]) * RISE - (from[0] + from[1]) * RISE;
/** How much a point of the picture, so far beside a point of the floor and so high over it, is hidden by what stands in the room or by one of the four: from 0 to 1. */
function behindThings({ high, things, partitions, partition }: Stands, from: Point, four: readonly Point[]): (at: SeenAt[number]) => number {
  const [x, y] = from;
  const leads = four.map((lead) => onPicture(lead, from)).filter(([, below]) => below > 0);
  const over = things.map(({ at, ...thing }) => ({ ...thing, off: onPicture(at, from) })).filter(({ off }) => off[1] > 0);
  const before = partitions.filter(([[ax, ay], [bx]]) => (ax === bx ? x < ax : y < ay)).map(([a, b]) => [onPicture(a, from), onPicture(b, from)] as const);
  return ({ aside, up }) => {
    if (leads.some(([right, below]) => covers(LEAD, aside - right, up + below))) return 1;
    if (over.some(({ off, top, half }) => Math.abs(aside - off[0]) < half && up < top - off[1])) return 1;
    // What stands so many tiles nearer to the viewer covers it when it is that much higher.
    const along = aside / WIDE / 2;
    for (let nearer = 0.25; nearer <= 2; nearer += 0.25) if (high(x + along + nearer, y - along + nearer) > up + 2 * nearer * RISE) return 1;
    const isBefore = before.some(([[ar, ab], [br, bb]]) => {
      const part = (aside - ar) / (br - ar);
      return part >= 0 && part <= 1 && up < partition.high - ab - (bb - ab) * part;
    });
    return isBefore ? partition.hides : 0;
  };
}
/** What of `seen` of a little one at a point of the floor is hidden from the viewer by one who stands at another. Of two in one row the one to the right counts as the nearer: one of them does cover the other. */
function coveredBy(other: Point, seen: SeenAt, from: Point): number {
  const [right, below] = [rightOf(other, from), belowOf(other, from)];
  // Asked for very often, and mostly of two who are too far apart for it.
  if (below < 0 || (below === 0 && right <= 0) || below >= LITTLE.top || Math.abs(right) >= LITTLE.head + FACE_HALF) return 0;
  return partOf(seen, ({ aside, up }) => Number(covers(LITTLE, aside - right, up + below)));
}

/** How many tiles more than straight across one walks to each tile from that of one of the four, over what is low and round what is not; where no way leads, the same for all, so that the nearest of them is still the nearest. */
function roundTo(room: RoomTemplate, { shuts }: Stands, [sx, sy]: Tile): (tile: Tile) => number {
  const { columns, rows } = gridOf(room);
  const free = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < columns && y < rows && !shuts(x, y);
  const steps = new Float64Array(columns * rows).fill(Infinity);
  steps[sy * columns + sx] = 0;
  // Whoever is reached by a shorter way later is looked at once more.
  for (let next: Tile[] = [[sx, sy]]; next.length > 0; ) {
    const after: Tile[] = [];
    for (const [x, y] of next) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!free(x + dx, y + dy) || (dx !== 0 && dy !== 0 && !(free(x + dx, y) && free(x, y + dy)))) continue;
          const long = steps[y * columns + x]! + Math.hypot(dx, dy);
          const key = (y + dy) * columns + x + dx;
          if (long >= steps[key]! - 1e-6) continue;
          steps[key] = long;
          after.push([x + dx, y + dy]);
        }
      }
    }
    next = after;
  }
  return ([x, y]) => {
    const walked = steps[y * columns + x]!;
    if (walked === Infinity) return columns + rows;
    const [long, short] = [Math.max(Math.abs(x - sx), Math.abs(y - sy)), Math.min(Math.abs(x - sx), Math.abs(y - sy))];
    return Math.max(0, walked - long - short * (Math.SQRT2 - 1));
  };
}

/** The points of the floor one can stand on without touching what stands beside it, on the tiles where one may. */
function standable(tiles: readonly Tile[]): Point[] {
  const free = new Set(tiles.map((tile) => numberOf(...tile)));
  return tiles.flatMap(([x, y]) =>
    ON_TILE.flatMap((dy) => ON_TILE.flatMap((dx): Point[] => ((dx === 0 && !free.has(numberOf(x - 1, y))) || (dy === 0 && !free.has(numberOf(x, y - 1))) || (dx === 0 && dy === 0 && !free.has(numberOf(x - 1, y - 1))) ? [] : [[x + dx, y + dy]]))),
  );
}

/** The places for the subagents of one of the four, by their numbers: what each costs with nobody else there, on which side of it that is, whether it is near enough for there to be room, and all of them with the cheapest first. */
type Likely = {
  readonly costs: Float64Array;
  readonly side: Int8Array;
  readonly near: Uint8Array;
  /** Put in order as far as they are asked for: those that cost little first, which is nearly always enough. */
  readonly order: number[];
  readonly later: number[];
  readonly beside: (point: Point) => number;
};
const SOON = 9;
/** What does not change as long as the room and the places of the four in it stay the same. */
type Ground = {
  readonly places: readonly Point[];
  /** The numbers of the places on a tile: from the one up to the other. */
  readonly on: (x: number, y: number) => readonly [from: number, to: number];
  /** What there is to say of a place whoever is sent there, asked for once, and only for those that come into question. */
  readonly seenAt: (i: number) => { readonly face: number; readonly costs: number };
  readonly likely: (one: Around) => Likely;
};
/** Kept for each room as it was last asked for: a helper comes or goes far more often than one of the four gets another place. */
const grounds = new WeakMap<RoomTemplate, { readonly as: string; readonly ground: Ground }>();
function groundOf(room: RoomTemplate, asked: readonly Around[]): Ground {
  const as = JSON.stringify(asked.map(({ vendor, at }) => [vendor, at]));
  const last = grounds.get(room);
  if (last?.as === as) return last.ground;
  const kinds = kindsIn(room);
  const { columns, rows } = gridOf(room);
  const open = openFloor(kinds, room);
  const doors = doorsOf(room).flatMap(({ before }) => before);
  const taken = [...doors, ...asked.map(({ at }) => tileOf(...at))];
  const tiles: Tile[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) if (open(x, y) && !taken.some((tile) => same(tile, [x, y]))) tiles.push([x, y]);
  const places = standable(tiles);
  const ranges = new Map<number, [number, number]>();
  for (const [i, [x, y]] of places.entries()) {
    const key = numberOf(Math.floor(x), Math.floor(y));
    const range = ranges.get(key);
    if (range === undefined) ranges.set(key, [i, i + 1]);
    else range[1] = i + 1;
  }
  const NONE = [0, 0] as const;
  const on: Ground['on'] = (x, y) => ranges.get(numberOf(x, y)) ?? NONE;
  const stands = whatStands(room);
  // Where each of the four is seen: one who sits is drawn up to its desk.
  const four = asked.map(({ at }) => drawnAt(room, at));
  const seen: { readonly face: number; readonly costs: number }[] = [];
  const known = new Map<Vendor, Likely>();
  const likely = ({ vendor, at }: Around): Likely => {
    const [middle, round] = [drawnAt(room, at), roundTo(room, stands, tileOf(...at))];
    const beside = (point: Point): number => rightOf(point, middle);
    const others = asked.filter((other) => other.vendor !== vendor).map((other) => other.at);
    const its = { costs: new Float64Array(places.length), side: new Int8Array(places.length), near: new Uint8Array(places.length), order: [] as number[], later: [] as number[], beside };
    for (const tile of tiles) {
      const detour = round(tile);
      const [first, end] = on(...tile);
      for (let i = first; i < end; i++) {
        const point = places[i]!;
        const [far, aside] = [between(point, at), beside(point)];
        const costs = far + 2 * Math.max(0, far - WITH) + ROUND * detour + (facesViewer(toward(point, at)) ? 0 : FROM_BEHIND) + (others.some((other) => between(point, other) < far) ? WITH_ANOTHER : 0) + (Math.abs(aside) < MIDDLE.half ? MIDDLE.costs : 0);
        its.costs[i] = costs;
        its.side[i] = Math.sign(aside);
        its.near[i] = Number(far <= ROOM.far && detour <= ROOM.round);
        (costs < SOON ? its.order : its.later).push(i);
      }
    }
    its.order.sort((a, b) => its.costs[a]! - its.costs[b]!);
    return its;
  };
  const ground: Ground = {
    places,
    on,
    seenAt(i) {
      if (seen[i] !== undefined) return seen[i];
      const hidden = behindThings(stands, places[i]!, four);
      const face = partOf(FACE, hidden);
      return (seen[i] = { face, costs: NO_FACE * face + NO_BODY * partOf(BODY, hidden) });
    },
    likely(one) {
      const its = known.get(one.vendor) ?? likely(one);
      known.set(one.vendor, its);
      return its;
    },
  };
  grounds.set(room, { as, ground });
  return ground;
}

/** Works out ahead what there is to know of the places in a room, when nothing else is to be done: the first helper then comes in without the room standing still for it. */
export function readySpots(room: RoomTemplate, four: Readonly<Record<Vendor, Point>>): void {
  const asked = VENDORS.map((vendor) => ({ vendor, at: four[vendor], count: 0 }));
  const { likely } = groundOf(room, asked);
  asked.forEach(likely);
}

/**
 * The places around each of the four for its subagents, the best first: close to it, on this side of what parts the room, and
 * where a face is seen and none of another is hidden. They go to its left and to its right in turn, as the viewer sees
 * it, for as long as there is room on both sides. Nobody stands on furniture, where one of the four has its place, right
 * before a door or where nobody can walk to; and none at the place of another, those included who are `there` already
 * and stay where they are.
 */
export function miniSpots(room: RoomTemplate, asked: readonly Around[], there: readonly Point[] = []): Readonly<Partial<Record<Vendor, readonly MiniSpot[]>>> {
  const wanted = asked.filter(({ count }) => count > 0);
  if (wanted.length === 0) return {};
  const { places, on, seenAt, likely } = groundOf(room, asked);
  /** How much of a face those who stand there already hide at each place, or it of theirs (`rows`: those in one row with it), and what that and their elbows cost: a place none can be sent to costs more than any other. */
  const [faces, rows, costs] = [new Float64Array(places.length), new Float64Array(places.length), new Float64Array(places.length)];
  const stand = (other: Point): void => {
    for (let y = Math.floor(other[1] - MEET); y <= other[1] + MEET; y++) {
      for (let x = Math.floor(other[0] - MEET); x <= other[0] + MEET; x++) {
        const [first, end] = on(x, y);
        for (let i = first; i < end; i++) {
          const point = places[i]!;
          const apart = between(point, other);
          if (apart > MEET) continue;
          const face = coveredBy(other, FACE, point) + coveredBy(point, FACE, other);
          const hides = belowOf(other, point) === 0 ? rows : faces;
          hides[i] = Math.max(hides[i]!, face);
          costs[i]! += apart < LEAST ? Infinity : NO_FACE * face + NO_BODY * (coveredBy(other, BODY, point) + coveredBy(point, BODY, other)) + ELBOWS.costs * Math.max(0, 1 - apart / ELBOWS.apart);
        }
      }
    }
  };
  there.forEach(stand);

  const sides = wanted.map((one) => {
    const its = likely(one);
    const on = (side: number): number => (one.has ?? []).filter((point) => Math.sign(its.beside(point)) === side).length;
    return { ...one, its, given: [] as MiniSpot[], /** How many it has to its left, straight before or behind it, and to its right. */ has: [on(-1), on(0), on(1)] };
  });
  // One after the other takes its best place, so that two who sit side by side share what is between them.
  for (let more = true; more; ) {
    more = false;
    for (const one of sides) {
      if (one.given.length >= one.count) continue;
      const { costs: alone, side, near, order, later } = one.its;
      const leans = one.has[2]! - one.has[0]!;
      // The second on a side may stand in one row with the first, close as they are; no more of them.
      const inRow = Math.min(one.has[0]!, one.has[2]!) < 2;
      let [best, least, even, evens] = [-1, Infinity, -1, Infinity];
      for (let k = 0; k < places.length; k++) {
        if (k === order.length) order.push(...later.splice(0).sort((a, b) => alone[a]! - alone[b]!));
        const i = order[k]!;
        // The best there is, and the best there is room at on the side that has fewer: neither can be found any more farther on.
        if (alone[i]! >= least && (leans === 0 || alone[i]! >= Math.min(evens, NEAR_MOST))) break;
        const isEven = near[i] === 1 && leans !== 0 && side[i] === -Math.sign(leans) && alone[i]! < evens;
        if (alone[i]! + costs[i]! >= (isEven ? evens : least)) continue;
        const its = seenAt(i);
        const all = alone[i]! + its.costs + costs[i]!;
        if (all < least) [best, least] = [i, all];
        if (isEven && Math.max(its.face, faces[i]!, inRow ? 0 : rows[i]!) <= ROOM.hidden && all < evens) [even, evens] = [i, all];
      }
      const to = even !== -1 ? even : best;
      if (to === -1) continue;
      const at = places[to]!;
      stand(at);
      one.given.push({ at, facing: toward(at, one.at) });
      one.has[side[to]! + 1]! += 1;
      more = true;
    }
  }
  return Object.fromEntries(sides.map(({ vendor, given }) => [vendor, given]));
}
/** Where on the floor one of the four is seen that has its place at a point: on a seat, as its seat has it. */
function drawnAt(room: RoomTemplate, at: Point): Point {
  const kinds = kindsIn(room);
  const seat = seatAt(kinds, room.pieces, ...tileOf(...at));
  return seat === null ? at : floorAt(...spotOf(kinds, room.pieces, { x: at[0], y: at[1], z: 0, seat: seat.id }));
}

/** On which side of one of the four, that has its place at `lead`, a point of the floor is as the viewer sees it: -1 to its left, 1 to its right. */
export const sideOf = (room: RoomTemplate, lead: Point, point: Point): number => Math.sign(rightOf(point, drawnAt(room, lead)));

/** The doors of the room: the point of the wall each has its middle at, and the free tiles right before it, the one before the middle first. */
function doorsOf(room: RoomTemplate): readonly { readonly middle: Point; readonly before: readonly Tile[] }[] {
  const kinds = kindsIn(room);
  const doors = room.pieces.filter((piece): piece is OnWall => 'wall' in piece && piece.kind === 'door');
  return doors.map((door) => {
    const { length } = kinds[door.kind]!.wall!;
    const middle: Point = door.wall === 'x0' ? [0, door.at + length / 2] : [door.at + length / 2, 0];
    const far = ([x, y]: Tile): number => Math.abs(door.wall === 'x0' ? y + 0.5 - middle[1] : x + 0.5 - middle[0]);
    return { middle, before: beforeDoor(door, length).filter(([x, y]) => !blockedAt(kinds, room, x, y)).sort((a, b) => far(a) - far(b)) };
  });
}

/** A way across the room as the points one walks through. Along each stretch only one of the two numbers changes. */
export type Way = readonly Point[];

/**
 * The way from a point of the floor over the middles of these tiles to another point: the first tile is the one it
 * begins on, the last the one it ends on. Between the middle of a tile and a point at its edge it turns on that tile, not
 * on the one beside it, where it would be too close to what stands next to that one.
 */
function walked(from: Point, tiles: readonly Tile[], to: Point): Way {
  const middles = tiles.map(middleOf);
  const way: Point[] = [from];
  const go = (point: Point): void => {
    const last = way.at(-1)!;
    if (Math.abs(last[0] - point[0]) > 1e-6 || Math.abs(last[1] - point[1]) > 1e-6) way.push(point);
  };
  /** Where one turns on the tile of `point`, on its way between that point and the middle of the tile next to it. */
  const turn = (point: Point, own: Point, next: Point): Point => (own[0] === next[0] ? [own[0], point[1]] : [point[0], own[1]]);
  if (middles.length < 2) go([from[0], to[1]]);
  else {
    go(turn(from, middles[0]!, middles[1]!));
    middles.slice(1, -1).forEach(go);
    go(turn(to, middles.at(-1)!, middles.at(-2)!));
  }
  go(to);
  return way;
}

/** One that walks goes round another that stands there: so far from the middle of a tile that one is on it, and so many tiles more at the most. */
const PAST = { near: 0.7, longer: 6 } as const;
/** So near to where one sets off or goes to, others are beside it: it goes in among them. */
const AMONG = 1.2;
/** The tiles of the way from one point of the floor to another, round those of the `others` that stand between. */
function tilesBetween(kinds: ReturnType<typeof kindsIn>, room: RoomTemplate, from: Point, to: Point, others: readonly Point[]): Tile[] | null {
  const standing = others.filter((at) => between(at, from) >= AMONG && between(at, to) >= AMONG);
  return findPathRound(kinds, room, tileOf(...from), tileOf(...to), (x, y) => standing.some((at) => between(at, middleOf([x, y])) < PAST.near), PAST.longer);
}

/**
 * The way from the door to a spot, round the `others` that stand there: from within the wall, through the nearest door from
 * which there is one. A room without a door is entered over its open edge, at the front. Null where nobody can come from anywhere.
 */
export function wayIn(room: RoomTemplate, spot: Point, others: readonly Point[] = []): Way | null {
  const kinds = kindsIn(room);
  const { columns, rows } = gridOf(room);
  const to = tileOf(...spot);
  const from = (starts: readonly (readonly [Point, Tile])[]): Way | null => {
    const ways = starts.flatMap(([outside, tile]) => {
      const path = tilesBetween(kinds, room, middleOf(tile), spot, others);
      return path === null ? [] : [{ path, way: walked(outside, [tile, ...path], spot) }];
    });
    return ways.length === 0 ? null : ways.reduce((a, b) => (b.path.length < a.path.length ? b : a)).way;
  };
  const throughDoor = doorsOf(room).flatMap(({ middle, before }): [Point, Tile][] => (before.length === 0 ? [] : [[middle, before[0]!]]));
  const overEdge = (): [Point, Tile][] => {
    const starts: [Point, Tile][] = [];
    for (let x = 0; x < columns; x++) if (!blockedAt(kinds, room, x, rows - 1)) starts.push([[x + 0.5, rows], [x, rows - 1]]);
    for (let y = 0; y < rows; y++) if (!blockedAt(kinds, room, columns - 1, y)) starts.push([[columns, y + 0.5], [columns - 1, y]]);
    // Not from every tile of the edge: the ones nearest where it is going to.
    const far = ([, [x, y]]: [Point, Tile]): number => Math.abs(x - to[0]) + Math.abs(y - to[1]);
    return starts.sort((a, b) => far(a) - far(b)).slice(0, 4);
  };
  return from(throughDoor) ?? from(overEdge());
}

/** The free floor of a room, and every point of it one can stand at: for as long as somebody hangs over it that is asked for with every frame. */
const floors = new WeakMap<RoomTemplate, { readonly open: ReturnType<typeof openFloor>; readonly points: readonly Point[] }>();
function floorOf(room: RoomTemplate): { readonly open: ReturnType<typeof openFloor>; readonly points: readonly Point[] } {
  const known = floors.get(room);
  if (known !== undefined) return known;
  const open = openFloor(kindsIn(room), room);
  const { columns, rows } = gridOf(room);
  const tiles: Tile[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) if (open(x, y)) tiles.push([x, y]);
  const floor = { open, points: standable(tiles) };
  floors.set(room, floor);
  return floor;
}

/**
 * Where one comes down that is let go over a point of the floor: right there, or else at the nearest point where nothing
 * stands, from where it can walk back, and as far from each of the `others` as is said of that one.
 */
export function landingAt(room: RoomTemplate, over: Point, others: readonly { readonly at: Point; readonly apart: number }[]): Point {
  const { open, points } = floorOf(room);
  const isFree = (point: Point): boolean => others.every(({ at, apart }) => between(point, at) >= apart);
  const [x, y] = tileOf(...over);
  if (open(x, y)) {
    // Not with half of itself in what stands beside it.
    const clear = (at: number, tile: number, before: boolean, after: boolean): number => Math.min(tile + (after ? 1 : 1 - HALF), Math.max(tile + (before ? 0 : HALF), at));
    const right: Point = [clear(over[0], x, open(x - 1, y), open(x + 1, y)), clear(over[1], y, open(x, y - 1), open(x, y + 1))];
    if (isFree(right)) return right;
  }
  // The nearest that is free, or with none the nearest of all; who is there is only asked for what is nearer than the best so far.
  const nearest = (may: (point: Point) => boolean): Point | null =>
    points.reduce<{ readonly at: Point | null; readonly far: number }>((best, at) => (between(at, over) < best.far && may(at) ? { at, far: between(at, over) } : best), { at: null, far: Infinity }).at;
  return nearest(isFree) ?? nearest(() => true) ?? over;
}

/** The way from where one is to another place in the room, round the `others` that stand there; null where there is none. */
export function wayTo(room: RoomTemplate, from: Point, to: Point, others: readonly Point[] = []): Way | null {
  const path = tilesBetween(kindsIn(room), room, from, to, others);
  return path === null ? null : walked(from, [tileOf(...from), ...path], to);
}
