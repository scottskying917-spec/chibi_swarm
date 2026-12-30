import type { Drawing } from '../../maker/painter.ts';
import type { Situation } from '../../maker/wearing.ts';

/**
 * What is played on the stage, and when. Everything a figure does is drawn beforehand, in small steps, and laid out in
 * strips: a breath is one, the lids are one, a hand over its keys is one. A moment is a place on a strip, and between
 * two steps both are seen, so that no two frames of the screen are the same however fast it is.
 */

/** Pictures in a row, by their names. */
export type Strip = {
  readonly names: readonly string[];
  /** After the last comes the first. */
  readonly isRound?: true;
  /** What lies between two steps is far apart: the nearer of them is seen, and never both. */
  readonly isApart?: true;
  /** What it is played for goes on without it: its first picture is enough to begin. */
  readonly mayWait?: boolean;
};
export type Film = {
  /** What is shown until it can be played, and whenever nothing is to move: with it the playing begins too. */
  readonly first: string;
  readonly pictures: ReadonlyMap<string, Drawing>;
  readonly strips: Readonly<Record<string, Strip>>;
};

/** How finely each is drawn. A walk lasts as long as its pictures at sixty a second. */
export const STEPS = { breath: 12, lids: 4, hand: 8, tap: 4, dizzy: 20, walk: 40 } as const;
export const WALK = 660;
const BREATH = 3400;
const ASLEEP = 4480;
const REELS = 2600;

const range = (count: number): readonly number[] => Array.from({ length: count }, (_, i) => i);
const swing = (breath: number): number => breath * 0.7 - 0.35;
const breathing = (breath: number): Drawing => ({ breath, sway: swing(breath) });
/** A hand from one side to the other: in its middle the mouth is shut, and so it is at the ends; the hair and the skirt go with it. */
const waving = (to: number, speaks: boolean): Drawing => ({ breath: 0.4 * to * to, sway: swing(0.4 * to * to), wag: to, ...(speaks && { talk: Math.sin(Math.PI * to) ** 2 }) });

const SPEAKS: ReadonlySet<Situation> = new Set(['talk', 'wavepose']);
const WAVES: ReadonlySet<Situation> = new Set(['talk', 'wavepose', 'raise']);

/** Everything one situation is played from. */
export function filmOf(act: Situation): Film {
  const pictures = new Map<string, Drawing>();
  const strips: Record<string, Strip> = {};
  /** `to`: 0 to 1 along the strip. One that is there already is taken as it is. */
  const strip = (name: string, names: readonly string[], drawn: (to: number) => Drawing, more: Omit<Strip, 'names'> = {}): void => {
    names.forEach((one, i) => pictures.has(one) || pictures.set(one, drawn(i / (more.isRound ? names.length : names.length - 1))));
    strips[name] = { names, ...more };
  };
  const lids = (name: string, open: string, as: Drawing): void =>
    strip(name, [open, ...range(STEPS.lids).map((i) => `${name}${i + 1}`)], (to) => ({ ...as, blink: to }), { isApart: true, mayWait: true });

  if (act === 'walk') strip('walk', range(STEPS.walk).map((i) => `w${i}`), (to) => ({ stride: to * 4, sway: 0.5 * Math.cos(to * 2 * Math.PI) }), { isRound: true, isApart: true });
  else if (act === 'dizzy') strip('sway', range(STEPS.dizzy + 1).map((i) => `s${i}`), (to) => ({ sway: to * 2 - 1 }));
  else if (act === 'type0') {
    for (const tap of ['far', 'near'] as const) strip(tap, ['rest', ...range(STEPS.tap).map((i) => `${tap}${i + 1}`)], (to) => (to === 0 ? {} : { tap, tapBy: to }), { isApart: true }); // two pictures of a hand laid over each other would be a hand with ten fingers
    lids('low', 'rest', {});
  } else {
    const breaths = range(STEPS.breath + 1).map((i) => `b${i}`);
    // The z's of one asleep rise and sink with its breath.
    strip('breath', breaths, (to) => (act === 'sleep' ? { breath: to, t: to } : breathing(to)));
    if (act !== 'sleep') {
      if (WAVES.has(act)) strip('hand', range(STEPS.hand * 2 + 1).map((i) => (i === STEPS.hand ? 'b0' : `h${i}`)), (to) => waving(to * 2 - 1, SPEAKS.has(act)));
      lids('low', 'b0', breathing(0));
      lids('high', breaths.at(-1)!, breathing(1));
    }
  }
  // One that reels begins upright.
  return { first: act === 'dizzy' ? `s${STEPS.dizzy / 2}` : pictures.keys().next().value!, pictures, strips };
}

