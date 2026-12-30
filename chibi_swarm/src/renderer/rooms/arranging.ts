import type { Piece } from '../../contracts/office-data.ts';
import type { Arrangement, SavedRoom } from '../../contracts/rooms.ts';
import { choicesOf } from '../../domain/room-colours.ts';
import { nameIn, nudged, putIn, takenOut, turnedRound, withNew, withPiece, type Point, type Way } from '../../domain/room-edit.ts';
import { inTurn } from '../../domain/room-view.ts';
import { amended, arrangedAs, begunWith, doneAgain, stepped, takenBack, type History, type OwnRooms } from '../../domain/room-history.ts';
import { resized } from '../../domain/room-size.ts';
import { isPutAway } from '../../domain/room.ts';
import { roomWith, type StyledRoom } from '../../domain/own-room.ts';
import { tr } from '../../words/tr.ts';

/**
 * A project's room being arranged by the person: how it is now, every step back and forth from there, and the piece
 * that is picked. Each step is saved as it is made; nothing has to be saved by hand. What is drawn follows this, and
 * nothing here draws.
 */
export type Arranging = {
  readonly project: string;
  readonly history: History;
  readonly picked: number | null;
  /** What came of what was done last, in a few words; empty when there is nothing to say. */
  readonly said: string;
};

export type Arranger = {
  /** Null while no room is being arranged. The same object until something changed. */
  seen(): Arranging | null;
  watch(told: () => void): () => void;
  begin(project: string, rooms: OwnRooms): void;
  /** Ends it once every step is saved. When one cannot be, it says so and goes on; asked again, it ends without. Says whether it ended. */
  done(): Promise<boolean>;
  /** Does something to the room that takes a while, once what was asked for so before it is over. `done` ends only after that, and not where it came to nothing (false): what is said of that is on show then. */
  inOrder(work: () => Promise<boolean>): Promise<void>;
  /** Ends it at once: the person is somewhere else already. */
  leave(): void;
  pick(id: number | null): void;
  /** The piece after (1) or before (-1) the one that is picked, round the ends; with none picked the first, or the last. It says which it is. */
  pickBeside(by: 1 | -1): void;
  /** The piece as the hand let it go in a room of this style: nothing, when the room has become one of another meanwhile. */
  put(piece: Piece, style: string): void;
  turn(): void;
  takeOut(): void;
  nudge(way: Way): void;
  /** One more thing of this kind, as near to this point of the room as there is place. */
  add(kind: string, near: Point): void;
  /** A new piece as the hand brought it into a room of this style, out of the list. */
  bring(piece: Piece, style: string): void;
  /** The walls or the floor in the colour of this name; without one, in the style's own. */
  colour(of: 'wall' | 'floor', name: string | undefined): void;
  /** The room in the size of this name; without one, as large as its style came. */
  resize(size: string | undefined): void;
  back(): void;
  again(): void;
  use(template: Pick<SavedRoom, 'name' | 'style'> & Arrangement): void;
  /** The room as its style came. */
  useOriginal(): void;
  /** This kind of furniture is there no longer: it is out of the room, and out of every step back and forth. */
  forget(kind: string): void;
  /** Says this to whoever arranges the room, if somebody does. */
  tell(said: string): void;
};

/** The room as it is now while it is arranged. */
export const roomOfArranging = ({ history: { now } }: Arranging, style: string = now.style): StyledRoom => roomWith(style, now.kept[style]);

/** What of a room or of a template is the person's own. */
export const arrangementOf = (of: Arrangement): Arrangement => ({ pieces: of.pieces.some(({ kind }) => isPutAway(kind)) ? of.pieces.filter(({ kind }) => !isPutAway(kind)) : of.pieces, ...choicesOf(of) });

/** Steps by the arrow keys that follow each other within this many milliseconds are one step back. */
const ONE_STEP_MS = 900;

