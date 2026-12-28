import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { NewModel, RoomNews, SeatsAtWork, SetupRow } from '../../contracts/app-api.ts';
import { BOARDS_MOST, DEFAULT_BOARD, type Board, type BoardSet, type Purpose, type Seat } from '../../contracts/board.ts';
import type { Allowance, VendorState } from '../../contracts/vendor-state.ts';
import { leadOf } from '../../domain/board.ts';
import { canCopy, seatOf, startedOver } from '../../domain/board-edit.ts';
import { addedTo, boardIn, confirmedSet, freeName, isFull, isMadeOut, keptIn, onDefault, removedFrom, renamedIn, toldIn, usedIn, using } from '../../domain/board-set.ts';
import type { Why } from '../../domain/chat-view.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { Theme } from '../../domain/prefs.ts';
import { CHANGE_MARKS, compared, onBoard } from '../../domain/proposal.ts';
import { PURPOSE_NAMES, readyProposal } from '../../domain/ready-boards.ts';
import type { Question } from '../frame/meeting.tsx';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import '../frame/settings-menu.css';
import type { SeatActs, SetupActs } from '../setup/setup-acts.tsx';
import type { FromBoard } from '../setup/setup-page.tsx';
import { Star } from './board-block.tsx';
import { boardOf, escapeOf, isChanged, mainButton, pageAfter, pageAt, TO_OFFICE, type Page, type PageEvent, type Saving, type Way } from './board-draft.ts';
import { askedByKey, comesToBoard, copyWords, hasMarked, isFree, pastedOn, removedFromBoard, shownAtKeyboard } from './board-keys.ts';
import { BoardLooking } from './board-looking.tsx';
import { BoardMap } from './board-map.tsx';
import { BoardScene } from './board-scene.tsx';
import { outsideWords, readyWords, workWords, type Known } from './board-words.ts';
import { BoardsMenu, NameField, NEW_NAME } from './boards-menu.tsx';
import { ProposalPanel, type Shown } from './proposal-panel.tsx';
import { SeatDrawer } from './seat-drawer.tsx';
import { NOTHING_WISHED, parseOnBoard, printOnBoard, type OnBoard } from './kept-over.ts';
import type { Looking } from './use-looking.ts';
import { WishDrawer } from './wish-drawer.tsx';
import './board.css';
import './drawer.css';
import { tr } from '../../words/tr.ts';

/**
 * The board of who does what, on the office's back: a head line, and under it the tree of blocks with the settings of
 * the one that was pressed. What the person changes is a draft on this page until the main button saves it.
 */
export type BoardPageProps = {
  readonly theme: Theme;
  /** The person's boards, as they are saved. */
  readonly boards: BoardSet;
  /** Which seats are at work just now. */
  readonly atWork: SeatsAtWork;
  /** Someone is at work, in this project or another: by hand the boards stay as they are until that is done. What is agreed to in the chat goes on being changed there. */
  readonly locked?: boolean;
  /** The project other than the one on show where that is. */
  readonly elsewhere?: string | null;
  /** Who is at work on the project on show outside the app's own conversations. That does not follow the board, so it neither locks it nor lights a block. */
  readonly outside?: RoomNews['outside'];
  readonly vendors: readonly VendorState[];
  readonly allowances: readonly Allowance[];
  readonly setups: readonly SetupRow[];
  readonly newModels: readonly NewModel[];
  /** The four being asked which models they have. */
  readonly looking: Looking;
  readonly acts: SetupActs;
  /** Whether anything on the page moves by itself. */
  readonly moves: boolean;
  /** The seat whose settings are open at once: the person is back from getting its model ready. */
  readonly seat?: string | null;
  /** Another board that the person came to look at. */
  readonly shown?: Shown | null;
  /** Where the office is just now: the four can be asked about the board in a project. */
  readonly place: 'project' | 'none' | 'tryout';
  /** A meeting of that project is under way: there is one at a time. */
  readonly meets?: boolean;
  /** Calls the four together over a board; null when that has begun, and the person is where they talk. */
  onMeet(question: Question): Promise<Why | null>;
  /** To a conversation of the project on show. */
  onChat(chat: string): void;
  /** Saves; false: it did not work and the person is told on the page. */
  onSave(boards: BoardSet): Promise<boolean>;
  /** Back to the office. */
  onClose(): void;
  /** To the page that gets the four ready. */
  onSetup(from: FromBoard): void;
};

