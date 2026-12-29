import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { Board, Pick as Model } from '../../contracts/board.ts';
import { TOPIC_MOST, TURNS_EACH, type MeetsAbout } from '../../contracts/chat.ts';
import type { HowMuch } from '../../contracts/host.ts';
import type { Allowance, VendorState } from '../../contracts/vendor-state.ts';
import { readiness } from '../../domain/board.ts';
import { noteWords, type Why } from '../../domain/chat-view.ts';
import { calledOn, COME_LEAST, comingOf, hostOf, tooFew, tooFewWords, type Guest, type Led } from '../../domain/meeting.ts';
import { modelWords } from '../../domain/model-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { NO_WISH, wishedFor, wishWords, type Wish } from '../../domain/proposal.ts';
import { vendorAside } from '../board/board-words.ts';
import { NOT_READY } from '../chat/chat-panel.tsx';
import { sendsBy } from '../chat/talk-input.tsx';
import { Popover, tabRound } from './popover.tsx';
import { lastHost } from './meeting-turn.ts';
import { passWheel } from './quota-list.tsx';
import { HeadPicture } from './room-toolbar.tsx';
import { TalkSign } from './talk-sign.tsx';
import { WishForm } from './wish-form.tsx';
import './office-menu.css';
import './meeting.css';
import { sentences, tr } from '../../words/tr.ts';

/**
 * The button at the room's top right corner with which the person calls the four together over one question, and the
 * card it opens: what is asked, who comes, and what that costs.
 */

/** What is talked about: a question of the person's own, how a board is best divided, or how the work could go better. */
export type Topic = 'own' | MeetsAbout;
/** What the person has put into the card so far. `stuck`: where they feel the work gets stuck, which they need not say. `leftOut`: whom they do not want there. `mutual`: those who come answer one another. */
export type Asked = { readonly topic: Topic; readonly question: string; readonly wish: Wish; readonly stuck: string; readonly leftOut: ReadonlySet<Vendor>; readonly mutual: boolean };
export const NOTHING_ASKED: Asked = { topic: 'own', question: '', wish: NO_WISH, stuck: '', leftOut: new Set(), mutual: true };
/** What the four are asked, and what is to come of it. */
export type Question = { readonly text: string; readonly about: MeetsAbout | null; readonly who: readonly Vendor[]; readonly led: Led; readonly mutual?: boolean };
export const boardQuestion = (wish: Wish, who: readonly Vendor[], led: Led): Question => ({ text: wishWords(wish), about: 'board', who, led });
const BETTER = tr`怎麼讓大家更有效率`;
/** Its first line is what the conversation is called. */
const betterQuestion = (stuck: string, who: readonly Vendor[], led: Led): Question => ({ text: [tr`${BETTER}？`, ...(stuck.trim() === '' ? [] : [tr`我覺得卡的地方：${stuck.trim()}`])].join('\n'), about: 'better', who, led });
/** The card of one project: what is asked, whether the meeting is being begun, and why the last try did not begin. */
type Kept = { readonly asked: Asked; readonly busy: boolean; readonly refused: Why | null };
const NOTHING_KEPT: Kept = { asked: NOTHING_ASKED, busy: false, refused: null };

export type MeetingCardProps = {
  /** Where the office is just now: in a project, in none, or in the try-out. */
  place: 'project' | 'none' | 'tryout';
  board: Board;
  vendors: readonly VendorState[];
  allowances: readonly Allowance[];
  now: number;
  asked: Asked;
  /** It is being begun. */
  busy: boolean;
  /** Why the last try did not begin. */
  refused: Why | null;
  onAsked(asked: Asked): void;
  onBegin(question: Question): void;
  onBoard(): void;
  /** How much there is to go by for how the work could go better; null: it cannot be said just now. */
  onHowMuch(): Promise<HowMuch | null>;
};

