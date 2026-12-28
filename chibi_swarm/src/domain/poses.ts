import type { Vendor } from '../contracts/activity.ts';
import { Characters } from '../contracts/office-data.ts';
import data from '../data/characters.json' with { type: 'json' };
import { MOOD_SHOWS, type Mood } from './character.ts';

/**
 * Which picture shows a character. Ported from the approved sample, which has two ways. Its ordinary way is the one
 * the owner approved, and the one the app's own characters go by (`shownAs`). In it the sample shows a picture that
 * faces right, when there is none, by flipping the one that faces left; here a picture is never flipped (the owner's
 * rule), and the character does what the sample's other way does: its experiment with fewer pictures, where a
 * character takes another pose that has a picture for the way it faces and acts the rest out (`shownWithFew`). The
 * sample's own answers, in its ordinary way and with only a few pictures, are the test material.
 */

const parsed = Characters.parse(data);
/** The four characters' own ways of moving and talking. */
export const CHARACTERS = parsed.characters;
export const POSE_CELL = parsed.poses.cell;

/** The four ways a figure is seen: from the front facing down-left or down-right, from behind facing up-left or up-right. */
export type View = 'dl' | 'dr' | 'ul' | 'ur';
/** The view of one who faces along an axis of the room. */
export const VIEW_FACING = { 'y+': 'dl', 'x+': 'dr', 'x-': 'ul', 'y-': 'ur' } as const satisfies Record<string, View>;

/** A stride is four frames: left foot, standing, right foot, standing. A character that plants its feet stays longer on each foot. */
export function walkStep(vendor: Vendor, strides: number): 0 | 1 | 2 | 3 {
  const part = strides % 1;
  const planted = CHARACTERS[vendor].gait.dwell / 2;
  return part < 0.25 + planted ? 0 : part < 0.5 ? 1 : part < 0.75 + planted ? 2 : 3;
}

/**
 * The same for one that is drawn anywhere in its stride: how far round the four it is, from 0 to 4, at 0, 1, 2 and 3 each
 * of them. One that plants its feet is a little slower there.
 */
export function strideAt(vendor: Vendor, strides: number): number {
  const part = strides % 1;
  return 4 * part - ((2 * CHARACTERS[vendor].gait.dwell) / Math.PI) * Math.sin(4 * Math.PI * part);
}

/** Picked up for so many seconds: some change to their second look after a while and keep it, the others kick all the while. */
export function heldPose(vendor: Vendor, seconds: number): 'held' | 'held2' {
  const after = CHARACTERS[vendor].held;
  if (after !== null) return seconds > after ? 'held2' : 'held';
  return seconds > 0.9 && Math.floor(seconds * 3) % 2 === 1 ? 'held2' : 'held';
}

/** The pose so many seconds into a run of poses, each lasting its own time and the last until something else happens. */
export function poseAfter(steps: readonly { pose: string; seconds: number | null }[], seconds: number): string {
  let [i, left] = [0, seconds];
  // The last step has no length.
  while (steps[i]!.seconds !== null && left >= steps[i]!.seconds!) left -= steps[i++]!.seconds!;
  return steps[i]!.pose;
}

/** So many seconds after a failure: each character goes through its own poses, and stays in the last. */
export const oopsPose = (vendor: Vendor, seconds: number): string => poseAfter(CHARACTERS[vendor].oops, seconds);

/**
 * The poses whose pictures show some others while those have none of their own: a hand raised in the seat shows as one
 * thinking there, crying in the seat as the look of a failure there, and what one on the sofa does in a talk as
 * sitting there.
 */
const UNDRAWN: Readonly<Record<string, readonly string[]>> = { raise: ['think'], cry: ['oops'], sofasay: ['sofa'], sofasay2: ['sofa'], sofahear: ['sofa'], sofareact: ['sofa'] };

/** The pose whose picture an action shows while it has none of its own. */
const borrowed = (act: string): readonly string[] => (Object.hasOwn(parsed.poses.borrows, act) ? parsed.poses.borrows[act]! : Object.hasOwn(UNDRAWN, act) ? UNDRAWN[act]! : []);

/**
 * The poses to draw in place of one when nothing wanted has a picture, the nearest first, never the pose itself. Any
 * numbered frame of working at the desk can stand in for another: the body without hands, or the whole figure.
 */