/** How long what was just done can be taken back or read, and how long the settings take to slide away. */
const UNDO_MS = 8000;
const SAID_MS = 4000;
const SLIDE_MS = 180;
/** On a board that is only looked at nobody works. */
const NOBODY: SeatsAtWork = {};

/** What is said and asked at the main button: whether changes are to be saved and where to, or that saving did not work. */
export type AtMainButtonActs = {
  /** The changes are saved in the board in use, and the person goes where they were going. */
  onSave(): void;
  /** They want the changes as a board of its own, and next give it a name. */
  onApart(): void;
  onName(name: string): void;
  /** They go, and the changes are dropped. */
  onLeave(): void;
  onStay(): void;
};
export function AtMainButton({ page, locked = false, onSave, onApart, onName, onLeave, onStay }: AtMainButtonActs & { page: Page; /** Nothing can be saved by hand just now: the changes can only be dropped. */ locked?: boolean }): React.JSX.Element | null {
  const card = useRef<HTMLDivElement>(null);
  const { asking } = page;
  useEffect(() => card.current?.querySelector<HTMLElement>('input, button')?.focus(), [asking]);
  if (page.failed)
    return (
      <p className="board-say" role="alert">
        <Star />
        {tr`這次沒有儲存成功。你改的都還在，再按一次試試`}
      </p>
    );
  if (asking === null) return null;
  const { name } = usedIn(page.base);
  const whole = onDefault(page.base);
  const full = isFull(page.base);
  if (asking.is === 'name')
    return (
      <div ref={card} className="board-say" role="alertdialog" aria-label={tr`另存新範本`}>
        <strong>{tr`新範本叫什麼名字？`}</strong>
        <NameField first={freeName(page.base, NEW_NAME)!} label={tr`新範本的名字`} words={tr`儲存`} onName={onName} onCancel={onStay} />
      </div>
    );
  const words = asking.is === 'save' ? tr`要覆蓋「${name}」嗎？` : tr`「${name}」的修改還沒儲存`;
  const more = locked ? tr`有工作正在進行，現在不能儲存。不要這些修改的話，就能存下這份提議` : whole ? (full ? tr`範本已經有 ${BOARDS_MOST} 份，不能再另存` : tr`「預設分工」原本的排法會換成現在這樣`) : null;
  return (
    <div ref={card} className="board-say" role="alertdialog" aria-label={words}>
      <Star />
      <strong>
        {words}
        {more !== null && <small>{more}</small>}
      </strong>
      {!locked && (
        <button type="button" className="btn btn-confirm board-tool" onClick={onSave}>
          {whole ? tr`覆蓋` : tr`儲存`}
        </button>
      )}
      {whole && !full && !locked && (
        <button type="button" className="btn btn-plain board-tool" onClick={onApart}>
          {tr`另存新範本`}
        </button>
      )}
      {asking.is === 'leave' && (
        <button type="button" className="btn btn-plain board-tool" onClick={onLeave}>
          {tr`不儲存`}
        </button>
      )}
      <button type="button" className="btn btn-plain board-tool" onClick={onStay}>
        {tr`取消`}
      </button>
    </div>
  );
}

