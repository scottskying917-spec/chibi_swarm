import type { Look, LookSlot } from '../contracts/looks.ts';
import type { PoseArt } from '../domain/figure-view.ts';
import { standsAt } from '../domain/looks.ts';
import type { View } from '../domain/poses.ts';
import { RANK, type NotDrawn, type Painter, type WalkSheet } from '../maker/painter.ts';
import { keepOpen } from './kept-open.ts';

/**
 * How a look that was put together in the maker walks through the room. A look has four pictures of a stride, and four
 * are seen to follow one another. So its whole stride is drawn once more in many small steps, away from the page, all of
 * them on one sheet for each way it can walk. Until a sheet is there, and wherever there can be none, it walks by its
 * four pictures.
 */

export const VIEWS = ['dl', 'dr', 'ul', 'ur'] as const satisfies readonly View[];

/** A sheet that is open: a picture for each step, and how to be rid of them all. */
export type Opened<T> = { readonly steps: readonly T[]; close(): void };
export type WalkFilms<T> = {
  /** These are the looks in the room now: what is new among them is drawn, what is gone is let go. */
  dress(looks: readonly Look[]): void;
  /** The picture of a look so far into its stride (0 to 4), and where it stands in the square of the poses; null while there is none. */
  at(look: Look, view: View, stride: number, now: number): { readonly picture: T; readonly step: number; readonly art: PoseArt } | null;
  /** One in this look is about to walk that way. */
  soon(look: Look, view: View, now: number): void;
  /** Lets go of what nobody has walked by for a while. */
  rest(now: number): void;
};
type Film = { sheet: WalkSheet | null };

/** Whether the pictures of a look walking this way are still the maker's: one the person put in another picture of walks by its pictures. */
const isMakers = ({ made, pictures }: Look, view: View): boolean => made !== undefined && pictures[`walk0@${view}`] !== undefined && !made.but.some((slot: LookSlot) => slot.startsWith('walk') && slot.endsWith(`@${view}`));

export function createWalkFilms<T>({ newPainter, open }: { newPainter(): Pick<Painter, 'walk' | 'end' | 'waiting'>; open(sheet: WalkSheet, view: View): Promise<Opened<T>> }): WalkFilms<T> {
  const films = new Map<string, Film>();
  const opened = keepOpen<Opened<T>>();
  let painter: ReturnType<typeof newPainter> | null = null;
  const keyOf = (look: Look, view: View): string => `${view} ${look.made!.how}`;

  /** The helper is there only as long as there is something to draw. */
  const came = (film: Film, sheet: WalkSheet | NotDrawn): void => {
    if (typeof sheet === 'object') film.sheet = sheet;
    if (painter?.waiting === 0) {
      painter.end();
      painter = null;
    }
  };
  /** The sheet of a look for one way, open, if there is one; on its way to being opened if it is not. */
  const ready = (look: Look, view: View, now: number): { readonly sheet: WalkSheet; readonly steps: readonly T[] } | null => {
    const sheet = isMakers(look, view) ? films.get(keyOf(look, view))?.sheet : undefined;
    if (sheet === undefined || sheet === null) return null;
    const its = opened.of(keyOf(look, view), now, () => open(sheet, view));
    return its === null ? null : { sheet, steps: its.steps };
  };

  return {
    dress(looks) {
      const wanted = new Map(looks.flatMap((look) => VIEWS.filter((view) => isMakers(look, view)).map((view) => [keyOf(look, view), { look, view }] as const)));
      for (const key of films.keys()) {
        if (wanted.has(key)) continue;
        opened.drop(key);
        films.delete(key);
      }
      for (const [key, { look, view }] of wanted) {
        if (films.has(key)) continue;
        const film: Film = { sheet: null };
        films.set(key, film);
        painter ??= newPainter();
        void painter.walk(look.made!.how, view, { rank: RANK.later }).then((sheet) => came(film, sheet));
      }
    },
    at(look, view, stride, now) {
      const film = ready(look, view, now);
      if (film === null) return null;
      const { sheet, steps } = film;
      const step = Math.round((stride / 4) * steps.length) % steps.length;
      return { picture: steps[step]!, step, art: standsAt({ ...sheet, fit: look.pictures[`walk0@${view}`]!.fit }) };
    },
    soon: (look, view, now) => void ready(look, view, now),
    rest: (now) => opened.rest(now),
  };
}
