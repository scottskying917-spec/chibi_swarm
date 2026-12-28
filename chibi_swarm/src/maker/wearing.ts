import { plainLine } from '../contracts/plain-text.ts';
import { freeLookName } from '../domain/looks.ts';
import { tr } from '../words/tr.ts';
import { colourName } from './names.ts';
import { faces, get, gestures, items, K, NATURE_TABLE, parts, poses, type Item } from './shelf.ts';

/**
 * A look of the character maker: what it is made of, what goes together with what, and how it is changed. Nothing is
 * drawn here, and no look is changed in place: whoever changes one gets another.
 */

/** The character's own side, not that of the picture. */
export type Side = 'left' | 'right';
type Colours = readonly (string | null)[];
/** An object that is worn. `c`: its colours, null or missing where it keeps its own. */
export type Part = { readonly id: string; readonly c: Colours; readonly side?: Side };

const HAIR_KINDS = ['front', 'side', 'backhair'] as const;
const ONE_KINDS = ['ears', 'neck', 'top', 'bottom', 'socks', 'shoes'] as const;
const MANY_KINDS = ['head', 'face', 'back', 'wrist'] as const;
export type KindOfHair = (typeof HAIR_KINDS)[number];
export type KindOfOne = (typeof ONE_KINDS)[number];
/** Several of these can be worn at once. */
export type KindOfMany = (typeof MANY_KINDS)[number];
export type Kind = KindOfHair | KindOfOne | KindOfMany;
export const KINDS: readonly Kind[] = [...HAIR_KINDS, ...ONE_KINDS, ...MANY_KINDS];
/** Under what the hair is kept in a look. */
const HAIR_PLACE = { front: 'front', side: 'side', backhair: 'back' } as const satisfies Record<KindOfHair, string>;
const isHair = (kind: Kind): kind is KindOfHair => (HAIR_KINDS as readonly string[]).includes(kind);
const isMany = (kind: Kind): kind is KindOfMany => (MANY_KINDS as readonly string[]).includes(kind);

/** What there is for the person to set: `walk` is four poses. */
export const SITUATIONS = ['stand', 'walk', 'type0', 'raise', 'talk', 'think', 'yay', 'oops', 'sofa', 'sleep', 'cup', 'game', 'stretch', 'search', 'wavepose', 'held', 'dizzy'] as const;
export type Situation = (typeof SITUATIONS)[number];
const STRIDE = ['walk0', 'walk1', 'walk2', 'walk3'] as const;
export type Pose = Exclude<Situation, 'walk'> | (typeof STRIDE)[number];
/** What a character does in a pose: the gesture, by its number, its face, the thing in its hands (false: none), and that thing's colours. */
export type Act = { readonly gesture?: number; readonly face?: string; readonly thing?: string | false; readonly c?: Colours };

export type Made = {
  readonly v: 1;
  readonly name: string;
  readonly skin: string;
  readonly eyes: { readonly left: string; readonly right: string; readonly lid: string; readonly lash: 0 | 1 | 2 };
  readonly blush: { readonly colour: string; readonly strength: number };
  readonly brow: { readonly id: string };
  /** Small fangs, one or two, whenever the mouth is open. */
  readonly fang?: 1 | 2;
  /** `tip`: the colour the hair runs into, if it is another. */
  readonly hair: { readonly colour: string; readonly tip: string | null; readonly front: Part | null; readonly side: Part | null; readonly back: Part | null };
  readonly ears: Part;
  readonly head: readonly Part[];
  readonly face: readonly Part[];
  readonly neck: Part | null;
  readonly top: Part;
  /** Kept where a dress is worn, and not seen then. */
  readonly bottom: Part | null;
  readonly socks: Part | null;
  readonly shoes: Part | null;
  readonly back: readonly Part[];
  readonly wrist: readonly Part[];
  readonly acts: Readonly<Partial<Record<Pose, Act>>>;
};

const HUMAN: Part = { id: 'human', c: [] };
/** Where nothing is worn below, there has to be something. */
const BELOW: Part = { id: 'shorts', c: [] };
const TEE: Part = { id: 'tee', c: [] };
const HAIR_UP: Part = { id: 'up', c: [] };

export function worn(look: Made, kind: Kind): readonly Part[] {
  if (isMany(kind)) return look[kind];
  const part = isHair(kind) ? look.hair[HAIR_PLACE[kind]] : look[kind];
  return part === null ? [] : [part];
}
export const partOf = (look: Made, kind: Kind, id: string): Part | null => worn(look, kind).find((part) => part.id === id) ?? null;
/** Its top has a skirt of its own: what is worn below is not seen. */
export const isDress = (look: Made): boolean => get('top', look.top.id)?.skirt !== undefined;
/** Wings, and hair that stands off, need room at the sides of a picture. */
export const isWide = (look: Made): boolean => look.back.some(({ id }) => !/^(cat|fox)-tail$/.test(id)) || /twin|side|drills|pony|verylong/.test(look.hair.back?.id ?? '');

// ---------- what goes together ----------

