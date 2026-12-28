import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { KeptDrawing } from '../contracts/drawing.ts';
import { FIRST_SLOTS, LOOK_NAME_MOST, LOOK_SLOTS, type Look, type LookPicture, type LookSlot, type Worn } from '../contracts/looks.ts';
import type { PoseArt } from './figure-view.ts';
import { POSE_CELL, shownAs, shownInLook, type Picking } from './poses.ts';
import { handArt } from './typing-hands.ts';
import { POSE_NAMES } from './pose-names.ts';
import { tr } from '../words/tr.ts';

/**
 * How one of the four is drawn in a look of the person's own. What it does, which pose that asks for and where a pose
 * is put down are the same for every look; a look says which pictures there are, and where in the square of the poses
 * each of them stands.
 */

/** In the square every pose is drawn in: how tall a figure is, and where its soles are. Of the app's own 118 pictures every one is so, standing or sitting. */
export const BODY_TALL = 402;
const SOLES = 441;

/** Where a picture of a look stands in the square of the poses: as tall as the app's own, its weight in the middle, its soles on the ground, and then as the person set it right. */
export function standsAt({ w, h, middle, top, bottom, fit }: Pick<LookPicture, 'w' | 'h' | 'middle' | 'top' | 'bottom' | 'fit'>): PoseArt {
  const by = (BODY_TALL / (bottom - top)) * fit.size;
  return { w: w * by, h: h * by, ox: POSE_CELL / 2 - middle * by + fit.x, oy: SOLES - bottom * by + fit.y };
}

/** Where a picture of a look is drawn, by what it is of: a figure stands, and a hand lies where the keys are. */
export const artOf = (slot: string, picture: Pick<LookPicture, 'w' | 'h' | 'middle' | 'top' | 'bottom' | 'fit'>): PoseArt => handArt(slot, picture) ?? standsAt(picture);

/** Where a picture of a look is read from, by its file. */
export const lookPicture = (file: string): string => `./own/${file}.webp`;
const ENDINGS = { png: 'png', jpeg: 'jpg', webp: 'webp' } as const;
/** The file of a picture that was drawn for the person, and where it is read from. */
export const drawnName = ({ file, type }: Pick<KeptDrawing['drawn'], 'file' | 'type'>): string => `${file}.${ENDINGS[type]}`;
export const drawnPicture = (of: Pick<KeptDrawing['drawn'], 'file' | 'type'>): string => `./drawn/${drawnName(of)}`;
/** The name such a picture goes by among all the pictures there are: none of the app's own has a colon in it. */
export const ownKey = (file: string): string => `own:${file}`;
export const fileIn = (key: string): string | null => (key.startsWith('own:') ? key.slice(4) : null);

/** What one of the four wears, as far as drawing it goes. The poses are asked for by the names of the app's own pictures (`claude-stand@dl`), whoever's they are. */
export type Wardrobe = {
  art(picture: string): PoseArt | undefined;
  /** The name of the picture that is really drawn. */
  key(picture: string): string;
  shows: Picking;
};

/** The look the four came with. */
export const builtIn = (art: (picture: string) => PoseArt | undefined): Wardrobe => ({ art, key: (picture) => picture, shows: shownAs });

const slotOf = (picture: string): string => picture.slice(picture.indexOf('-') + 1);
/** One look, whoever wears it. `gone`: the pictures whose files could not be read, by their files: they are as if the look did not have them. */
export function wardrobeOf(look: Look, gone: ReadonlySet<string> = new Set()): Wardrobe | null {
  const there = new Map<string, { picture: LookPicture; art: PoseArt }>();
  for (const [slot, picture] of Object.entries(look.pictures)) if (picture !== undefined && !gone.has(picture.file)) there.set(slot, { picture, art: artOf(slot, picture) });
  if (!FIRST_SLOTS.some((slot) => there.has(slot))) return null;
  return { art: (picture) => there.get(slotOf(picture))?.art, key: (picture) => ownKey(there.get(slotOf(picture))!.picture.file), shows: shownInLook };
}

/** The looks the four are in. One that is not there is in the look it came with. */
export type Dressed = Readonly<Partial<Record<Vendor, Look>>>;
export function dressedIn(looks: readonly Look[], worn: Worn): Dressed {
  return Object.fromEntries(
    VENDORS.flatMap((vendor) => {
      const look = looks.find(({ id }) => id === worn[vendor]);
      return look === undefined ? [] : [[vendor, look]];
    }),
  );
}

/** Whether there is a picture of it standing among these: without one a look cannot be shown. */
/** What a look has pictures of, in the order they came in: whoever looks for the person's own goes by that. What is no pose is left out. */
export const slotsOf = (pictures: Readonly<Partial<Record<LookSlot, unknown>>>): readonly LookSlot[] => Object.keys(pictures).filter((slot): slot is LookSlot => (LOOK_SLOTS as readonly string[]).includes(slot));
export const standsIn = (pictures: Readonly<Partial<Record<LookSlot, unknown>>>): boolean => FIRST_SLOTS.some((slot) => pictures[slot] !== undefined);

