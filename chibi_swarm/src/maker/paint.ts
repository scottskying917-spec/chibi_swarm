import { LOOK_BYTES_MOST, type HandSlot, type LookSlot, type NewPicture } from '../contracts/looks.ts';
import type { Drawing, Piece, View, WalkSheet, Whole } from './painter.ts';
import { figure, get, ROOM, type Drawable, type Figure } from './shelf.ts';
import type { Made } from './wearing.ts';

/** What a helper draws (`paint.worker.ts`). Nothing in here runs on the page. */

type Canvas = OffscreenCanvas;
type Pen = OffscreenCanvasRenderingContext2D;
/** The pen of a canvas that was drawn on before is the one it has. */
const penOf = (canvas: Canvas): Pen => canvas.getContext('2d', { willReadFrequently: true })!;
function blank(width: number, height: number, how?: CanvasRenderingContext2DSettings): { readonly canvas: Canvas; readonly pen: Pen } {
  const canvas = new OffscreenCanvas(width, height);
  return { canvas, pen: canvas.getContext('2d', how)! };
}
const dotsOf = (canvas: Canvas): ImageData => penOf(canvas).getImageData(0, 0, canvas.width, canvas.height);

export function whole(look: Made, as: Drawing): Whole {
  const drawn = figure(look, as);
  const { middle, ground } = drawn;
  // Much of it is empty, and many of them are kept.
  const box = boxOf(drawn);
  return { picture: cut(drawn, box, { willReadFrequently: true }).transferToImageBitmap(), x: box[0], y: box[1], middle, ground };
}

// ---------- small pictures ----------

/** So much finer than it is shown is a small picture drawn. */
const FINER = 1.9;
export function small(look: Drawable, { box: [x, y, w, h = w], px, as }: Piece): ImageBitmap {
  const fine = Math.max(1, Math.min(4, Math.ceil((px * FINER) / w)));
  const { large } = figure(look, { ...as, size: 1, quality: fine, large: true, tidy: false });
  const sheet = (width: number) => {
    const one = blank(width, Math.round((width * h) / w));
    one.pen.imageSmoothingQuality = 'high';
    return one;
  };
  // Halved until it is small enough: in one step the thin lines would break up.
  let width = px;
  while (width * 2 <= w * fine * 1.02) width *= 2;
  let { canvas, pen } = sheet(width);
  pen.drawImage(large!, (x + ROOM.x) * fine, (y + ROOM.y) * fine, w * fine, h * fine, 0, 0, canvas.width, canvas.height);
  while (width > px) {
    width /= 2;
    const next = sheet(width);
    next.pen.drawImage(canvas, 0, 0, next.canvas.width, next.canvas.height);
    ({ canvas, pen } = next);
  }
  return canvas.transferToImageBitmap();
}

/** So far apart are two dots that are told to differ, and with so many it is clear that a thing is seen. */
const DIFFERS = 40;
const CLEARLY_SEEN = 20;
/** In how many dots each of the others differs from the look, at the most, seen in these ways: none where a colour is hidden under something. */
export function seen(look: Made, others: readonly Made[], views: readonly View[]): readonly number[] {
  const most = others.map(() => 0);
  for (const view of views) {
    const drawn = (one: Made): Uint8ClampedArray => dotsOf(figure(one, { pose: 'stand', gesture: 2, view, size: 1, quality: 1, tidy: false })).data;
    const its = drawn(look);
    others.forEach((other, i) => {
      if (most[i]! > CLEARLY_SEEN) return;
      const dots = drawn(other);
      let count = 0;
      for (let at = 0; at < its.length; at += 4) if (Math.abs(its[at]! - dots[at]!) + Math.abs(its[at + 1]! - dots[at + 1]!) + Math.abs(its[at + 2]! - dots[at + 2]!) > DIFFERS) count++;
      most[i] = Math.max(most[i]!, count);
    });
  }
  return most;
}

// ---------- the pictures of a look of the app ----------