/** `who` with this one left out who came, or there again who was left out. */
const turned = (leftOut: ReadonlySet<Vendor>, vendor: Vendor): ReadonlySet<Vendor> => {
  const next = new Set(leftOut);
  if (!next.delete(vendor)) next.add(vendor);
  return next;
};
/** Those who take part, a press leaves one out; `host`: whose turn it is to put it together, which is said under its name; `aside`: what stands there of one who can come, a line each. */
export function MeetingWho({ host, guests, leftOut, busy, aside, labelled, onLeftOut }: { host: Vendor | null; guests: readonly Guest[]; leftOut: ReadonlySet<Vendor>; busy: boolean; aside(pick: Model): readonly string[]; labelled: string; onLeftOut(leftOut: ReadonlySet<Vendor>): void }): React.JSX.Element {
  const coming = comingOf(guests, leftOut);
  return (
    <div className="meeting-who" role="group" aria-labelledby={labelled}>
      {guests.map(({ pick, trouble }) => {
        const comes = coming.includes(pick.vendor);
        return (
          <button key={pick.vendor} type="button" className={`meeting-one vendor-${pick.vendor}`} aria-pressed={comes} disabled={trouble !== null || busy} data-absent={trouble === null ? undefined : ''} title={trouble?.whole} onClick={() => onLeftOut(turned(leftOut, pick.vendor))}>
            <HeadPicture vendor={pick.vendor} size="card" />
            {`${comes ? '✓ ' : ''}${NAMES[pick.vendor]}`}
            {pick.vendor === host && <small className="meeting-host">{tr`這次整理`}</small>}
            {trouble?.out === true && <small>{tr`缺席`}</small>}
            {(trouble === null ? aside(pick) : [trouble.short]).map((line) => (
              <small key={line}>{line}</small>
            ))}
          </button>
        );
      })}
    </div>
  );
}
export const TURNS_WORDS = tr`點一下可以不請他。大家都發言，輪流由一位整理`;
export const TWO_WORDS = tr`至少要選兩位，才討論得起來`;
/** What a meeting of so many costs the person. `mutual`: they answer one another. */
export const costWords = (coming: number, mutual: boolean): string => (mutual ? tr`大家一共發言 ${coming * 2}–${coming * (1 + TURNS_EACH)} 次，再整理 1 次，都會用到額度；中途插話會再多幾次` : tr`大家一共發言 ${coming} 次，再整理 1 次，都會用到額度`);
/** The two ways to hold one: what each is called, what they do, and what it is good for. */
const WAYS: readonly (readonly [mutual: boolean, name: string, does: string])[] = [
  [true, tr`互相討論`, tr`先各自想，再輪流回應彼此，談出一個大家都同意的答案。大約 2 到 4 分鐘。`],
  [false, tr`各自表態`, tr`每一位只說一次自己的看法，你看得到不同的意見再選。大約 1 到 2 分鐘。`],
];
const TOPICS: readonly (readonly [Topic, string])[] = [['own', tr`我自己出題`], ['board', tr`分工板怎麼排更好`], ['better', BETTER]];

/** What they will see: only numbers, and how many there are. */
function Seen({ onHowMuch }: Pick<MeetingCardProps, 'onHowMuch'>): React.JSX.Element {
  const [much, setMuch] = useState<HowMuch | null>(null);
  const look = useEffectEvent(onHowMuch);
  useEffect(() => {
    let gone = false;
    void look().then((found) => gone || setMuch(found));
    return () => void (gone = true);
  }, []);
  return (
    <p className="meeting-seen">
      {sentences(tr`他們看的是最近 30 天的次數，不看你的對話內容。`, much !== null && tr`現在有 ${much.chats} 則對話、請隊友做事 ${much.calls} 次。`, much?.few === true && tr`還很少，先用一陣子再開會比較準。`)}
    </p>
  );
}

const Lines = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <>
    <h2>
      <TalkSign />
      {tr`開會`}
    </h2>
    <p className="meeting-lead">{tr`請大家一起想一個問題，最後整理成結論`}</p>
    {children}
  </>
);

