import { useSyncExternalStore } from 'react';
import type { AppAsk, AppReply } from '../../contracts/app-api.ts';
import { painterIn, type Drawn, type GivenPicture, type Hand, type NotDrawn, type PageDrawing, type Painter } from '../../contracts/drawing.ts';
import { AS_IT_CAME, SIZE_LEAST, SIZE_MOST, type Fit, type Look, type LookSlot, type NewPicture } from '../../contracts/looks.ts';
import type { NotTaken } from '../../domain/look-words.ts';
import { isSized } from '../../domain/head-size.ts';
import { faceOf } from '../../domain/looks.ts';
import { gridOf, isSet, placesFor, promptFor, sheetsOf } from '../../domain/pose-sheets.ts';
import { isBack, isHand, setGoes, type Seen } from '../../domain/pose-words.ts';
import type { Without } from './take-in.ts';

/**
 * What a look does, drawn one picture after the other by a model of the person's, each cut out and put into the look as
 * soon as it is there: so whatever ends it, what was drawn stays, and the next time it goes on with what is missing. It
 * is held by the page and not by the panel: it takes many minutes, and the person looks at other things meanwhile.
 * The four pictures of a stride come in one, and so do the hands at the keys: such a set is put in together or not at all.
 */

/** What is doubtful of a figure that was cut out. `short`: it goes on below the picture. `facing`: it faces the other way than it was to. `feet`: it was to walk, and its feet stay where they are. `still`: a hand that was to type is the same down and up. */
type Doubt = 'short' | 'facing' | 'feet' | 'still';
/** Why there is no picture of a pose: none was drawn, or what was drawn cannot be used. `ground`: there is no telling the figure from what is behind it. `touch`: in a sheet it cannot be told apart from the one beside it. */
export type NoPose = NotDrawn | Exclude<NotTaken, 'busy'> | 'ground' | 'touch' | Doubt;
/** `theirs`: the person has put a picture of their own there meanwhile, and that one stays. */
type How = NoPose | 'theirs' | null;
/** After these there is nothing to be had of the next one either. */
const ENDS: ReadonlySet<NoPose> = new Set<NoPose>(['not-installed', 'signed-out', 'no-quota', 'none-left', 'offline', 'version', 'updating', 'busy', 'stopped', 'gone', 'unsaved']);
/** So many poses after one another that came to nothing: something is wrong that one more does not get past. */
export const IN_A_ROW = 3;
/** A picture maker does not do the same twice: what did not come out is asked for once more; not what took too long, for that is minutes already. */
const TRIES = 2;

export type PosingState = {
  /** `at`: which of `slots` is being drawn, since when, and whether for the second time. `together`: so many from there on in one picture; `onPage`: on Gemini's page. */
  readonly run: { readonly look: string; readonly vendor: Painter; readonly onPage: boolean; readonly slots: readonly LookSlot[]; readonly at: number; readonly together: number; readonly since: number; readonly again: boolean; readonly drawn: number } | null;
  /** What the last one came to. `why`: what ended it before its time; `until`: when whoever draws can go on, where that is known. */
  readonly ended: { readonly look: string; readonly vendor: Painter; readonly drawn: number; /** `theirs`: of a set alone, for there the others are not put in either. */ readonly missed: readonly { readonly slot: LookSlot; readonly why: NoPose | 'theirs' }[]; readonly why: NoPose | 'in-a-row' | null; readonly until?: string } | null;
};
/** Those that are being drawn this moment. */
export const doneNow = ({ slots, at, together }: NonNullable<PosingState['run']>): readonly LookSlot[] => slots.slice(at, at + together);
export type Posing = {
  state(): PosingState;
  watch(told: () => void): () => void;
  /**
   * Has these drawn; of a set all of it, whichever is asked for. `missing`: what has a picture by its turn is passed
   * over, and none is put in that is plainly wrong. `anew`: the person has asked for this one by itself and looks at
   * what comes: another is wanted in the place of one there is, and after the last try it is taken as it came.
   */
  begin(look: string, hand: Hand, slots: readonly LookSlot[], how: 'missing' | 'anew'): Promise<void>;
  stop(): void;
  /** What it came to has been read. */
  read(): void;
};
/** `size`: how large it is beside itself standing, so that its head is as large in every pose. `fit`: of a hand, which lies at the keys and nowhere else, however large the person has made the figure. */
export type Figure = { readonly picture: Without; readonly doubt: Doubt | null; readonly size: number; readonly fit?: Fit } | NotTaken | 'touch';
export type PosingParts = {
  ask<A extends AppAsk>(what: A): Promise<AppReply<A['type']>>;
  now(): number;
  /** How long one drawing took them, when one came of it. */
  took?(vendor: Painter, ms: number): void;
  /** The look as it is now; undefined when it is there no more. */
  look(id: string): Look | undefined;
  /**
   * What goes with the words: a picture of the pose, or of several of them in a sheet, and the look's character, from
   * behind as well where there is a back already. `but`: these are not wanted as they are, and nothing is drawn after them.
   */
  given(look: Look, slots: readonly LookSlot[], but: ReadonlySet<LookSlot>): Promise<{ readonly pose: GivenPicture; readonly character: GivenPicture; readonly seen: Seen } | null>;
  /** The figures cut out of what was drawn, one for each that was asked for, in their order. */
  cut(drawn: Uint8Array<ArrayBuffer>, look: Look, slots: readonly LookSlot[]): Promise<readonly Figure[]>;
  /** Whether a look tells by itself which way it faces: for one of which nobody knows what it was made of, as of one that came in a file. */
  facesTold(look: Look): Promise<boolean>;
  /** Has one made on Gemini's page on the web; null: given up. And gives that up. `isTaken`: somebody else has one made there just now. */
  readonly page: { go(goes: PageDrawing & { /** One run after the other, each by a number of its own. */ readonly run: number; readonly more: boolean }): Promise<Blob | null>; /** False: there was none under way. */ stop(): boolean; isTaken(): boolean };
  /** There is a picture more: the room has to look for it. */
  put(): void;
};

