import { lazy, Suspense, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Vendor } from '../../contracts/activity.ts';
import type { ChatRow, NewModel } from '../../contracts/app-api.ts';
import type { Board, BoardSet } from '../../contracts/board.ts';
import type { Phrase } from '../../contracts/phrases.ts';
import type { QueueNews } from '../../contracts/queue.ts';
import type { Allowance, VendorState } from '../../contracts/vendor-state.ts';
import { aloneOf, leadersOf, leadOf, leadPick, missed, nextLead, usedUp, vendorsOn, type readiness } from '../../domain/board.ts';
import { beganWithMeeting, inMeeting, lastTrouble, noteWords, onItsWay, onTheWay, troubleWords, underWay } from '../../domain/chat-view.ts';
import { nextWords } from '../../domain/next-words.ts';
import { cameBackWords, endedSpent, goOnWords, notTakenOver, spareLead } from '../../domain/handover.ts';
import { goesByMore } from '../../domain/late-mode.ts';
import { losesCheck } from '../../domain/mode.ts';
import type { MoveEnd } from '../../domain/move-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { pageOffer } from '../../domain/page-picture.ts';
import { aloneHeldWords } from '../../domain/queue-words.ts';
import { aloneWords, firstBack, outWords, resetWords } from '../../domain/quota-words.ts';
import { quoteOf } from '../../domain/quote.ts';
import { COMPACT } from '../../domain/commands.ts';
import { slashQuery, slashRows, type AppAct, type SlashRow } from '../../domain/slash.ts';
import { ask } from '../app-link.ts';
import { QUOTA_PICTURES } from '../frame/quota-art.ts';
import { PosePicture } from '../looks/dressed.tsx';
import { pageTrip } from '../looks/the-page-trip.ts';
import { useDrop } from './attached.tsx';
import { makeChanges, takeBack } from './better-acts.ts';
import { ChatList, titleOf, type Others } from './chat-list.tsx';
import { modeIn, placeKey, type Attachment, type ChatRoom, type RoomState } from './chat-room.ts';
import { LaterThere } from './later-card.tsx';
import { LeadMenu, type LeadMenuProps } from './lead-menu.tsx';
import { useLink } from './link-card.tsx';
import type { Brings } from './brings.ts';
import { BringsCard } from './brings-card.tsx';
import { turnKey, usePagePictures } from './page-picture.ts';
import { pagePictures } from './the-page-picture.ts';
import { FreeChat } from './free-chat.tsx';
import { PhrasesButton } from './phrases.tsx';
import { ModelSwitch } from './model-switch.tsx';
import { QueueList } from './queue-list.tsx';
import { arranger } from '../rooms/use-arranging.ts';
import { isCovered } from './quote.tsx';
import { createSteps, isOneLine } from './said-before.ts';
import { useAble, useSlash } from './slash-menu.tsx';
import { TalkInput } from './talk-input.tsx';
import { takeFiles } from './take-files.ts';
import './talk.css';
import { Talk } from './talk.tsx';
import type { Shown } from '../board/proposal-panel.tsx';
import type { TerminalView } from './terminals.ts';
import type { TurnActs } from './turn.tsx';
import { typeInstead, typeInto } from './type-into.ts';
import { VoiceButton } from './voice-button.tsx';
import { sentences, tr } from '../../words/tr.ts';

/** The chat of a project: its conversations, the one open, and where the person writes. */

/** With all it is drawn with: hardly a conversation comes to it. */
const PagePictureCard = lazy(() => import('./page-picture-card.tsx').then((its) => ({ default: its.PagePictureCard })));

