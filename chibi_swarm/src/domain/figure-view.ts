import type { Vendor } from '../contracts/activity.ts';
import type { AssetImage } from '../contracts/asset-manifest.ts';
import { MOOD_SHOWS, type Mood } from './character.ts';
import { CHARACTERS, figureAt, handsOf, POSE_CELL, shownAs, shownInLook, sitsIn, VIEW_FACING, type Doing, type Figure, type Picking } from './poses.ts';

/**
 * Where the pictures of one character go on the screen and how the figure moves: its hop, its sway, its breathing,
 * each character in its own way. Ported from the approved sample's drawing of a person, whose own answers are the test
 * material. Everything is measured from the figure's spot: the point of the floor
 * under its feet, or of the seat under it. Nothing here draws.
 */

/** The way a figure faces, along an axis of the room. One that sits faces the way its seat does. */
export type Facing = keyof typeof VIEW_FACING;

/** How a figure is seen at one moment. */
export type Stance = {
  figure: Figure;
  facing: Facing;
  /** The clock its body moves by: seconds at what it is doing; for one walking, strides. */
  seconds: number;
  /** Turning round on its feet: the way it faced, and how far round it is, from 0 to 1. */
  turning: { from: Facing; done: number } | null;
  /** Held up: how far it swings from the hand that holds it, in radians. */
  swing: number;
  /** Just put down on its feet: squashed for a moment. */
  landing: boolean;
  /** At a game table. With its back to the viewer there, it shows winning and losing by how it moves. */
  atTable: boolean;
};

/**
 * How a figure is seen so many seconds into what it is doing (for one walking, so many strides; for one at work, into
 * the mood it shows). The one clock picks the picture and moves the body, so the two cannot disagree.
 */
export const stanceAt = (vendor: Vendor, doing: Doing, seconds: number, seen: Omit<Stance, 'figure' | 'seconds'>): Stance => ({ ...seen, figure: figureAt(vendor, doing, seconds), seconds });

/** What is known of a pose's picture: its size, where its corner is in the square every pose is drawn in, and for a few their own ground line and scale. */
export type PoseArt = { w: number; h: number; ox: number; oy: number; gy?: number | undefined; k?: number | undefined };

/** What a list of pictures tells of poses. A picture with no place in the pose square is no pose's. */
export const poseArtIn =
  (images: Readonly<Record<string, AssetImage>>) =>
  (picture: string): PoseArt | undefined => {
    const image: AssetImage | undefined = images[picture];
    return image === undefined || image.ox === undefined || image.oy === undefined ? undefined : { w: image.w, h: image.h, ox: image.ox, oy: image.oy, gy: image.gy, k: image.k };
  };

/** Six numbers `[a, b, c, d, x, y]` that take a point (u, v) to (a·u + c·v + x, b·u + d·v + y). */
export type Affine = readonly [number, number, number, number, number, number];
/** A picture and where it lands: `to` takes its own square, (0, 0) at the top left and (1, 1) at the bottom right, to the screen. */
export type Placed = { picture: string; to: Affine };
type Box = { x: number; y: number; w: number; h: number };

export type FigureView = {
  /** The pictures of the figure, the farthest first. */
  sprites: readonly Placed[];
  /** The hands of one typing. They are drawn apart from the body: over the keyboard on the desk before it. */
  hands: readonly Placed[];
  /** Nothing of the figure is drawn outside it. One who sits with its back to the viewer is cut off at the seat, where the back of the chair covers it. */
  clip: Box | null;
  /** Where the pointer takes hold of it. */
  box: Box;
  /** For one cut off at the seat: how far below the spot the pointer still takes hold. */
  cut: number | null;
};