/*
 * Where a figure stands. The app shows every picture (402 / (bottom - top)) times as large, puts `middle` over the spot
 * and `bottom` on the ground. So the same measure is written for every picture, from the crown of the head to the
 * soles, whatever is over the crown (ears, a hat, an arm): then the head is as large and in the same place in each of
 * them, and none has to be set right. Without ears that is the size of Claude, whose head reaches as high.
 */
const TALL = 402.2;
const SOLE = 0.6;
/** The square the app draws every pose in, and the ground in it. */
const CELL = 480;
const GROUND = 441;
const SCALE = 402 / TALL;

type Box = readonly [left: number, top: number, right: number, bottom: number];
/** Where in a picture there is something. */
function boxOf(canvas: Canvas): Box {
  const { width, height, data } = dotsOf(canvas);
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y++) {
    const row = y * width * 4 + 3;
    let [from, to] = [0, width];
    while (from < width && data[row + from * 4]! <= 2) from++;
    if (from === width) continue;
    while (data[row + (to - 1) * 4]! <= 2) to--;
    left = Math.min(left, from);
    right = Math.max(right, to);
    top = Math.min(top, y);
    bottom = y + 1;
  }
  if (right <= left) throw new Error('nothing was drawn');
  return [left, top, right, bottom];
}
function cut(from: Canvas, [left, top, right, bottom]: Box, how?: CanvasRenderingContext2DSettings): Canvas {
  const { canvas, pen } = blank(right - left, bottom - top, how);
  pen.drawImage(from, -left, -top);
  return canvas;
}

type Measured = Pick<NewPicture, 'middle' | 'top' | 'bottom' | 'fit'> & { readonly canvas: Canvas };

type Way = 'dl' | 'dr';
type Who = 'near' | 'far';
/*
 * At the keys. The app shows `type0` behind the desk and lays the hands over the desk and the keyboard, each a picture
 * by itself, down or up. So that nobody has four arms, both are one drawing here: the figure has its arms on the keys
 * already, and a hand is a piece of that very arm, from above the elbow on, which runs out over the same arm
 * underneath. What is worn makes no difference to where it lies.
 *
 * Places in the figure's own space (0..317 by 0..403, facing left; the far arm is the one at the left). They were found
 * in the room of the app, on its keyboards; facing right has places of its own.
 */
type Joint = readonly [x: number, y: number, along: number];
type Reach = { readonly elbow: readonly Joint[]; readonly wrist: readonly [x: number, y: number]; readonly end: number };
const ARMS: Readonly<Record<Way, Readonly<Record<Who, Reach>>>> = {
  dl: {
    far: { elbow: [[88, 227, 0.5], [82, 238, 1.05]], wrist: [66, 241], end: 2.7 },
    near: { elbow: [[204, 238, 0.55], [197, 261, 1.05], [184, 266, 1.3]], wrist: [155, 266], end: 2.92 },
  },
  dr: {
    far: { elbow: [[88, 227, 0.5], [81, 238, 1.05]], wrist: [62, 240], end: 2.76 },
    near: { elbow: [[204, 240, 0.55], [198, 264, 1.05], [184, 270, 1.3]], wrist: [150, 271], end: 2.96 },
  },
};
/** A hand that is up is turned at its wrist, and a sleeve stays where it is, over the same sleeve. */
const LIFT = 0.44;
/** A sleeve that ends here or later reaches the wrist. */
const WHOLE_ARM = 1.95;

function armAt(look: Made, way: Way, who: Who, isUp: boolean): object {
  const isNear = who === 'near';
  const isLong = (get('top', look.top.id)?.sleeves?.to ?? 0) >= WHOLE_ARM;
  // A bare arm goes along a little, so that nothing breaks off at the wrist.
  const goesAlong = isUp && !isLong;
  const { elbow, wrist: [x, y], end } = ARMS[way][who];
  return {
    p: [isNear ? [199, 213, 0] : [97, 213, 0], ...elbow, [x, y - (goesAlong ? 4 : 0), 2]],
    endA: end + (goesAlong ? 0.36 : 0),
    turn: isUp && !goesAlong ? LIFT : 0,
    hand: `key${isNear ? 'N' : 'F'}${isUp ? 1 : 0}`,
    bulge: 3,
    off: 0,
    sh: isNear ? [-4, -7] : [-3, -5],
    handSize: isNear ? 1.12 : 1.06,
    plain: !isNear,
  };
}
type Arms = { readonly far?: object; readonly near?: object };
/** The figure with these arms in place of those of the pose; one that is not given is not there. */
const typing = (look: Drawable, way: Way, arms: Arms, more: Drawing = {}): Figure => figure(look, { pose: 'type0', view: way, marks: false, arms: { far: null, near: null, ...arms }, ...more });
const atKeys = (look: Made, way: Way): Arms => ({ far: armAt(look, way, 'far', false), near: armAt(look, way, 'near', false) });

