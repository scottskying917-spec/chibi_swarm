import type { GivenPicture, KeptDrawing } from '../../contracts/drawing.ts';
import { HAND_SLOTS, type Look, type LookPicture, type LookSlot } from '../../contracts/looks.ts';
import { cornerOf, cutTwo, type Dots } from '../../domain/cut-out.ts';
import { splitSheet } from '../../domain/split-sheet.ts';
import { besideFace, headBeside, isLow, middleOf, setRight, shownFor, standingFor, type HeadBeside } from '../../domain/head-size.ts';
import { facesWrong, feetStay, headMiddle, small, steady } from '../../domain/look-alike.ts';
import { seated, seatedIn, type Seen } from '../../domain/sitting-size.ts';
import { BODY_TALL, drawnPicture, lookPicture } from '../../domain/looks.ts';
import { gridOf, placesFor, strideIn } from '../../domain/pose-sheets.ts';
import { acrossOf, isBack, isHand, isSitting } from '../../domain/pose-words.ts';
import { HAND_LEAST, handsWrong, layHands, wideAt, type CutHand } from '../../domain/typing-hands.ts';
import { appLink, ask } from '../app-link.ts';
import { pictures, type BuiltIn } from '../built-in.ts';
import { roomLooks } from '../room-stage.ts';
import { inSheet, laidInSheet, together, turnedOver, type Laid } from './drawing.ts';
import { drawnAfter, exampleOf } from './example.ts';
import { createPosing, type Figure } from './posing.ts';
import { openPicture, readDots, tryCut, written, type Trial } from './take-in.ts';
import { pageTrip } from './the-page-trip.ts';
import { took } from './took.ts';

/** The poses of the four as a pattern: those of the one that holds itself the straightest, so that what the character does with them is its own. */
const PATTERN = 'claude';
/** The pattern these are drawn after: the character's own the other way round (`across`), or else the app's. */
function patternFor(images: BuiltIn, look: Look, slots: readonly LookSlot[], across: LookSlot | null): Promise<GivenPicture | null> {
  if (across !== null) return turnedOver(lookPicture(look.pictures[across]!.file));
  if (slots.every(isHand)) return laidInSheet(handPattern(images), gridOf(placesFor(slots)).columns);
  const patterns = slots.map((slot) => `./${images[`${drawnAfter(PATTERN, slot)}-${slot}`]!.file}`);
  return patterns.length === 1 ? together(patterns) : inSheet(patterns, gridOf(slots.length).columns);
}

/** Where the character of a look is seen best for this pose, and whether it faces right there. */
function characterAt(look: Look, drawings: readonly KeptDrawing[], to: LookSlot, but: ReadonlySet<LookSlot>): { readonly address: string; readonly toRight: boolean } {
  const drawing = drawings.find(({ id }) => id === look.from?.drawing);
  const { slot, isDrawing, toRight } = shownFor(look, to, drawing !== undefined, but);
  return { address: isDrawing ? drawnPicture(drawing!.drawn) : lookPicture(look.pictures[slot]!.file), toRight };
}
/** The character from behind, for one that is to be drawn so: as it faces, if that is there, else the other way. */
function backOf(look: Look, slot: LookSlot): LookPicture | undefined {
  const [as, other] = slot.endsWith('@ur') ? (['stand@ur', 'stand@ul'] as const) : (['stand@ul', 'stand@ur'] as const);
  return (slot === as ? undefined : look.pictures[as]) ?? look.pictures[other];
}

/** A sheet is opened as finely as it comes at the most, so that each figure in it is as fine as one by itself. */
const SHEET_SIDE = 2400;
/** The figures in what was drawn, still in their own frames, or why there is none in a place. */
async function trialsIn(drawn: Uint8Array<ArrayBuffer>, count: number): Promise<readonly (Trial | Extract<Figure, string>)[]> {
  const { rows, columns } = gridOf(count);
  const dots = await openPicture(new Blob([drawn]), count === 1 ? undefined : SHEET_SIDE);
  if (typeof dots === 'string') return new Array<typeof dots>(count).fill(dots);
  if (count === 1) return [tryCut(dots, [])];
  // The corner of the whole is that of the last.
  return splitSheet(dots, rows, columns).map((piece, i) => (typeof piece === 'string' ? piece : tryCut(piece, [], i === count - 1 ? cornerOf(dots) : 0)));
}
const seenIn = ({ dots, cut: { box, top, bottom } }: Trial): Seen => ({ dots, at: { left: box.x, right: box.x + box.w, top: box.y + top, bottom: box.y + bottom } });
const smallOf = ({ dots, at }: Seen): Dots => small(dots, at);
/**
 * Lets the page breathe: each look at a picture takes a moment of its own time. By a message and not by a timer: where the
 * window is put away, and that is what one does while it is drawn, twenty timers after one another take 13 s (measured).
 */