/** How tall one standing is on the screen. */
export const FIGURE_HEIGHT = 138;
// In the square every pose is drawn in: the line the soles stand on, and the line one sitting sits on.
const GROUND = POSE_CELL * 0.918;
const SEAT = POSE_CELL * 0.8;
const SCALE = (FIGURE_HEIGHT * 1.03) / (POSE_CELL * 0.838);
/** One sitting with its back to the viewer is drawn this far below the seat and no farther. */
const AWAY_CUT = 4;
/** How much of the way it walks shows in one who speaks sitting down. */
const ON_SOFA = 0.2;
/** How high one hops and how far it leans, at the least, that walks without a picture of its feet. */
const STEPS = { hop: 6, sway: 0.055 };
/** How far one leans, in radians, that sleeps or cries and has no picture of it. */
const ASIDE = 0.09;

const IDENTITY: Affine = [1, 0, 0, 1, 0, 0];
/** `inner` as seen through `outer`. */
const within = (outer: Affine, inner: Affine): Affine => [
  outer[0] * inner[0] + outer[2] * inner[1],
  outer[1] * inner[0] + outer[3] * inner[1],
  outer[0] * inner[2] + outer[2] * inner[3],
  outer[1] * inner[2] + outer[3] * inner[3],
  outer[0] * inner[4] + outer[2] * inner[5] + outer[4],
  outer[1] * inner[4] + outer[3] * inner[5] + outer[5],
];
const moved = (x: number, y: number): Affine => [1, 0, 0, 1, x, y];
const turned = (angle: number): Affine => [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0];
const all = (...steps: Affine[]): Affine => steps.reduce(within, IDENTITY);
/** A picture drawn `w` by `h` with its top left at (x, y), as seen through `frame`. */
const placed = (picture: string, frame: Affine, x: number, y: number, w: number, h: number): Placed => ({ picture, to: within(frame, [w, 0, 0, h, x, y]) });

/** The whole square of the poses, moved as a picture of it is that is placed: takes a point of the square to the screen. `was` tells where the picture is in it. */
export const squareOf = ({ to }: Placed, was: PoseArt): Affine => within(to, [1 / was.w, 0, 0, 1 / was.h, -was.ox / was.w, -was.oy / was.h]);
/** Another picture in the place of one that is placed, moved as that one is: `was` and `now` tell where the two are in the square of the poses. */
export const inPlaceOf = (one: Placed, was: PoseArt, picture: string, now: PoseArt): Placed => placed(picture, squareOf(one, was), now.ox, now.oy, now.w, now.h);

/** The angle of a waving arm, in degrees, so many seconds into waving: a few swings that ease in and out, a rest at the middle, and again. */
export function armAngle(vendor: Vendor, seconds: number): number {
  const { swing, times, rest, middle, wide } = CHARACTERS[vendor].wave;
  const swings = swing * times;
  const t = seconds % (swings + rest);
  if (t >= swings) return middle;
  const ease = Math.min(1, t / 0.18, (swings - t) / 0.18);
  return middle + Math.sin((t / swing) * 2 * Math.PI) * wide * ease;
}

/** Which hands of one typing are up, the left and the right. Each types its own way; concentrating, the two take turns fast; mending a mistake, one careful tap with each. */
export function handsUp(vendor: Vendor, mood: Mood, seconds: number): [boolean, boolean] {
  const { rate, pattern, rush } = CHARACTERS[vendor].typing;
  if (mood === 'focus') {
    const turn = Math.floor(seconds * rush) % 2;
    return [turn === 0, turn === 1];
  }
  if (mood === 'uneasy') {
    const t = seconds % 1.5;
    return [t < 0.16, t > 0.3 && t < 0.46];
  }
  const key = pattern[Math.floor(seconds * rate) % pattern.length];
  return [key === 'L' || key === 'B', key === 'R' || key === 'B'];
}

/** So many moments, this far apart in seconds, are looked at for how high a hand is: it goes up and down over a while, and is not here one moment and there the next. */
const [LOOKS, BETWEEN] = [7, 0.01];
/** How high each hand of one typing is, the left and the right: 0 on the keys, 1 all the way up. */
export function handsLift(vendor: Vendor, mood: Mood, seconds: number): [number, number] {
  let [left, right] = [0, 0];
  for (let i = 0; i < LOOKS; i++) {
    const [l, r] = handsUp(vendor, mood, Math.max(0, seconds + (i - (LOOKS - 1) / 2) * BETWEEN));
    left += Number(l);
    right += Number(r);
  }
  return [left / LOOKS, right / LOOKS];
}