export function createArranger({ keep, now }: { keep(project: string, rooms: OwnRooms): Promise<boolean>; now(): number }): Arranger {
  let state: Arranging | null = null;
  const watchers = new Set<() => void>();
  let going: Promise<void> | null = null;
  let ending: Promise<boolean> | null = null;
  /** The last of what takes a while. */
  let under: Promise<boolean> | null = null;
  /** By the project: the last of what is not saved yet. One gone from in the middle of it is still saved after that. */
  const unsaved = new Map<string, OwnRooms>();
  /** The person was told that something is not saved, and asked to end it all the same. */
  let warned = false;
  /** The last step, when it was one by an arrow key. */
  let lastNudge: { id: number; at: number } | null = null;

  const become = (next: Arranging | null): void => {
    state = next;
    for (const told of watchers) told();
  };
  /**
   * Saves what is not saved yet; what is asked for while something is being saved goes after it, the last of it alone.
   * What cannot be saved is tried once each time, and keeps nothing else waiting.
   */
  const save = (): Promise<void> =>
    (going ??= (async () => {
      const failed = new Set<OwnRooms>();
      for (;;) {
        const next = [...unsaved].find(([, rooms]) => !failed.has(rooms));
        if (next === undefined) return;
        const [project, rooms] = next;
        if (!(await keep(project, rooms).catch(() => false))) failed.add(rooms);
        else if (unsaved.get(project) === rooms) unsaved.delete(project);
      }
    })().finally(() => (going = null)));
  const kindOf = (of: Arranging, id: number | null): string | undefined => roomOfArranging(of).room.pieces.find((one) => one.id === id)?.kind;
  const step = (history: History, part: Partial<Pick<Arranging, 'picked' | 'said'>> = {}): void => {
    if (state === null) return;
    [warned, lastNudge] = [false, null];
    const next: Arranging = { ...state, said: '', ...part, history };
    // One that is no longer in the room is not picked either; nor is another that has its number there.
    const kind = kindOf(next, next.picked);
    const same = part.picked !== undefined ? kind !== undefined : kind === kindOf(state, state.picked) && history.now.style === state.history.now.style;
    become(same ? next : { ...next, picked: null });
    unsaved.set(next.project, history.now);
    void save();
  };
  /** What of the room as it is now is to be another way; a word: nothing came of it, for this reason. */
  const change = (to: (room: StyledRoom['room'], picked: Piece | null) => (Partial<Arrangement> & { picked?: number | null; said?: string }) | string | null, one = false): void => {
    if (state === null) return;
    const { room } = roomOfArranging(state);
    const picked = room.pieces.find(({ id }) => id === state!.picked) ?? null;
    const came = to(room, picked);
    if (came === null) return;
    if (typeof came === 'string') return become({ ...state, said: came });
    const { picked: picks, said, ...own } = came;
    const next = arrangedAs(state.history.now, arrangementOf({ ...room, ...own }));
    step((one ? amended : stepped)(state.history, next), { ...(picks !== undefined && { picked: picks }), ...(said !== undefined && { said }) });
  };

  return {
    seen: () => state,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    begin(project, rooms) {
      warned = false;
      lastNudge = null;
      // What could not be saved the last time is still how the person left it.
      become({ project, history: begunWith({ ...rooms, kept: unsaved.get(project)?.kept ?? rooms.kept }), picked: null, said: '' });
    },
    // Pressed twice at once it is one press: the second is not yet the answer to what the first came to.
    done: () =>
      (ending ??= (async () => {
        if (state === null) return true;
        while (under !== null) if (!(await under)) return state === null;
        if (unsaved.size > 0) await save();
        // It ended by itself meanwhile.
        if (state === null) return true;
        if (unsaved.has(state.project) && !warned) {
          warned = true;
          become({ ...state, said: tr`最後的改動沒有存起來。再按一次「完成」，就不管它了。` });
          return false;
        }
        unsaved.delete(state.project);
        become(null);
        return true;
      })().finally(() => (ending = null))),
    async inOrder(work) {
      const its: Promise<boolean> = (under === null ? work() : under.then(work)).catch(() => false).finally(() => under === its && (under = null));
      under = its;
      await its;
    },
    leave: () => state !== null && become(null),
    pick(id) {
      if (state !== null && state.picked !== id) become({ ...state, picked: id, said: '' });
    },
    pickBeside(by) {
      if (state === null) return;
      const { room } = roomOfArranging(state);
      const all = inTurn(room.pieces);
      const at = all.findIndex(({ id }) => id === state!.picked);
      const to = at === -1 ? (by === 1 ? 0 : all.length - 1) : (at + by + all.length) % all.length;
      const next = all[to];
      // Its number too: two chairs one after the other would else be said as one.
      become(next === undefined ? { ...state, said: tr`房間裡沒有家具。` } : { ...state, picked: next.id, said: `${nameIn(room, next.kind)} ${to + 1}/${all.length}` });
    },
    put(piece, style) {
      if (state?.history.now.style === style) change((room) => ({ pieces: withPiece(room.pieces, piece) }));
    },
    turn: () =>
      change((room, picked) => {
        if (picked === null) return null;
        const pieces = turnedRound(room, picked.id);
        return pieces === null ? tr`這裡轉不過來。` : { pieces };
      }),
    takeOut: () =>
      change((room, picked) => {
        if (picked === null) return null;
        const pieces = takenOut(room.pieces, picked.id);
        const others = room.pieces.length - pieces.length - 1;
        return { pieces, picked: null, said: others > 0 ? tr`${nameIn(room, picked.kind)}和上面的東西收起來了。` : tr`${nameIn(room, picked.kind)}收起來了。` };
      }),
    nudge(way) {
      const [at, id] = [now(), state?.picked ?? null];
      const goesOn = lastNudge !== null && lastNudge.id === id && at - lastNudge.at < ONE_STEP_MS;
      const before = state?.history;
      change((room, picked) => {
        const pieces = picked === null ? null : nudged(room, picked.id, way);
        return pieces === null ? null : { pieces };
      }, goesOn);
      if (state?.history !== before && id !== null) lastNudge = { id, at };
    },
    add: (kind, near) =>
      change((room) => {
        const put = putIn(room, kind, near);
        return put === null ? tr`放不下了，先收掉幾樣。` : { pieces: put.pieces, picked: put.id, said: tr`${nameIn(room, kind)}放進來了。` };
      }),
    bring(piece, style) {
      if (state?.history.now.style === style) change((room) => ({ pieces: withNew(room, piece), picked: piece.id, said: tr`${nameIn(room, piece.kind)}放進來了。` }));
    },
    colour: (of, name) => change((room) => (room[of] === name ? null : { [of]: name })),
    resize: (size) =>
      change((room) => {
        if (room.size === size) return null;
        const { pieces, out } = resized(room, size);
        return { size, pieces, ...(out > 0 && { said: tr`放不下的 ${out} 件先收起來了，按復原就會回來。` }) };
      }),
    back() {
      if (state === null || state.history.before.length === 0) return;
      step(takenBack(state.history), { said: tr`復原了一步。` });
    },
    again() {
      if (state === null || state.history.after.length === 0) return;
      step(doneAgain(state.history), { said: tr`重做了一步。` });
    },
    use(template) {
      if (state !== null) step(stepped(state.history, arrangedAs(state.history.now, arrangementOf(template), template.style)), { picked: null, said: tr`換成「${template.name}」了，按「復原」可以換回來。` });
    },
    useOriginal() {
      if (state !== null) step(stepped(state.history, arrangedAs(state.history.now, null)), { picked: null, said: tr`換回原本的樣子了。` });
    },
    forget(kind) {
      const without = ({ style, kept }: OwnRooms): OwnRooms => ({ style, kept: Object.fromEntries(Object.entries(kept).map(([of, own]) => [of, { ...own, pieces: own.pieces.filter((one) => one.kind !== kind) }])) });
      for (const [project, rooms] of unsaved) unsaved.set(project, without(rooms));
      if (state === null) return;
      const { now: is, before, after } = state.history;
      const picked = kindOf(state, state.picked) === kind ? null : state.picked;
      become({ ...state, picked, history: { now: without(is), before: before.map(without), after: after.map(without) } });
    },
    tell: (said) => state !== null && become({ ...state, said }),
  };
}

/** What a key pressed while a room is arranged asks for; null for one that is not for it. `on`: what has the keyboard. */
export type Asks = Way | 'turn' | 'out' | 'back' | 'again' | 'let go';
const WAYS: Readonly<Record<string, Way>> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
export function askedByKey({ key, ctrl, shift, alt, on }: { key: string; ctrl: boolean; shift: boolean; alt: boolean; on: 'field' | 'choices' | 'elsewhere' }): Asks | null {
  // Someone writing a name writes; and among choices the arrows go from one to the next.
  if (on === 'field' || alt) return null;
  const letter = key.toLowerCase();
  if (ctrl) return letter === 'z' ? (shift ? 'again' : 'back') : letter === 'y' && !shift ? 'again' : null;
  if (key in WAYS) return on === 'choices' ? null : WAYS[key]!;
  if (letter === 'r' && !shift) return 'turn';
  if (key === 'Delete' || key === 'Backspace') return 'out';
  return key === 'Escape' ? 'let go' : null;
}