export type ChatProps = {
  /** The project shown; null when there is none yet. `free`: the one for talking without a folder chosen. */
  readonly project: { readonly key: string; readonly label: string; readonly free?: boolean } | null;
  /** Shows the chat of that one, and makes it first where it is not there. False: it could not be made. */
  onFree(): Promise<boolean>;
  /** This project's conversations, newest first. */
  readonly chats: readonly ChatRow[];
  /** Those of the other projects, and the way there; undefined while there is no other. */
  readonly others?: Pick<Others, 'chats' | 'nameOf'> & { onOpen(row: ChatRow): void };
  /** The sentences they say often. */
  readonly phrases: readonly Phrase[];
  /** The ones the person pinned, of all projects. */
  readonly pinned: readonly string[];
  onPin(chat: string, pinned: boolean): void;
  /** The conversations, of all projects, that wait for the person's answer. */
  readonly waiting: readonly string[];
  /** The conversation open; null: a new one, which begins with the first message. */
  readonly open: string | null;
  onOpen(chat: string | null): void;
  /** Taken at a press that asks for a conversation: what it gives opens that one once it is there, unless the person has chosen something else since. */
  onceMade(): (chat: string) => void;
  /** This conversation was removed. */
  onGone(chat: string): void;
  readonly readiness: ReturnType<typeof readiness>;
  readonly board: Board;
  readonly vendors: readonly VendorState[];
  readonly allowances: readonly Allowance[];
  /** The models that came since the person looked last. */
  readonly newModels: readonly NewModel[];
  /** The person has been told who listens when they speak instead of writing. */
  readonly voiceKnown: boolean;
  onVoiceKnown(): void;
  /** Opens the card that calls a meeting. */
  onMeeting(): void;
  /** Turns the office over to the board. */
  onBoard(): void;
  /** The board in use is to be this one. False when it was not saved. */
  onLead(board: Board): Promise<boolean>;
  /** To the board, to look at the one that was proposed in the open conversation. */
  onProposal(shown: Shown): void;
  /** The boards there are, for the changes a conversation came to. */
  readonly boards: BoardSet;
  /** To the page that gets the four ready. */
  onSetup(): void;
  /** Has the person say where the folder of the project shown is now. */
  onPlace(): Promise<MoveEnd>;
  /** What the project brings along that acts by itself. */
  readonly brings: Brings;
  /** Who is taking over the open conversation just now, by itself. */
  readonly taken: Vendor | null;
  /** What the person has said for later, by the conversation. */
  readonly queues: Readonly<Record<string, QueueNews>>;
  /** What else is being made for the person just now, of which there is one at a time. */
  readonly makes: 'looks' | 'room' | 'piece' | null;
};

type NotReady = NonNullable<ChatProps['readiness']['why']>;
/** `whole`: in the middle of the empty chat. `short`: over the closed input of a conversation that can still be read. */
export const NOT_READY: Readonly<Record<NotReady, { readonly whole: string; readonly short: string }>> = {
  'not-saved': { whole: tr`先排好團隊分工，就能開始聊天囉！`, short: tr`先到分工板排好團隊分工，才能繼續聊` },
  nobody: { whole: tr`還沒有能用的 AI。到「串接 AI」準備好一家，就能開始聊天。`, short: tr`還沒有能用的 AI，準備好一家才能繼續聊` },
  'no-lead': { whole: tr`現在沒有能當主控的 AI。到分工板換一位主控，就能開始聊天。`, short: tr`現在沒有能當主控的 AI，到分工板換一位才能繼續聊` },
  'used-up': { whole: tr`能當主控的 AI 額度都用完了。等補滿，或到分工板多排一位備用主控，就能繼續聊天。`, short: tr`能當主控的 AI 額度都用完了，等補滿再繼續聊` },
  checking: { whole: tr`正在看看這台電腦有哪些 AI 可以用，等一下就好…`, short: tr`正在看看有哪些 AI 可以用，等一下就好…` },
};
type Open = Pick<ChatProps, 'readiness' | 'open'>;
/** Whether what is said here waits for allowance: nobody who may lead has any. A new conversation cannot be begun without anybody. */
export const refills = ({ readiness: { why }, open }: Open, { unread }: Pick<RoomState, 'unread'>): boolean => why === 'used-up' && open !== null && unread === null;
/** Why nothing can be put into the input just now; null: something can. */
export const closedFor = (chat: Open, state: Pick<RoomState, 'unread'>): string | null => {
  const { why } = chat.readiness;
  return why !== null && !refills(chat, state) ? NOT_READY[why].short : state.unread !== null ? tr`這個對話打不開，現在不能傳訊息` : null;
};
export const STARTERS = [tr`介紹一下這個專案在做什麼`, tr`看看有沒有哪裡怪怪的，先不要改`, tr`幫我想想接下來可以做什麼`] as const;
/** The same where no folder was chosen: there is nothing in it to look at yet. */
export const FREE_STARTERS = [tr`你們四位各自擅長什麼`, tr`陪我把一個想法理清楚，一次問我一題`, tr`幫我排一份這週的待辦清單`] as const;
/** The same with one vendor alone. */
export const LONE_STARTERS = [tr`你可以幫我做哪些事`, FREE_STARTERS[1], FREE_STARTERS[2]] as const;

/**
 * Who leads: the one at work in the open conversation, else whoever the next message there goes to. That is the one the
 * board has lead by now, whoever led it so far; with nobody who can, it is still the one before.
 */
export function leadsHere({ open, chats, board, vendors, allowances }: Pick<ChatProps, 'open' | 'chats' | 'board' | 'vendors' | 'allowances'>): Vendor {
  const row = chats.find((one) => one.chat === open);
  if (row !== undefined && row.turns > 0 && row.ended === null) return row.vendor;
  return (row === undefined ? leadPick(board, vendors, allowances) : nextLead(board, vendors, allowances, row.vendor))?.vendor ?? row?.vendor ?? leadOf(board).picks[0]!.vendor;
}

