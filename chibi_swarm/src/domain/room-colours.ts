import type { RoomChoices } from '../contracts/office-data.ts';
import { ROOM_SIZES } from './room.ts';
import { LIGHT_SIGNS, signsFor } from './window-colour.ts';
import { tr } from '../words/tr.ts';

/**
 * The colours the walls and the floor of a room can be given in place of the style's own, and what they make of the
 * paints a style draws with. What is kept of a room is a colour's name here, so a colour can be made better later.
 */
export type Colour = { readonly name: string; readonly paint: string };
export const ROOM_COLOURS: Readonly<Record<'wall' | 'floor', Readonly<Record<string, Colour>>>> = {
  wall: {
    cream: { name: tr`奶油`, paint: '#F4E3C1' },
    sakura: { name: tr`櫻粉`, paint: '#F2C4CC' },
    mint: { name: tr`薄荷`, paint: '#B9DFCB' },
    sky: { name: tr`天空`, paint: '#B7D5EE' },
    lilac: { name: tr`丁香`, paint: '#CFC1E8' },
    pine: { name: tr`松林`, paint: '#2F5A4E' },
    night: { name: tr`夜藍`, paint: '#2E3D69' },
    grape: { name: tr`葡萄`, paint: '#54346A' },
  },
  floor: {
    milktea: { name: tr`奶茶`, paint: '#D8BE9F' },
    honey: { name: tr`蜂蜜`, paint: '#E0B26C' },
    berry: { name: tr`莓果`, paint: '#DBA3AE' },
    matcha: { name: tr`抹茶`, paint: '#AFC79A' },
    cloud: { name: tr`雲朵`, paint: '#D5DDE8' },
    walnut: { name: tr`胡桃`, paint: '#85593F' },
    slate: { name: tr`石板`, paint: '#55617A' },
    dusk: { name: tr`暮紫`, paint: '#50406F' },
  },
};

const named = <T>(table: Readonly<Record<string, T>>, name: unknown): name is string => typeof name === 'string' && Object.hasOwn(table, name);
/** What somebody chose for a room, as far as there is such a thing: a name nobody knows is the style's own. */
export function choicesOf({ wall, floor, size }: { readonly [choice in keyof RoomChoices]?: unknown }): RoomChoices {
  return { ...(named(ROOM_COLOURS.wall, wall) && { wall }), ...(named(ROOM_COLOURS.floor, floor) && { floor }), ...(named(ROOM_SIZES, size) && { size }) };
}

/** Whether what is written over this colour is to be light. */
export const isDark = (paint: string): boolean => signsFor(paint) === LIGHT_SIGNS;

/**
 * What is of another stuff than the wall or the floor it is on, or is light, keeps its colour whatever that is painted:
 * gold and brass, timber and iron, corals, the daylight in the water.
 */
const STUFF = {
  gold: ['#D4AF67', 'rgba(212,175,103,.85)', 'rgba(212,175,103,.75)'],
  brass: ['#C79B58', '#7A5726', '#1D334A'],
  coral: ['#D97874', '#E6A36A'],
  daylight: ['rgba(184,250,255,.11)', 'rgba(255,255,255,.12)'],
  timber: ['#7A5032', '#8C5E3C', '#3A281E', '#73492D', '#A57550'],
  iron: ['#3B3E45', '#33363C', '#5C606A'],
} as const;
const KEEPS: ReadonlySet<string> = new Set(Object.values(STUFF).flat());

type Three = readonly [number, number, number];
const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const shown = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
/** A colour of the screen (0 to 255 each) by how light it is to the eye (0 to 1) and by its hue: the measure called Oklab. */
function seenAs([red, green, blue]: Three): Three {
  const [r, g, b] = [linear(red / 255), linear(green / 255), linear(blue / 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** The way back. */
function onScreen([light, a, b]: Three): Three {
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [shown(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), shown(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), shown(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
const channels = (paint: string): Three => (paint.startsWith('#') ? [1, 3, 5].map((at) => Number.parseInt(paint.slice(at, at + 2), 16)) : paint.slice(paint.indexOf('(') + 1).split(',').slice(0, 3).map(Number)) as unknown as Three;

/** What becomes of a paint of a room's. */
export type Shade = (paint: string) => string;
export const AS_IT_IS: Shade = (paint) => paint;
/** No shade is darker or lighter than these: at either end a step more would no longer be seen as a colour. */
const [DARKEST, LIGHTEST] = [0.1, 0.985];
/**
 * What becomes of the paints of a wall or a floor whose own colour is `own`, once the one of `colours` that is named
 * `chosen` takes its place: each is as much lighter or darker than the new colour as it was than the old, in the new
 * one's hue, and lets as much show through. What is of another stuff stays. With none chosen every paint is as it is.
 */
export function shadeOf(colours: Readonly<Record<string, Colour>>, chosen: string | undefined, own: string): Shade {
  const colour = chosen === undefined ? undefined : colours[chosen];
  if (colour === undefined) return AS_IT_IS;
  const [[light, a, b], [from]] = [seenAs(channels(colour.paint)), seenAs(channels(own))];
  return (paint) => {
    if (KEEPS.has(paint)) return paint;
    const [r, g, blue] = onScreen([Math.min(LIGHTEST, Math.max(DARKEST, light + seenAs(channels(paint))[0] - from)), a, b]);
    if (!paint.startsWith('#')) return `rgba(${r},${g},${blue},${paint.slice(paint.lastIndexOf(',') + 1)}`;
    return '#' + [r, g, blue].map((v) => v.toString(16).padStart(2, '0')).join('');
  };
}
