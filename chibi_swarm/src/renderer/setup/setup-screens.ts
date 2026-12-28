import { TYPED_MOST, type SetupRow } from '../../contracts/app-api.ts';
import { isAsking, isLoading, saysSignInNext, signInPage, toRead } from '../../domain/setup-talk.ts';
import type { RoomParts } from '../chat/chat-room.ts';
import { piecesOf, type MakeScreen, type Screen } from '../chat/terminals.ts';

/**
 * The page's hold on the terminals in which the four are got ready. Each has its screen from its beginning, though
 * nobody may ever look at it: what is on it tells whether the program asks something and whether it still gets on.
 */

/** What the screen of one tells. `heardAt`: when something new came last; `loads`: that was that something is being fetched. `isIn`: the installer is over, if there was one, and the person is to sign in. `signIn`: the page to do that at, once the program has told of it. */
export type SetupSide = { readonly heardAt: number; readonly asks: boolean; readonly loads: boolean; readonly isIn: boolean; readonly signIn: string | null };

export type SetupScreens = {
  /** By the terminal. */
  state(): ReadonlyMap<string, SetupSide>;
  watch(told: () => void): () => void;
  /** Puts the terminal's screen in `box`, for as long as until what it gives is called. `link`: an address in it was clicked. `left`: the keyboard is to go on to what is around it. */
  attach(terminal: string, box: HTMLElement, link: (url: string) => void, left: () => void): () => void;
  /** Puts the keyboard in it, at once or as soon as it is in its place. */
  focus(terminal: string): void;
  /** All that its program has said, as far as the screen goes back. */
  words(terminal: string): string;
};

/** A screen is read at the most this often: what is said comes in many small pieces. */
export const READ_MS = 400;
/** Words that look like a question only go by, unless nothing comes after them for this long. */
export const STILL_MS = 1200;

type Held = { readonly row: SetupRow; side: SetupSide; read: string; readonly screen: Promise<Screen>; drawn: Screen | null; placed: boolean; wants: boolean; reads: (() => void) | null; link: (url: string) => void; left: () => void };

export function createSetupScreens(parts: Pick<RoomParts, 'ask' | 'hear'> & { screen: MakeScreen; /** What is under way, and to be told when that changes. */ rows(): readonly SetupRow[]; watch(told: () => void): void; later(run: () => void, ms: number): () => void; now(): number }): SetupScreens {
  const all = new Map<string, Held>();
  const watchers = new Set<() => void>();
  let sides: ReadonlyMap<string, SetupSide> = new Map();
  const say = (): void => {
    sides = new Map([...all].map(([terminal, { side }]) => [terminal, side]));
    for (const told of watchers) told();
  };

  function read(held: Held): void {
    held.reads = null;
    if (held.drawn === null || all.get(held.row.terminal) !== held) return;
    const { lines, at } = held.drawn.read();
    const words = toRead(lines);
    const was = held.side;
    const heardAt = words === held.read ? was.heardAt : parts.now();
    const asking = isAsking(lines, at);
    const asks = asking && (was.asks || parts.now() - heardAt >= STILL_MS);
    if (asking && !asks) held.reads = parts.later(() => read(held), STILL_MS);
    // A screen made narrower may have cut it short, and one that was emptied no longer has it: it is the same page to sign in at.
    const found = signInPage(held.row.vendor, lines);
    const signIn = found === null || was.signIn?.startsWith(found) === true ? was.signIn : found;
    const side: SetupSide = { heardAt, asks, loads: isLoading(lines), isIn: was.isIn || signIn !== null || lines.some(saysSignInNext), signIn };
    held.read = words;
    if ((Object.keys(side) as (keyof SetupSide)[]).every((key) => side[key] === was[key])) return;
    held.side = side;
    say();
  }

  function begin(row: SetupRow): void {
    const { terminal } = row;
    const held: Held = {
      row,
      side: { heardAt: row.began, asks: false, loads: false, isIn: row.does !== 'install', signIn: null },
      read: '',
      screen: parts.screen({
        typed: (text) => {
          for (const piece of piecesOf(text, TYPED_MOST)) void parts.ask({ type: 'terminal-write', terminal, text: piece });
        },
        sized: (cols, rows) => void parts.ask({ type: 'terminal-size', terminal, cols, rows }),
        link: (url) => held.link(url),
        left: () => held.left(),
        isOver: () => parts.rows().find((one) => one.terminal === terminal)?.stands !== 'going',
      }),
      drawn: null,
      placed: false,
      wants: false,
      reads: null,
      link: () => undefined,
      left: () => undefined,
    };
    all.set(terminal, held);
    void held.screen.then((screen) => {
      held.drawn = screen;
      screen.from(row.build);
    });
    // The page may have begun after it.
    void parts.ask({ type: 'terminal-again', terminal });
  }
  function follow(): void {
    const rows = parts.rows();
    const gone = [...all].filter(([terminal]) => !rows.some((row) => row.terminal === terminal));
    const fresh = rows.filter((row) => !all.has(row.terminal));
    for (const [terminal, held] of gone) {
      all.delete(terminal);
      held.reads?.();
      void held.screen.then((screen) => screen.dispose());
    }
    fresh.forEach(begin);
    if (gone.length + fresh.length > 0) say();
  }

  let listens = false;
  function listen(): void {
    if (listens) return;
    listens = true;
    parts.watch(follow);
    parts.hear((news) => {
      const held = news.type === 'terminal-said' ? all.get(news.terminal) : undefined;
      if (held === undefined || news.type !== 'terminal-said') return;
      const { text, anew } = news;
      // Read only once it is on the screen: the first one can take longer to be there than a read waits, and nothing more may come.
      void held.screen.then((screen) => {
        if (anew === true) screen.reset();
        screen.write(text);
        held.reads ??= parts.later(() => read(held), READ_MS);
      });
    });
    follow();
  }

  return {
    state: () => sides,
    watch(told) {
      watchers.add(told);
      listen();
      return () => void watchers.delete(told);
    },
    attach(terminal, box, link, left) {
      const held = all.get(terminal);
      if (held === undefined) return () => undefined;
      held.link = link;
      held.left = left;
      let gone = false;
      void held.screen.then((screen) => {
        if (gone || all.get(terminal) !== held) return;
        box.append(screen.element);
        screen.fit();
        held.placed = true;
        if (held.wants) screen.focus();
        held.wants = false;
      });
      return () => {
        gone = true;
        held.placed = false;
        held.drawn?.element.remove();
      };
    },
    focus(terminal) {
      const held = all.get(terminal);
      if (held === undefined) return;
      if (held.placed) held.drawn?.focus();
      else held.wants = true;
    },
    words: (terminal) => all.get(terminal)?.drawn?.read().lines.join('\n').trim() ?? '',
  };
}