/** What the file of a look is called when it is given to somebody else: its name without what a file cannot be called. */
export function lookFileName(name: string): string {
  const left = name.replace(/[\u0000-\u001f<>:"/\\|?*]/g, '').replace(/^[. ]+|[. ]+$/g, '');
  // Windows keeps a few names for its own things, whatever comes after the dot.
  return `${left === '' || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(left) ? tr`造型‖檔名` : left}.chibi`;
}

const signs = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' });
/** The name for one that was given: its own, or with a number behind it where that is taken, and no longer than a name can be. */
export function freeLookName(name: string, taken: ReadonlySet<string>): string {
  for (let number = 1; ; number++) {
    const behind = number === 1 ? '' : ` ${number}`;
    let kept = '';
    // By whole characters: a cut through the middle of one would leave half a character.
    for (const { segment } of signs.segment(name)) {
      if (kept.length + segment.length + behind.length > LOOK_NAME_MOST) break;
      kept += segment;
    }
    const tried = `${kept.trimEnd()}${behind}`.trim();
    if (!taken.has(tried)) return tried;
  }
}

/** The picture of a look that shows it by itself: standing, to the left if there is one. */
export const faceSlotOf = ({ pictures }: Pick<Look, 'pictures'>): LookSlot => FIRST_SLOTS.find((slot) => pictures[slot] !== undefined)!;
export const faceOf = (look: Look): LookPicture => look.pictures[faceSlotOf(look)]!;

/** One thing a figure does, with the slots its pictures go in, and what they are called. */
export type SlotRow = { readonly name: string; readonly says: string; readonly slots: readonly { readonly slot: LookSlot; readonly name: string }[] };
const [LEFT, RIGHT] = [tr`正面朝左`, tr`正面朝右`];
const both = (name: string, says: string, pose: 'stand' | 'type0' | 'sofa' | 'raise' | 'think' | 'talk' | 'yay' | 'oops' | 'sleep' | 'cup' | 'game' | 'stretch' | 'search'): SlotRow => ({
  name,
  says,
  slots: [{ slot: `${pose}@dl`, name: LEFT! }, { slot: `${pose}@dr`, name: RIGHT! }],
});
/** The four moments of a stride, in the order they are drawn and seen in. */
const STEPS = [tr`跨步`, tr`交會`, tr`換腳跨步`, tr`再交會`];
const walks = (name: string, way: 'dl' | 'dr' | 'ul' | 'ur'): SlotRow => ({ name, says: tr`四格輪流播，走起來才會動`, slots: ([0, 1, 2, 3] as const).map((step) => ({ slot: `walk${step}@${way}`, name: STEPS[step]! })) });
const typing = (name: string, way: 'dl' | 'dr'): SlotRow => ({
  name,
  says: tr`疊在鍵盤上，輪流按下、抬起，手才會動`,
  slots: [{ slot: `handl0@${way}`, name: tr`左邊按下` }, { slot: `handr0@${way}`, name: tr`右邊按下` }, { slot: `handl1@${way}`, name: tr`左邊抬起` }, { slot: `handr1@${way}`, name: tr`右邊抬起` }],
});
/** What is seen most, in the order it is worth having: these are always shown. */
export const FIRST_ROWS: readonly SlotRow[] = [both(POSE_NAMES.stand, tr`沒有的動作都用這張代替`, 'stand'), both(POSE_NAMES.type0, tr`在位子上做事的時候`, 'type0'), both(POSE_NAMES.sofa, tr`沒事做、坐沙發的時候`, 'sofa')];
/** The others, folded away until they are asked for. */
export const MORE_ROWS: readonly SlotRow[] = [
  typing(tr`打字的手・朝左`, 'dl'),
  typing(tr`打字的手・朝右`, 'dr'),
  { name: tr`背面站著`, says: tr`背對你走路、背對你坐著的時候`, slots: [{ slot: 'stand@ul', name: tr`背面朝左` }, { slot: 'stand@ur', name: tr`背面朝右` }] },
  walks(tr`走路・正面朝左`, 'dl'),
  walks(tr`走路・正面朝右`, 'dr'),
  walks(tr`走路・背面朝左`, 'ul'),
  walks(tr`走路・背面朝右`, 'ur'),
  both(POSE_NAMES.raise, tr`有事要你決定的時候`, 'raise'),
  both(POSE_NAMES.think, tr`在想、在看的時候`, 'think'),
  both(POSE_NAMES.search, tr`找檔案、上網查的時候`, 'search'),
  both(POSE_NAMES.talk, tr`開會、聊天的時候`, 'talk'),
  both(POSE_NAMES.yay, tr`做成功的時候`, 'yay'),
  both(POSE_NAMES.oops, tr`沒成功的時候`, 'oops'),
  both(POSE_NAMES.sleep, tr`很久沒事、額度用完的時候`, 'sleep'),
  both(POSE_NAMES.cup, tr`休息時間`, 'cup'),
  both(POSE_NAMES.game, tr`休息時間`, 'game'),
  both(POSE_NAMES.stretch, tr`休息時間`, 'stretch'),
  { name: POSE_NAMES.wavepose, says: tr`走到前面叫你的時候`, slots: [{ slot: 'wavepose@dl', name: LEFT! }] },
  { name: POSE_NAMES.held, says: tr`用滑鼠抓起來的時候`, slots: [{ slot: 'held@dl', name: LEFT! }] },
  { name: POSE_NAMES.dizzy, says: tr`被搖太久的時候`, slots: [{ slot: 'dizzy@dl', name: LEFT! }] },
];