/** How high above the ground one that walks is carried, so far into its stride (0 to 1, round and round): highest as one foot passes the other. */
export const hopAt = (vendor: Vendor, phase: number): number => Math.abs(Math.sin(phase * 2 * Math.PI)) * CHARACTERS[vendor].gait.hop;

/**
 * How the figure moves at this moment: how high off its spot it is, how far it leans (in radians), and how tall it is
 * drawn (1 is its own height). Later lines overrule earlier ones, as in the sample.
 */
function motionOf(vendor: Vendor, stance: Stance, facing: Facing, away: boolean, standIn: boolean, inLook: boolean): { hop: number; lean: number; tall: number } {
  const { figure, seconds: t } = stance;
  const { gait, wave } = CHARACTERS[vendor];
  const sitting = figure.is === 'seated' || (figure.is === 'dizzy' && figure.on !== null);
  const act = figure.is === 'seated' || figure.is === 'acting' ? figure.act : null;
  const mood = figure.is === 'seated' && figure.work !== null ? figure.work.mood : null;
  const beat = (rate: number): number => Math.abs(Math.sin(t * rate));
  const sway = (rate: number): number => Math.sin(t * rate);
  let [hop, lean, tall] = [0, 0, 1];

  if (figure.is === 'walking') {
    const stride = t * 2 * Math.PI;
    hop = hopAt(vendor, t);
    lean = Math.sin(stride) * gait.sway + gait.lean * (VIEW_FACING[facing][1] === 'r' ? 1 : -1);
  }
  // Breathing; slower and deeper asleep.
  if (sitting) tall = 1 + sway(act === 'sleep' ? 2 : 4) * (act === 'sleep' ? 0.014 : 0.007);
  if (sitting && mood === 'oops' && act === null) lean = sway(26) * 0.012;
  // Concentrating, the body rocks with the keys. Claude sits still.
  else if (sitting && mood === 'focus' && act === null) lean = sway(20) * (vendor === 'claude' ? 0.003 : 0.009);
  // The checks passed, at its own place: GPT jumps, Grok shakes with laughter, Claude sways a little.
  else if (figure.is === 'seated' && figure.on === 'own' && act === null && mood === 'yay') {
    if (vendor === 'gpt') hop = beat(7) * 5;
    else if (vendor === 'grok') lean = sway(24) * 0.01;
    else if (vendor === 'claude') lean = sway(2.2) * 0.012;
  }
  if (figure.is === 'acting') {
    if (act === 'stretch') tall = 1 + Math.max(0, sway(2.4)) * 0.035;
    else if (act === 'wave') lean = (armAngle(vendor, t) - wave.middle) * (vendor === 'gpt' ? 0.0022 : vendor === 'claude' ? 0.0006 : 0.0012);
    else if (act === 'gotit') hop = beat(7) * 5;
    else if (act === 'lift') hop = figure.frame > 1 ? beat(6) * 7 : 0;
    else tall = 1 + sway(3) * 0.006;
    // GPT talks itself off the ground; Grok talks with its head on one side.
    if (act === 'talk' && vendor === 'gpt') hop = beat(6) * 3;
    else if (act === 'talk' && vendor === 'grok') lean = sway(2.5) * 0.02;
  }
  // Speaking on the sofa, it breathes faster and moves as it walks, much less: GPT and Gemini bob, Grok rocks, Claude hardly stirs.
  if (act === 'sofasay' || act === 'sofasay2') {
    const rate = gait.speed * 2;
    [hop, lean, tall] = [beat(rate) * gait.hop * ON_SOFA, sway(rate) * gait.sway * ON_SOFA, 1 + sway(6) * 0.01];
  }
  // Claude nods a little as it listens.
  if (act === 'listen' && vendor === 'claude') tall = 1 - Math.max(0, sway(2.6)) * 0.012;
  if (act === 'arcade') lean = sway(vendor === 'gpt' ? 16 : 11) * (vendor === 'claude' ? 0.005 : 0.013);
  if (act === 'foos') lean = sway(vendor === 'gpt' ? 15 : 10) * (vendor === 'claude' ? 0.005 : 0.012);
  // With its back to the viewer its face cannot be seen: the winner jumps, the loser shakes its head.
  const back = away || (!sitting && stance.atTable && (stance.facing === 'x-' || stance.facing === 'y-'));
  if (back && act === 'yay') hop = beat(7) * 7;
  else if (back && act === 'oops') lean = sway(3) * 0.035;
  if (act === 'game') lean = sway(vendor === 'gpt' ? 15 : 9) * (vendor === 'claude' ? 0.004 : vendor === 'gpt' ? 0.016 : 0.011);
  if (act === 'piano') lean = sway(vendor === 'gpt' ? 11 : 7) * (vendor === 'claude' ? 0.004 : vendor === 'gpt' ? 0.014 : 0.009);
  if (act === 'angry') lean = sway(30) * 0.008;
  if (figure.is === 'standing') tall = 1 + sway(3) * 0.006;
  if (figure.is === 'dizzy') [lean, tall] = [sway(5) * 0.045, 1];
  // Just put down, it is squashed: dizzy or not, it sways on as it was.
  if (stance.landing) tall = 0.94;
  // Without a picture of its feet it would glide, and the four differ: some hardly rise. It steps from foot to foot for all to see.
  if (standIn && inLook && figure.is === 'walking') [hop, lean] = [Math.max(hop, beat(2 * Math.PI) * STEPS.hop), lean + sway(2 * Math.PI) * Math.max(0, STEPS.sway - gait.sway)];
  // Shown by a picture of another pose, it acts the rest out: a hop for what is glad, a shake for what is not.
  if (standIn) {
    const what = act ?? (mood !== null ? MOOD_SHOWS[mood].pose : '');
    if (/^(yay|gotit|wave|lift)/.test(what)) hop = Math.max(hop, beat(7) * 5);
    else if (what === 'talk') hop = Math.max(hop, beat(6) * 2.5);
    else if (/^(oops|hug|angry|uneasy)/.test(what)) lean = sway(24) * 0.012;
    // In a look without a picture of it asleep or in tears it hangs its head to one side.
    else if (inLook && /^(sleep|cry)$/.test(what)) lean = ASIDE + sway(2) * 0.02;
  }
  return { hop, lean, tall };
}

