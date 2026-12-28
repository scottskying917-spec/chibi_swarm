import type { Board, BoardSet, Proposal } from '../../contracts/board.ts';
import { boardIn, onDefault } from '../../domain/board-set.ts';
import { carriedOver, sameSeats } from '../../domain/board-edit.ts';
import { tr } from '../../words/tr.ts';

/**
 * The page's own state: the person's boards as they are saved, what the person has changed of the one in use and not
 * saved yet, and what is open over it. It is moved on by what happens; the page draws it and does what it says.
 */
export type Page = {
  /** The boards as the app gave them last, and as they are known to be saved. */
  readonly given: BoardSet;
  readonly base: BoardSet;
  /** The one in use of `base`. */
  readonly saved: Board;
  /** The person's changed board; null while nothing is changed. */
  readonly draft: Board | null;
  /** The seat whose settings are open. */
  readonly open: string | null;
  /** The board as it was before each change since it was opened or saved, the last one last: so far back it can be taken. */
  readonly before: readonly Board[];
  /** What the last change belongs to, where more of the same is one step back with it: the letters typed in one field. */
  readonly run: string | null;
  /** What was just done in one go, in words: while they are fresh a button beside them takes it back. */
  readonly undo: { readonly words: string } | null;
  /** What the person is asked before their changes are saved or dropped. */
  readonly asking: Asking | null;
  /** What is being saved just now. */
  readonly saving: Saving | null;
  /** What was just done that no button beside it takes back, or could not be, in words, while it is fresh. */
  readonly said: string | null;
  readonly failed: boolean;
};

/** Where the person goes with changes that are not saved: back to the office, to another of their boards, by its id, or to one that they keep of those proposed. */
export type Way = { readonly to: 'office' } | { readonly to: 'board'; readonly id: string } | { readonly to: 'new'; readonly proposal: Proposal };
export const TO_OFFICE: Way = { to: 'office' };
/**
 * `save`: the person has pressed 「儲存」, and it would write over the board that is always there. `leave`: they are
 * going, and nothing was said of the changes. `name`: they want them as a board of its own, which wants a name.
 */
export type Asking = { readonly is: 'save' | 'leave' | 'name'; readonly way: Way };
/** `drops`: the board shown is another one afterwards, and what was changed of this one is not to come along. `said`: what to tell once it is done. */
export type Saving = { readonly boards: BoardSet; readonly drops: boolean; readonly said: string | null };

export type PageEvent =
  | { readonly kind: 'given'; readonly boards: BoardSet }
  /** `words`: a button is there at once to take it back, and this says what it was. `run`: it is one step with the change before, where that has the same. */
  | { readonly kind: 'edited'; readonly board: Board; readonly words?: string | undefined; readonly run?: string | undefined }
  | { readonly kind: 'says'; readonly words: string }
  /** `told`: what was just done has been there to be read, and to be taken back, long enough. `rested`: more of the same is a step of its own from here on. */
  | { readonly kind: 'undone' | 'told' | 'rested' | 'stayed' }
  | { readonly kind: 'asked'; readonly asking: Asking }
  | { readonly kind: 'opened'; readonly seat: string | null }
  | { readonly kind: 'saving'; readonly saving: Saving }
  | { readonly kind: 'saved'; readonly ok: boolean };

/** So many changes can be taken back. */
export const STEPS_MOST = 50;
const draftOf = (board: Board, saved: Board): Board | null => (sameSeats(board, saved) ? null : board);
/** Changes the person left without a word about them, by a click on a project say, the board they are of, and how that one was saved then. */
export type Left = { readonly id: string; readonly board: Board; readonly saved: Board };
/** What is told where the board was changed by another way, from the chat, while there were changes of the person's own that were not saved. */
export const BOTH = tr`剛才在聊天那邊改過分工板，已經合在一起。兩邊都改到的地方，先照你這裡還沒儲存的`;
/** The same, where another board is in use since. */
export const OTHER_ONE = tr`現在用的分工板換成另一張了，你還沒儲存的改動已經放到這一張上。看過再儲存`;
export const pageAt = (boards: BoardSet, left: Left | null = null): Page => {
  const saved = boardIn(boards);
  const page: Page = { given: boards, base: boards, saved, draft: null, open: null, before: [], run: null, undo: null, asking: null, saving: null, said: null, failed: false };
  return left === null || left.id !== boards.used ? page : carried({ ...page, saved: left.saved, draft: left.board }, saved);
};
/** The page over this board, saved by another way than its own, with what the person changed and has not saved made to it. */
function carried(page: Page, saved: Board, said = BOTH): Page {
  const draft = page.draft === null ? null : draftOf(carriedOver(page.draft, page.saved, saved), saved);
  if (sameSeats(page.saved, saved)) return { ...page, saved, draft };
  // A step back takes back what the person did, and not what was changed there. With nothing left of theirs there is none.
  const before = draft === null ? [] : page.before.map((one) => carriedOver(one, page.saved, saved));
  return { ...page, saved, draft, before, undo: null, said: draft === null ? null : said };
}