/*
 * What cannot be worn together, because it sits on the same spot or hides the other. Two lists: each of the one with
 * each of the other. One list: only one out of it. An object is written as its id where it is on the head, and
 * otherwise with what it is of before it (`BEFORE`).
 */
const HATS = 'beret cap witch knit straw';
const FUR = 'ears.cat ears.fox ears.bear ears.rabbit';
const CROWNS = 'crown tiara sprout bow';
const PHONES = 'headphones catphones';
type Rule = readonly [one: string, other?: string];
const NEVER: readonly Rule[] = [
  [HATS],
  [`${CROWNS} halo ahoge ahoge2`],
  [`${PHONES} maidband wreath`],
  ['horns ram imphorns batwings'],
  ['twobows bows'],
  ['buns', 'bun sidetail lowbun'],
  [HATS, `${CROWNS} halo ahoge ahoge2 catphones maidband wreath horns ram imphorns buns twobows knot clips stars`],
  ['witch straw', 'headphones batwings'],
  ['cap knit straw', 'flower'],
  ['maidband wreath', 'crown tiara bow'],
  [PHONES, `${CROWNS} ahoge ahoge2 ram imphorns twobows bows flower`],
  ['catphones', 'horns'],
  ['bow', 'buns'],
  ['imphorns', 'crown bow sprout halo buns'],
  ['horns', 'buns twobows'],
  ['ram', 'flower knot buns twobows bun sidetail maidband wreath'],
  ['batwings', 'flower bun sidetail'],
  ['twobows', 'flower knot clips stars bun sidetail buns'],
  ['flower', 'bows'],
  [FUR, 'witch straw catphones horns ram imphorns'],
  ['ears.rabbit', 'bow sprout halo crown'],
  ['ears.dog', `${HATS} ${PHONES} maidband wreath horns ram batwings twobows buns bun`],
  ['face.round-glasses face.square-glasses face.eyepatch face.monocle'],
  ['back.bat-wings back.angel-wings back.dragon back.rucksack back.cape back.big-bow'],
  ['back.cat-tail back.fox-tail back.dragon'],
];
/** Only where both are on the same side: the new one goes to the other side if that is free. */
const NOT_ON_ONE_SIDE: readonly Rule[] = [['flower knot clips stars'], ['bun sidetail'], ['flower', 'bun sidetail'], ['face.plaster face.stars'], ['face.mole', 'face.eyepatch']];
/** Not wrong, but too much at one spot: only what is made by chance keeps away from it. */
const CROWDED: readonly Rule[] = [
  ['hair.twinhigh', 'buns bun sidetail ram'],
  ['hair.pony hair.ponyside', 'buns bun sidetail'],
  ['hair.braids', 'plait'],
  ['hair.halfup', 'flower bun sidetail batwings'],
  ['streak', 'fringe.back fringe.baby'],
  ['back.cape', 'back.cat-tail back.fox-tail'],
];
/** Hair that hangs down leaves nothing for a low bun: with the bun it is one of these. */
const GOES_WITH_LOW_BUN: ReadonlySet<string> = new Set(['up', 'short', 'bob']);

type Pairs = ReadonlyMap<string, ReadonlySet<string>>;
function pairsOf(rules: readonly Rule[]): Pairs {
  const pairs = new Map<string, Set<string>>();
  const add = (one: string, other: string): void => {
    if (one === other) return;
    const there = pairs.get(one);
    if (there === undefined) pairs.set(one, new Set([other]));
    else there.add(other);
  };
  const objects = (list: string): readonly string[] => list.split(' ').map((id) => (id.includes('.') ? id : `head.${id}`));
  for (const [list, others = list] of rules) {
    for (const one of objects(list)) {
      for (const other of objects(others)) {
        add(one, other);
        add(other, one);
      }
    }
  }
  return pairs;
}
const HARD = pairsOf(NEVER);
const SIDED = pairsOf(NOT_ON_ONE_SIDE);
const LOOSE = pairsOf(CROWDED);

/** The kinds there are rules for, in the order what is worn is gone through, and how the rules call them. */
const BEFORE = { head: 'head', face: 'face', back: 'back', ears: 'ears', backhair: 'hair', front: 'fringe' } as const;
type RuledKind = keyof typeof BEFORE;
const RULED = Object.keys(BEFORE) as RuledKind[];
const isRuled = (kind: Kind): kind is RuledKind => Object.hasOwn(BEFORE, kind);
const tagOf = (kind: RuledKind, id: string): string => `${BEFORE[kind]}.${id}`;

type WornPart = { readonly kind: RuledKind; readonly part: Part };
const ruledOf = (look: Made): readonly WornPart[] => RULED.flatMap((kind) => worn(look, kind).map((part) => ({ kind, part })));
const sideOf = (part: Pick<Part, 'side'>): Side => part.side ?? 'left';
const otherSide = (side: Side): Side => (side === 'right' ? 'left' : 'right');
const lacksHairForBun = (kind: RuledKind, part: Part, other: WornPart): boolean => kind === 'head' && part.id === 'lowbun' && other.kind === 'backhair' && !GOES_WITH_LOW_BUN.has(other.part.id);