/** One picture of the figure with its measure. */
function standing(look: Made, slot: LookSlot): Measured {
  const [pose, view] = slot.split('@') as [string, View];
  const drawn = pose === 'type0' ? typing(look, view as Way, atKeys(look, view as Way)) : figure(look, { pose, view, marks: false });
  const { middle, ground } = drawn;
  const [x0, y0, x1, y1] = boxOf(drawn);
  const crown = ground + SOLE - TALL;
  const left = Math.min(x0, Math.floor(middle));
  const top = Math.floor(Math.min(y0, crown));
  const canvas = cut(drawn, [left, top, Math.max(x1, Math.ceil(middle)), Math.ceil(Math.max(y1, ground + SOLE))]);
  return { canvas, middle: middle - left, top: crown - top, bottom: ground + SOLE - top, fit: { size: 1, x: 0, y: 0 } };
}

/** Where the app lays the middle of each hand in its square, and how wide it takes it to be (`HANDS_AT` of `typing-hands.ts`, which the test holds this to). */
export const HANDS_AT: Readonly<Record<HandSlot, readonly [x: number, y: number, wide: number]>> = {
  'handl0@dl': [149.9, 271.3, 95],
  'handr0@dl': [242.1, 290.5, 101],
  'handl1@dl': [148.4, 265.5, 99],
  'handr1@dl': [241.0, 286.0, 103],
  'handl0@dr': [237.9, 301.4, 118],
  'handr0@dr': [333.3, 269.7, 89],
  'handl1@dr': [235.0, 298.3, 113],
  'handr1@dr': [334.6, 265.3, 89],
};
/** Two dots that differ by less are the same. */
const SAME = 18;
/** What hangs before the arms at the keys: locks, ribbons, long ears. It is told by leaving it out: what is then another picture is of it. */
function hangsBefore(look: Made, way: Way): Canvas {
  const all = typing(look, way, atKeys(look, way));
  const without = typing({ ...look, hair: { ...look.hair, side: null }, ears: null, head: [], face: [] }, way, atKeys(look, way));
  const its = dotsOf(all);
  const other = dotsOf(without).data;
  const { data } = its;
  for (let i = 0; i < data.length; i += 4) {
    const apart = Math.abs(data[i]! - other[i]!) + Math.abs(data[i + 1]! - other[i + 1]!) + Math.abs(data[i + 2]! - other[i + 2]!) + Math.abs(data[i + 3]! - other[i + 3]!);
    if (apart < SAME) data[i + 3] = 0;
  }
  const { canvas, pen } = blank(all.width, all.height);
  pen.putImageData(its, 0, 0);
  return canvas;
}
/** Where a hand's picture begins on its arm, above the elbow, and which way it comes in from there: softly, for under it is the same arm. */
const BEGINS = {
  near: { from: [210, 228], to: [204, 237] },
  far: { from: [98, 220], to: [92, 223] },
} as const;
const isHand = (slot: LookSlot): slot is HandSlot => slot.startsWith('hand');