/** The row over the chat: the list, a new conversation, who leads, and the way to a terminal. */
export function ChatHead({ lead, listOpen, list, onList, onNew, onTerminal, inTerminal }: { lead: LeadMenuProps; listOpen: boolean; list: React.RefObject<HTMLButtonElement | null>; onList(): void; onNew(): void; onTerminal(): void; /** One goes on there. */ inTerminal: boolean }): React.JSX.Element {
  return (
    <>
      <button ref={list} type="button" className="head-button head-list" aria-label={tr`對話清單`} title={tr`對話清單`} aria-expanded={listOpen} onClick={onList}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M2 4.2v3h3M2.3 7.1A6 6 0 1 1 3 11.4M8.2 5v3.3l2.2 1.4" />
        </svg>
        {tr`對話`}
      </button>
      <button type="button" className="head-button" onClick={onNew}>
        {tr`＋新對話`}
      </button>
      <LeadMenu {...lead} />
      <button type="button" className="head-button head-terminal" onClick={onTerminal}>
        {inTerminal ? tr`回終端機` : tr`用終端機開`}
      </button>
    </>
  );
}

/** The middle of a chat with nothing in it: a character, a line, and what can be done. */
export const Empty = ({ vendor, words, children }: { vendor: Vendor; words: string; children?: React.ReactNode }): React.JSX.Element => (
  <div className="chat-empty">
    <PosePicture className="chat-empty-figure" vendor={vendor} pose="stand" />
    <p className="chat-empty-line">{words}</p>
    {children}
  </div>
);

/** `auto` does not go over to one that has no check of its own: said before it happens. */
const ASKS_AGAIN = tr`權限會回到「每次先問」。`;

/** The allowance of the one who leads ran out: when it is full again, and who goes on in its place, or that it does itself once it is. That happens by itself; the button is for where it could not. */
export function QuotaCard({ vendor, allowances, spare, taken = null, asksAgain, busy, now, goesOn = false, back = null, isBack = false, why = null, onHandOn, onGoesOn = () => undefined }: { vendor: Vendor; allowances: readonly Allowance[]; spare: Vendor | null; /** Who is taking over by itself just now. */ taken?: Vendor | null; /** What was left to the one before is not left to the one who goes on. */ asksAgain: boolean; busy: boolean; now: number; /** It goes on by itself once there is some again: then, and with whom, where that is known (`back`). */ goesOn?: boolean; back?: { readonly vendor: Vendor; readonly at: string } | null; /** There is some again. */ isBack?: boolean; /** Why it does not go on by itself any more. */ why?: string | null; onHandOn(to: Vendor): void; onGoesOn?(on: boolean): void }): React.JSX.Element {
  return (
    <section className="quota-out" aria-label={isBack && spare === null ? tr`額度補滿了` : tr`額度用完了`}>
      <img src={QUOTA_PICTURES[`${vendor}-out`]} alt="" width="40" height="40" />
      <div>
        <p className="quota-out-line">{isBack && spare === null ? tr`${NAMES[vendor]} 的額度補滿了` : outWords(vendor, allowances.find((one) => one.vendor === vendor), now)}</p>
        {taken === null && !goesOn && why !== null && <p className="quota-out-more">{why}</p>}
        {taken !== null ? (
          <p className="quota-out-more">{tr`正在換 ${NAMES[taken]} 當主控，接著做…`}</p>
        ) : goesOn ? (
          // With a spare one there by now as well: until it does, it can be told not to.
          <>
            <p className="quota-out-more">{sentences(isBack ? tr`馬上自己接著做…` : back === null || back.vendor === vendor ? tr`補滿後會自己接著做，不用再說一次。` : tr`${NAMES[back.vendor]} 先補滿（${resetWords(back.at, now)}），到時候會由它自己接著做，不用再說一次。`, asksAgain && ASKS_AGAIN)}</p>
            <button type="button" className="btn btn-plain btn-small" onClick={() => onGoesOn(false)}>
              {tr`不要自動接著做`}
            </button>
          </>
        ) : spare === null ? (
          <>
            {!isBack && <p className="quota-out-more">{tr`現在沒有別的主控可以接手。`}</p>}
            <button type="button" className="btn btn-confirm btn-small" disabled={busy} onClick={() => (isBack ? onHandOn(vendor) : onGoesOn(true))}>
              {isBack ? tr`接著做‖對話` : tr`補滿後自己接著做`}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-confirm btn-small" disabled={busy} onClick={() => onHandOn(spare)}>
              {busy ? tr`準備中…` : tr`換備用主控接手`}
            </button>
            <p className="quota-out-more">{tr`${NAMES[spare]} 會在這個對話裡接著做，前面的對話會一起交給它。${asksAgain ? ASKS_AGAIN : ''}`}</p>
          </>
        )}
      </div>
    </section>
  );
}