/** What is worn that does not go with this one. `loose`: what would only be too much is told as well. */
function against(look: Made, kind: RuledKind, part: Part, loose = false): readonly WornPart[] {
  const tag = tagOf(kind, part.id);
  return ruledOf(look).filter((other) => {
    if (other.kind === kind && other.part.id === part.id) return false;
    const its = tagOf(other.kind, other.part.id);
    if (HARD.get(tag)?.has(its)) return true;
    if (SIDED.get(tag)?.has(its) && sideOf(part) === sideOf(other.part)) return true;
    if (loose && LOOSE.get(tag)?.has(its)) return true;
    return lacksHairForBun(kind, part, other) || lacksHairForBun(other.kind, other.part, { kind, part });
  });
}
/** What in a look does not go together, two by two. A look that went through `fit`, `clean` or `chance` has none. */
export const wrongIn = (look: Made): readonly string[] => ruledOf(look).flatMap(({ kind, part }) => against(look, kind, part).map((other) => `${tagOf(kind, part.id)}+${tagOf(other.kind, other.part.id)}`));

// ---------- putting on and taking off ----------

/** So many of a kind can be worn at once: the first ones go. */
const MOST = 5;
/** What is made of hair lies lowest on the head, and a hat over whatever is left there. */
function inOrder(parts: readonly Part[]): readonly Part[] {
  const hats = HATS.split(' ');
  const rank = ({ id }: Part): number => (hats.includes(id) ? 2 : get('head', id)?.hair ? 0 : 1);
  return [...parts].sort((a, b) => rank(a) - rank(b));
}
/** The colour of its fur: that of the ears if they are furry, or that of the hair. */
const furOf = (look: Made): string => (/cat|fox|bear|dog/.test(look.ears.id) ? look.ears.c[0] : null) ?? look.hair.colour;

const withOne = (look: Made, kind: KindOfHair | KindOfOne, part: Part): Made => (isHair(kind) ? { ...look, hair: { ...look.hair, [HAIR_PLACE[kind]]: part } } : { ...look, [kind]: part });

/** An object by its kind and its name. */
export type Worn = { readonly kind: Kind; readonly id: string };
/** What came of putting something on. `off`: what had to go. `moved`: the side it went to, the other one being taken. `up`: the hair was put up for it. `dress`: what is worn below is hidden from now on. */
export type Fitted = { readonly look: Made; readonly off: readonly Worn[]; readonly moved: Side | null; readonly up: boolean; readonly dress: boolean };

/** Puts an object on, with everything that goes with it. `before`: how the person had it the last time, its colours and its side. */
export function fit(look: Made, kind: Kind, id: string, before: Part | null = null): Fitted {
  const item = get(kind, id);
  if (item === undefined) return { look, off: [], moved: null, up: false, dress: false };
  const off: Worn[] = [];
  let part: Part = { id, c: before === null ? [] : [...before.c], ...(item.side ? { side: before?.side ?? 'left' } : {}) };
  // A tail is of the same fur as the ears.
  if (kind === 'back' && before === null && id.endsWith('-tail')) part = { ...part, c: [furOf(look), look.hair.tip] };

  let moved: Side | null = null;
  if (part.side !== undefined && isRuled(kind) && partOf(look, kind, id) === null) {
    const isFree = (side: Side): boolean => !against(look, kind, { ...part, side }).some((other) => SIDED.get(tagOf(kind, id))?.has(tagOf(other.kind, other.part.id)));
    const side = otherSide(part.side);
    if (!isFree(part.side) && isFree(side)) {
      moved = side;
      part = { ...part, side };
    }
  }

  let next = look;
  let up = false;
  for (const other of isRuled(kind) ? against(look, kind, part) : []) {
    if (other.kind === 'backhair') {
      next = { ...next, hair: { ...next.hair, back: HAIR_UP } };
      up = true;
      continue;
    }
    next = takeOff(next, other.kind, other.part.id);
    off.push({ kind: other.kind, id: other.part.id });
  }

  const dress = kind === 'top' && item.skirt !== undefined && look.bottom !== null && !isDress(look);
  if (kind === 'top' && item.skirt === undefined && look.bottom === null) next = { ...next, bottom: BELOW };

  if (isMany(kind)) {
    const all = [...next[kind].filter((one) => one.id !== id), part];
    for (const one of all.slice(0, -MOST)) off.push({ kind, id: one.id });
    const left = all.slice(-MOST);
    next = { ...next, [kind]: kind === 'head' ? inOrder(left) : left };
  } else {
    next = withOne(next, kind, part);
  }
  return { look: next, off, moved, up, dress };
}
export const wear = (look: Made, kind: Kind, id: string, before: Part | null = null): Made => fit(look, kind, id, before).look;

/** Takes one object off, or everything of a kind. There are always ears and a top, and something below a top that is no dress. */
export function takeOff(look: Made, kind: Kind, id?: string): Made {
  if (isMany(kind)) return { ...look, [kind]: id === undefined ? [] : look[kind].filter((part) => part.id !== id) };
  if (isHair(kind)) return { ...look, hair: { ...look.hair, [HAIR_PLACE[kind]]: null } };
  if (kind === 'ears') return { ...look, ears: HUMAN };
  if (kind === 'top' || (kind === 'bottom' && !isDress(look))) return look;
  return { ...look, [kind]: null };
}