/** `before`: what hangs before the arms, by the way it faces, kept from one hand to the next. */
function handOf(look: Made, slot: HandSlot, before: Map<Way, Canvas>): Measured {
  const way = slot.slice(-2) as Way;
  const isTurned = way === 'dr';
  const who: Who = (slot[4] === 'r') !== isTurned ? 'near' : 'far';
  const drawn = typing(look, way, { [who]: armAt(look, way, who, slot[5] === '1') }, { only: 'arms' });
  const pen = drawn.getContext('2d')!;
  // Nothing hangs before the far arm.
  if (who === 'near') {
    let hangs = before.get(way);
    if (hangs === undefined) before.set(way, (hangs = hangsBefore(look, way)));
    pen.globalCompositeOperation = 'source-atop';
    pen.drawImage(hangs, 0, 0);
  }
  const inPicture = ([x, y]: readonly [number, number]): [number, number] => [isTurned ? ROOM.w - x - ROOM.x : x + ROOM.x, y + ROOM.y];
  const { from, to } = BEGINS[who];
  const softly = pen.createLinearGradient(...inPicture(from), ...inPicture(to));
  softly.addColorStop(0, '#0000');
  softly.addColorStop(1, '#000');
  pen.globalCompositeOperation = 'destination-in';
  pen.fillStyle = softly;
  pen.fillRect(0, 0, drawn.width, drawn.height);
  pen.globalCompositeOperation = 'source-over';

  const box = boxOf(drawn);
  const canvas = cut(drawn, box);
  const { width: w, height: h } = canvas;
  const [x, y, wide] = HANDS_AT[slot];
  // The app lays the middle of the picture at that place and as wide as that, times `fit`: it is to lie where it lies in the figure.
  const fit = { size: (w * SCALE) / wide, x: CELL / 2 + (box[0] + w / 2 - drawn.middle) * SCALE - x, y: GROUND + (box[1] + h / 2 - drawn.ground - SOLE) * SCALE - y };
  return { canvas, middle: w / 2, top: 0, bottom: h, fit };
}

const QUALITY = 0.94;
async function kept({ canvas, fit, ...measure }: Measured): Promise<NewPicture> {
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: QUALITY });
  if (blob.type !== 'image/webp' || blob.size > LOOK_BYTES_MOST) throw new Error('the picture cannot be written');
  const isSet = fit.size !== 1 || fit.x !== 0 || fit.y !== 0;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height, ...measure, fit, ...(isSet ? { came: { ...fit } } : {}) };
}

/** Pictures of a look as the app keeps them. The near hands of one way are drawn sooner together. */
export async function slotPictures(look: Made, slots: readonly LookSlot[]): Promise<readonly NewPicture[]> {
  const before = new Map<Way, Canvas>();
  const pictures: NewPicture[] = [];
  for (const slot of slots) pictures.push(await kept(isHand(slot) ? handOf(look, slot, before) : standing(look, slot)));
  return pictures;
}

// ---------- a stride ----------

/** So many steps make a stride: of the four the one that takes its time has more than sixty a second that way. */
const STEPS = 48;
const ACROSS = 8;
/** So large they are drawn: 290 dots from the crown to the soles, twice what the room shows on most screens. */
const AS_LARGE = 0.72;
/** Room around each of them, for its neighbours are not to be seen at its edge when the sheet is made smaller. */
const APART = 4;
/** What hangs swings back and forth once in a stride. */
const SWING = 0.9;

export async function walkSheet(look: Made, view: View): Promise<WalkSheet> {
  const drawn = Array.from({ length: STEPS }, (_, i) => figure(look, { pose: 'walk0', view, marks: false, stride: (4 * i) / STEPS, sway: SWING * Math.cos((2 * Math.PI * i) / STEPS), size: AS_LARGE, quality: 2 }));
  const boxes = drawn.map(boxOf);
  const { middle, ground } = drawn[0]!;
  const [left, top] = [0, 1].map((side) => Math.min(...boxes.map((box) => box[side]!)) - APART) as [number, number];
  const [w, h] = [Math.max(...boxes.map((box) => box[2])) + APART - left, Math.max(...boxes.map((box) => box[3])) + APART - top];
  const { canvas, pen } = blank(w * ACROSS, h * Math.ceil(STEPS / ACROSS), { willReadFrequently: true });
  drawn.forEach((one, i) => pen.drawImage(one, (i % ACROSS) * w - left, Math.floor(i / ACROSS) * h - top));
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: QUALITY });
  const soles = ground + SOLE * AS_LARGE - top;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), steps: STEPS, across: ACROSS, w, h, middle: middle - left, top: soles - TALL * AS_LARGE, bottom: soles };
}
