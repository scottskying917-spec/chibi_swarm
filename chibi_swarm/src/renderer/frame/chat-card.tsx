import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { inOrder, type PendingCard } from '../../domain/pending.ts';
import { ChatBeside } from '../chat/chat-beside.tsx';
import { ChatHead, ChatPanel, closedFor, leadsHere, type ChatProps } from '../chat/chat-panel.tsx';
import { placeKey, type ChatRoom } from '../chat/chat-room.ts';
import { TerminalSide } from '../chat/terminal-side.tsx';
import type { Terminals } from '../chat/terminals.ts';
import { terminals, useTerminals } from '../chat/use-terminals.ts';
import { NO_LOG, onItsWay, underWay } from '../../domain/chat-view.ts';
import { missesSome } from '../../domain/handover.ts';
import { cardsOf, chatRoom, useChat } from '../chat/use-chat.ts';
import type { Led } from './led.ts';
import { PendingList } from './pending-list.tsx';
import { TurnOver, useTurn } from './turn-over.tsx';
import './chat.css';
import { tr } from '../../words/tr.ts';

export type { ChatProps };

export type ChatCardProps = {
  cards: readonly PendingCard[];
  onAnswer(vendor: Vendor, id: string, ask: string): void;
  /** Whom the person was led here for by a click on its bubble, and told when the flashes for that are over. */
  led?: Led | null;
  onLed?(): void;
  /** The person came here to say something: the field is ready for it. */
  toSay?: boolean;
  onSay?(): void;
  tryoutOpen: boolean;
  onTryout(open: boolean): void;
  /** The 「試玩」 panel, drawn in the drawer while `tryoutOpen`. */
  tryout: React.ReactNode;
  /** While the try-out is shown: something of the person's real work waits for them. */
  realWaits?: boolean;
  /** The page is on its way to another project: nothing of this one can be reached any more. */
  still?: boolean;
  chat: ChatProps;
  /** Whether it is to be seen turning over. */
  moves?: boolean;
  /** The hold on the conversations, and on the terminals: the page's own unless another is given. */
  room?: ChatRoom;
  hold?: Terminals;
};

/**
 * The right card: the row over the chat, what waits for the person, and under them the chat. What is waited for comes
 * from outside (`cards`) and from the conversation shown, and an answer goes back to where its card is from. The
 * 「試玩」 drawer covers the chat but not the cards, so that a made-up asking can be answered while it is open; what
 * really waits is only told of then, in one line that leads back to it, so that nobody allows something real while
 * playing. What the drawer covers cannot be reached. Closed, it is not in the page at all; while it slides away it can
 * no longer be reached. On its back is the terminal of the conversation shown, while the person has turned to it.
 */
