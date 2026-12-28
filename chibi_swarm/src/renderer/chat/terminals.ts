import type { Vendor } from '../../contracts/activity.ts';
import { TYPED_MOST, type AppNews, type FromTerminal } from '../../contracts/app-api.ts';
import type { Why } from '../../domain/chat-view.ts';
import { placeKey, type Place, type RoomParts } from './chat-room.ts';

/**
 * The page's hold on the terminals in the window: at the most one for each conversation, and one for a project's new
 * one. Its program goes on while the chat is turned to, or another conversation; what it says meanwhile is on its
 * screen when that is looked at again. How a screen is made is given to it.
 */

/** Where a terminal's words are drawn and typed: `xterm`, and what a test puts in its place. */
export type Screen = {
  readonly element: HTMLElement;
  /** Makes it as large as the place it is in, and says how large that is, in characters. */
  fit(): { readonly cols: number; readonly rows: number };
  write(text: string): void;
  /** All its lines, each whole however many rows it takes, and which of them the cursor is on. */
  read(): { readonly lines: readonly string[]; readonly at: number };
  /** Empties it, for another program. */
  reset(): void;
  /** Which Windows the lines come from. */
  from(build: number | null): void;
  focus(): void;
  dispose(): void;
};
/** `left`: the person wants the keyboard out of it. `isOver`: its program takes no more keys. */
export type MakeScreen = (told: { typed(text: string): void; sized(cols: number, rows: number): void; link(url: string): void; left(): void; isOver(): boolean }) => Promise<Screen>;

/** `over`: its program has ended. `failed`: there was none. */
export type TerminalView = { readonly vendor: Vendor; readonly shown: boolean; readonly stands: 'starting' | 'open' | 'over' | 'failed'; readonly why: Why | null; /** Whether it goes on with what was said in the chat; null until that is known. */ readonly goesOn: boolean | null; /** Whether what is said there comes into the chat. */ readonly heard: boolean; /** What was said there is just being put into the chat; `more`: that is, but for the last, which the model is still at. */ readonly taking: boolean; readonly more: boolean };

export type Terminals = {
  state(): ReadonlyMap<string, TerminalView>;
  watch(told: () => void): () => void;
  /** Turns to the terminal there: the one there is, or a new one with this vendor's program. */
  show(place: Place, vendor: Vendor): void;
  /**
   * Turns back to the chat, and has what was said there put into it. The program goes on. Where that began a conversation
   * of its own, `opened` is told which it is, and the terminal is that one's from then on. Resolves once it is all there.
   */
  back(place: Place, opened: (chat: string) => void): Promise<void>;
  /** Starts the program anew after it ended; `opened` as above. */
  again(place: Place, opened: (chat: string) => void): Promise<void>;
  /** Ends the program, and turns back to the chat. */
  close(place: Place): void;
  /** The keyboard is that terminal's, as soon as there is a screen. */
  focus(place: Place): void;
  /** Puts the terminal's screen in `box`, for as long as until what it gives is called. `link`: an address in it was clicked. `left`: the keyboard is to go on to what is around it. */
  attach(place: Place, box: HTMLElement, link: (url: string) => void, left: () => void): () => void;
};

/** `text` in pieces of at most `most`, none of which ends in the middle of a character. */
export function piecesOf(text: string, most: number): readonly string[] {
  const pieces: string[] = [];
  for (let at = 0; at < text.length; ) {
    let end = Math.min(at + most, text.length);
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1]!)) end -= 1;
    pieces.push(text.slice(at, end));
    at = end;
  }
  return pieces;
}

/** Nothing waits longer than this for what was said there: it comes when it comes. */
export const TAKING_MOST = 12_000;

type Held = {
  place: Place;
  view: TerminalView;
  /** The main process's name for it; null while it is asked for and after its end. */
  id: string | null;
  /** The last name it had: what was said there is asked for by that after its end too. */
  last: string | null;
  screen: Promise<Screen> | null;
  /** The screen once it is there. */
  drawn: Screen | null;
  link: (url: string) => void;
  left: () => void;
  /** Told when a conversation has begun in it. */
  opened: (chat: string) => void;
  /** It is to have the keyboard, and has no screen yet. */
  wanted: boolean;
};