const breath = (): Promise<void> =>
  new Promise((settle) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      settle();
    };
    port2.postMessage(null);
  });

/** The figure in one of a look's pictures; null where that cannot be read. */
export async function seenAt(look: Look, slot: LookSlot): Promise<Seen | null> {
  const its = look.pictures[slot]!;
  const dots = await readDots(its.file).catch(() => null);
  return dots === null ? null : { dots, at: { left: 0, right: its.w, top: its.top, bottom: its.bottom } };
}
/** Another picture of the figure from the same side, standing, by which it is told which way it faces; null where there is none, or where it hangs or reels and faces nowhere. */
async function likeness(look: Look, slot: LookSlot): Promise<{ readonly seen: Seen; readonly same: boolean } | null> {
  if (/^(held|dizzy)/.test(slot)) return null;
  // Before all by the one the look was made with, if it was drawn: of that one it is known which way it faces.
  const sides: readonly LookSlot[] = isBack(slot) ? ['stand@ul', 'stand@ur'] : [...(look.from === undefined ? [] : [look.from.slot]), 'stand@dl', 'stand@dr'];
  const by = sides.find((side) => side !== slot && look.pictures[side] !== undefined);
  if (by === undefined) return null;
  const seen = await seenAt(look, by);
  return seen === null ? null : { seen, same: by.at(-1) === slot.at(-1) };
}
/** Whether the two that stand in a look plainly face each its own way: then their places say which way that is, though nobody knows what the look was made of. */
async function facesTold(look: Look): Promise<boolean> {
  if (look.pictures['stand@dl'] === undefined || look.pictures['stand@dr'] === undefined) return false;
  const [left, right] = await Promise.all([seenAt(look, 'stand@dl'), seenAt(look, 'stand@dr')]);
  return left !== null && right !== null && facesWrong(smallOf(left), { of: smallOf(right), same: true });
}
/** So many times as tall as the one standing one that sits is to be shown, by itself; null where there is no telling. */
export async function seatedAt(one: Seen, look: Look, slot: LookSlot): Promise<number | null> {
  const like = await likeness(look, slot);
  return like === null ? null : seated(one, like.seen, like.same).size;
}
/** How large the head of a figure is beside that of the one standing in the look, both shown as they are to be; `shown`: so many times as tall as the picture that shows the look; `low`: as `isLow` says. */
export async function headIn(one: Seen, look: Look, slot: LookSlot, shown: number, low = isLow(slot, shown)): Promise<HeadBeside | null> {
  const by = standingFor(look, slot);
  const stands = by === null ? null : await seenAt(look, by);
  if (by === null || stands === null) return null;
  return headBeside(one, stands, { same: by.at(-1) === slot.at(-1), back: isBack(slot), low, shown: shown / besideFace(look, by), rest: breath });
}

/** The hands at the keys in what was drawn, two in each place: each by itself, laid where the keys are, and told whether it types. */
async function handsIn(drawn: Uint8Array<ArrayBuffer>): Promise<readonly Figure[]> {
  const all = <T extends string>(why: T): readonly T[] => new Array<T>(HAND_SLOTS.length).fill(why);
  const { rows, columns } = gridOf(placesFor(HAND_SLOTS));
  const dots = await openPicture(new Blob([drawn]), SHEET_SIDE);
  if (typeof dots === 'string') return all(dots);
  const hands: CutHand[] = [];
  for (const [i, piece] of splitSheet(dots, rows, columns).entries()) {
    await breath();
    const two = typeof piece === 'string' ? piece : cutTwo(piece, i === rows * columns - 1 ? cornerOf(dots) : 0, HAND_LEAST);
    if (typeof two === 'string') return all(two);
    hands.push(...two);
  }
  const [fits, wrong] = [layHands(hands), handsWrong(hands)];
  return Promise.all(
    hands.map(async (hand, i) => {
      const [slot, fit] = [HAND_SLOTS[i]!, fits[i]!];
      const picture = await written(hand, wideAt(slot, fit) / hand.cut.box.w);
      return picture === null ? 'unreadable' : { picture, doubt: wrong[i]!, size: 1, fit };
    }),
  );
}