/** The seat whose settings are drawn: the open one, and after they are closed the last one while they slide away. */
function useSliding(open: string | null): { seat: string | null; leaving: boolean } {
  const [last, setLast] = useState(open);
  if (open !== null && open !== last) setLast(open);
  useEffect(() => {
    if (open !== null) return;
    const timer = setTimeout(() => setLast(null), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return { seat: open ?? last, leaving: open === null };
}

/** Under this name it is kept while the page is opened anew. */
const KEPT_KEY = 'chibi.board';
const keptOver = (): OnBoard => {
  try {
    return parseOnBoard(sessionStorage.getItem(KEPT_KEY));
  } catch {
    return parseOnBoard(null);
  }
};
/**
 * Changes not saved when the page went away without a word about them: they are there again when it is opened next.
 * What was put into 「請大家幫我排」 is there again too, until the four have been asked.
 */
let { left, wished: lastWished } = keptOver();
globalThis.window?.addEventListener('pagehide', () => {
  const kept = printOnBoard({ left, wished: lastWished });
  try {
    if (kept === null) sessionStorage.removeItem(KEPT_KEY);
    else sessionStorage.setItem(KEPT_KEY, kept);
  } catch {
    // Not kept: the page begins with what is saved.
  }
});

export function BoardPage(props: BoardPageProps): React.JSX.Element {
  const { vendors, allowances, onSave, onClose, locked = false } = props;
  /** The other board that is looked at in place of the person's own, and the seat of it that is. */
  const [other, setOther] = useState<{ readonly given: Shown | null; readonly shown: Shown | null; readonly seat: string | null }>({ given: null, shown: null, seat: null });
  const given = props.shown ?? null;
  // Led here anew, to look at that one.
  if (other.given !== given) setOther({ given, shown: given, seat: null });
  const { shown } = other;
  const waits = props.looking.since !== null;
  const look = (next: Shown | null) => setOther({ ...other, shown: next, seat: null });
  /** 「請大家幫我排」 is open, and what was put into it. */
  const [asks, setAsks] = useState(false);
  const [wished, setWished] = useState(lastWished);
  useEffect(() => void (lastWished = wished), [wished]);
  const [meeting, setMeeting] = useState<{ readonly busy: boolean; readonly refused: Why | null }>({ busy: false, refused: null });
  const [page, setPage] = useState(() => ({ ...pageAt(props.boards, left), open: props.seat ?? null }));
  const send = (event: PageEvent) => setPage((now) => pageAfter(now, event));
  // In the same render, so that nothing older than what is saved is shown.
  if (page.given !== props.boards) send({ kind: 'given', boards: props.boards });
  // What was being asked about cannot be done now; what the person has changed stays, and waits with them.
  if (locked && page.asking !== null && !(page.asking.way.to === 'new' && page.asking.is === 'leave' && other.shown?.chat != null)) send({ kind: 'stayed' });
  useEffect(() => {
    left = page.draft === null ? null : { id: page.base.used, board: page.draft, saved: page.saved };
  }, [page.draft, page.base.used, page.saved]);
  const own = useRef<HTMLDivElement>(null);
  const asker = useRef<HTMLButtonElement>(null);
  const board = boardOf(page);
  const known: Known = { vendors, allowances, setups: props.setups, newModels: props.newModels, now: Date.now() };

  const open = (seat: string | null) => {
    setAsks(false);
    if (seat === null && page.open !== null) own.current?.querySelector<HTMLElement>(`[data-seat="${page.open}"]`)?.focus({ preventScroll: true });
    send({ kind: 'opened', seat });
  };
  // What is begun at a seat goes on where all of it is to be seen.
  const acts: SeatActs = {
    ...props.acts,
    see: (vendor) => props.onSetup({ seat: page.open, vendor, failed: null }),
    setUp: async (vendor, does) => {
      const failed = await props.acts.setUp(vendor, does);
      props.onSetup({ seat: page.open, vendor, failed });
      return failed;
    },
  };
  const edit = (changed: Board, words?: string, run?: string) => {
    if (!locked) send({ kind: 'edited', board: changed, words, run });
  };
  /** The person's boards are these from now on. True once they are saved. */
  const put = async (boards: BoardSet, { drops = false, said = null }: Partial<Omit<Saving, 'boards'>> = {}): Promise<boolean> => {
    if (page.saving !== null) return false;
    if (boards === page.base) return true;
    send({ kind: 'saving', saving: { boards, drops, said } });
    const ok = await onSave(boards).catch(() => false);
    send({ kind: 'saved', ok });
    return ok;
  };
  const inUse = (boards: BoardSet): string => tr`現在用的是「${usedIn(boards).name}」`;
  /** Saves these boards and takes the person where they were going: to another board, or back to the office. What could not be saved keeps them here. */
  const go = async (boards: BoardSet, way: Way, drops: boolean) => {
    if (way.to === 'board') {
      const next = using(boards, way.id);
      return void (await put(next, { drops: true, said: inUse(next) }));
    }
    if (way.to === 'new') {
      const { name, seats, of } = way.proposal;
      // What was changed took the last place there was: that much is kept, and the panel says why the other is not.
      if (isFull(boards)) return void (await put(boards, { drops: true, said: inUse(boards) }));
      const next = addedTo(boards, name, { seats, of });
      if (await put(next, { drops: true, said: tr`已經存成新範本，${inUse(next)}` })) look(null);
      return;
    }
    if (!(await put(confirmedSet(boards), { drops }))) return;
    left = null;
    onClose();
  };
  /** The board as it is on the page, and what it was made for: a copy goes back to the same. */
  const mine = { seats: board.seats, of: usedIn(page.base).of };
  const wayOf = (): Way => page.asking?.way ?? TO_OFFICE;
  const save = (way: Way) => void go(keptIn(page.base, board), way, false);
  const leave = (way: Way) => {
    if (way.to !== 'office') return void go(page.base, way, true);
    // Said in so many words, and at once: where nothing turns, the page is gone before it can note anything.
    left = null;
    edit(page.saved);
    onClose();
  };
  // While the boards are locked it cannot be saved: it is there again when the page is opened next.
  const back = () => (isChanged(page) && !locked ? send({ kind: 'asked', asking: { is: 'leave', way: TO_OFFICE } }) : onClose());
  const main = mainButton(page);
  const onMain = () => (main.does === 'leave' ? onClose() : main.does === 'ask' ? send({ kind: 'asked', asking: { is: 'save', way: TO_OFFICE } }) : save(TO_OFFICE));

  const escape = useEffectEvent((event: KeyboardEvent) => {
    // An Escape that ends the typing of a character is not meant for the page.
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
    const does = escapeOf(page);
    if (does === 'stay') send({ kind: 'stayed' });
    else if (shown !== null) look(null);
    else if (asks) setAsks(false);
    else if (does === 'close') open(null);
    else back();
  });
  /** The seat that Ctrl+C took. The computer's own clipboard is left as it is. */
  const copied = useRef<Seat | null>(null);
  /** The block the keyboard goes to once it is there. Empty: to none, and only where the one it was at is gone. */
  const goesTo = useRef<string | null>(null);
  // After those of the settings, which take the keyboard as they open.
  useEffect(() => {
    const to = goesTo.current;
    goesTo.current = null;
    const block = to === null || to === '' ? null : own.current!.querySelector<HTMLElement>(`.board-map [data-seat="${to}"]`);
    if (block !== null) block.focus({ preventScroll: true });
    else if (to !== null && document.activeElement === document.body) own.current!.querySelector<HTMLElement>('.board-map [role="tree"]')?.focus({ preventScroll: true });
  });
  /** The block that showed the keyboard before the key that is pressed now: any key has it shown at one that did not. */
  const shownAt = useRef<HTMLElement | null>(null);
  const pressed = useEffectEvent((event: KeyboardEvent) => {
    const asks = askedByKey({ key: event.key, ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey, alt: event.altKey });
    if (asks === null || event.isComposing || event.defaultPrevented || !comesToBoard(own.current!, event.target)) return;
    // Also where there is nothing to take back, or something is open over the board: it would be the letters typed last, in a field that was left long ago.
    if (asks === 'back') event.preventDefault();
    if (shown !== null || waits || !isFree(own.current!)) return;
    // The seat whose block shows that the keyboard is there, else the one whose settings are open: never one that nothing tells of.
    const at = shownAt.current === document.activeElement ? shownAt.current?.dataset['seat'] : undefined;
    const seat = seatOf(board, at ?? page.open ?? '');
    if (asks === 'copy' ? seat === undefined || hasMarked(own.current!) : asks === 'paste' ? copied.current === null : asks === 'remove' && seat === undefined) return;
    event.preventDefault();
    // Held down, it is done once.
    if (event.repeat) return;
    const says = (words: string) => send({ kind: 'says', words });
    if (asks === 'copy') {
      if (canCopy(seat!)) copied.current = seat!;
      return says(copyWords(seat!));
    }
    if (locked) return says(tr`工作進行中，做完才能改分工`);
    goesTo.current = '';
    if (asks === 'back') return send({ kind: 'undone' });
    const done = asks === 'paste' ? pastedOn(board, copied.current!, seat?.id ?? null) : removedFromBoard(board, seat!);
    if (done.board === board) return says(done.words);
    edit(done.board, done.words);
    if (done.seat === null) return;
    goesTo.current = done.seat;
    setAsks(false);
    send({ kind: 'opened', seat: done.seat });
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      escape(event);
      pressed(event);
    };
    const onShown = () => void (shownAt.current = own.current === null ? null : shownAtKeyboard(own.current));
    const onUp = (event: KeyboardEvent) => {
      onShown();
      // A block was moved on by the arrows as long as this was held.
      if (event.key === 'Control') send({ kind: 'rested' });
    };
    // A field is left: what is typed there later is another step.
    const onLeft = (event: FocusEvent) => event.target instanceof HTMLInputElement && send({ kind: 'rested' });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    window.addEventListener('focusin', onShown);
    window.addEventListener('focusout', onLeft);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('focusin', onShown);
      window.removeEventListener('focusout', onLeft);
    };
  }, []);
  useEffect(() => {
    if (page.undo === null && page.said === null) return;
    const timer = setTimeout(() => send({ kind: 'told' }), page.undo === null ? SAID_MS : UNDO_MS);
    return () => clearTimeout(timer);
  }, [page.undo, page.said]);

  // A panel beside the board is gone, and the button that was pressed with it: the keyboard goes on at the one that asks for the next.
  const beside = shown !== null || asks;
  const wasBeside = useRef(beside);
  useEffect(() => {
    if (wasBeside.current && !beside && document.activeElement === document.body) asker.current?.focus({ preventScroll: true });
    wasBeside.current = beside;
  }, [beside]);
  // While the four are asked, nothing on the board can take the keyboard: what is open beside it does so once that is over.
  useEffect(() => {
    if (!waits && document.activeElement === document.body) own.current!.querySelector<HTMLElement>('.drawer-slot:not([inert]) > .drawer')?.focus({ preventScroll: true });
  }, [waits]);

  const sliding = useSliding(page.open);
  const seat = shown !== null || asks ? undefined : board.seats.find((one) => one.id === sliding.seat);
  const proposal = shown === null ? null : onBoard(shown.proposal, board);
  const seen: Board = proposal === null ? board : { ...board, seats: proposal.seats };
  const differs = proposal === null ? null : compared(board, proposal);
  const { ready, words } = readyWords(seen, vendors, allowances);
  /** The one looked at is kept as a board of the person's own; what they have changed and not saved is asked about first. */
  const keep = () => {
    const way: Way = { to: 'new', proposal: proposal! };
    if (isChanged(page)) send({ kind: 'asked', asking: { is: 'leave', way } });
    else void go(page.base, way, true);
  };
  const showReady = (purpose: Purpose) => {
    setAsks(false);
    look({ proposal: readyProposal(purpose, vendors), chat: null, differ: null });
  };
  const more = () => {
    if (shown!.chat !== null) return props.onChat(shown!.chat);
    setWished({ ...wished, wish: { ...wished.wish, purpose: shown!.proposal.of ?? 'other' } });
    look(null);
    setAsks(true);
  };
  const meet = async (question: Question) => {
    setMeeting({ busy: true, refused: null });
    const refused = await props.onMeet(question);
    setMeeting({ busy: false, refused });
    if (refused !== null) return;
    setAsks(false);
    // The page may be gone by now.
    lastWished = NOTHING_WISHED;
    setWished(NOTHING_WISHED);
  };
  const work = workWords(board, props.atWork, props.elsewhere ?? null) ?? (locked ? { asks: false, words: tr`工作進行中，做完才能改分工` } : null);
  /** One that comes from the chat is the person's answer to what was asked there, and is kept all the same. */
  const canKeep = !locked || (shown !== null && shown.chat !== null);
  const late = props.looking.late.length === 0 ? null : tr`${props.looking.late.map((vendor) => NAMES[vendor]).join(tr`、`)} 還在找最新的模型…`;
  const outside = outsideWords(props.outside ?? []);
  /** What the head line has to say before how the board is used, and before who is at work outside. */
  const first = shown !== null ? tr`這是提議，還沒有生效` : (work?.words ?? late);
  return (
    <div ref={own} className="board">
      <header className="board-head">
        <button type="button" className="btn btn-frame btn-icon board-tool" aria-label={tr`回到辦公室`} title={tr`回到辦公室`} onClick={back}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M10 3L5 8l5 5" />
          </svg>
        </button>
        <h1>{tr`分工板`}</h1>
        <button type="button" className="board-ready" data-ready={ready} title={`${words}\n${tr`看看每一家準備好了沒`}`} onClick={() => props.onSetup({ seat: page.open, vendor: null, failed: null })}>
          {!ready && <Star />}
          <span>{words}</span>
        </button>
        {outside !== null && (
          <span className="board-outside" role="note" aria-label={outside.said} title={outside.said}>
            {props.outside!.map(({ vendor }) => (
              <HeadPicture key={vendor} vendor={vendor} size="toolbar" />
            ))}
            <span data-short={first === null ? undefined : ''}>{first === null ? outside.words : outside.short}</span>
          </span>
        )}
        <span className="board-hint" data-work={first === null ? undefined : ''} title={first ?? undefined}>
          {work?.asks === true && shown === null ? (
            <button type="button" className="board-asks" onClick={back}>
              {tr`${work.words}，回辦公室看看`}
            </button>
          ) : (
            (first ?? (outside === null && (page.open === null ? (page.base.used === DEFAULT_BOARD && isMadeOut(page.base, board.seats) ? tr`照你接好的 AI 排的，點方塊可以改` : tr`點方塊可以設定，按住可以拖`) : tr`Ctrl+C 複製、Ctrl+V 貼上、Delete 刪除、Ctrl+Z 復原`)))
          )}
        </span>
        {shown === null ? (
          <>
            <button
              ref={asker}
              type="button"
              className="btn btn-frame board-tool board-ask"
              aria-expanded={asks}
              title={tr`說說要做什麼，看現成的範本，或請四位討論怎麼分`}
              onClick={() => {
                const next = !asks;
                open(null);
                setAsks(next);
              }}
            >
              <Star />
              {tr`請大家幫我排`}
            </button>
            <BoardsMenu
              boards={page.base}
              changed={isChanged(page)}
              locked={locked}
              onUse={(id) => {
                if (id === page.base.used) return;
                const way: Way = { to: 'board', id };
                if (isChanged(page)) send({ kind: 'asked', asking: { is: 'leave', way } });
                else void go(page.base, way, true);
              }}
              onRename={(id, name) => void put(renamedIn(page.base, id, name))}
              onRemove={(id) => {
                const boards = removedFrom(page.base, id);
                const gone = page.base.boards.find((one) => one.id === id)!.name;
                void put(boards, { drops: id === page.base.used, said: id === page.base.used ? tr`已經刪除「${gone}」，${inUse(boards)}` : tr`已經刪除「${gone}」` });
              }}
              onAdd={(name) => {
                const boards = addedTo(page.base, name, mine);
                void put(boards, { drops: true, said: tr`已經新增，${inUse(boards)}` });
              }}
            />
            <button type="button" className="btn btn-frame board-tool" disabled={locked} title={tr`把這份分工改回「${PURPOSE_NAMES[usedIn(page.base).of ?? 'code']}」原本的排法`} onClick={() => edit(startedOver(board, usedIn(page.base).of ?? 'code', vendors), tr`已經回到最初的排法`)}>
              {tr`回到最初`}
            </button>
          </>
        ) : (
          <>
            <span className="board-proposed">{tr`提議：${shown.proposal.name}`}</span>
            <button type="button" className="btn btn-frame board-tool" onClick={() => look(null)}>
              {tr`回到我的分工板`}
            </button>
          </>
        )}
        <span className="board-main">
          {shown === null ? (
            <button type="button" className="btn btn-confirm board-save" disabled={page.saving !== null || (locked && main.does !== 'leave')} onClick={onMain}>
              {main.words}
            </button>
          ) : (
            <button type="button" className="btn btn-confirm board-save" disabled={isFull(page.base) || page.saving !== null || !canKeep} onClick={keep}>
              {tr`存成新範本`}
            </button>
          )}
          <AtMainButton
            page={page}
            locked={locked}
            onSave={() => save(wayOf())}
            onApart={() => send({ kind: 'asked', asking: { is: 'name', way: wayOf() } })}
            onName={(name) => {
              const boards = addedTo(page.base, name, mine);
              // Nothing is left of such a name: it is still asked for.
              if (boards !== page.base) void go(boards, wayOf(), true);
            }}
            onLeave={() => leave(wayOf())}
            onStay={() => send({ kind: 'stayed' })}
          />
        </span>
      </header>
      <div className="board-body">
        <div className="board-ground" inert={waits}>
          <BoardScene theme={props.theme} />
          {shown === null ? (
            <BoardMap board={board} known={known} atWork={props.atWork} open={page.open} aside={asks} fixed={locked} moves={props.moves} onOpen={open} onEdit={edit} />
          ) : (
            <BoardMap
              key={shown.proposal.name}
              board={seen}
              known={known}
              atWork={NOBODY}
              open={other.seat}
              aside
              fixed
              marks={new Map(differs!.changes.map((change) => [change.seat.id, CHANGE_MARKS[change.is]]))}
              moves={props.moves}
              onOpen={(next) => setOther({ ...other, seat: next })}
              onEdit={() => undefined}
            />
          )}
          {shown !== null && (
            <div className="drawer-slot">
              <ProposalPanel
                shown={shown}
                compared={differs!}
                lead={leadOf(board).picks[0]!.vendor}
                used={usedIn(page.base).name}
                seat={other.seat}
                full={isFull(page.base)}
                saving={page.saving !== null}
                locked={!canKeep}
                onSeat={(next) => setOther({ ...other, seat: next })}
                onKeep={keep}
                onMore={more}
                onClose={() => look(null)}
              />
            </div>
          )}
          {asks && shown === null && (
            <div className="drawer-slot">
              <WishDrawer board={boardIn(page.base)} known={known} place={props.place} meets={props.meets === true} wished={wished} busy={meeting.busy} refused={meeting.refused} onWished={setWished} onReady={showReady} onMeet={(question) => void meet(question)} onClose={() => setAsks(false)} />
            </div>
          )}
          {seat !== undefined && (
            <div className="drawer-slot" data-leaving={sliding.leaving ? '' : undefined} inert={sliding.leaving}>
              <SeatDrawer key={`${page.base.used} ${seat.id}`} board={board} seat={seat} known={known} acts={acts} onEdit={edit} onOpen={open} locked={locked} />
            </div>
          )}
        </div>
        {props.looking.since !== null && <BoardLooking vendors={vendors} since={props.looking.since} />}
        <div className="board-undo" role="status">
          {page.undo === null && page.said !== null && <p>{page.said}</p>}
          {page.undo === null && page.said === null && page.base.untold === true && shown === null && !locked && (
            <p className="board-news">
              <span>
                {tr`小事改用「中」的強度了`}
                <small>{tr`聊天、查資料、規劃、測試和畫圖會比較快，也比較省額度。交給子代理寫程式、審查和除錯照舊用「高」。想改回來，點那一格再選「高」。`}</small>
              </span>
              <button type="button" className="btn btn-plain board-tool" onClick={() => void put(toldIn(page.base))}>
                {tr`知道了`}
              </button>
            </p>
          )}
          {page.undo !== null && !locked && (
            <p>
              {page.undo.words}
              <button type="button" className="btn btn-plain board-tool" onClick={() => send({ kind: 'undone' })}>
                {tr`復原`}
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
