import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Look } from '../../contracts/looks.ts';
import { readMade, writeMade, type Lock, type Made, type Part } from '../../maker/wearing.ts';

/**
 * A look while it is put together: as it is now, all that was done to it, and the way back. What is not in the wardrobe
 * yet is kept on this computer's page, so that nothing is lost when the person goes elsewhere, or the app is closed.
 */

/** What it is kept by: the look it is of, or, for one that is not in the wardrobe yet, a name of its own. */
const NEW = 'new-';
export const isNew = (of: string): boolean => of.startsWith(NEW);
export const newDraft = (): string => `${NEW}${crypto.randomUUID()}`;
const DRAFTS = 'chibi.dress.drafts';
const TASTE = 'chibi.dress.taste';
/** So many that are not in the wardrobe yet are kept; none goes to make room for another. */
export const DRAFTS_MOST = 24;

function read(key: string): Record<string, unknown> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    return typeof kept === 'object' && kept !== null && !Array.isArray(kept) ? (kept as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
/** False where there is no room for it. */
function write(key: string, what: object): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(what));
    return true;
  } catch {
    return false;
  }
}
const lookIn = (text: unknown): Made | null => (typeof text === 'string' ? (readMade(text)?.look ?? null) : null);
/** What was not finished of it the last time. */
export const draftOf = (of: string): Made | null => lookIn(read(DRAFTS)[of]);
export type Draft = { readonly of: string; readonly look: Made };
let known: { readonly text: string | null; readonly drafts: readonly Draft[] } | null = null;
/** Those that are not in the wardrobe yet, the one touched last first. The same list for as long as nothing of it changes. */
export function newDrafts(): readonly Draft[] {
  const text = localStorage.getItem(DRAFTS);
  if (known === null || known.text !== text)
    known = {
      text,
      drafts: Object.entries(read(DRAFTS))
        .flatMap(([of, kept]) => {
          const look = isNew(of) ? lookIn(kept) : null;
          return look === null ? [] : [{ of, look }];
        })
        .reverse(),
    };
  return known.drafts;
}
const watchers = new Set<() => void>();
const watch = (told: () => void): (() => void) => {
  watchers.add(told);
  return () => void watchers.delete(told);
};
/** The last change of one is kept as its page is left: whoever shows the list then is told of it. */
export const useNewDrafts = (): readonly Draft[] => useSyncExternalStore(watch, newDrafts);
/** False where there is no room for it: said to the person, who saves it into the wardrobe then. */
export function keepDraft(of: string, look: Made | null): boolean {
  const { [of]: _, ...others } = read(DRAFTS);
  if (look !== null && isNew(of) && Object.keys(others).filter(isNew).length >= DRAFTS_MOST) return false;
  const isKept = write(DRAFTS, look === null ? others : { ...others, [of]: writeMade(look) });
  for (const told of watchers) told();
  return isKept;
}
/** Those of looks that are gone go as well. */
export function tidyDrafts(looks: readonly Look[]): void {
  const all = read(DRAFTS);
  const left = Object.entries(all).filter(([of]) => isNew(of) || looks.some(({ id }) => id === of));
  if (left.length < Object.keys(all).length) write(DRAFTS, Object.fromEntries(left));
}