/** The look with that object changed, if it is worn. */
export function change(look: Made, kind: Kind, id: string, to: (part: Part) => Part): Made {
  if (isMany(kind)) return { ...look, [kind]: look[kind].map((part) => (part.id === id ? to(part) : part)) };
  const part = partOf(look, kind, id);
  return part === null ? look : withOne(look, kind, to(part));
}

/** Another side for an object that has one. What is there already changes places with it: `swapped`. */
export function toSide(look: Made, kind: Kind, id: string, side: Side): { readonly look: Made; readonly swapped: readonly Worn[] } {
  const part = partOf(look, kind, id);
  if (part === null || !get(kind, id)?.side) return { look, swapped: [] };
  const there = isRuled(kind) ? against(look, kind, { ...part, side }).filter((other) => other.part.side !== undefined) : [];
  let next = change(look, kind, id, (one) => ({ ...one, side }));
  for (const other of there) next = change(next, other.kind, other.part.id, (one) => ({ ...one, side: otherSide(side) }));
  return { look: next, swapped: there.map((other) => ({ kind: other.kind, id: other.part.id })) };
}

/** A look from elsewhere held to the same rules. What is made of hair gives way to what is put on; otherwise what comes later in its list stays. */
export function settle(look: Made): { readonly look: Made; readonly off: readonly Worn[] } {
  let next: Made = { ...look, head: [], face: [], back: [], wrist: [] };
  const off: Worn[] = [];
  for (const kind of MANY_KINDS) {
    for (const part of kind === 'head' ? inOrder(look.head) : look[kind]) {
      const fitted = fit(next, kind, part.id, part);
      next = fitted.look;
      off.push(...fitted.off);
    }
  }
  return { look: next, off };
}

// ---------- colours ----------

/**
 * One colour that can be changed. `value`: as it is now, null where the tips are as the hair. `own`: what it is by
 * itself. `likeHair`: by itself it is the colour of the hair, and `auto`: it is so now. `set` with null: its own again.
 */
export type Channel = { readonly name: string; readonly value: string | null; readonly own: string | null; readonly likeHair: boolean; readonly auto: boolean; set(look: Made, colour: string | null): Made };

/** A list of colours with that one in its place. */
function withColour(colours: Colours, index: number, colour: string | null): Colours {
  const next = [...colours];
  while (next.length <= index) next.push(null);
  next[index] = colour;
  return next;
}

/** The colours of an object that is worn. */
export function colours(look: Made, kind: Kind, id: string): readonly Channel[] {
  const item = get(kind, id);
  const part = partOf(look, kind, id);
  if (item === undefined || part === null) return [];
  return (item.colours ?? []).map((its, i) => {
    const likeHair = item.follow?.[i] === 'hair';
    const own = likeHair ? look.hair.colour : its;
    const chosen = part.c[i] ?? null;
    return { name: colourName(kind, id, i), value: chosen ?? own, own, likeHair, auto: likeHair && chosen === null, set: (to, colour) => change(to, kind, id, (one) => ({ ...one, c: withColour(one.c, i, colour) })) };
  });
}
/** The hair, and its tips. */
export const hairColours = (look: Made): readonly [Channel, Channel] => [
  { name: tr`頭髮`, value: look.hair.colour, own: null, likeHair: false, auto: false, set: (to, colour) => (colour === null ? to : { ...to, hair: { ...to.hair, colour } }) },
  { name: tr`髮尾`, value: look.hair.tip, own: null, likeHair: true, auto: look.hair.tip === null, set: (to, tip) => ({ ...to, hair: { ...to.hair, tip } }) },
];
export const eyeColours = (look: Made): readonly [Channel, Channel] => {
  const eye = (side: Side, name: string): Channel => ({ name, value: look.eyes[side], own: null, likeHair: false, auto: false, set: (to, colour) => (colour === null ? to : { ...to, eyes: { ...to.eyes, [side]: colour } }) });
  return [eye('left', tr`左眼`), eye('right', tr`右眼`)];
};
/** The colours of the thing it holds in a situation. Changing one says that it is this thing it holds, also where it came by itself. */
export function thingColours(look: Made, situation: Situation, thing: string): readonly Channel[] {
  const mine = actOf(look, situation);
  return (get('thing', thing)?.colours ?? []).map((own, i) => ({
    name: colourName('thing', thing, i),
    value: mine.c?.[i] ?? own,
    own,
    likeHair: false,
    auto: false,
    set: (to, colour) => {
      const next = withColour(actOf(to, situation).c ?? [], i, colour);
      return setAct(to, situation, { thing, c: next.some((one) => one !== null) ? next : null });
    },
  }));
}
/** A colour that nobody can take for this one: to find out where that one is seen. */
export const farFrom = (colour: string): string => (K.lch(colour)[0] > 0.6 ? '#1a1030' : '#b8ff40');