/** The eyes shut by one of these: at the lowest of a breath, and at its highest. */
export const isLids = (strip: string): boolean => strip === 'low' || strip === 'high';

/** In which order they are drawn: what is needed to begin, then what lies between, and the lids last. */
export function inOrder({ first, pictures, strips }: Film): readonly string[] {
  const needed = Object.values(strips).flatMap(beginningOf);
  const lids = new Set(Object.entries(strips).flatMap(([name, strip]) => (isLids(name) ? strip.names : [])));
  const all = [...pictures.keys()];
  return [...new Set([first, ...needed, ...all.filter((name) => !lids.has(name)), ...all])];
}
/**
 * What has to be there of a strip before it is played: all of it, so that it never begins in leaps. Of a walk every second
 * step, each as far from the next as any other: that is thirty a second. Of the lids the open eyes: until the others are
 * there it does not blink.
 */
export const beginningOf = ({ names, isRound, isApart, mayWait }: Strip): readonly string[] => (mayWait === true ? names.slice(0, 1) : isApart === true && isRound === true ? names.filter((_, i) => i % 2 === 0) : names);
/** What is played of a strip: its beginning until the rest is there too, all of it at once, so that its steps are always alike. */
export function playable(strip: Strip, there: { has(name: string): boolean }): { has(name: string): boolean } {
  if (strip.names.every((name) => there.has(name))) return there;
  const its = beginningOf(strip);
  return { has: (name) => its.includes(name) && there.has(name) };
}

/** What is seen at a place on a strip (0 to 1) of the pictures that are there: one, or two that are next to each other, the second by its share. */
export function seenAt({ names, isRound, isApart }: Strip, at: number, there: { has(name: string): boolean }): readonly [name: string, other: string | null, share: number] | null {
  const count = names.length;
  const x = (isRound ? at - Math.floor(at) : Math.min(1, Math.max(0, at))) * (isRound ? count : count - 1);
  const its = (i: number): string => names[((i % count) + count) % count]!;
  if (!isApart) {
    const [low, share] = [Math.floor(x), x - Math.floor(x)];
    if (share < 0.004 && there.has(its(low))) return [its(low), null, 0];
    if (there.has(its(low)) && there.has(its(low + 1))) return [its(low), its(low + 1), share];
  }
  const nearest = Math.round(x);
  for (let far = 0; far < count; far++)
    for (const i of x < nearest ? [nearest - far, nearest + far] : [nearest + far, nearest - far]) if ((isRound || (i >= 0 && i < count)) && there.has(its(i))) return [its(i), null, 0];
  return null;
}

// ---------- the time ----------

/** `lift`: how high it is off the floor. `turn`: in degrees, about the hand that holds it or about its feet. `tall`: how much it is stretched. */
export type Moment = { readonly strip: string; readonly at: number; readonly lift?: number; readonly turn?: number; readonly tall?: number };

/** Which hand is up, beat by beat, while the other is on its keys: a few keys in one go, left and right in turn, and a halt, as people type. */
const KEYS = ['far', 'near', 'far', 'near', 'near', '', 'far', 'near', 'far', '', 'near', 'far', 'near', 'far', 'near', '', '', ''] as const;
const BEAT = 150;
/** How far the hand goes to one side and to the other while it talks, and how long it takes for the whole of it. */
const SWINGS: Readonly<Partial<Record<Situation, readonly number[]>>> = { talk: [1, -0.8, 0.55, -1, 0.75], wavepose: [1, -1, 0.9, -1, 0.6], raise: [1, -1, 1, -1, 0.7] };
const SWING = 520;
const full = (t: number, long: number): number => (t / long) * Math.PI * 2;
const breathAt = (t: number, long = BREATH): number => (1 - Math.cos(full(t, long))) / 2;

/** One round of a situation: how long it is, and when it is still for a moment, so that the eyes can shut: by which strip. */
export function roundOf(act: Situation): { readonly long: number; readonly rests: readonly (readonly [at: number, lids: 'low' | 'high'])[] } {
  if (act === 'walk') return { long: WALK, rests: [] };
  if (act === 'sleep') return { long: ASLEEP, rests: [] };
  if (act === 'dizzy') return { long: REELS, rests: [] };
  if (act === 'type0') return { long: KEYS.length * BEAT, rests: KEYS.flatMap((key, i) => (key === '' && KEYS[i + 1] === '' && KEYS[i - 1] !== '' ? [[i * BEAT, 'low'] as const] : [])) };
  const waves = (SWINGS[act]?.length ?? 0) * SWING;
  // At its lowest and at its highest a breath stands still.
  return { long: waves + BREATH, rests: [[waves, 'low'], [waves + BREATH / 2, 'high']] };
}