/**
 * The pictures that show a figure and where they land, measured from its spot; null when the character has no picture
 * at all to show it with. `art` tells of a pose's picture, or nothing when there is none. `shows` is the way its
 * picture is chosen: the app's own characters, which have every picture, go by the sample's ordinary way; one with
 * only some of them goes by `shownWithFew`, and one in a look the person made by `shownInLook`.
 */
export function figureView(vendor: Vendor, stance: Stance, art: (picture: string) => PoseArt | undefined, shows: Picking = shownAs): FigureView | null {
  const { figure, turning } = stance;
  const sitting = figure.is === 'seated' || (figure.is === 'dizzy' && figure.on !== null);
  // Turning round, it narrows to almost nothing and widens again; from halfway it is seen the new way.
  const facing = sitting || turning === null || turning.done >= 0.5 ? stance.facing : turning.from;
  const narrow = turning === null ? 1 : Math.max(0.06, Math.abs(Math.cos(turning.done * Math.PI)));
  const view = VIEW_FACING[facing];
  const drawn = (picture: string): boolean => art(picture) !== undefined;
  const shown = shows(vendor, figure, view, drawn);
  if (shown === null) return null;

  const body = art(shown.picture)!;
  // A look can be without any picture of it sitting. On a seat that faces the viewer it is put down as one that sits:
  // it is as tall as one, so that what would be its feet hang before the seat, where a sitter's are.
  const inLook = shows === shownInLook;
  const seated = sitsIn(shown.picture) || (inLook && sitting && stance.facing[1] === '+');
  const scale = SCALE * (body.k ?? 1);
  const [w, h] = [body.w * scale, body.h * scale];
  // On a seat with its back to the viewer, and shown standing: the figure is lowered to where it would sit, and the back of the chair covers the rest.
  const away = sitting && stance.facing[1] === '-' && !seated;
  const sofa = art(`${vendor}-sofa@dl`);
  const lowered = !away ? 0 : inLook ? (GROUND - SEAT) * scale : sofa !== undefined ? (sofa.oy - SEAT - (body.oy - (body.gy ?? GROUND))) * scale : 0;
  const x = (body.ox - POSE_CELL / 2) * scale;
  const y = (body.oy - (seated ? SEAT : (body.gy ?? GROUND))) * scale + lowered;

  const { hop, lean, tall } = motionOf(vendor, stance, facing, away, shown.standIn, inLook);
  // Held up, it swings from the hand that holds it, near its top.
  const hung = figure.is === 'held' ? all(moved(0, -h * 0.86), turned(stance.swing), moved(0, h * 0.86)) : turned(lean);
  const frame = all(moved(0, -hop), hung, [narrow, 0, 0, tall, 0, 0]);

  const main = placed(shown.picture, frame, x, y, w, h);
  // Waving: the body and the arm are two pictures, and the arm swings about its elbow. Hair that falls over the arm is a
  // third, where there is one. It is the picture shown that says so: a body drawn without its arm is shown only when
  // the arm is there too.
  const waves = shown.picture.includes('wavebody');
  const part = (name: string, through: Affine, cx: number, cy: number): Placed[] => {
    const picture = shown.picture.replace('wavebody', name);
    const its = art(picture);
    return its === undefined ? [] : [placed(picture, through, (its.ox - cx) * scale, (its.oy - cy) * scale, its.w * scale, its.h * scale)];
  };
  const { pivot, inFront } = CHARACTERS[vendor].wave;
  const elbow = all(frame, moved((pivot[0] - POSE_CELL / 2) * scale, (pivot[1] - GROUND) * scale), turned((armAngle(vendor, stance.seconds) * Math.PI) / 180));
  const arm = (): Placed[] => part('wavearm', elbow, pivot[0], pivot[1]);
  const sprites = !waves ? [main] : inFront ? [main, ...arm(), ...part('wavetop', frame, POSE_CELL / 2, GROUND)] : [...arm(), main];

  // The hands of one at the keys: both, each down or up, or neither when a picture of them is missing.
  const [leftDown, leftUp, rightDown, rightUp] = handsOf(vendor, figure, view, drawn);
  const lift = figure.is === 'seated' && figure.work !== null ? handsLift(vendor, figure.work.mood, stance.seconds) : [0, 0];
  const hands = (leftDown === undefined ? [] : [[leftDown, leftUp!, lift[0]!] as const, [rightDown!, rightUp!, lift[1]!] as const]).map(([down, up, high]) => {
    // On its way it is the nearer of the two pictures, as far from its own place as the hand still has to go.
    const [picture, other, away] = high < 0.5 ? [down, up, high] : [up, down, 1 - high];
    const [its, there] = [art(picture)!, art(other)!];
    const [dx, dy] = [(there.ox + there.w / 2 - its.ox - its.w / 2) * away, (there.oy + there.h / 2 - its.oy - its.h / 2) * away];
    return placed(picture, IDENTITY, (its.ox + dx - POSE_CELL / 2) * SCALE, (its.oy + dy - SEAT) * SCALE, its.w * SCALE, its.h * SCALE);
  });

  return { sprites, hands, clip: away ? { x: -200, y: -400, w: 400, h: 400 + AWAY_CUT } : null, box: { x, y: y - hop, w, h }, cut: away ? AWAY_CUT : null };
}