// ---------- what it does in each situation ----------

const posesOf = (situation: Situation): readonly Pose[] => (situation === 'walk' ? STRIDE : [situation]);
/** The pose that shows a situation. */
export const poseOf = (situation: Situation): Pose => posesOf(situation)[0]!;
/** What the person has set for it: what is not there comes by itself. */
export const actOf = (look: Made, situation: Situation): Act => look.acts[poseOf(situation)] ?? {};

/** Sets a part of what it does; null takes that part out again. */
export function setAct(look: Made, situation: Situation, more: { readonly [Part in keyof Act]?: Act[Part] | null }): Made {
  const acts = { ...look.acts };
  for (const pose of posesOf(situation)) {
    const next = Object.fromEntries(Object.entries({ ...acts[pose], ...more }).filter(([, value]) => value !== null && value !== undefined)) as Act;
    if (Object.keys(next).length === 0) delete acts[pose];
    else acts[pose] = next;
  }
  return { ...look, acts };
}
export function clearAct(look: Made, situation: Situation): Made {
  const acts = { ...look.acts };
  for (const pose of posesOf(situation)) delete acts[pose];
  return { ...look, acts };
}

/** One of the four ways to be. `pose`: the one that shows it best. */
export type Nature = { readonly id: string; readonly pose: Pose; readonly acts: Readonly<Partial<Record<Situation, Act>>> };
export const NATURES: readonly Nature[] = NATURE_TABLE.map(({ id, pose, acts }) => ({
  id,
  pose: pose as Pose,
  acts: Object.fromEntries(Object.entries(acts).map(([situation, [gesture, face, thing]]) => [situation, { ...(gesture === null ? {} : { gesture }), ...(face === undefined ? {} : { face }), ...(thing === undefined ? {} : { thing }) }])),
}));
/** What one of this nature does, in every situation, in place of whatever was set. */
export function withNature(look: Made, { acts }: Nature): Made {
  let next: Made = { ...look, acts: {} };
  for (const situation of SITUATIONS) {
    const its = acts[situation];
    if (its === undefined) continue;
    const { thing, ...rest } = its;
    next = setAct(next, situation, typeof thing === 'string' && get('thing', thing) !== undefined ? { ...rest, thing } : rest);
  }
  return next;
}
/** Whether two do the same in every situation. What is not set, and the first of its kind, are one. */
export function sameActs(one: Made['acts'], other: Made['acts']): boolean {
  const inOrder = (acts: Made['acts']): string => JSON.stringify(Object.entries(acts).sort(([a], [b]) => (a < b ? -1 : 1)).map(([pose, its]) => [pose, its.gesture ?? 0, its.face ?? '', its.thing ?? '', its.c ?? []]));
  return inOrder(one) === inOrder(other);
}
/** This situation as it was before the person set it: as its nature has it, where the rest is all of one nature, or else as it comes by itself. Null where it is so already. */
export function resetAct(look: Made, situation: Situation): Made | null {
  const without = clearAct(look, situation);
  const next = NATURES.map((nature) => withNature(look, nature)).find((as) => sameActs(clearAct(as, situation).acts, without.acts)) ?? without;
  return sameActs(next.acts, look.acts) ? null : next;
}
/** Another way to be, by chance: in each situation what one of the four natures does there, so that a face goes with what is done. */
export function chanceActs(look: Made, random: () => number = Math.random): Made {
  const ways = NATURES.map((nature) => withNature(look, nature).acts);
  const acts: Partial<Record<Pose, Act>> = {};
  for (const situation of SITUATIONS) {
    const way = ways[Math.floor(random() * ways.length)]!;
    for (const pose of posesOf(situation)) if (way[pose] !== undefined) acts[pose] = way[pose];
  }
  return { ...look, acts };
}

// ---------- a look that comes from outside ----------

export const COLOUR = /^#[0-9a-f]{6}$/i;
/** In characters, as it is kept beside the look. */
export const MADE_MOST = 20_000;
/** As many parts, and as many colours of one, as are looked at: nothing in the wardrobe needs more. */
const LIST_MOST = 8;
/** `lost`: what is not known here, a later version's maybe. `off`: what did not go together with the rest. */
export type Cleaned = { readonly look: Made; readonly lost: readonly { readonly kind: string; readonly id: string }[]; readonly off: readonly Worn[] };

type Fields = Readonly<Record<string, unknown>>;
/** What is in it, by name; nothing for what has no names in it. */
const fieldsOf = (from: unknown): Fields => (typeof from === 'object' && from !== null && !Array.isArray(from) ? (from as Fields) : {});
const colourIn = <Or extends string | null>(from: unknown, or: Or): string | Or => (typeof from === 'string' && COLOUR.test(from) ? from.toLowerCase() : or);
const oneOf = <One extends string | number>(from: unknown, all: readonly One[], or: One): One => all.find((one) => one === from) ?? or;
const coloursIn = (from: unknown): Colours => (Array.isArray(from) ? from : []).slice(0, LIST_MOST).map((one: unknown) => colourIn(one, null));
/** A model writes a number as text now and then. */
const numberIn = (from: unknown): number => (typeof from === 'number' || (typeof from === 'string' && from.trim() !== '') ? Number(from) : NaN);

