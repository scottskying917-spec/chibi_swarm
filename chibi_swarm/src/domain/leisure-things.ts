import type { Vendor } from '../contracts/activity.ts';
import { mixed, shareOf } from './talk-play.ts';

/**
 * What the four do when they have nothing to do: the things one does alone and the things two do together, how much
 * each of the four likes each of them, and how long things take. By nature: Claude likes its tea and reading, GPT
 * talking, playing and stretching, Gemini the board (which puzzles it more often), snacks and dozing, Grok the arcade
 * and the sofas, and picking a fight. They are weights, not rules: everyone does everything now and then. Nothing here
 * has a clock, and chance is only ever read off a seed.
 */

/** What one does alone. `cup`: a drink; `file`: a book or a file at the shelf; `arcade`: the arcade, or what the room has in its place; `watch`: the television, or what the room has in its place, where that has a screen. */
export const ALONE = ['cup', 'board', 'file', 'sofa', 'doze', 'stretch', 'arcade', 'watch'] as const;
export type Alone = (typeof ALONE)[number];
/** What two do together. */
export const TOGETHER = ['chat', 'game', 'fight'] as const;
export type Together = (typeof TOGETHER)[number];
/** `calm`: comes running to two who fight, and listens to them. */
export type Thing = Alone | Together | 'calm';

export const isTogether = (thing: Thing): thing is Together => (TOGETHER as readonly Thing[]).includes(thing);

/** A stretch of time to pick from, in milliseconds: from and to. */
export type Span = readonly [number, number];

/** The ways of one of the four when it is free. */
type Nature = {
  /** How long it sits at its place before it goes and does something. */
  readonly rests: Span;
  readonly alone: Readonly<Record<Alone, number>>;
  readonly together: Readonly<Record<Together, number>>;
  /** How often it looks for company first, when another is free too. */
  readonly invites: number;
  /** How often it understands what it reads at once. */
  readonly understands: number;
  /** How often it wins at the arcade. */
  readonly wins: number;
  /** How long it talks before it lets the other talk. */
  readonly talks: number;
  /** How easily it is made to fight: 0, never. */
  readonly fiery: number;
};
export const NATURES: Readonly<Record<Vendor, Nature>> = {
  claude: {
    rests: [22_000, 40_000],
    alone: { cup: 5, board: 3, file: 5, sofa: 2, doze: 1.5, stretch: 1.5, arcade: 1.5, watch: 2 },
    together: { chat: 5, game: 4, fight: 0 },
    invites: 0.3,
    understands: 0.75,
    wins: 0.6,
    talks: 1300,
    fiery: 0,
  },
  gpt: {
    rests: [16_000, 33_000],
    alone: { cup: 2, board: 2, file: 1.5, sofa: 2, doze: 1.5, stretch: 4, arcade: 3, watch: 2.5 },
    together: { chat: 5, game: 5, fight: 2 },
    invites: 0.42,
    understands: 0.65,
    wins: 0.55,
    talks: 2600,
    fiery: 0.8,
  },
  gemini: {
    rests: [12_000, 24_000],
    alone: { cup: 3.5, board: 5, file: 2, sofa: 2, doze: 4, stretch: 1.5, arcade: 2, watch: 3.5 },
    together: { chat: 5, game: 5, fight: 1.5 },
    invites: 0.33,
    understands: 0.3,
    wins: 0.4,
    talks: 1900,
    fiery: 0.5,
  },
  grok: {
    rests: [14_000, 30_000],
    alone: { cup: 2, board: 1.5, file: 1.5, sofa: 5, doze: 2, stretch: 2, arcade: 5, watch: 3 },
    together: { chat: 4, game: 4, fight: 6 },
    invites: 0.35,
    understands: 0.6,
    wins: 0.65,
    talks: 2000,
    fiery: 1.4,
  },
};