const NOTHING: readonly Attachment[] = [];
export type ChatPanelProps = {
  chat: ChatProps;
  /** How the open conversation stands. */
  state: RoomState;
  room: ChatRoom;
  /** Something lies over all of it: nothing of it can be reached. */
  covered: boolean;
  /** The list of conversations, when it is open, and the button it came from. */
  listOpen: boolean;
  list: React.RefObject<HTMLElement | null>;
  onList(open: boolean): void;
  field: React.RefObject<HTMLTextAreaElement | null>;
  /** What there is to look at while there is no project. */
  onTryout(open: boolean): void;
  /** A terminal goes on with this conversation. */
  /** The terminal of the conversation shown, if there is one. */
  inTerminal: TerminalView | null;
};

export function ChatPanel({ chat, state, room, covered, listOpen, list, onList, field, onTryout, inTerminal }: ChatPanelProps): React.JSX.Element {
  const { project, open, readiness: ready, vendors, allowances, board } = chat;
  const [link, onLink] = useLink(room);
  const onPage = usePagePictures(pagePictures);
  const [steps] = useState(createSteps);
  // Each time anew: it is over once the allowance is back, whether anything was said since or not.
  const offered = pageOffer(state.log.turns, board, Date.now());
  // What is pressed inside a turn goes by how things are when it is pressed; the turns themselves are not drawn anew for it.
  const now = useRef(chat);
  useEffect(() => void (now.current = chat));
  const vendor = leadsHere(chat);
  const here = ready.ready ? (project?.key ?? null) : null;
  useEffect(() => void (here !== null && room.leads({ chat: open, project: here }, vendor)), [room, here, open, vendor]);
  const acts = useMemo(
    (): TurnActs => ({
      onLink,
      onSignIn: () => now.current.onSetup(),
      onPlace() {
        const { open: chat, project: of, onPlace } = now.current;
        if (of === null) return;
        const place = { chat, project: of.key };
        room.note(place, null);
        void onPlace().then((end) => end !== null && room.note(place, `move-${end}`));
      },
      onNew: () => now.current.onOpen(null),
      onAnew(message, whose) {
        const { open: chat, project: of } = now.current;
        field.current?.focus();
        if (chat !== null && of !== null) void room.anew({ chat, project: of.key }, message, whose);
      },
      onChat: (other) => now.current.onOpen(other),
      titleOf(other) {
        const row = now.current.chats.find((one) => one.chat === other);
        return row === undefined ? tr`另一個對話` : titleOf(row);
      },
      picture: async (id) => (now.current.open === null ? null : room.picture(now.current.open, id)),
      film: async (place) => (now.current.open === null ? null : room.film(now.current.open, place)),
      onWorks: async () => (await ask({ type: 'works-show', chat: now.current.open })).ok,
      onEnough: room.enough,
      onPutIn: room.putIn,
      onStop: room.stop,
      onChoose(words) {
        const { open: chat, project: of } = now.current;
        if (chat !== null && of !== null) void room.choose({ chat, project: of.key }, words);
      },
      onProposal: (proposal, differ) => now.current.onProposal({ proposal, differ, chat: now.current.open }),
      async onMake(turn, better, ticked) {
        const { open: chat, boards } = now.current;
        return chat === null ? 'failed' : makeChanges({ boards, ask }, { chat, turn, better, ticked });
      },
      async onLater({ puts, takes }) {
        const { open: chat } = now.current;
        if (chat === null) return 'failed';
        const came = await ask({ type: 'queue-arrange', chat, puts: [...puts], takes: takes.map(({ id }) => id) });
        return came.ok ? (came.value ?? 'done') : 'failed';
      },
      async onFiles(turn) {
        const { open: chat } = now.current;
        const came = chat === null ? null : await ask({ type: 'chat-files', chat, turn });
        return came?.ok === true ? came.value : came?.why === 'gone' ? 'gone' : 'failed';
      },
      async onFilesGo(turn, way, files) {
        const { open: chat } = now.current;
        const came = chat === null ? null : await ask({ type: 'chat-files-go', chat, turn, way, files: [...files] });
        return came?.ok === true ? came.value : came?.why === 'gone' || came?.why === 'busy' ? came.why : 'failed';
      },
      async onBack(applied) {
        const { open: chat, boards } = now.current;
        return chat === null ? 'failed' : takeBack({ boards, ask }, { chat, applied });
      },
      async onBranch(turn) {
        const { open: chat, onceMade } = now.current;
        const opens = onceMade();
        const came = chat === null ? null : await ask({ type: 'chat-branch', chat, turn });
        if (came?.ok !== true) return came?.why ?? 'gone';
        opens(came.value.chat);
        field.current?.focus();
        return null;
      },
    }),
    [onLink, room, field],
  );
  /** What waits there, by its names, and how much is left to the models: the cards in the conversation go by it. */
  const there = open === null ? '' : (chat.queues[open]?.items ?? []).map(({ id }) => id).join(' ');
  const leaves = open === null ? 'ask' : modeIn(state, open);
  const newest = state.log.turns.findLast(({ events }) => events.some(({ type }) => type === 'later-proposed'))?.number ?? null;
  const waiting = useMemo(() => ({ there: new Set(there.split(' ')), mode: leaves, last: newest }), [there, leaves, newest]);
  /** Where what the person looked for was said: the turn of that conversation they are to be shown. */
  const [goal, setGoal] = useState<{ readonly chat: string; readonly turn: number } | null>(null);
  /** How many lots of files are being made ready. */
  const [taking, setTaking] = useState(0);
  /** Nobody who may lead has allowance left: what is said in a conversation goes out once somebody has. */
  const refill = refills(chat, state);
  const closed = closedFor(chat, state);
  const take = async (files: readonly File[]): Promise<void> => {
    if (project === null) return;
    const where = { chat: open, project: project.key };
    room.note(where, null);
    setTaking((count) => count + 1);
    const { items, lost } = await takeFiles(files);
    setTaking((count) => count - 1);
    room.attach(where, items);
    if (lost) room.note(where, 'no-place');
  };
  // Escape right after something was sent: it is back at the input, and what has begun on it stops. What lies over the page, and wherever else something is written, has the key first; so has the input method.
  const unsays = useEffectEvent((event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || event.repeat || field.current === null || project === null) return;
    const at = document.activeElement;
    // A note at the input goes with it, and with nothing to write in at hand it is for the room that is arranged.
    if (document.querySelector('.voice-note, .slash-menu') !== null || (at !== field.current && arranger.seen() !== null)) return;
    if (isCovered(field.current) || !(at === null || at === document.body || at === field.current || (at instanceof HTMLButtonElement && field.current.closest('.chat-live')?.contains(at) === true))) return;
    const where = { chat: open, project: project.key };
    if (!room.unsay(where)) return;
    steps.over(placeKey(where));
    event.preventDefault();
    event.stopImmediatePropagation();
    field.current.focus();
  });
  useEffect(() => {
    const press = (event: KeyboardEvent): void => unsays(event);
    window.addEventListener('keydown', press, true);
    return () => window.removeEventListener('keydown', press, true);
  }, []);
  const draft = project === null ? '' : (state.drafts.get(placeKey({ chat: open, project: project.key })) ?? '');
  // One that has not said it here yet has said it elsewhere in this project, or is asked for the skills on this computer.
  const toldHere = open === null ? undefined : state.able.get(open);
  const told = toldHere?.vendor === vendor ? toldHere : chat.chats.map((row) => state.able.get(row.chat)).find((one) => one?.vendor === vendor);
  const slashes = useSlash(draft);
  const able = useAble(project?.key ?? null, vendor, told?.commands ?? null, slashQuery(draft) !== null);
  const [dropping, drops] = useDrop(project === null || closed !== null || covered ? null : (files) => void take(files));

  if (project === null) {
    return (
      <div className="chat-live" inert={covered}>
        <Empty vendor={vendor} words={tr`按最上面那一排的「＋」選專案的資料夾，就能開始聊天。還沒有資料夾也可以先聊。`}>
          {!covered && (
            <>
              <FreeChat onFree={chat.onFree} />
              <button type="button" className="btn btn-plain" onClick={() => onTryout(true)}>
                {tr`打開試玩`}
              </button>
            </>
          )}
        </Empty>
      </div>
    );
  }

  const place = { chat: open, project: project.key };
  const key = placeKey(place);
  const turn = underWay(state.log);
  // What was sent is there to be seen from the press on, before the record has it.
  const going = state.sending.get(key) ?? null;
  const turns = going === null || state.log.turns.some((one) => one.prompt?.message === going.message) ? state.log.turns : [...state.log.turns, onTheWay(going)];
  const doing = turn !== null ? (turn.stopping || state.stopped.get(open ?? '') === turn.number ? 'stopping' : 'running') : state.sending.has(key) || onItsWay(state.log) || chat.taken !== null ? 'sending' : state.reading ? 'reading' : 'nothing';
  // Less is left to the one who would lead now than the person left to the one before: that is said.
  const note = state.notes.get(key) ?? (modeIn(state, key) === (state.modes.get(key) ?? 'ask') ? undefined : 'new-lead');
  const mode = modeIn(state, key);
  // What the person has begun to write is their answer to it, and so is what is being made ready to go with that. Closed, nothing can be sent.
  const planned = mode === 'plan' && doing === 'nothing' && closed === null && !refill && taking === 0 && (state.drafts.get(key) ?? '').trim() === '' && state.log.turns.at(-1)?.events.findLast((e) => e.type === 'turn-ended')?.reason === 'completed';
  const onPlanned = (): void => {
    steps.over(key);
    room.setMode(place, 'ask');
    room.write(place, tr`照這個計畫做。`);
    void room.send(place, chat.onceMade());
  };
  const latest = state.log.turns.at(-1);
  const queued = open === null ? undefined : chat.queues[open];
  const meets = inMeeting(turns);
  /** What they may say next: only where that would go out at once. */
  const next = open === null || doing !== 'nothing' || closed !== null || refill || planned || inTerminal !== null || (queued?.items.length ?? 0) > 0 ? null : nextWords(latest, vendor, state.nexts.get(open) ?? null);
  // One that was to take over and could not: it is as it was before, and the person can have it tried again.
  const left = latest === undefined ? null : notTakenOver(latest);
  const spent = open !== null && endedSpent(state.log) !== null;
  /** Who led last here: with another one to lead from the next message on, that is said. */
  const last = left ?? latest?.vendor ?? vendor;
  /** That Gemini's page on the web makes the picture this turn could not. Where the one who leads has no allowance at all that comes first; and what was put away stays so. */
  const offer = spent || doing !== 'nothing' || open === null || offered === null || onPage.away.includes(turnKey(open, offered.turn)) ? null : offered;
  const spare = ready.ready ? spareLead(board, vendors, allowances, last) : null;
  const changes = doing === 'nothing' && ready.why === null && last !== vendor;
  const back = firstBack(leadersOf(board, vendors).map((pick) => pick.vendor), allowances);
  /** Who goes on with it by itself, as far as is known. */
  const goesOnWith = spare ?? (ready.ready ? last : (back?.vendor ?? last));
  /** Those it has to do without for now, when that is everybody. */
  const without = ready.ready ? missed(board, vendors, allowances, vendor) : [];
  /** There is one vendor and no more: nobody else is spoken of. */
  const alone = aloneOf(vendors) !== null;
  /** It has something to put in short, and can: the one who leads has to be the one who has it. */
  const canCompact = doing === 'nothing' && !refill && inTerminal === null && !changes && latest !== undefined && latest.number !== null && (vendor === 'claude' || vendor === 'gpt' || able.some(({ name }) => name === COMPACT));
  const canDo: readonly AppAct[] = [...(meets ? [] : (['meeting'] as const)), 'new', 'plan', ...(canCompact ? (['compact'] as const) : []), 'board'];
  const onSlash = (row: SlashRow): void => {
    if (row.group === 'phrases') slashes.shut();
    if (row.group !== 'app') return typeInstead(field.current, row.group === 'own' ? `${row.code} ` : row.name);
    room.write(place, '');
    switch (row.act) {
      case 'meeting':
        return chat.onMeeting();
      case 'new':
        if (open !== null) chat.onOpen(null);
        return field.current?.focus();
      case 'plan':
        return room.setMode(place, 'plan');
      case 'compact':
        steps.over(key);
        // By itself: what is attached stays for what they say next.
        return void (open !== null && room.choose({ ...place, chat: open }, `/${COMPACT}`));
      case 'board':
        return chat.onBoard();
    }
  };
  const starters = (
    <Empty vendor={vendor} words={alone ? tr`想請 ${NAMES[vendor]} 做什麼？` : tr`想請 ${NAMES[vendor]} 和大家做什麼？`}>
      <div className="starters">
        {(project.free !== true ? STARTERS : alone ? LONE_STARTERS : FREE_STARTERS).map((words) => (
          <button
            key={words}
            type="button"
            className="starter"
            onClick={() => {
              room.write(place, words);
              field.current?.focus();
            }}
          >
            {words}
          </button>
        ))}
      </div>
      {project.free === true && <p className="chat-empty-more">{tr`這裡不用選資料夾。他們做出來的檔案會放在你電腦裡的「Chibi Swarm」資料夾。`}</p>}
    </Empty>
  );
  // Where nobody may lead for want of an allowance, that passes by itself.
  const spentOnes = ready.why === 'used-up' ? allowances.filter((one) => usedUp(one) && vendorsOn(board).includes(one.vendor)) : [];
  const notReady = ready.why !== null && (
    <Empty vendor={vendor} words={NOT_READY[ready.why].whole}>
      {spentOnes.length > 0 && <p className="chat-empty-more">{spentOnes.map((one) => outWords(one.vendor, one, Date.now())).join(tr`；`)}</p>}
      {ready.why !== 'checking' && (
        <button type="button" className="btn btn-confirm" onClick={ready.why === 'nobody' ? chat.onSetup : chat.onBoard}>
          {ready.why === 'nobody' ? tr`串接 AI` : tr`打開分工板`}
        </button>
      )}
    </Empty>
  );
  const middle = () => {
    if (going === null && open === null) return notReady || starters;
    if (going === null && state.reading) return <p className="talk-wait">{tr`正在打開對話…`}</p>;
    if (state.unread !== null) {
      return (
        <Empty vendor={vendor} words={state.unread === 'gone' ? troubleWords('gone', vendor).words : tr`這個對話打不開。再試一次看看。`}>
          <button type="button" className="btn btn-plain" onClick={state.unread === 'gone' ? acts.onNew : room.again}>
            {state.unread === 'gone' ? tr`開新對話` : tr`再試一次`}
          </button>
        </Empty>
      );
    }
    if (turns.length === 0) return notReady || starters;
    return (
      <Talk
        // By what it begins with: a conversation is the same one before it is made and after. A branch begins with the same as the one it is from.
        key={state.log.branched === null ? (turns[0]!.prompt?.message ?? open) : open}
        turns={turns}
        vendor={vendor}
        branched={state.log.branched}
        acts={acts}
        idle={doing === 'nothing' && closed === null && !refill}
        goal={goal !== null && goal.chat === open ? goal.turn : null}
        onGoal={() => setGoal(null)}
        writing={state.rewriting.get(open ?? '') ?? null}
        onWriting={(next) => open !== null && room.rewrite(open, next)}
        onChange={(message, words) => {
          field.current?.focus();
          if (open !== null) void room.change({ chat: open, project: project.key }, message, words);
        }}
        onQuote={closed === null ? (passage) => typeInto(field.current, `${quoteOf(passage)}\n\n`, 0) : null}
        saidBelow={spent}
        below={
          open !== null && (
            <>
              {spent && (
                <QuotaCard
                  vendor={last}
                  allowances={allowances}
                  spare={spare}
                  taken={chat.taken}
                  asksAgain={state.modes.get(open) === 'auto' && losesCheck(last, goesOnWith)}
                  busy={state.sending.has(open)}
                  now={Date.now()}
                  goesOn={queued?.goesOn != null}
                  back={back}
                  why={queued === undefined || queued.items.some(({ when }) => when.is === 'next') ? null : aloneHeldWords(queued.held)}
                  isBack={ready.ready}
                  onHandOn={(to) => void room.handOn({ chat: open, project: project.key }, to, to === last ? cameBackWords(last) : goOnWords(last))}
                  onGoesOn={(on) => void room.queue({ type: 'queue-goes-on', chat: open, on })}
                />
              )}
              {(offer !== null || onPage.job?.chat === open) && (
                <Suspense fallback={null}>
                  <PagePictureCard
                    // What is begun to be written there is of that conversation.
                    key={open}
                    chat={open}
                    offer={offer}
                    pictures={pagePictures}
                    state={onPage}
                    trip={pageTrip}
                    others={onPage.job !== null ? 'chat' : chat.makes}
                    vendors={vendors}
                    allowances={allowances}
                    read={acts.picture}
                    onAway={() => field.current?.focus()}
                  />
                </Suspense>
              )}
            </>
          )
        }
      />
    );
  };
  return (
    <div className="chat-live" inert={covered} {...drops}>
      {dropping && <div className="drop-here"><span>{tr`放開，就會附在下一句話`}</span></div>}
      <BringsCard key={chat.brings.project} brings={chat.brings} lead={vendor} shutOut={lastTrouble(state.log) === 'own-settings' ? (state.log.turns.at(-1)?.prompt?.message ?? null) : null} />
      {changes && (
        <p className="talk-handed" role="status">
          {tr`下一句開始由 ${NAMES[vendor]} 當主控，前面的對話會一起交給它。`}
        </p>
      )}
      {without.length > 0 && (
        <p className="talk-handed" role="status">
          {aloneWords(vendor, without, allowances, Date.now())}
        </p>
      )}
      <LaterThere value={waiting}>{middle()}</LaterThere>
      {open !== null && queued !== undefined && queued.items.length > 0 && (
        <QueueList
          queue={queued}
          refill={refill}
          stops={doing === 'running' && !meets}
          now={Date.now()}
          onGo={(on) => void room.queue({ type: 'queue-go', chat: open, on })}
          onInPlace={(id) => {
            field.current?.focus();
            void room.queue({ type: 'queue-now', chat: open, id });
          }}
          onMove={(id, by) => void room.queue({ type: 'queue-move', chat: open, id, by })}
          onBack={(id) => {
            field.current?.focus();
            void room.takeBack({ chat: open, project: project.key }, id, queued.items.find((one) => one.id === id)?.with.length ?? 0);
          }}
          onRemove={(id) => void room.queue({ type: 'queue-remove', chat: open, id })}
          onEmpty={() => field.current?.focus()}
        />
      )}
      <TalkInput
        field={field}
        draft={state.drafts.get(key) ?? ''}
        onDraft={(text) => room.write(place, text)}
        attached={state.attached.get(key) ?? NOTHING}
        taking={taking > 0}
        onFiles={(files) => {
          field.current?.focus();
          void take(files);
        }}
        onDetach={(id) => room.detach(place, id)}
        within={<VoiceButton key={key} draft={state.drafts.get(key) ?? ''} disabled={closed !== null} known={chat.voiceKnown} onKnown={chat.onVoiceKnown} onField={() => field.current?.focus()} onVoice={async () => (await ask({ type: 'voice-typing' })).ok} />}
        beside={
          <PhrasesButton
            phrases={chat.phrases}
            draft={state.drafts.get(key) ?? ''}
            disabled={closed !== null}
            onPut={(words) => typeInto(field.current, words)}
            onSave={async (phrases) => (await ask({ type: 'phrases-save', phrases: [...phrases] })).ok}
          />
        }
        chosen={<ModelSwitch key={vendor} vendor={vendor} atWork={doing !== 'nothing' && doing !== 'reading'} board={board} vendors={vendors} newModels={chat.newModels} onLead={chat.onLead} />}
        doing={doing}
        closed={closed}
        note={note === undefined ? null : noteWords(note, vendor)}
        glad={note === 'move-moved' || note === 'move-some'}
        mode={mode}
        onMode={(next) => room.setMode(place, next)}
        late={goesByMore(state.log, board, state.under.get(key), mode)}
        onPlanned={planned ? onPlanned : null}
        inTerminal={open !== null || inTerminal?.taking === true ? inTerminal : null}
        meets={meets}
        refill={refill}
        next={next}
        slash={closed === null ? slashes.list(vendor, slashRows(canDo, chat.phrases, able), onSlash) : null}
        {...(alone && { invites: tr`想請 ${NAMES[vendor]} 做什麼？打「/」有常用指令` })}
        {...(meets ? { invites: tr`開會中，想接著問的可以先排著` } : refill ? { invites: tr`額度用完了，先寫好，補滿後自己送出去` } : beganWithMeeting(turns) && { invites: tr`接著問，由主控回答` })}
        onLater={() => {
          field.current?.focus();
          steps.over(key);
          void room.putBy(place, chat.onceMade());
        }}
        held={queued?.items.some(({ when }) => when.is === 'next') === true ? queued.held : null}
        behind={queued?.behind === true}
        onStep={(by, at) => steps.press(by, key, at, { words: () => room.saidBefore(place), write: (text) => flushSync(() => (slashes.shut(), room.write(place, text))), isOneLine: () => isOneLine(at), after: (work) => void setTimeout(work) })}
        onSend={() => {
          steps.over(key);
          void room.send(place, chat.onceMade());
        }}
        onStop={room.stop}
      />
      {listOpen && (
        <ChatList
          project={project}
          chats={chat.chats}
          open={open}
          pinned={chat.pinned}
          onPin={chat.onPin}
          waiting={chat.waiting}
          queues={chat.queues}
          now={Date.now()}
          button={list}
          onOpen={(one) => {
            chat.onOpen(one);
            onList(false);
            field.current?.focus();
          }}
          onSearch={(words, everywhere) => room.search(everywhere ? null : project.key, words)}
          {...(chat.others !== undefined && {
            others: {
              ...chat.others,
              onOpen: (row, turn) => {
                setGoal(turn === null ? null : { chat: row.chat, turn });
                chat.others!.onOpen(row);
                onList(false);
              },
            },
          })}
          onLeft={async () => {
            const came = await ask({ type: 'chats-left', project: project.key });
            return came.ok ? came.value : [];
          }}
          onTake={async (from) => (await ask({ type: 'chats-take', from, project: project.key })).ok}
          onFound={(one, turn) => {
            setGoal({ chat: one, turn });
            chat.onOpen(one);
            onList(false);
            field.current?.focus();
          }}
          onClose={() => onList(false)}
          onRename={room.rename}
          onRemove={async (one) => {
            const why = await room.remove(one);
            if (why === null) chat.onGone(one);
            return why;
          }}
        />
      )}
      {link}
    </div>
  );
}