function actIn(from: unknown, pose: Pose): Act | null {
  const { gesture, face, thing, c } = fieldsOf(from);
  const number = numberIn(gesture);
  const act: Act = {
    ...(gestures(pose)[number] === undefined ? {} : { gesture: number }),
    ...(faces().some(({ id }) => id === face) ? { face: face as string } : {}),
    ...(thing === false || (typeof thing === 'string' && get('thing', thing) !== undefined) ? { thing } : {}),
    ...(Array.isArray(c) ? { c: coloursIn(c) } : {}),
  };
  return Object.keys(act).length === 0 ? null : act;
}

/** Whatever came from outside, a file or a model, as a look: nothing is let in but what is known here, and what is missing is filled in. Null: there is no character in it. */
export function clean(from: unknown): Cleaned | null {
  const raw = fieldsOf(from);
  if (typeof raw.hair !== 'object' || raw.hair === null || Array.isArray(raw.hair)) return null;
  const lost: { kind: string; id: string }[] = [];
  const partIn = (kind: Kind, of: unknown): Part | null => {
    const { id, c, side } = fieldsOf(of);
    if (typeof id !== 'string') return null;
    const item = get(kind, id);
    if (item !== undefined) return { id, c: coloursIn(c), ...(item.side ? { side: side === 'right' ? 'right' : 'left' } : {}) };
    // `none` is how a model says that nothing is worn.
    if (id !== '' && id !== 'none') lost.push({ kind, id: plainLine(id).slice(0, 24) });
    return null;
  };
  const partsIn = (kind: KindOfMany): readonly Part[] => {
    const list: readonly unknown[] = Array.isArray(raw[kind]) ? raw[kind] : [raw[kind]];
    return list.slice(0, LIST_MOST).flatMap((one) => partIn(kind, one) ?? []);
  };

  const [eyes, blush, brow, hair, its] = [raw.eyes, raw.blush, raw.brow, raw.hair, raw.acts].map(fieldsOf) as [Fields, Fields, Fields, Fields, Fields];
  const acts: Partial<Record<Pose, Act>> = {};
  for (const { id } of poses()) {
    const pose = id as Pose;
    const act = actIn(its[pose], pose);
    if (act !== null) acts[pose] = act;
  }
  const strength = blush.strength;
  const look: Made = {
    v: 1,
    name: typeof raw.name === 'string' ? freeLookName(plainLine(raw.name).trim(), new Set()) : '',
    skin: colourIn(raw.skin, '#fff1e6'),
    eyes: { left: colourIn(eyes.left, '#f0af52'), right: colourIn(eyes.right, '#f0af52'), lid: oneOf(eyes.lid, parts.lids.map(({ id }) => id), 'round'), lash: oneOf<0 | 1 | 2>(eyes.lash, [0, 1, 2], 1) },
    blush: { colour: colourIn(blush.colour, '#fbc3ba'), strength: typeof strength === 'number' && Number.isFinite(strength) ? Math.max(0, Math.min(1, strength)) : 0.85 },
    brow: { id: oneOf(brow.id, parts.brows.map(({ id }) => id), 'soft') },
    ...(raw.fang === 1 || raw.fang === 2 ? { fang: raw.fang } : {}),
    hair: { colour: colourIn(hair.colour, '#c4d8e6'), tip: colourIn(hair.tip, null), front: partIn('front', hair.front), side: partIn('side', hair.side), back: partIn('backhair', hair.back) },
    ears: partIn('ears', raw.ears) ?? HUMAN,
    head: partsIn('head'),
    face: partsIn('face'),
    neck: partIn('neck', raw.neck),
    top: partIn('top', raw.top) ?? TEE,
    bottom: partIn('bottom', raw.bottom),
    socks: partIn('socks', raw.socks),
    shoes: partIn('shoes', raw.shoes),
    back: partsIn('back'),
    wrist: partsIn('wrist'),
    acts,
  };
  const settled = settle(look.bottom === null && !isDress(look) ? { ...look, bottom: BELOW } : look);
  return { look: settled.look, lost, off: settled.off };
}

/** The same from text, as it is kept or as a model wrote it. Null: too long, or no character in it. */
export function readMade(text: string): Cleaned | null {
  if (text.length > MADE_MOST) return null;
  try {
    return clean(JSON.parse(text));
  } catch {
    return null;
  }
}
/** The text that is kept beside the pictures of a look. */
export const writeMade = (look: Made): string => JSON.stringify(look);

/** Whether two that were read from a text are the same, in whatever order their fields are. */
function isSame(one: unknown, other: unknown): boolean {
  if (typeof one !== 'object' || typeof other !== 'object' || one === null || other === null) return one === other;
  const [its, others] = [Object.entries(one), new Map(Object.entries(other))];
  return Array.isArray(one) === Array.isArray(other) && its.length === others.size && its.every(([name, value]) => others.has(name) && isSame(value, others.get(name)));
}
/** A look from its text where nothing of it is left out, filled in or set otherwise by reading it: drawn here it is the character it was. Null for any other, of another version maybe. */
export function readWhole(text: string): Made | null {
  const read = readMade(text);
  return read !== null && isSame(JSON.parse(text), JSON.parse(writeMade(read.look))) ? read.look : null;
}