export function standIns(pose: string): readonly string[] {
  // Asked by name, and a name can be anything: only what the table itself lists counts.
  const listed = Object.hasOwn(parsed.poses.instead, pose) ? parsed.poses.instead[pose]! : /^desk\d/.test(pose) ? ['desk0', 'type0'] : /^type\d/.test(pose) ? ['type0', 'desk0'] : [];
  return listed.filter((other) => other !== pose);
}

/** At work at its own place: the mood it shows and for how many seconds, whether it has sat down long enough to put its hands out, and whether a keyboard is in reach before it. */
export type Working = { mood: Mood; seconds: number; settled: boolean; keys: boolean };

/** What a character's body is doing, as far as which picture shows it goes. `on` is the seat: its own place to work, or another. */
export type Figure =
  | { is: 'walking'; step: number }
  /** Shaken until dizzy and let go, until it passes. */
  | { is: 'dizzy'; on: 'own' | 'other' | null }
  | { is: 'held'; dizzy: boolean; seconds: number }
  | { is: 'falling'; dizzy: boolean }
  /** `work` is null for one who rests, has nothing to do, or is waiting to be answered. */
  | { is: 'seated'; on: 'own' | 'other'; act: string | null; work: Working | null }
  /** `frame` is for an action whose frames the scene steps through (lifting). */
  | { is: 'acting'; act: string; seconds: number; frame: number }
  /** `posed`: about to move on, it strikes its pose. */
  | { is: 'standing'; posed: boolean };

/** What a character's body is doing, the clock left out: `figureAt` makes of it the figure of a moment. */
export type Doing =
  | { is: 'walking' }
  | { is: 'dizzy'; on: 'own' | 'other' | null }
  | { is: 'held'; dizzy: boolean }
  | { is: 'falling'; dizzy: boolean }
  | { is: 'seated'; on: 'own' | 'other'; act: string | null; work: Omit<Working, 'seconds'> | null }
  | { is: 'acting'; act: string; frame: number }
  | { is: 'standing'; posed: boolean };

/**
 * The figure so many seconds into what it is doing; for one walking, so many strides. The one clock picks the picture
 * here and moves the body in `figure-view.ts`, so the two cannot disagree.
 */
export function figureAt(vendor: Vendor, doing: Doing, seconds: number): Figure {
  switch (doing.is) {
    case 'walking':
      return { is: 'walking', step: walkStep(vendor, seconds) };
    case 'held':
      return { ...doing, seconds };
    case 'seated':
      return { ...doing, work: doing.work === null ? null : { ...doing.work, seconds } };
    case 'acting':
      return { ...doing, seconds };
    default:
      return doing;
  }
}

/** Every figure it goes through while it keeps doing the same: each has its own picture, and all of them are wanted in memory before the first is shown. */
export function figuresOver(vendor: Vendor, doing: Doing): Figure[] {
  const at = (...seconds: number[]): Figure[] => seconds.map((second) => figureAt(vendor, doing, second));
  switch (doing.is) {
    case 'walking':
      return ([0, 1, 2, 3] as const).map((step) => ({ is: 'walking', step }));
    case 'held': {
      // Its first look, and its second: for good after a while, or turn about from just under a second on.
      const after = CHARACTERS[vendor].held;
      return at(0, after === null ? 1 : after + 1);
    }
    case 'seated': {
      // After a failure it goes through its poses one after the other: a moment in the middle of each.
      const failed = doing.act === null && doing.on === 'own' && doing.work !== null && MOOD_SHOWS[doing.work.mood].pose === 'oops';
      if (!failed) return at(0);
      const middles: number[] = [];
      let from = 0;
      for (const step of CHARACTERS[vendor].oops) {
        middles.push(from + (step.seconds ?? 1) / 2);
        from += step.seconds ?? 0;
      }
      return at(...middles);
    }
    case 'acting':
      // Lifting is stepped through frame by frame; a board is drawn on in two frames, two thirds of a second each.
      if (doing.act === 'lift') return [0, 1, 2, 3].map((frame) => ({ ...doing, frame, seconds: 0 }));
      return doing.act === 'board' ? at(0, 0.7) : at(0);
    default:
      return at(0);
  }
}