const COLOURS_MOST = 10;
const LOCKS: readonly Lock[] = ['hair', 'face', 'ears', 'head', 'things', 'neck', 'top', 'bottom', 'socks', 'shoes', 'back', 'wrist'];
type Taste = { readonly colours: readonly string[]; readonly locks: ReadonlySet<Lock> };
function tasteWas(): Taste {
  const { colours, locks } = read(TASTE);
  const some = (list: unknown): readonly unknown[] => (Array.isArray(list) ? list : []);
  return { colours: some(colours).filter((one): one is string => typeof one === 'string' && /^#[0-9a-f]{6}$/.test(one)).slice(0, COLOURS_MOST), locks: new Set(LOCKS.filter((one) => some(locks).includes(one))) };
}

const STEPS_MOST = 200;
type Steps = { readonly look: Made; readonly before: readonly Made[]; readonly after: readonly Made[]; /** As it was before a colour is being looked for. */ readonly held: Made | null };
export type Maker = {
  /** What it is called: no step of the way back. */
  readonly name: string;
  rename(name: string): void;
  /** As it is this moment, and as it is once the colour that is being looked for is found. */
  readonly look: Made;
  readonly settled: Made;
  /** Something is different from what is in the wardrobe, or was made of a new one. */
  readonly isTouched: boolean;
  put(look: Made): void;
  /** While a colour is being looked for: all of it is one step. */
  drag(look: Made): void;
  readonly undo: (() => void) | null;
  readonly redo: (() => void) | null;
  /** The colours used last, on any look. */
  readonly colours: readonly string[];
  used(colour: string): void;
  readonly locks: ReadonlySet<Lock>;
  lock(id: Lock): void;
  /** How each thing was worn the last time, for when it is put on again. */
  readonly had: Map<string, Part>;
  /** There was no room to keep it: it is lost unless it is saved. */
  readonly isLost: boolean;
  /** Nothing of it is kept from here on. */
  forget(): void;
};

/** `first`: as it is to begin with; `saved`: as it is in the wardrobe, if it is; `wasLeft`: it was begun before, and is gone on with. */
export function useMaker(of: string, { first, saved, wasLeft }: { readonly first: Made; readonly saved: Made | null; readonly wasLeft: boolean }): Maker {
  const [name, rename] = useState(first.name);
  const [steps, setSteps] = useState<Steps>({ look: first, before: [], after: [], held: null });
  const [taste, setTaste] = useState(tasteWas);
  const [isLost, setLost] = useState(false);
  const had = useRef(new Map<string, Part>()).current;
  const settled = steps.held ?? steps.look;
  const inWardrobe = useMemo(() => (saved === null ? null : writeMade(saved)), [saved]);
  const isTouched = useMemo(() => (inWardrobe === null ? wasLeft || settled !== first || name !== first.name : writeMade({ ...settled, name }) !== inWardrobe), [inWardrobe, wasLeft, settled, name, first]);
  const now = useRef({ settled, isTouched, name });
  now.current = { settled, isTouched, name };
  /** It is in the wardrobe, or the person wants none of it: nothing is kept any more. */
  const isOver = useRef(false);
  const keep = useCallback((): void => {
    const { settled: look, isTouched: isAnother, name: called } = now.current;
    if (!isOver.current) setLost(!keepDraft(of, isAnother ? { ...look, name: called } : null));
  }, [of]);
  // Shortly after the last change, and at once when the page is left.
  useEffect(() => {
    const soon = setTimeout(keep, 300);
    return () => clearTimeout(soon);
  }, [settled, name, keep]);
  useEffect(() => {
    window.addEventListener('pagehide', keep);
    return () => {
      window.removeEventListener('pagehide', keep);
      keep();
    };
  }, [keep]);

  const put = useCallback((look: Made): void => setSteps(({ look: was, before, held }) => ({ look, before: [...before, held ?? was].slice(-STEPS_MOST), after: [], held: null })), []);
  const drag = useCallback((look: Made): void => setSteps(({ look: was, before, after, held }) => ({ look, before, after, held: held ?? was })), []);
  const back = (): void => setSteps(({ look, before, after }) => (before.length === 0 ? { look, before, after, held: null } : { look: before.at(-1)!, before: before.slice(0, -1), after: [look, ...after], held: null }));
  const forth = (): void => setSteps(({ look, before, after }) => (after.length === 0 ? { look, before, after, held: null } : { look: after[0]!, before: [...before, look], after: after.slice(1), held: null }));
  const taking = (change: (was: Taste) => Taste): void =>
    setTaste((was) => {
      const next = change(was);
      write(TASTE, { colours: next.colours, locks: [...next.locks] });
      return next;
    });
  return {
    name,
    rename,
    look: steps.look,
    settled,
    isTouched,
    put,
    drag,
    undo: steps.before.length === 0 ? null : back,
    redo: steps.after.length === 0 ? null : forth,
    colours: taste.colours,
    used: (colour) => taking((was) => ({ ...was, colours: [colour.toLowerCase(), ...was.colours.filter((one) => one !== colour.toLowerCase())].slice(0, COLOURS_MOST) })),
    locks: taste.locks,
    lock: (id) => taking((was) => ({ ...was, locks: new Set(was.locks.has(id) ? [...was.locks].filter((one) => one !== id) : [...was.locks, id]) })),
    had,
    isLost,
    forget: () => {
      isOver.current = true;
      keepDraft(of, null);
    },
  };
}