// ---------- by chance, with taste ----------

/** What stays as it is when a look is made by chance. `face`: eyes, brows, skin and blush. `things`: what is worn on the face. */
export type Lock = 'hair' | 'face' | 'ears' | 'head' | 'things' | 'neck' | 'top' | 'bottom' | 'socks' | 'shoes' | 'back' | 'wrist';

type Scheme = { readonly main: string; readonly second: string; readonly accent: string; readonly hair: readonly string[]; readonly eyes: string };
const scheme = (main: string, second: string, accent: string, hair: readonly string[], eyes: string): Scheme => ({ main, second, accent, hair, eyes });
/** Colours that go together, with hair and eyes that go with them. What is dark or nearly white in an object stays so. */
const SCHEMES: readonly Scheme[] = [
  scheme('#5b7fb8', '#e8c46a', '#d9586b', ['#e9d3a0', '#6b4a3a', '#c4d8e6'], '#4f8fd0'),
  scheme('#e58ea8', '#8fbfa8', '#f3d27a', ['#f4c9d3', '#7a5140', '#f2dcb0'], '#d8587f'),
  scheme('#7a68b8', '#e6b24f', '#d785b8', ['#4a3f66', '#b9a4e0', '#d9d4e6'], '#e0a83c'),
  scheme('#4f8f7a', '#e9d9ae', '#d97b4f', ['#8a5a3c', '#e2b98a', '#5d6b57'], '#5aa06e'),
  scheme('#c4483f', '#38405e', '#e9c46a', ['#33283a', '#d98452', '#ece6dc'], '#c9473f'),
  scheme('#8fb7de', '#f2a7b8', '#f6dc86', ['#f3e2b8', '#c6d9e7', '#f0c0cf'], '#6aa8e0'),
  scheme('#d98a4b', '#5d7a5a', '#8c3f3f', ['#d9763f', '#6e4430', '#e7c89a'], '#e39a3f'),
  scheme('#3f4a78', '#b8c4e8', '#e8a24f', ['#2f3350', '#8fa4d8', '#dfe3ee'], '#7c93e8'),
  scheme('#a7c48f', '#f0b8a0', '#7d9bb5', ['#a87850', '#cfd8b0', '#e9cfae'], '#8fae5a'),
  scheme('#b05f8f', '#4a3a5c', '#e7b0c8', ['#5c3550', '#d7a0c4', '#3a3246'], '#c46aa8'),
  scheme('#e2cba8', '#8b6b52', '#c05b52', ['#b58a62', '#f0e2c4', '#54392f'], '#b9793c'),
  scheme('#2f3440', '#c9ccd6', '#c2445c', ['#e6e8ee', '#2b2a36', '#a9b4c8'], '#c2445c'),
];
const SKINS = ['#fff1e6', '#fff1e6', '#ffe9da', '#fbdcc6', '#eec4a4', '#cf9c78', '#a9744f'];

/** A colour taken over by an object: with something left of how light and how strong its own was there. */
function toned(own: string, to: string): string {
  const [ownLight, ownStrong] = K.lch(own);
  const [light, strong, hue] = K.lch(to);
  return K.hex([ownLight * 0.55 + light * 0.45, Math.min(strong, ownStrong * 0.4 + strong * 0.75), hue]);
}
/** The colours of an object in those of a scheme. Two of its own that are nearly one stay nearly one. */
function dressedIn(item: Item, scheme: readonly [string, string, string]): Colours {
  let next = 0;
  const seen: { readonly own: string; readonly to: string }[] = [];
  return (item.colours ?? []).map((own) => {
    const [light, strong, hue] = K.lch(own);
    const isNearlyWhite = strong < 0.045 && light > 0.86;
    const isDark = strong < 0.05 && light < 0.42;
    if (isNearlyWhite || isDark) return null;
    const like = seen.find((one) => Math.abs(K.lch(one.own)[2] - hue) < 14 && Math.abs(K.lch(one.own)[0] - light) < 0.2);
    const to = toned(own, like?.to ?? scheme[Math.min(2, next++)]!);
    seen.push({ own, to });
    return to;
  });
}

