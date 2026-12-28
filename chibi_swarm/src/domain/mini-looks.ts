import * as z from 'zod';
import type { MiniWear } from '../minis/engine/mini.js';

/**
 * The looks of the subagents. There are some to begin with; the person can leave any of them out, change one, and keep
 * more of their own. Whoever comes in wears one of those that are not left out. They can be taken off the room altogether.
 */
export type MiniLook = { readonly id: string; /** What the person calls it; one of those to begin with has its name from the app. */ readonly name?: string; readonly wear: MiniWear };
export type MiniPrefs = {
  /** Whether they are seen in the room at all. */
  readonly shown: boolean;
  /** Which are left out, by their names (`id`). */
  readonly out: readonly string[];
  readonly own: readonly MiniLook[];
};

export const OWN_MINIS_MOST = 30;
export const MINI_NAME_MOST = 12;

const [K, W] = ['#2b2b29', '#e7ebf0'];
/** Those there are to begin with. The first is the one the person drew. */
export const READY_MINIS: readonly MiniLook[] = [
  { id: 'cobbler', wear: { hair: 'tails', tint: K, head: null, outfit: { id: 'apron' } } },
  { id: 'starcat', wear: { hair: 'short', tint: '#bde8de', head: { id: 'hood' }, outfit: { id: 'star' } } },
  { id: 'antenna', wear: { hair: 'short', tint: W, head: { id: 'antenna' }, outfit: { id: 'hoodie' } } },
  { id: 'gardener', wear: { hair: 'buns', tint: '#b5815d', head: { id: 'sprout' }, outfit: { id: 'green' } } },
  { id: 'joiner', wear: { hair: 'braids', tint: '#eda565', head: { id: 'pencil', colours: ['#27b0b4', '#f7e2a0'] }, outfit: { id: 'brown' } } },
  { id: 'scholar', wear: { hair: 'side', tint: '#c6abc6', head: null, outfit: { id: 'coat' } } },
  { id: 'courier', wear: { hair: 'sideFine', tint: K, head: { id: 'cap', colours: ['#3fa39a', '#fff4e6'] }, outfit: { id: 'courier' } } },
  { id: 'rainy', wear: { hair: 'braids', tint: '#9cc4e6', head: null, outfit: { id: 'rain' } } },
  { id: 'runner', wear: { hair: 'tailsFine', tint: '#f1d791', head: { id: 'bow', colours: ['#5a7fd0'] }, outfit: { id: 'track' } } },
  { id: 'foreman', wear: { hair: 'shortFine', tint: '#9c4a3c', head: { id: 'helmet', colours: ['#f5c33c', '#fffaf0'] }, outfit: { id: 'vis' } } },
  { id: 'sandy', wear: { hair: 'buns', tint: '#f3b6c4', head: { id: 'bow' }, outfit: { id: 'overall' } } },
  { id: 'mender', wear: { hair: 'tailsFine', tint: W, head: { id: 'pencil', colours: ['#e86a5c', '#f7e2a0'] }, outfit: { id: 'vest' } } },
  { id: 'chef', wear: { hair: 'spiky', tint: '#f1d791', head: { id: 'chef' }, outfit: { id: 'chef' } } },
  { id: 'sailor', wear: { hair: 'twin', tint: '#9cc4e6', head: null, outfit: { id: 'sailor' } } },
  { id: 'detective', wear: { hair: 'bob', tint: K, head: { id: 'cap', colours: ['#8f6244', '#fbf6ec'] }, outfit: { id: 'trench' } } },
  { id: 'painter', wear: { hair: 'plait', tint: '#eda565', head: { id: 'beret' }, outfit: { id: 'smock' } } },
  { id: 'astronaut', wear: { hair: 'wolf', tint: W, head: { id: 'phones', colours: ['#f08a4b', '#6fc8ee'] }, outfit: { id: 'space' } } },
  { id: 'witch', wear: { hair: 'long', tint: '#c6abc6', head: { id: 'witch' }, outfit: { id: 'magic' } } },
  { id: 'sleeper', wear: { hair: 'cloud', tint: '#bde8de', head: { id: 'beanie', colours: ['#e77f9b', '#fffaf3'] }, outfit: { id: 'pajama' } } },
  { id: 'teahouse', wear: { hair: 'pony', tint: '#9c4a3c', head: null, outfit: { id: 'haori' } } },
];

export const DEFAULT_MINIS: MiniPrefs = { shown: true, out: [], own: [] };

const Id = z.string().min(1).max(40);
const Colour = z.string().regex(/^#[0-9a-f]{6}$/i);
const Worn = z.object({ id: Id, colours: z.array(Colour).max(6).optional() });
const Wear = z.object({ hair: Id, tint: Colour, head: Worn.nullable(), outfit: Worn });
const Own = z.object({ id: Id, name: z.string().max(MINI_NAME_MOST).optional(), wear: Wear });

/** What was kept, or what there is at first: one look that cannot be read costs only itself. Never throws. */
export function parseMinis(text: string | null): MiniPrefs {
  let kept: unknown;
  try {
    kept = JSON.parse(text ?? 'null');
  } catch {
    return DEFAULT_MINIS;
  }
  if (typeof kept !== 'object' || kept === null) return DEFAULT_MINIS;
  const { shown, out, own } = kept as Record<string, unknown>;
  const mine = (Array.isArray(own) ? own : []).flatMap((one) => Own.safeParse(one).data ?? []).slice(0, OWN_MINIS_MOST);
  const names = new Set([...READY_MINIS, ...mine].map(({ id }) => id));
  return { shown: shown !== false, out: (Array.isArray(out) ? out : []).filter((id): id is string => names.has(id as string)), own: mine.filter(({ id }, i) => !READY_MINIS.some((one) => one.id === id) && mine.findIndex((one) => one.id === id) === i) };
}

export const allMinis = ({ own }: MiniPrefs): readonly MiniLook[] => [...READY_MINIS, ...own];
/** Those that may come in. When every one is left out it is as if none were: somebody is there and has to look like something. */
export function minisIn(prefs: MiniPrefs): readonly MiniLook[] {
  const all = allMinis(prefs);
  const some = all.filter(({ id }) => !prefs.out.includes(id));
  return some.length === 0 ? all : some;
}
/** Those looks in an order made of a number, so that not always the same ones come in first. */
export function dealt(looks: readonly MiniLook[], luck: number): readonly MiniLook[] {
  const rank = ({ id }: MiniLook): number => [...`${luck}:${id}`].reduce((sum, sign) => Math.imul(sum ^ sign.codePointAt(0)!, 16777619) >>> 0, 2166136261);
  return luck === 0 ? looks : [...looks].sort((a, b) => rank(a) - rank(b));
}
/** One is left out from now on, or comes in again. */
export const withMini = (prefs: MiniPrefs, id: string, comes: boolean): MiniPrefs => ({ ...prefs, out: [...prefs.out.filter((one) => one !== id), ...(comes ? [] : [id])] });
/** One of the person's own is put in, or in place of what it was. The same where there is no room for more. */
export function keptMini(prefs: MiniPrefs, look: MiniLook): MiniPrefs {
  const at = prefs.own.findIndex(({ id }) => id === look.id);
  if (at < 0 && prefs.own.length >= OWN_MINIS_MOST) return prefs;
  return { ...prefs, own: at < 0 ? [...prefs.own, look] : prefs.own.with(at, look) };
}
export const withoutMini = (prefs: MiniPrefs, id: string): MiniPrefs => ({ ...prefs, own: prefs.own.filter((one) => one.id !== id), out: prefs.out.filter((one) => one !== id) });