/** The board the page shows. */
export const boardOf = (page: Page): Board => page.draft ?? page.saved;
export const isChanged = (page: Page): boolean => page.draft !== null;

export function pageAfter(page: Page, event: PageEvent): Page {
  const next = moved(page, event);
  // The settings of a seat that is not on the board any more are not open.
  return next.open === null || boardOf(next).seats.some((seat) => seat.id === next.open) ? next : { ...next, open: null };
}

/** The page over these boards, which are saved: what is changed of the one in use stays, unless another one is in use now and it was not to come along. */
function over(page: Page, boards: BoardSet): Page {
  const saved = boardIn(boards);
  const dropped = page.saving?.drops === true && boards.used === page.saving.boards.used;
  const next = { ...page, base: boards, saved, draft: page.draft === null || dropped ? null : draftOf(page.draft, saved) };
  // Only the names of the boards, say, were saved: what was changed of this one can still be taken back.
  return boards.used === page.base.used && sameSeats(saved, page.saved) ? next : { ...next, before: [], run: null };
}

/** The page one step back. What came to nothing in the end, a switch turned on and off again, is no step. */
function takenBack(page: Page): Page {
  const now = boardOf(page);
  const at = page.before.findLastIndex((one) => !sameSeats(one, now));
  if (at < 0) return page;
  return { ...page, draft: draftOf(page.before[at]!, page.saved), before: page.before.slice(0, at), run: null, undo: null, said: tr`復原了一步。`, failed: false };
}

function moved(page: Page, event: PageEvent): Page {
  switch (event.kind) {
    case 'given': {
      const ours = page.saving !== null && sameSeats(boardIn(page.saving.boards), boardIn(event.boards));
      // What the page itself is saving: nobody changed anything under the person's hands.
      if (ours) return { ...over(page, event.boards), given: event.boards };
      // Only what they changed goes over to another board, never the whole of the one it was changed in.
      const here = event.boards.used === page.base.used;
      const next = carried(page, boardIn(event.boards), here ? BOTH : OTHER_ONE);
      // The steps back are those of the board they were made on.
      return { ...next, ...(!here && { before: [], run: null }), base: event.boards, given: event.boards };
    }
    case 'edited': {
      const before = boardOf(page);
      if (event.board === before) return page;
      const { words, run = null } = event;
      const goesOn = run !== null && run === page.run;
      return { ...page, draft: draftOf(event.board, page.saved), before: goesOn ? page.before : [...page.before, before].slice(-STEPS_MOST), run, undo: words === undefined ? null : { words }, said: null, asking: null, failed: false };
    }
    case 'undone':
      return takenBack(page);
    case 'says':
      return { ...page, undo: null, said: event.words };
    case 'told':
      return { ...page, undo: null, said: null };
    case 'asked':
      return { ...page, asking: event.asking, failed: false };
    case 'rested':
      return page.run === null ? page : { ...page, run: null };
    case 'stayed':
      return { ...page, asking: null };
    case 'opened':
      return { ...page, open: event.seat, run: null, asking: null };
    case 'saving':
      return { ...page, saving: event.saving, asking: null, failed: false };
    case 'saved':
      if (page.saving === null) return page;
      return event.ok ? { ...over(page, page.saving.boards), saving: null, undo: null, said: page.saving.said } : { ...page, saving: null, failed: true };
  }
}

/**
 * The main button: what it says, and what a press of it does. Saved or not, it leads back to the office. `ask`: saved,
 * the changes would write over the board that is always there, and the person says first whether they are to.
 */
export function mainButton(page: Page): { readonly words: string; readonly does: 'save' | 'ask' | 'leave' } {
  const does = isChanged(page) && onDefault(page.base) ? 'ask' : 'save';
  if (!page.base.confirmed) return { words: tr`儲存，開始聊天`, does };
  return isChanged(page) ? { words: tr`儲存`, does } : { words: tr`回到辦公室`, does: 'leave' };
}

/** What Escape does: it closes what was opened last, and with nothing open it leads back to the office. */
export function escapeOf(page: Page): 'stay' | 'close' | 'back' {
  if (page.asking !== null) return 'stay';
  return page.open === null ? 'back' : 'close';
}