/** The poses wanted for a figure, the first with a picture being the one shown. */
export function wantedPoses(vendor: Vendor, figure: Figure, view: View): string[] {
  switch (figure.is) {
    case 'walking':
      return [`walk${figure.step}`];
    case 'dizzy':
      return figure.on === null ? ['dizzy', 'normal', 'stand'] : ['sofadizzy', 'sofa'];
    case 'held':
      return figure.dizzy ? ['dizzyheld', 'held'] : [heldPose(vendor, figure.seconds), 'held'];
    case 'falling':
      return figure.dizzy ? ['dizzyheld', 'held'] : ['held'];
    case 'seated': {
      if (figure.act !== null) return [figure.act, ...borrowed(figure.act)];
      if (figure.on !== 'own' || figure.work === null) return ['sofa'];
      const { mood, seconds, settled, keys } = figure.work;
      // Claude reads with its far-away look.
      const pose = mood === 'read' && vendor === 'claude' ? 'dazed' : MOOD_SHOWS[mood].pose;
      if (pose === 'oops') return [oopsPose(vendor, seconds), 'oops'];
      if (pose !== 'type') return [pose];
      // First sit down, then put the hands on the keys; with no keyboard there, think instead.
      if (!settled) return ['sofa'];
      const level = mood === 'focus' ? 1 : mood === 'uneasy' ? 2 : 0;
      return keys ? [`desk${level}`, `type${level * 2}`] : ['think'];
    }
    case 'acting':
      if (figure.act === 'wave') return ['wavebody', 'wavepose'];
      if (figure.act === 'lift') return [`lift${figure.frame}`];
      if (figure.act === 'board') return [`board${Math.floor(figure.seconds * 1.5) % 2}`, 'board'];
      return [figure.act, ...borrowed(figure.act)];
    case 'standing':
      return view === 'dl' && figure.posed ? ['normal', 'stand'] : ['stand'];
  }
}

/** The poses of one who sits. A stand-in is of the same kind as the figure: sitting for a sitter, standing for one on its feet. */
const SITS = /^(type\d?|desk\d|hand[lr]\d|dazed|yay|think|wish|search|oops|sofa|sleep|game|sofadizzy|raise|cry|sofasay2?|sofahear|sofareact)$/;
/** Held up, waving, lifting, dizzy: drawn one way only, facing down-left, whichever way the figure faces. */
const ONE_WAY = /^(held|wave|lift|dizzy)/;

/** Whether a picture is of one sitting. Such a picture is placed by the seat under it; any other by the ground under its feet. */
export const sitsIn = (picture: string): boolean => SITS.test(picture.slice(picture.indexOf('-') + 1, picture.lastIndexOf('@')));

/**
 * At the keys: sitting at its own place, settled, at work that shows as typing, a keyboard in reach before it. Its
 * hands are drawn apart from its body, on the keyboard.
 */
export const atKeys = (figure: Figure): figure is Extract<Figure, { is: 'seated' }> & { work: Working } =>
  figure.is === 'seated' && figure.on === 'own' && figure.act === null && figure.work !== null && figure.work.settled && figure.work.keys && MOOD_SHOWS[figure.work.mood].pose === 'type';

const HANDS = ['handl0', 'handl1', 'handr0', 'handr1'] as const;
/** The four pictures of a character's hands seen one way: each hand down, and up. */
const handsAt = (vendor: string, view: string): string[] => HANDS.map((hand) => `${vendor}-${hand}@${view}`);

/**
 * The other pictures a picture is shown with, and never without: the arm of a waving body, the four hands of a body
 * drawn without any. A picture whose parts are not all there counts as not there: the figure takes another.
 */
export function partsOf(picture: string): string[] {
  const [vendor, pose, view] = [picture.slice(0, picture.indexOf('-')), picture.slice(picture.indexOf('-') + 1, picture.lastIndexOf('@')), picture.slice(picture.lastIndexOf('@') + 1)];
  if (pose === 'wavebody') return [`${vendor}-wavearm@${view}`];
  return /^desk\d$/.test(pose) ? handsAt(vendor, view) : [];
}
/** Whether a picture is there with all it is shown with. */
const wholeIn =
  (has: (picture: string) => boolean) =>
  (picture: string): boolean =>
    has(picture) && partsOf(picture).every(has);

/**
 * The four pictures of the hands of one at the keys seen from `view`, the left down and up, then the right; none when
 * it is not at the keys or any of the four is missing. They are drawn whatever picture shows the body, as in the sample.
 */