export function createPosing({ ask, now, took, look: lookNow, given, cut, facesTold, page, put }: PosingParts): Posing {
  let state: PosingState = { run: null, ended: null };
  const watchers = new Set<() => void>();
  const set = (next: PosingState): void => {
    state = next;
    for (const told of watchers) told();
  };
  /** Each run is known by this: one that was stopped finds that it is no more. */
  let mine = 0;
  /** It was stopped where nothing is being drawn for it: what came down already is still put in, and nothing more begun. */
  let halted = false;

  /** Has these drawn in one picture. */
  async function picture(hand: Hand, look: Look, slots: readonly LookSlot[], but: ReadonlySet<LookSlot>, more: boolean, over: () => boolean): Promise<Drawn> {
    const goes = await given(look, slots, but).catch(() => null);
    if (over() || halted) return { why: 'stopped' };
    if (goes === null) return { why: 'unknown' };
    const { pose, character, seen } = goes;
    const words = promptFor(slots, look.nature, seen);
    if (hand === 'gemini-web') {
      if (page.isTaken()) return { why: 'busy' };
      const file = await page.go({ words, pictures: [pose, character], shape: gridOf(placesFor(slots)).shape, run: mine, more });
      return file === null ? { why: 'stopped' } : { bytes: new Uint8Array(await file.arrayBuffer()) };
    }
    const reply = await ask({ type: 'look-draw-pose', vendor: hand, words, pose, character }).catch(() => null);
    return reply === null ? { why: 'unknown' } : reply.ok ? reply.value : { why: reply.why };
  }
  /** What was drawn at one asking, cut apart; `isTold`: it was known then which way the look faces, by which it is told of what was drawn. */
  type Cut = { readonly figures: readonly Figure[]; readonly isTold: boolean };
  /** Has these drawn once, and gives what there is in it; or why there is nothing. */
  async function drawnOnce(hand: Hand, id: string, slots: readonly LookSlot[], but: ReadonlySet<LookSlot>, more: boolean, over: () => boolean): Promise<Cut | { readonly why: NoPose; readonly until?: string }> {
    const look = lookNow(id);
    if (look === undefined) return { why: 'gone' };
    const came = await picture(hand, look, slots, but, more, over);
    if ('why' in came || over()) return 'why' in came ? came : { why: 'stopped' };
    return { figures: await cut(came.bytes, look, slots).catch(() => slots.map(() => 'unreadable' as const)), isTold: look.from !== undefined || (await facesTold(look).catch(() => false)) };
  }
  /** Whether the person has put a picture there themselves since the look was as `before`. One they only took out leaves the place free. */
  const isTheirs = (before: Look, slot: LookSlot): boolean => {
    const its = lookNow(before.id)?.pictures[slot]?.file;
    return its !== undefined && its !== before.pictures[slot]?.file;
  };
  /** What keeps a figure from being put in, be it the last there is to be; null: nothing does. */
  function against(slot: LookSlot, figure: Figure, isTold: boolean, anew: boolean): NoPose | null {
    if (typeof figure === 'string') return figure === 'busy' ? 'ground' : figure;
    const { doubt } = figure;
    // Feet cut off by the picture's rim are better than none. Which way one faces is told by the picture the look was made
    // with, or by its two that stand: of one the person gave, nobody knows which way that faces; nor of the first one from behind, by which the
    // others from behind are told. Of hands it is told by themselves.
    const isSure = doubt === 'feet' || doubt === 'still' || (doubt === 'facing' && (isHand(slot) || (isTold && !isBack(slot))));
    return isSure && !anew ? doubt : null;
  }
  /**
   * Puts in the best there is of these, `cuts` being the last first: one that is doubted is still there when nothing
   * better came after it. `before`: the look as it was when the run began; `none`: why the last asking gave nothing.
   * `doubts` is told which of those put in are doubted. What came of each, in their order.
   */
  async function putAll(before: Look, slots: readonly LookSlot[], cuts: readonly Cut[], none: NoPose | undefined, anew: boolean, over: () => boolean, doubts: (slot: LookSlot) => void): Promise<readonly How[]> {
    const isWhole = isSet(slots);
    const wrong = ({ figures, isTold }: Cut): readonly (NoPose | null)[] => slots.map((slot, i) => against(slot, figures[i] ?? 'empty', isTold, anew));
    // Those that go together: one of them that cannot be had leaves the others without use.
    if (isWhole) {
      const whole = cuts.find((one) => wrong(one).every((why) => why === null));
      const how = async (): Promise<How> => {
        if (slots.some((slot) => isTheirs(before, slot))) return 'theirs';
        if (whole === undefined) return none ?? wrong(cuts[0]!).find((why) => why !== null)!;
        const figures = whole.figures as readonly Exclude<Figure, string>[];
        slots.forEach((slot, i) => figures[i]!.doubt !== null && doubts(slot));
        return putIn(before.id, new Map(slots.map((slot, i) => [slot, figures[i]!])), true);
      };
      const all = await how();
      return slots.map(() => all);
    }
    const hows: How[] = [];
    for (const [i, slot] of slots.entries()) {
      const its = cuts.find((one) => wrong(one)[i] === null);
      if (isTheirs(before, slot)) hows.push('theirs');
      else if (its !== undefined) {
        const figure = its.figures[i] as Exclude<Figure, string>;
        if (figure.doubt !== null) doubts(slot);
        hows.push(over() ? 'stopped' : await putIn(before.id, new Map([[slot, figure]]), false));
      }
      else hows.push(none ?? wrong(cuts[0]!)[i]!);
    }
    return hows;
  }
  /** Puts these in, all at once: a set of which only some were kept would be of two drawings. */
  async function putIn(id: string, figures: ReadonlyMap<LookSlot, Exclude<Figure, string>>, isWhole: boolean): Promise<How> {
    const there = lookNow(id);
    if (there === undefined) return 'gone';
    const pictures = Object.fromEntries([...figures].map(([slot, figure]) => [slot, fitted(there, slot, figure, isWhole)]));
    const done = await ask({ type: 'look-put', id, pictures }).catch(() => null);
    if (done?.ok !== true) return lookNow(id) === undefined ? 'gone' : 'unsaved';
    put();
    return null;
  }
  function fitted(there: Look, slot: LookSlot, figure: Exclude<Figure, string>, isWhole: boolean): NewPicture {
    // As large as the person has made the one it goes with; those of a set all alike, whatever was in their place.
    const face = { ...AS_IT_CAME, size: faceOf(there).fit.size };
    const comes = { ...face, size: Math.min(SIZE_MOST, Math.max(SIZE_LEAST, face.size * figure.size)) };
    // What the person has set right stays so; what they never touched is as large as it comes.
    const its = there.pictures[slot];
    const fit = figure.fit ?? (isWhole || its === undefined ? comes : { ...its.fit, size: isSized(there, slot) ? its.fit.size : comes.size });
    const came = figure.fit ?? (comes.size === AS_IT_CAME.size ? undefined : comes);
    return { ...figure.picture, fit, ...(came !== undefined && { came }) };
  }
  /** Whether by its turn there is nothing to draw of a sheet any more, and else what. */
  function leftOf(id: string, sheet: readonly LookSlot[]): readonly LookSlot[] {
    const look = lookNow(id);
    if (look === undefined) return sheet;
    if (isSet(sheet)) return setGoes(look, sheet) ? [] : sheet;
    return sheet.filter((slot) => look.pictures[slot] === undefined);
  }

  return {
    state: () => state,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    async begin(id, hand, asked, how) {
      if (state.run !== null || asked.length === 0) return;
      const [vendor, onPage, anew] = [painterIn(hand), hand === 'gemini-web', how === 'anew'];
      const sheets = sheetsOf(asked);
      const slots = sheets.flat();
      // There a second try is a way of its own, and the person sees by themselves what came: what is missing is asked for by their next press.
      const tries = onPage ? 1 : TRIES;
      const me = ++mine;
      halted = false;
      const over = (): boolean => me !== mine;
      const missed: { slot: LookSlot; why: NoPose | 'theirs' }[] = [];
      let [drawn, row] = [0, 0];
      const end = (why: NoPose | 'in-a-row' | null, until?: string): void => set({ run: null, ended: { look: id, vendor, drawn, missed, why, ...(until !== undefined && { until }) } });
      const goes = (at: number, together: number, again: boolean): void => set({ run: { look: id, vendor, onPage, slots, at, together, since: now(), again, drawn }, ended: null });
      const before = lookNow(id);
      if (before === undefined) return end('gone');
      /** Those that were taken though they are doubted: one that faces the wrong way would have the other do so too. */
      const doubted = new Set<LookSlot>();
      /** Those nothing is to be drawn after now: these, and what the person wants another of, as long as the old one is there. */
      const unwanted = (): ReadonlySet<LookSlot> => new Set([...doubted, ...(anew ? slots.filter((slot) => !isTheirs(before, slot)) : [])]);
      goes(0, sheets[0]!.length, false);
      let at = 0;
      for (const [n, sheet] of sheets.entries()) {
        const from = at;
        at += sheet.length;
        const wanted = anew ? sheet : leftOf(id, sheet);
        if (wanted.length === 0) continue;
        const cuts: Cut[] = [];
        let none: { readonly why: NoPose; readonly until?: string } | undefined;
        const isWhole = isSet(wanted);
        // Where theirs is there already, nothing is spent on it.
        const isTaken = (): boolean => wanted[isWhole ? 'some' : 'every']((slot) => isTheirs(before, slot));
        for (let turn = 1; turn <= tries && !isTaken(); turn++) {
          goes(from, sheet.length, turn > 1);
          const since = now();
          const came = await drawnOnce(hand, id, wanted, unwanted(), n < sheets.length - 1, over);
          if (over()) return;
          if (!onPage && !('why' in came)) took?.(vendor, now() - since);
          none = 'why' in came ? came : undefined;
          if (!('why' in came)) cuts.unshift(came);
          if ('why' in came ? came.why === 'too-long' || ENDS.has(came.why) : came.figures.every((one) => typeof one !== 'string' && one.doubt === null)) break;
        }
        const hows = await putAll(before, wanted, cuts, none?.why, anew, over, (slot) => doubted.add(slot));
        if (over()) return;
        drawn += hows.filter((why) => why === null).length;
        if (halted) return end('stopped');
        const ends = [none?.why, ...hows].find((why): why is NoPose => why !== undefined && why !== null && why !== 'theirs' && ENDS.has(why));
        if (ends !== undefined) return end(ends, none?.until);
        hows.forEach((why, i) => why !== null && (why !== 'theirs' || isWhole) && missed.push({ slot: wanted[i]!, why }));
        // A figure that came the wrong way tells of this one pose, and not of whoever draws: the next can well come right.
        // But where only the two that stand tell the way, they can lie in each other's place: then none ever comes right.
        row = hows.some((why) => why === null || why === 'theirs' || why === 'feet' || why === 'still' || (why === 'facing' && before.from !== undefined)) ? 0 : row + 1;
        if (row === IN_A_ROW) return end('in-a-row');
      }
      end(null);
    },
    stop() {
      const { run } = state;
      if (run === null) return;
      if (run.onPage && !page.stop()) return void (halted = true);
      mine++;
      if (!run.onPage) void ask({ type: 'look-draw-stop' });
      set({ run: null, ended: { look: run.look, vendor: run.vendor, drawn: run.drawn, missed: [], why: 'stopped' } });
    },
    read: () => state.ended !== null && set({ ...state, ended: null }),
  };
}
export const usePosing = (posing: Posing): PosingState => useSyncExternalStore(posing.watch, posing.state);