/** How long the things take, in milliseconds. */
export const LASTS = {
  /** Before the counter, or the open fridge, until the drink is ready; and the drink. */
  pours: 1400,
  drinks: [5000, 9000],
  reads: [3400, 5600],
  leafs: [2800, 5000],
  puzzled: 2600,
  gotit: 2000,
  sits: [8000, 17_000],
  dozes: [20_000, 60_000],
  stretches: [3400, 5200],
  arcade: [9000, 14_000],
  watches: [12_000, 24_000],
  /** Choosing a snack from the shelf, and eating it. */
  chooses: 2600,
  eats: 5500,
  /** How the arcade, or a game of two, ended. */
  result: 2800,
  chat: 7000,
  game: [12_000, 18_000],
  /** One faces the other in anger, then both; then nobody sees which is which; then each is sorry its own way. */
  faces: 800,
  smoke: 2000,
  after: 2600,
  /** With Claude on its way the two go on until so long after it is there, and at the most so much longer than they would have. */
  stops: 400,
  goesOn: 3500,
} as const satisfies Record<string, number | Span>;

/** How often one does a second thing on the way before it goes back to its place. */
export const SECOND = 1 / 3;
/** Two are together at one thing no sooner than this after two were before. */
export const BETWEEN_SCENES = 25_000;
/** The same two are not together again for so long, longer after a fight. */
export const APART_AGAIN: Readonly<Record<Together, number>> = { chat: 90_000, game: 90_000, fight: 180_000 };
/** One does not wait longer than this for the other to be there: with a longer way than that neither goes. */
export const WAITS_MOST = 15_000;
/** Nobody sets out by itself within this of another, in milliseconds: the four never move in step. */
export const NOT_IN_STEP = 1500;
/** How fast Claude runs to two who fight, in tiles a second. */
export const RUNS_AT = 3.1;

/** Chance: a share from 0 up to 1 for each name asked for, always the same for the same name. */
export type Chance = (what: string) => number;
/** The chance of one moment for one of the four, from the day's seed. */
export const chanceAt = (seed: number, vendor: Vendor, now: number): Chance => {
  const own = mixed(`${vendor} ${now}`, seed);
  return (what) => shareOf(own, what);
};
/** A length of time from this stretch, by chance. */
export const spanAt = ([from, to]: Span, share: number): number => Math.round(from + (to - from) * share);

/** The things in the order chance has them: the more one weighs, the sooner it comes, as a rule. One that weighs nothing is left out. */
export function drawn<T extends string>(weights: readonly (readonly [T, number])[], chance: Chance): T[] {
  return weights
    .filter(([, weight]) => weight > 0)
    .map(([what, weight]) => ({ what, at: -Math.log(1 - chance(`draw ${what}`)) / weight }))
    .sort((a, b) => a.at - b.at)
    .map(({ what }) => what);
}
/** The same things in an order of chance's own. */
export const shuffled = <T>(things: readonly T[], name: string, chance: Chance): T[] =>
  things
    .map((thing, i) => ({ thing, at: chance(`${name} ${i}`) }))
    .sort((a, b) => a.at - b.at)
    .map(({ thing }) => thing);

/**
 * What a small drawing shows of one at a thing: the sign over the head of one who talks, the vein of one who is angry,
 * the cloud two who fight are in, and what is left of that right after, with the papers one of them lost on the floor.
 */
export type Shows = { readonly is: 'glyph'; readonly glyph: string } | { readonly is: 'vein' } | { readonly is: 'smoke' } | { readonly is: 'after'; readonly papers: boolean };
/** What one is out for in its free time, with whom, and in which room (the letter its pictures begin with): what is said of it comes from this. */
export type Life = { readonly thing: Thing; readonly with: Vendor | null; readonly room: string };
/** The same as it is at a moment. `there`: it is at it, not on its way or waiting for the other. */
export type Living = Life & { readonly there: boolean; readonly shows: Shows | null };
