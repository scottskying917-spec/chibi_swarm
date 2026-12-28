import type { Vendor } from '../../contracts/activity.ts';
import type { Look, NewPicture, LookSlot, Worn } from '../../contracts/looks.ts';
import { DRAWN_NUMBER } from '../../maker/drawn-by.ts';

/**
 * The pictures of a look that was put together in the maker are drawn when it is saved. A later app draws better, and
 * they are of the program they were drawn by: so such a look is drawn anew once, by itself, from how it was put
 * together. Pictures the person put in themselves stay, and so does what they set right by hand. Which program a look
 * was drawn by is noted here, on this computer: where nothing is noted it is drawn once too often, and looks the same.
 * One that a later app drew stays so when an earlier one is opened again.
 */

type Pictures = Readonly<Partial<Record<LookSlot, NewPicture>>>;
export type Redrawn = {
  /** Whether the pictures of a look are those the maker of now draws. */
  isNow(look: Look): boolean;
  /** The maker of now has just drawn it. */
  tell(id: string): void;
  /** These are all the looks: those that are not of now are drawn anew one after another, the ones that are worn first. */
  see(looks: readonly Look[], worn: Worn): void;
};
export type RedrawnNeeds = {
  read(): string | null;
  /** False: it could not be kept. */
  write(text: string): boolean;
  /** `not-one`: it cannot be drawn as it was, for how it was put together is not all known here. `failed`: not this time. */
  draw(how: string): Promise<Pictures | 'not-one' | 'failed'>;
  /** Puts them in the place of those there were; false when the look is another by now. */
  keep(id: string, how: string, pictures: Pictures): Promise<boolean>;
  /** Nothing is left to be drawn: what it was drawn with can go. */
  rest(): void;
  /** One more is as the maker of now draws it. */
  onNow(): void;
  /** Calls back when a while has gone by in which others come first. */
  later(does: () => void): void;
};
/** What is noted of one that stays as it was drawn. */
const AS_IT_WAS = `${DRAWN_NUMBER} stays`;
/** What is noted of one while it is drawn anew: nobody knows whether that came to its end. */
const AT_IT = `${DRAWN_NUMBER} began`;
/** The number of the maker that drew one or left it as it was, by what is noted of it: 0 where that is not known, and one less where it was only begun, but for a later maker's. */
const numberIn = (noted: unknown): number => (typeof noted === 'number' ? noted : noted === AT_IT ? DRAWN_NUMBER - 1 : Number(/^(\d{1,6}) (?:stays|began)$/.exec(String(noted))?.[1] ?? 0));

export function createRedrawn({ read, write, draw, keep, rest, onNow, later }: RedrawnNeeds): Redrawn {
  let notes: Record<string, unknown> = {};
  try {
    const kept: unknown = JSON.parse(read() ?? '{}');
    if (typeof kept === 'object' && kept !== null && !Array.isArray(kept)) notes = { ...kept };
  } catch {
    // Not to be read: they are drawn once more.
  }
  let [looks, worn]: [readonly Look[] | null, Worn] = [null, {}];
  /** Tried since the app began, and it did not come to anything: the next time the app begins it is tried again. */
  const failed = new Set<string>();
  let isAtIt = false;

  const note = (id: string, what: string | number): boolean => {
    // Of a look that is gone nothing is noted any more. One that was just saved may not be among them yet.
    notes = Object.fromEntries([...Object.entries(notes).filter(([its]) => looks === null || looks.some((look) => look.id === its)), [id, what]]);
    return write(JSON.stringify(notes));
  };
  const next = (): Look | undefined => {
    const left = (looks ?? []).filter(({ id, made }) => made !== undefined && !failed.has(id) && numberIn(notes[id]) < DRAWN_NUMBER);
    const isWorn = ({ id }: Look): boolean => (Object.keys(worn) as Vendor[]).some((vendor) => worn[vendor] === id);
    return left.find(isWorn) ?? left[0];
  };
  async function go(): Promise<void> {
    for (let look = next(); look !== undefined; look = next()) {
      const { id, made } = look;
      const pictures = await draw(made!.how).catch(() => 'failed' as const);
      if (pictures === 'not-one') note(id, AS_IT_WAS);
      // Said first: an earlier app that is opened again would draw it back, were there no word of this one.
      else if (pictures !== 'failed' && note(id, AT_IT) && (await keep(id, made!.how, pictures).catch(() => false))) {
        note(id, DRAWN_NUMBER);
        onNow();
      } else failed.add(id);
    }
    rest();
  }

  return {
    isNow: ({ id }) => notes[id] === DRAWN_NUMBER,
    tell(id) {
      note(id, DRAWN_NUMBER);
      onNow();
    },
    see(all, on) {
      [looks, worn] = [all, on];
      if (isAtIt || next() === undefined) return;
      isAtIt = true;
      later(() => void go().finally(() => (isAtIt = false)));
    },
  };
}