/** What is in the card. */
export function MeetingCard({ place, board, vendors, allowances, now, asked, busy, refused, onAsked, onBegin, onBoard, onHowMuch }: MeetingCardProps): React.JSX.Element {
  if (place !== 'project') return <Lines><p className="meeting-not">{place === 'none' ? tr`先選一個專案，才能開會` : tr`試玩的時候不能開會`}</p></Lines>;
  const toBoard = (
    <button type="button" className="btn btn-confirm" onClick={onBoard}>
      {tr`打開分工板`}
    </button>
  );
  const { why } = readiness(board, vendors, allowances);
  if (why === 'not-saved') return <Lines><p className="meeting-not">{NOT_READY[why].whole}</p>{toBoard}</Lines>;
  const { lead, guests } = calledOn(board, { vendors, allowances, now });
  if (tooFew(guests)) {
    return (
      <Lines>
        <p className="meeting-not">{tooFewWords(vendors)}</p>
        <ul className="meeting-why">
          {guests.map(({ pick, trouble }) => trouble !== null && <li key={pick.vendor}>{trouble.whole}</li>)}
        </ul>
      </Lines>
    );
  }
  if (why !== null) return <Lines><p className="meeting-not">{NOT_READY[why].whole}</p>{why !== 'checking' && toBoard}</Lines>;
  const { topic, question, wish, stuck, leftOut, mutual } = asked;
  const coming = comingOf(guests, leftOut);
  const host = hostOf(coming, lastHost());
  const enough = coming.length >= COME_LEAST;
  const begins = !busy && (topic === 'better' || (topic === 'own' ? question.trim() : wishedFor(wish)) !== '') && enough;
  const answers = topic === 'own' && mutual;
  const begin = (): void => {
    const led = { host: host!, lead };
    onBegin(topic === 'own' ? { text: question, about: null, who: coming, led, mutual: answers } : topic === 'better' ? betterQuestion(stuck, coming, led) : boardQuestion(wish, coming, led));
  };
  return (
    <Lines>
      <div className="meeting-topics" role="radiogroup" aria-label={tr`要談什麼`}>
        {TOPICS.map(([id, name]) => (
          <button key={id} type="button" className="setting-choice" role="radio" aria-checked={id === topic} disabled={busy} onClick={() => id !== topic && onAsked({ ...asked, topic: id })}>
            {name}
          </button>
        ))}
      </div>
      {topic === 'board' && <WishForm wish={wish} busy={busy} onWish={(next) => onAsked({ ...asked, wish: next })} />}
      {topic === 'better' && <Seen onHowMuch={onHowMuch} />}
      {topic !== 'board' && (
        <label key={topic} className="meeting-field">
          {topic === 'own' ? tr`想問大家什麼？` : tr`有什麼覺得卡的地方？（可以不寫）`}
          <textarea
            data-first=""
            rows={topic === 'own' ? 3 : 2}
            // The words that go before it are part of the question.
            maxLength={topic === 'own' ? TOPIC_MOST : TOPIC_MOST - 100}
            value={topic === 'own' ? question : stuck}
            readOnly={busy}
            onChange={({ target: { value } }) => onAsked({ ...asked, ...(topic === 'own' ? { question: value } : { stuck: value }) })}
            onKeyDown={(event) => {
              const { key, shiftKey, keyCode } = event;
              if (!sendsBy({ key, shiftKey, keyCode, isComposing: event.nativeEvent.isComposing })) return;
              event.preventDefault();
              if (begins && !event.repeat) begin();
            }}
          />
        </label>
      )}
      <p className="meeting-label" id="meeting-who">
        {tr`參加的人`}<small>{TURNS_WORDS}</small>
      </p>
      <MeetingWho host={host} guests={guests} leftOut={leftOut} busy={busy} aside={(pick) => [modelWords(pick, vendors), vendorAside(pick.vendor, { vendors, allowances, now }).short]} labelled="meeting-who" onLeftOut={(next) => onAsked({ ...asked, leftOut: next })} />
      {topic === 'own' && (
        <>
          <p className="meeting-label" id="meeting-way">
            {tr`怎麼開`}
          </p>
          <div className="meeting-ways" role="radiogroup" aria-labelledby="meeting-way">
            {WAYS.map(([is, name, does]) => (
              <button key={name} type="button" className="meeting-way" role="radio" aria-checked={is === answers} disabled={busy} onClick={() => is !== mutual && onAsked({ ...asked, mutual: is })}>
                <b>{name}</b>
                <small>{does}</small>
              </button>
            ))}
          </div>
          <p className="meeting-seen">{tr`想快點有答案，在聊天裡問一位就好。`}</p>
        </>
      )}
      {refused !== null && (
        <p className="meeting-refused" role="alert">
          {noteWords(refused, host ?? lead)}
        </p>
      )}
      <div className="meeting-go">
        <span>{enough ? costWords(coming.length, answers) : TWO_WORDS}</span>
        <button type="button" className="btn btn-confirm" disabled={!begins} aria-busy={busy} onClick={begin}>
          {busy ? tr`準備中…` : tr`開始開會`}
        </button>
      </div>
    </Lines>
  );
}