export function createTerminals(parts: Pick<RoomParts, 'ask' | 'hear' | 'later'> & { screen: MakeScreen }): Terminals {
  const all = new Map<string, Held>();
  const watchers = new Set<() => void>();
  /** What was said by one whose name is not known yet: the news can be here before the answer. */
  const early = new Map<string, string[]>();
  const endedEarly = new Map<string, boolean>();
  let views: ReadonlyMap<string, TerminalView> = new Map();

  const say = (): void => {
    views = new Map([...all].map(([key, { view }]) => [key, view]));
    for (const told of watchers) told();
  };
  const set = (held: Held, more: Partial<TerminalView>): void => {
    held.view = { ...held.view, ...more };
    say();
  };
  const drop = (held: Held): void => {
    if (all.get(placeKey(held.place)) === held) all.delete(placeKey(held.place));
    void held.screen?.then((screen) => screen.dispose());
    say();
  };
  const named = (id: string): Held | undefined => [...all.values()].find((held) => held.id === id);

  function ended(held: Held, begun: boolean): void {
    held.id = null;
    // Nobody looks at it: the next time there is a new one.
    if (!held.view.shown) return drop(held);
    set(held, begun ? { stands: 'over' } : { stands: 'failed', why: 'unknown' });
  }
  /** Listens from the first terminal on: before that there is nothing to hear. */
  let listens = false;
  const listen = (): void => {
    if (!listens) parts.hear(heard);
    listens = true;
  };
  function heard(news: AppNews): void {
    if (news.type === 'terminal-taken') {
      const held = [...all.values()].find((one) => one.last === news.terminal);
      // While the person looks at it, it stays where it is: the conversation that has begun in it is turned to with them.
      if (held !== undefined && !held.view.taking) taken(held, held.view.shown ? { ...news, chat: null } : news);
      return;
    }
    if (news.type !== 'terminal-said' && news.type !== 'terminal-ended') return;
    const held = named(news.terminal);
    if (news.type === 'terminal-ended') {
      if (held !== undefined) ended(held, news.begun);
      else if (starting() > 0) endedEarly.set(news.terminal, news.begun);
    } else if (held === undefined) {
      if (starting() > 0) early.set(news.terminal, [...(early.get(news.terminal) ?? []), news.text]);
    } else {
      held.drawn?.write(news.text);
      if (held.view.stands === 'starting') set(held, { stands: 'open' });
    }
  }
  /** What became of what was said there. */
  function taken(held: Held, { chat, more }: Pick<FromTerminal, 'chat' | 'more'>): void {
    const from = placeKey(held.place);
    if (chat !== null && held.place.chat === null && all.get(from) === held) {
      held.place = { chat, project: held.place.project };
      all.delete(from);
      all.set(placeKey(held.place), held);
      held.opened(chat);
    }
    set(held, { more });
  }
  const starting = (): number => [...all.values()].filter((held) => held.id === null && held.view.stands === 'starting').length;

  /** Has the program started, once there is a screen to say how large it is. */
  async function start(held: Held, screen: Screen): Promise<void> {
    const { chat, project } = held.place;
    const size = screen.fit();
    const reply = await parts.ask({ type: 'terminal-open', project, vendor: held.view.vendor, chat, ...size });
    if (!reply.ok) {
      if (!held.view.shown) return drop(held);
      return set(held, { stands: 'failed', why: reply.why });
    }
    const { terminal, build, goesOn, heard: isHeard } = reply.value;
    screen.from(build);
    // It was given up while it was asked for.
    if (all.get(placeKey(held.place)) !== held) return void parts.ask({ type: 'terminal-close', terminal });
    // It may have been made larger or smaller since it was asked for, which nobody could be told of then.
    const now = screen.fit();
    held.id = held.last = terminal;
    if (now.cols !== size.cols || now.rows !== size.rows) void parts.ask({ type: 'terminal-size', terminal, cols: now.cols, rows: now.rows });
    set(held, { goesOn, heard: isHeard });
    const words = early.get(terminal);
    const over = endedEarly.get(terminal);
    if (starting() === 0) {
      early.clear();
      endedEarly.clear();
    }
    if (words !== undefined) {
      screen.write(words.join(''));
      set(held, { stands: 'open' });
    }
    if (over !== undefined) ended(held, over);
  }

  const at = (place: Place): Held | undefined => all.get(placeKey(place));

  /** Has what was said there put into the chat, and gives the terminal to the conversation that has begun in it. */
  async function take(held: Held, opened: (chat: string) => void): Promise<void> {
    held.opened = opened;
    if (held.last === null || held.view.taking) return;
    set(held, { taking: true });
    const asked = parts.ask({ type: 'terminal-back', terminal: held.last });
    const reply = await Promise.race([asked, new Promise<null>((done) => parts.later(TAKING_MOST, () => done(null)))]);
    if (reply?.ok === true) taken(held, reply.value);
    set(held, { taking: false });
  }

  function close(place: Place): void {
    const held = at(place);
    if (held === undefined) return;
    const { id } = held;
    drop(held);
    if (id !== null) void parts.ask({ type: 'terminal-close', terminal: id });
  }

  return {
    state: () => views,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    show(place, vendor) {
      listen();
      const there = at(place);
      if (there !== undefined && there.view.vendor === vendor) return set(there, { shown: true });
      if (there !== undefined) close(place);
      all.set(placeKey(place), { place, view: { vendor, shown: true, stands: 'starting', why: null, goesOn: null, heard: false, taking: false, more: false }, id: null, last: null, screen: null, drawn: null, link: () => undefined, left: () => undefined, opened: () => undefined, wanted: false });
      say();
    },
    async back(place, opened) {
      const held = at(place);
      if (held === undefined) return;
      set(held, { shown: false });
      await take(held, opened);
      // Not closed meanwhile, and not turned to again.
      if (all.get(placeKey(held.place)) === held && !held.view.shown && !held.view.taking && (held.view.stands === 'over' || held.view.stands === 'failed')) drop(held);
    },
    async again(place, opened) {
      const held = at(place);
      if (held === undefined || held.drawn === null || held.view.taking || (held.view.stands !== 'over' && held.view.stands !== 'failed')) return;
      await take(held, opened);
      if (all.get(placeKey(held.place)) !== held) return;
      held.last = null;
      held.drawn.reset();
      set(held, { stands: 'starting', why: null, goesOn: null, more: false });
      held.drawn.focus();
      await start(held, held.drawn);
    },
    close,
    focus(place) {
      const held = at(place);
      if (held === undefined) return;
      held.wanted = held.drawn === null;
      held.drawn?.focus();
    },
    attach(place, box, link, left) {
      const held = at(place);
      if (held === undefined) return () => undefined;
      held.link = link;
      held.left = left;
      let gone = false;
      const isNew = held.screen === null;
      held.screen ??= parts.screen({
        typed: (text) => {
          if (held.id !== null) for (const piece of piecesOf(text, TYPED_MOST)) void parts.ask({ type: 'terminal-write', terminal: held.id, text: piece });
        },
        sized: (cols, rows) => {
          if (held.id !== null) void parts.ask({ type: 'terminal-size', terminal: held.id, cols, rows });
        },
        link: (url) => held.link(url),
        left: () => held.left(),
        isOver: () => held.view.stands === 'over' || held.view.stands === 'failed',
      });
      void held.screen.then((screen) => {
        held.drawn = screen;
        if (all.get(placeKey(held.place)) !== held) return;
        if (!gone) {
          box.append(screen.element);
          screen.fit();
          if (held.wanted) screen.focus();
        }
        held.wanted = false;
        if (isNew) void start(held, screen);
      });
      return () => {
        gone = true;
        held.drawn?.element.remove();
      };
    },
  };
}