export function ChatCard({ cards, onAnswer, led = null, onLed, toSay = false, onSay, tryoutOpen, onTryout, tryout, realWaits = false, still = false, chat, moves = false, room = chatRoom, hold = terminals }: ChatCardProps): React.JSX.Element {
  const [wasOpen, setWasOpen] = useState(tryoutOpen);
  const [leaving, setLeaving] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const list = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  if (wasOpen !== tryoutOpen) {
    setWasOpen(tryoutOpen);
    setLeaving(!tryoutOpen);
    setListOpen(false);
  }
  const known = useChat(chat.open, room);
  // Another conversation was chosen a moment ago: nothing of the one before is shown for it.
  const state = known.open === chat.open ? known : { ...known, log: NO_LOG, reading: chat.open !== null, unread: null };
  const waits = cardsOf(state, chat.project?.label ?? '');
  const own = tryoutOpen ? [] : waits;
  const vendor = leadsHere(chat);
  const heads = chat.project !== null && !tryoutOpen;
  const place = chat.project === null ? null : { chat: chat.open, project: chat.project.key };
  const views = useTerminals(hold);
  const terminal = place === null ? undefined : views.get(placeKey(place));
  const turned = heads && terminal?.shown === true;
  // Another conversation lies on the side it was left on: only what the person turns is seen to turn.
  const where = place === null ? '' : placeKey(place);
  const lastWhere = useRef(where);
  const side = useTurn(turned, moves && lastWhere.current === where);
  useEffect(() => void (lastWhere.current = where), [where]);
  // Turned to by the person, it has the keyboard once it lies there: until then nothing on it can have it. Not when it
  // is only come upon: the chat peeked at from the strip would stay for that.
  const turnedBy = useRef(false);
  const focusOn = useEffectEvent(() => {
    if (side !== 'back' || !turnedBy.current || place === null) return;
    turnedBy.current = false;
    hold.focus(place);
  });
  useEffect(() => focusOn(), [side]);
  // The one there was stays to be seen until it has turned away.
  const lastTerminal = useRef(terminal);
  useEffect(() => {
    if (terminal !== undefined) lastTerminal.current = terminal;
  }, [terminal]);
  const drawn = terminal ?? lastTerminal.current;
  /** Someone is at work here, or is about to be: also the next one, who goes on for the one with nothing left. */
  const busy = underWay(state.log) !== null || onItsWay(state.log) || state.sending.has(where) || chat.taken !== null;
  const onTerminal = (): void => {
    if (place === null) return;
    setListOpen(false);
    if (terminal === undefined && busy) return room.note(place, 'at-work');
    room.note(place, null);
    turnedBy.current = true;
    hold.show(place, vendor);
  };
  /** An answer on a card of the chat goes to each asking that it stands for. */
  const answer = (who: Vendor, id: string, ask: string): void => {
    const card = own.find((one) => one.ask === ask);
    if (card === undefined) onAnswer(who, id, ask);
    else for (const one of card.asks ?? [ask]) room.allow(one, id);
  };
  /** A conversation has begun in the terminal that was open beside a new one: it is shown, unless the person has turned to another. */
  const begunThere = useEffectEvent((project: string, open: string): void => {
    if (chat.open !== null || chat.project?.key !== project) return;
    room.begun({ chat: null, project }, open);
    chat.onOpen(open);
  });
  const onBack = (): void => {
    if (place === null) return;
    void hold.back(place, (open) => begunThere(place.project, open));
    field.current?.focus();
  };
  const onAgain = (): void => {
    if (place !== null) void hold.again(place, (open) => begunThere(place.project, open));
  };
  /** Led here for someone: what they want is in the terminal, when it is theirs, else on the other side. */
  const ledHere = useEffectEvent(() => {
    if (!turned) return;
    if (led?.vendor !== terminal!.vendor || own.length > 0) return onBack();
    hold.focus(place!);
    onLed?.();
  });
  useEffect(() => {
    if (led !== null) ledHere();
  }, [led]);
  const saysHere = useEffectEvent(() => {
    if (turned) onBack();
    else field.current?.focus();
    onSay?.();
  });
  useEffect(() => {
    if (toSay) saysHere();
  }, [toSay]);
  return (
    <TurnOver
      within
      side={side}
      backName={tr`終端機`}
      back={place !== null && drawn !== undefined && <TerminalSide key={where} place={place} view={drawn} lacks={missesSome(state.log, drawn.vendor)} still={still} hold={hold} room={room} onBack={onBack} onAgain={onAgain} />}
    >
      <div className="chat-card" inert={still}>
        <header className={heads ? 'chat-head chat-head-row' : 'chat-head'} data-grip="">
          <h2 className={heads ? 'chat-title only-heard' : 'chat-title'}>{tr`聊天`}</h2>
          {heads && (
            <ChatHead
              lead={{ vendor, atWork: busy ? vendor : null, inTerminal: terminal !== undefined && (terminal.stands === 'open' || terminal.stands === 'starting') ? terminal.vendor : null, board: chat.board, vendors: chat.vendors, allowances: chat.allowances, onLead: chat.onLead, onBoard: chat.onBoard }}
              listOpen={listOpen}
              list={list}
              onList={() => setListOpen(!listOpen)}
              onNew={() => {
                setListOpen(false);
                chat.onOpen(null);
                field.current?.focus();
              }}
              onTerminal={onTerminal}
              inTerminal={terminal?.vendor === vendor}
            />
          )}
        </header>
        {tryoutOpen && (realWaits || waits.length > 0) && (
          <div className="real-waits" role="status">
            {tr`有真的工作在等你決定`}
            <button type="button" className="btn btn-confirm btn-small" onClick={() => onTryout(false)}>
              {tr`離開試玩去看`}
            </button>
          </div>
        )}
        <PendingList cards={inOrder([...cards, ...own])} onAnswer={answer} onReply={room.reply} filled={state.filled.get(chat.open ?? '')} onFill={room.fill} led={led} onLed={onLed} />
        <div className="chat-body">
          <ChatBeside place={place} state={state} room={room} field={field} covered={tryoutOpen} closed={closedFor(chat, state) !== null} listOpen={listOpen}>
            {(hasFile) => <ChatPanel chat={chat} state={state} room={room} covered={tryoutOpen || hasFile} listOpen={listOpen} list={list} onList={setListOpen} field={field} onTryout={onTryout} inTerminal={terminal ?? null} />}
          </ChatBeside>
          {(tryoutOpen || leaving) && (
            <div
              className={leaving ? 'chat-drawer chat-drawer-leaving' : 'chat-drawer'}
              inert={leaving}
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget && leaving) setLeaving(false);
              }}
            >
              {tryout}
            </div>
          )}
        </div>
      </div>
    </TurnOver>
  );
}