/** What is seen so many milliseconds into a situation. `real`: the same without what the eyes held up. */
export function momentOf(act: Situation, t: number, real: number = t): Moment {
  const { long } = roundOf(act);
  const at = t % long;
  if (act === 'walk') return { strip: 'walk', at: at / long };
  if (act === 'sleep') return { strip: 'breath', at: breathAt(at, long) };
  if (act === 'dizzy') {
    const sway = Math.sin(full(at, long));
    return { strip: 'sway', at: (sway + 1) / 2, turn: sway * 2.2 };
  }
  if (act === 'type0') {
    const key = KEYS[Math.floor(at / BEAT)]!;
    const up = key === '' ? 0 : Math.sin(((at % BEAT) / BEAT) * Math.PI);
    // With every key the whole of it gives a little.
    return { strip: key === '' ? 'far' : key, at: up, tall: 1 + 0.006 * breathAt(real) + 0.004 * up };
  }
  const swings = SWINGS[act] ?? [];
  const waves = swings.length * SWING;
  if (at < waves) {
    // It begins slowly and ends slowly.
    const by = (at / waves - (0.75 * Math.sin(full(at, waves))) / (2 * Math.PI)) * swings.length;
    return { strip: 'hand', at: (1 + swings[Math.floor(by)]! * Math.sin((by % 1) * Math.PI)) / 2 };
  }
  const breath = { strip: 'breath', at: breathAt(at - waves) };
  if (act === 'held') return { ...breath, turn: Math.sin(full(real, 1900)) * 3.4, lift: 34 };
  if (act === 'yay' && real % 2520 < 1260) return { ...breath, lift: Math.max(0, Math.sin((real / 420) * Math.PI)) * 9 };
  return breath;
}

/** The eyes shut, are shut, and open: how far, so many milliseconds in. */
const [SHUTTING, SHUT, OPENING] = [70, 60, 110];
export const BLINK = SHUTTING + SHUT + OPENING;
export function lidsAt(t: number): number {
  const by = t < SHUTTING ? t / SHUTTING : t < SHUTTING + SHUT ? 1 : Math.max(0, 1 - (t - SHUTTING - SHUT) / OPENING);
  return by * by * (3 - 2 * by);
}

export type Play = { /** What is seen so many milliseconds after the last time. */ next(passed: number): Moment };
/**
 * A situation as it goes on. Now and then the eyes shut: when it is still for a moment, and it stays so until they are
 * open again. `chance`: 0 to 1, by which the time between two blinks differs.
 */
export function playOf(act: Situation, chance: () => number = Math.random): Play {
  const { long, rests } = roundOf(act);
  let [t, real] = [0, 0];
  let blink: { readonly lids: 'low' | 'high'; since: number } | null = null;
  let due = 1800 + chance() * 1500;
  /** The next rest after now that lies no later than `to`. */
  const restBy = (to: number): readonly [number, 'low' | 'high'] | undefined => {
    for (let round = Math.floor(t / long) * long; round <= to; round += long) for (const [at, lids] of rests) if (round + at > t && round + at <= to) return [round + at, lids];
    return undefined;
  };
  return {
    next(passed) {
      real += passed;
      if (blink !== null) {
        blink.since += passed;
        if (blink.since < BLINK) return { ...momentOf(act, t, real), strip: blink.lids, at: lidsAt(blink.since) };
        t += blink.since - BLINK;
        blink = null;
        due = real + 2400 + chance() * 3200;
        return momentOf(act, t, real);
      }
      const rest = real >= due ? restBy(t + passed) : undefined;
      if (rest === undefined) t += passed;
      else {
        blink = { lids: rest[1], since: t + passed - rest[0] };
        t = rest[0];
        return { ...momentOf(act, t, real), strip: blink.lids, at: lidsAt(blink.since) };
      }
      return momentOf(act, t, real);
    },
  };
}

/** Which of these go so that no more than `most` bytes are kept: the first of them first, and none that is needed, however much that is. */
export function tooMany<T extends { readonly bytes: number }>(all: readonly T[], most: number, isNeeded: (one: T) => boolean): readonly T[] {
  let bytes = all.reduce((sum, one) => sum + one.bytes, 0);
  return all.filter((one) => {
    if (bytes <= most || isNeeded(one)) return false;
    bytes -= one.bytes;
    return true;
  });
}