export function handsOf(vendor: Vendor, figure: Figure, view: View, has: (picture: string) => boolean): string[] {
  const hands = handsAt(vendor, view);
  return atKeys(figure) && hands.every(has) ? hands : [];
}

/** The picture that shows a figure. `standIn`: it is of another pose, of the same kind, in place of one that has no picture: the figure acts the rest out by how it moves. */
export type Shown = { picture: string; standIn: boolean };

/** A way of choosing the picture that shows a figure seen from `view`, among the pictures there are. */
export type Picking = (vendor: Vendor, figure: Figure, view: View, has: (picture: string) => boolean) => Shown | null;

/** The sample shows a picture that faces right, when there is none, by flipping the one that faces left. */
const FLIPPED_FROM: Partial<Record<View, View>> = { dr: 'dl', ur: 'ul' };

/**
 * The picture that shows a figure seen from `view`, among the pictures there are: the sample's ordinary way. The
 * first of the poses wanted that has a picture; when none has, plain standing the way it faces, which is how one is
 * shown from behind doing what there are pictures of from the front only. Where the sample would flip a picture, the
 * character has the pose but not this way round, and takes a stand-in the way `shownWithFew` finds one.
 */
export function shownAs(vendor: Vendor, figure: Figure, view: View, has: (picture: string) => boolean): Shown | null {
  const named = (pose: string, seen: View): string => `${vendor}-${pose}@${ONE_WAY.test(pose) ? 'dl' : seen}`;
  const there = wholeIn(has);
  // Plain standing: as it faces; from behind, in mid-step if there is no other; at the very last from the front.
  const plain: [pose: string, seen: View][] = [['stand', view], ...(view[0] === 'u' ? [['walk1', view] as [string, View]] : []), ['stand', view[1] === 'r' ? 'dr' : 'dl']];
  for (const [pose, seen] of [...wantedPoses(vendor, figure, view).map((wanted): [string, View] => [wanted, view]), ...plain]) {
    if (there(named(pose, seen))) return { picture: named(pose, seen), standIn: false };
    // (A pose drawn one way only has no other way round: asked for either way it is the same picture, just found missing.)
    const twin = FLIPPED_FROM[seen];
    if (twin !== undefined && there(named(pose, twin))) return shownWithFew(vendor, figure, view, has);
  }
  return null;
}

/**
 * The picture that shows a figure of a character that has only some of the pictures, or has a pose only the other
 * way round: the way of the sample's experiment with fewer pictures. First the poses wanted; then their stand-ins of
 * the same kind; then plain sitting or plain standing; at the very last standing the nearest way. Never a picture
 * flipped, and null when the character has not even one of standing.
 */
export function shownWithFew(vendor: Vendor, figure: Figure, view: View, has: (picture: string) => boolean): Shown | null {
  const shown = ownKind(vendor, figure, view, has);
  if (shown !== null) return shown;
  // Nothing of its kind: whatever shows it at all, and nothing is acted out.
  const last = [`${vendor}-stand@${view}`, ...(view[0] === 'u' ? [`${vendor}-walk1@${view}`] : []), `${vendor}-stand@${view[1] === 'r' ? 'dr' : 'dl'}`].find(has);
  return last === undefined ? null : { picture: last, standIn: false };
}

/** The first of those steps: a picture of what the figure does, or of something of the same kind, seen from `view` and no other way. */
function ownKind(vendor: Vendor, figure: Figure, view: View, has: (picture: string) => boolean): Shown | null {
  const named = (pose: string): string => `${vendor}-${pose}@${ONE_WAY.test(pose) ? 'dl' : view}`;
  const there = wholeIn(has);
  const wanted = wantedPoses(vendor, figure, view);
  const exact = wanted.map(named).find(there);
  if (exact !== undefined) return { picture: exact, standIn: false };

  const on = figure.is === 'seated' || figure.is === 'dizzy' ? figure.on : null;
  // Only what is drawn from the front shows one sitting: seen from behind, a sitter's stand-in is a standing one.
  const sits = on !== null && view[0] === 'd';
  // `desk0` is the body without hands. It is shown only for one at the keys: on that one the hands are drawn.
  const hands = atKeys(figure);
  const fits = (pose: string): boolean => (pose !== 'desk0' || hands) && there(named(pose));
  const sameKind = wanted.flatMap((pose) => standIns(pose)).filter((pose) => sits === SITS.test(pose));
  // Plain sitting: at its own place the look of working first, elsewhere the look of resting. (The body without hands
  // is not among them: one who is to have hands drawn on has it as a stand-in already.) Or plain standing.
  const plain = sits ? (on === 'own' ? ['type0', 'sofa'] : ['sofa', 'type0']) : ['stand'];
  const standIn = [...sameKind, ...plain].find(fits);
  return standIn === undefined ? null : { picture: named(standIn), standIn: true };
}