/** Another look, made by chance. What is locked stays. Nothing is taken that does not go with what is there already, so nothing has to come off again. `random`: 0 to 1, as `Math.random`. */
export function chance(look: Made, locked: ReadonlySet<Lock> = new Set(), random: () => number = Math.random): Made {
  const pick = <One>(all: readonly One[]): One => all[Math.floor(random() * all.length)]!;
  const maybe = (share: number): boolean => random() < share;
  const isOpen = (lock: Lock): boolean => !locked.has(lock);

  const colours = pick(SCHEMES);
  const { main, second, accent } = colours;
  const scheme: readonly [string, string, string] = maybe(0.35) ? [second, main, accent] : [main, second, accent];

  // What is open is taken off first, so that nothing has to go with what is about to change.
  const isOfHair = ({ id }: Part): boolean => get('head', id)?.hair === true;
  let next: Made = { ...look, head: look.head.filter((part) => !isOpen(isOfHair(part) ? 'hair' : 'head')) };
  if (isOpen('things')) next = { ...next, face: [] };
  if (isOpen('back')) next = { ...next, back: [] };
  if (isOpen('ears')) next = { ...next, ears: HUMAN };
  if (isOpen('hair')) next = { ...next, hair: { ...next.hair, back: HAIR_UP, front: { id: 'swept', c: [] } } };

  const fits = (kind: Kind, id: string, side: Side = 'left'): boolean => !isRuled(kind) || against(next, kind, { id, c: [], side }, true).length === 0;
  const some = (kind: Kind, isWanted: (item: Item) => boolean = () => true): Item | null => {
    const all = items(kind).filter((item) => isWanted(item) && (fits(kind, item.id) || (item.side === true && fits(kind, item.id, 'right'))));
    return all.length === 0 ? null : pick(all);
  };
  /** `plain`: how often it keeps its own colours. */
  const dressed = (kind: Kind, item: Item | null, plain = 0.25): Part | null => {
    if (item === null) return null;
    const c = maybe(plain) ? [] : dressedIn(item, scheme);
    return { id: item.id, c, ...(item.side ? { side: pick((['left', 'right'] as const).filter((side) => fits(kind, item.id, side))) } : {}) };
  };
  const add = (kind: KindOfMany, part: Part | null): void => {
    if (part === null) return;
    const all = [...next[kind], part];
    next = { ...next, [kind]: kind === 'head' ? inOrder(all) : all };
  };

  if (isOpen('hair')) {
    const colour = pick(colours.hair);
    const tip = maybe(0.28) ? toned(colour, pick([main, second, accent])) : null;
    next = { ...next, hair: { colour, tip, front: dressed('front', some('front')), side: dressed('side', some('side')), back: dressed('backhair', some('backhair'), 0) } };
    if (maybe(0.3)) add('head', dressed('head', some('head', (item) => item.hair === true && item.id !== 'plait')));
  }
  if (isOpen('face')) {
    const isTwoColoured = maybe(0.12);
    const left = colours.eyes;
    const right = isTwoColoured ? K.hex([K.lch(left)[0], K.lch(left)[1], K.lch(accent)[2]]) : left;
    const eyes = { left, right, lid: pick(['round', 'round', 'sleepy', 'sharp']), lash: pick([0, 1, 1, 2] as const) };
    const brow = { id: pick(parts.brows).id };
    const skin = pick(SKINS);
    const blushes = K.lch(skin)[0] > 0.9 ? ['#fbc3ba', '#f9b4b4', '#f7bfa6', '#f4b6cc'] : ['#fbc3ba', '#f7bfa6'];
    next = { ...next, eyes, brow, skin, blush: { colour: pick(blushes), strength: pick([0.6, 0.85, 1]) } };
  }
  if (isOpen('ears')) {
    // Fur is the colour of the hair by itself.
    const ears = maybe(0.5) ? null : some('ears');
    if (ears !== null) next = { ...next, ears: { id: ears.id, c: [] } };
  }
  if (isOpen('head') && maybe(0.62)) add('head', dressed('head', some('head', (item) => item.hair !== true), 0.45));
  if (isOpen('things') && maybe(0.25)) add('face', dressed('face', some('face'), 0.6));
  if (isOpen('neck')) next = { ...next, neck: maybe(0.3) ? dressed('neck', some('neck'), 0.4) : null };
  if (isOpen('top')) {
    next = { ...next, top: dressed('top', some('top'), 0.2) ?? next.top };
    // Two collars are one too many.
    if (get('top', next.top.id)?.collar !== undefined && isOpen('neck')) next = { ...next, neck: null };
  }
  if (isOpen('bottom')) next = { ...next, bottom: dressed('bottom', some('bottom'), 0.2) };
  if (isOpen('socks')) next = { ...next, socks: maybe(0.9) ? dressed('socks', some('socks'), 0.5) : null };
  if (isOpen('shoes')) next = { ...next, shoes: dressed('shoes', some('shoes'), 0.4) };
  if (isOpen('back')) {
    const tail = { cat: 'cat-tail', fox: 'fox-tail' }[next.ears.id];
    if (tail !== undefined && maybe(0.7)) next = { ...next, back: [{ id: tail, c: [furOf(next), next.hair.tip ?? K.mixHex(next.hair.colour, '#ffffff', 0.6)] }] };
    else if (maybe(0.14)) add('back', dressed('back', some('back', (item) => !item.id.includes('tail')), 0.5));
  }
  if (isOpen('wrist')) next = { ...next, wrist: [] };
  if (isOpen('wrist') && maybe(0.15)) add('wrist', dressed('wrist', some('wrist'), 0.5));
  return next.bottom === null && !isDress(next) ? { ...next, bottom: BELOW } : next;
}