export type MeetingButtonProps = Pick<MeetingCardProps, 'place' | 'board' | 'vendors' | 'allowances' | 'onBoard' | 'onHowMuch'> & {
  /** The project on show, by its key; null: there is none. */
  project: string | null;
  /** How often its card was asked for from somewhere else: once more opens it. */
  calls?: number;
  /** The conversation of the project on show in which a meeting is under way. */
  underWay: string | null;
  onShow(chat: string): void;
  /** Why it could not begin; null when it has. */
  onBegin(question: Question): Promise<Why | null>;
};

export function MeetingButton({ project, calls = 0, underWay, onShow, onBegin, onBoard, ...known }: MeetingButtonProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [heard, setHeard] = useState(calls);
  if (heard !== calls) {
    setHeard(calls);
    setOpen(true);
  }
  // Kept while the card is closed and for each project by itself, so that nothing written is lost, or asked elsewhere.
  const [cards, setCards] = useState<ReadonlyMap<string | null, Kept>>(new Map());
  const { asked, busy, refused } = cards.get(project) ?? NOTHING_KEPT;
  const keep = (more: Partial<Kept>): void => setCards((was) => new Map(was).set(project, { ...(was.get(project) ?? NOTHING_KEPT), ...more }));
  const button = useRef<HTMLButtonElement>(null);
  const begin = async (question: Question): Promise<void> => {
    keep({ busy: true, refused: null });
    const why = await onBegin(question);
    keep({ busy: false, refused: why, ...(why === null && { asked: NOTHING_ASKED }) });
    if (why !== null) return;
    setOpen(false);
    // The card goes and would take the keyboard with it.
    const at = document.activeElement;
    if (at === null || at === document.body || at.closest('.meeting') !== null) button.current?.focus();
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className="office-menu meeting-button"
        title={underWay === null ? tr`請大家一起想一個問題` : undefined}
        aria-haspopup={underWay === null ? 'dialog' : undefined}
        aria-expanded={underWay === null ? open : undefined}
        onClick={() => (underWay === null ? setOpen(!open) : onShow(underWay))}
        onWheel={(event) => passWheel(event.nativeEvent, event.currentTarget.closest('.room-corner')!)}
      >
        <TalkSign />
        {underWay === null ? tr`開會` : tr`開會中`}
      </button>
      {open && underWay === null && (
        <Popover at={button} edge="right" label={tr`開會`} role="dialog" className="meeting" onClose={() => setOpen(false)} onKeyDown={tabRound}>
          <MeetingCard
            {...known}
            now={Date.now()}
            asked={asked}
            busy={busy}
            refused={refused}
            onAsked={(next) => keep({ asked: next })}
            onBegin={(question) => void begin(question)}
            onBoard={() => {
              setOpen(false);
              onBoard();
            }}
          />
        </Popover>
      )}
    </>
  );
}