/** One that has a picture of each foot before the other and none of them passing goes from the one to the other: standing in between, its arms would jump. */
function fromFootToFoot(vendor: Vendor, figure: Figure, view: View, has: (picture: string) => boolean): Shown | null {
  if (figure.is !== 'walking' || figure.step % 2 === 0 || has(`${vendor}-walk${figure.step}@${view}`)) return null;
  const feet = [0, 2].map((step) => `${vendor}-walk${step}@${view}`);
  return feet.every(has) ? { picture: feet[(figure.step - 1) / 2]!, standIn: false } : null;
}

/** Seen the other way round, from the same side. */
const OTHER_WAY: Readonly<Record<View, View>> = { dl: 'dr', dr: 'dl', ul: 'ur', ur: 'ul' };

/**
 * The picture that shows a figure in a look the person made, of which there may be a single picture. What there is of
 * its own kind the way it faces; then the same turned the other way, since a figure that looks to the wrong side is
 * more like what it does than one that stands on its chair; then any picture of it standing. Whatever stands in for
 * another, the figure acts the rest out. Null only when there is no picture of it standing from the front.
 *
 * Shaken in the air until dizzy it has no picture of its own in a look, but the one of it dizzy on its feet has the
 * spiral eyes, and it is those that are to be seen while it is shaken, not only once it is put down.
 */
export function shownInLook(vendor: Vendor, figure: Figure, view: View, has: (picture: string) => boolean): Shown | null {
  const dizzy = `${vendor}-dizzy@dl`;
  if ((figure.is === 'held' || figure.is === 'falling') && figure.dizzy && !has(`${vendor}-dizzyheld@dl`) && has(dizzy)) return { picture: dizzy, standIn: false };
  const seen = (way: View): Shown | null => fromFootToFoot(vendor, figure, way, has) ?? ownKind(vendor, figure, way, has);
  const shown = seen(view) ?? seen(OTHER_WAY[view]);
  if (shown !== null) {
    // With one foot alone it does not walk: the whole of the stride is acted out then, and not three quarters of it.
    const way = shown.picture.slice(shown.picture.indexOf('@') + 1);
    return figure.is === 'walking' && ![0, 2].every((step) => has(`${vendor}-walk${step}@${way}`)) ? { ...shown, standIn: true } : shown;
  }
  // Standing seen the way it goes, or the other way from the same side, was of its own kind already.
  const front: View = view[1] === 'r' ? 'dr' : 'dl';
  const last = [front, OTHER_WAY[front]].map((seen) => `${vendor}-stand@${seen}`).find(has);
  return last === undefined ? null : { picture: last, standIn: true };
}

/**
 * Every picture that shows a character through all it goes through while it keeps doing the same, seen one way: the
 * bodies, what each is shown with, the hair over a waving arm where there is a picture of it, and the hands of one at
 * the keys. All of them are wanted in memory before the first is shown, so that no frame is ever short of one.
 * `shows` is the way its picture is chosen, the same as it is drawn by. One turning round is seen both ways for the
 * while: both ways' pictures are wanted then.
 */
export function picturesOver(vendor: Vendor, doing: Doing, view: View, has: (picture: string) => boolean, shows: Picking = shownAs): string[] {
  const all = new Set<string>();
  for (const figure of figuresOver(vendor, doing)) {
    const shown = shows(vendor, figure, view, has);
    if (shown === null) continue;
    // The hair over a waving arm, where there is a picture of it. (For any other body this names the body again.)
    const hair = shown.picture.replace('wavebody', 'wavetop');
    for (const picture of [shown.picture, ...partsOf(shown.picture), ...(has(hair) ? [hair] : []), ...handsOf(vendor, figure, view, has)]) all.add(picture);
  }
  return [...all];
}