/** So much farther from the middle each of the two is laid than it is at the keys: sleeves are wider than those of the pattern, and two that touch are one thing. */
const APART = 16;
/** The app's own hands at the keys as a pattern: a way and whether they are down or up in each place, the two as they lie to each other, but for a gap between them. */
function handPattern(images: BuiltIn): readonly (readonly Laid[])[] {
  return (['dl', 'dr'] as const).flatMap((way) => {
    const four = HAND_SLOTS.filter((slot) => slot.endsWith(way)).map((slot) => exampleOf(images, drawnAfter(PATTERN, slot), slot)!);
    const middle = (from: 'ox' | 'oy', long: 'w' | 'h'): number => (Math.min(...four.map(({ art }) => art[from])) + Math.max(...four.map(({ art }) => art[from] + art[long]))) / 2;
    const [x, y] = [middle('ox', 'w'), middle('oy', 'h')];
    const laid = four.map(({ src, art }, i) => ({ src, x: art.ox - x + (i % 2 === 0 ? -APART : APART), y: art.oy - y, w: art.w, h: art.h }));
    return [laid.slice(0, 2), laid.slice(2)];
  });
}

/** The figures cut out of what was drawn, each with what is doubtful of it. */
async function figuresIn(drawn: Uint8Array<ArrayBuffer>, look: Look, slots: readonly LookSlot[]): Promise<readonly Figure[]> {
  if (slots.every(isHand)) return handsIn(drawn);
  const trials = await trialsIn(drawn, slots.length);
  const smalls = trials.map((trial) => (typeof trial === 'string' ? null : smallOf(seenIn(trial))));
  const isStride = strideIn(slots) !== null;
  const [first, passing, other] = smalls;
  const stays = isStride && first && passing && other ? feetStay([first, passing, other]) : false;
  const laid = isStride && trials.every((trial): trial is Trial => typeof trial !== 'string') ? steady(trials.map(({ cut }, i) => ({ middle: cut.middle, head: (headMiddle(smalls[i]!) * cut.box.w) / smalls[i]!.width, tall: cut.bottom - cut.top }))) : null;
  const doubts: Exclude<Figure, string>['doubt'][] = [];
  /** Of those that sit: how large, as far as that can be told of each. */
  const sizes = new Map<number, number | null>();
  for (const [i, trial] of trials.entries()) {
    if (typeof trial === 'string') continue;
    await breath();
    const like = await likeness(look, slots[i]!);
    const sits = like !== null && isSitting(slots[i]!) ? seated(seenIn(trial), like.seen, like.same) : null;
    const isWrong = like !== null && (sits !== null ? sits.wrong : facesWrong(smalls[i]!, { of: smallOf(like.seen), same: like.same }));
    if (isSitting(slots[i]!)) sizes.set(i, sits?.size ?? null);
    doubts[i] = stays ? 'feet' : isWrong ? 'facing' : trial.cut.short ? 'short' : null;
  }
  // One of which there is no telling is as large as another that sits.
  const known = [...sizes.values()].find((size) => size !== null) ?? seatedIn(look);
  const shown = trials.map((_, i) => laid?.[i]!.size ?? (sizes.has(i) ? (sizes.get(i) ?? known) : 1));
  // Whoever draws does not keep the head to one shape from one picture to the next: each is set right by the one standing, and a stride as one.
  const heads: (HeadBeside | null)[] = [];
  for (const [i, trial] of trials.entries()) heads.push(typeof trial === 'string' ? null : await headIn(seenIn(trial), look, slots[i]!, shown[i]!));
  const whole = isStride ? setRight(middleOf(heads)) : null;
  return Promise.all(
    trials.map(async (trial, i): Promise<Figure> => {
      if (typeof trial === 'string') return trial;
      const { size, wider } = whole ?? setRight(heads[i]!);
      const { top, bottom } = trial.cut;
      const picture = await written(laid === null ? trial : { ...trial, cut: { ...trial.cut, middle: laid[i]!.middle } }, BODY_TALL / (bottom - top), wider);
      return picture === null ? 'unreadable' : { picture, doubt: doubts[i]!, size: shown[i]! * size };
    }),
  );
}

/** The one look whose poses are being drawn, if there is one. */
export const posing = createPosing({
  ask,
  now: Date.now,
  took: (vendor, ms) => took.tell('poses', vendor, ms),
  look: (id) => appLink.state()?.looks.find((one) => one.id === id),
  async given(look, slots, but) {
    const images = await pictures();
    const back = slots.filter(isBack).map((slot) => backOf(look, slot)).find((one) => one !== undefined);
    const { address, toRight } = characterAt(look, appLink.state()?.drawings ?? [], slots[0]!, but);
    const across = acrossOf(look, slots[0]!, but);
    const [pose, character] = await Promise.all([patternFor(images, look, slots, across), together([address, ...(back === undefined ? [] : [lookPicture(back.file)])])]);
    return pose === null || character === null ? null : { pose, character, seen: { fromBehind: back !== undefined, toRight, across: across !== null } };
  },
  cut: figuresIn,
  facesTold,
  page: { go: (goes) => pageTrip.go({ ...goes, whose: 'looks' }), stop: () => pageTrip.stop('looks'), isTaken: () => pageTrip.state().trip !== null },
  put: () => void roomLooks.lookAgain(),
});
