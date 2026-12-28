import { AS_IT_CAME, SIZE_LEAST, SIZE_MOST, type Fit, type Look, type LookPicture, type LookSlot } from '../../contracts/looks.ts';
import { alone, AS_IT_IS, backOne, besideFace, besideOf, isLow, isOff, isSized, measured, measureOf, middleOf, nearerTo, setRight, standingFor, type HeadBeside, type SetRight } from '../../domain/head-size.ts';
import { isBack, isSitting, setOf } from '../../domain/pose-words.ts';
import { appLink } from '../app-link.ts';
import { widened, type Without } from './take-in.ts';
import { headIn, seatedAt, seenAt } from './the-posing.ts';

/**
 * The heads of a look made as large as that of the one standing, without anything being drawn anew. What is drawn now
 * comes so by itself; this is for the pictures there are: those of before, of others, and those the person gave.
 */

/** Which pictures of a look, as it was then, are to be set right, and how; and how many were left out: there is no telling of them (`untold`), or the person has sized them themselves (`sized`). */
export type Uneven = { readonly of: Look; readonly slots: ReadonlyMap<LookSlot, SetRight>; readonly untold: number; readonly sized: number };

/** What was measured once stays so for as long as it is the same two pictures, shown as large and seen the same way. */
const known = new Map<string, HeadBeside | null>();
async function besideStanding(look: Look, slot: LookSlot): Promise<HeadBeside | null> {
  const by = standingFor(look, slot)!;
  const beside = besideOf(look, slot, by);
  const key = [look.pictures[by]!.file, look.pictures[slot]!.file, beside.now.toFixed(3), beside.then.toFixed(3), by.at(-1) === slot.at(-1), isBack(slot), isSitting(slot)].join();
  const before = known.get(key);
  if (before !== undefined) return before;
  const seen = await seenAt(look, slot);
  // It could not be read just now: that says nothing of the next time.
  if (seen === null) return null;
  // The person may have sized the one standing after this one was drawn: it is looked at as large as it was beside that one then, and so many times as large as that it is by now.
  const own = isSitting(slot) && beside.now !== beside.then ? ((await seatedAt(seen, look, slot)) ?? 1) : 1;
  const made = nearerTo(own, beside);
  const found = await headIn(seen, look, slot, made * besideFace(look, by), isLow(slot, made));
  const grown = beside.now / made;
  const head = found === null ? null : { wide: found.wide * grown, tall: found.tall * grown };
  known.set(key, head);
  return head;
}

/** Those whose head is seen to be another size than that of the one standing. It takes some seconds the first time. Null: `isOver` said that nobody waits for it any more. */
export async function unevenIn(look: Look, isOver: () => boolean): Promise<Uneven | null> {
  const uneven = new Map<LookSlot, SetRight>();
  let [untold, sized] = [alone(look), 0];
  // Nothing tells how large the head is from behind beside the front. Only when the person has sized the one standing it is known by how much, and those from behind go with it.
  const back = backOne(look);
  if (back !== null && isSized(look, back)) sized++;
  else if (back !== null) {
    const beside = besideOf(look, back, measureOf(look));
    const grown = beside.now / nearerTo(1, beside);
    const head = { wide: grown, tall: grown };
    if (isOff(head)) uneven.set(back, setRight(head));
  }
  for (const slots of measured(look)) {
    if (slots.some((slot) => isSized(look, slot))) {
      sized += slots.length;
      continue;
    }
    const heads: (HeadBeside | null)[] = [];
    for (const slot of slots) {
      heads.push(await besideStanding(look, slot));
      if (isOver()) return null;
    }
    const is = middleOf(heads);
    if (is === null) {
      untold += slots.length;
      continue;
    }
    // Beside the one it is measured by as that will be, where it is set right itself.
    const by = uneven.get(standingFor(look, slots[0]!)!) ?? AS_IT_IS;
    const head = { wide: is.wide / (by.size * by.wider), tall: is.tall / by.size };
    if (isOff(head)) for (const slot of slots) uneven.set(slot, setRight(head));
  }
  return { of: look, slots: uneven, untold, sized };
}

type Put = (slot: LookSlot, picture: Without & { readonly fit: Fit; readonly came?: Fit }) => Promise<boolean>;
/** `isOver`: the person has gone on to something else, and what is not begun is left. `changed`: this picture is another file now, of the same drawing. */
export type Evening = { isOver(): boolean; changed(slot: LookSlot, was: string, is: string): void };
/** A head that is a good deal off is not measured right at once: what is set right is looked at again, so many times in all. */
const TURNS = 3;
/**
 * Sets these right and looks at them again, until there is nothing more to do: null. Where one could not be saved, what
 * is left of them: that is gone on with, and not measured anew, for half a stride set right says nothing of the other half.
 */
export async function makeEven(uneven: Uneven, put: Put, evening: Evening): Promise<Uneven | null> {
  const { id } = uneven.of;
  let todo = uneven;
  for (let turn = 0; turn < TURNS && todo.slots.size > 0; turn++) {
    if (!(await setAll(todo, put, evening))) {
      const { of, slots } = todo;
      return { ...todo, slots: new Map([...slots].filter(([slot]) => still(of, slot) !== null)) };
    }
    const look = lookNow(id);
    const next = look === undefined ? null : await unevenIn(look, evening.isOver);
    if (next === null) return null;
    todo = next;
  }
  return null;
}
const lookNow = (id: string): Look | undefined => appLink.state()?.looks.find((one) => one.id === id);
/** The picture that was measured, moved aside perhaps; null where the person or whoever draws has changed it since: that is as they want it. */
function still(of: Look, slot: LookSlot): LookPicture | null {
  const [was, is] = [of.pictures[slot]!, lookNow(of.id)?.pictures[slot]];
  return is !== undefined && is.file === was.file && is.fit.size === was.fit.size ? is : null;
}
/** One after the other; the first that cannot be saved is the last. */
async function setAll({ of, slots }: Uneven, put: Put, { isOver, changed }: Evening): Promise<boolean> {
  const within = (size: number): number => Math.min(SIZE_MOST, Math.max(SIZE_LEAST, size));
  let last: string | null = null;
  for (const [slot, { size, wider }] of slots) {
    // A set that is begun is ended: half of it set right would be two sizes in one stride.
    const set = setOf(slot)?.join() ?? null;
    if (isOver() && (set === null || set !== last)) return true;
    last = set;
    const before = still(of, slot);
    if (before === null) continue;
    const picture = await widened(before, wider).catch(() => null);
    const its = still(of, slot);
    if (its === null) continue;
    if (picture === null) return false;
    // Nobody has sized it: so large it is as it comes.
    const came = { ...AS_IT_CAME, size: within(its.fit.size * size) };
    if (!(await put(slot, { ...picture, fit: { ...its.fit, size: came.size }, ...(came.size !== AS_IT_CAME.size && { came }) }).catch(() => false))) return false;
    const file = lookNow(of.id)?.pictures[slot]?.file;
    if (file !== undefined && file !== its.file) changed(slot, its.file, file);
  }
  return true;
}
