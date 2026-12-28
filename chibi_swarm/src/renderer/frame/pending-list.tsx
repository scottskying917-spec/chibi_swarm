import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { FIRST_PRESS_AFTER } from '../../domain/chat-view.ts';
import { cardKey, inOrder, standsFor, type PendingAnswer, type PendingCard } from '../../domain/pending.ts';
import { QuestionForm, WantsPart, type Filled, type Replies } from '../chat/wants.tsx';
import { layers } from './layers.ts';
import type { Led } from './led.ts';
import { HeadPicture } from './room-toolbar.tsx';
import './chat.css';
import './led.css';
import { tr } from '../../words/tr.ts';

/** What waits for the person, and where an answer goes: always to the card's own character, whichever one is picked elsewhere. */
export type PendingListProps = {
  cards: readonly PendingCard[];
  onAnswer(vendor: Vendor, id: string, ask: string): void;
  /** What the person answered to the questions of a card. */
  onReply?(ask: string, answers: Replies): void;
  /** What was filled in on the cards and not sent, by the card's `ask`, and who holds it: the page draws them anew with every turn to something else. */
  filled?: ReadonlyMap<string, Filled> | undefined;
  onFill?(ask: string, filled: Filled): void;
  /** Whom the person was led here for by a click on its bubble: its card is brought into sight, and flashes with the whole part. */
  led?: Led | null;
  /** The flashes are over. */
  onLed?(): void;
};

/** How long an answered card stays in its place, quiet, before it goes: a second press meant for it never lands on the card that would move up into its place. */
export const ANSWERED_MS = 400;
/** How long the cards take no answer after one moved or they came out from under something: a press meant for what was there does not land on what is there now. */
export const MOVED_MS = 400;
/** An answer's key has moved when it is more than this many points from where it was. */
const MOVED_BY = 4;

type Place = { readonly x: number; readonly y: number };
export const hasMoved = (was: Place | undefined, now: Place): boolean => was !== undefined && (Math.abs(now.x - was.x) > MOVED_BY || Math.abs(now.y - was.y) > MOVED_BY);
/** Where a key of the list is on the screen, but for its own and its card's small moves under the pointer or as the card comes. */
function placeOf(key: HTMLElement, list: HTMLElement): Place {
  let [x, y] = [0, -list.scrollTop];
  let at: Element | null = key;
  while (at instanceof HTMLElement && at !== list && list.contains(at)) {
    x += at.offsetLeft;
    y += at.offsetTop;
    at = at.offsetParent;
  }
  const { left, top } = (at ?? document.body).getBoundingClientRect();
  return { x: left + x, y: top + y };
}

/**
 * How each kind of answer is drawn: its class, which gives its colours, and the sign before its words (a tick to agree,
 * a cross to refuse, a small eye for 「看過了」), so that the answers are told apart by more than their colour.
 */
export const ANSWER_LOOKS: Readonly<Record<PendingAnswer['tone'], { readonly kind: string; readonly sign: React.JSX.Element }>> = {
  confirm: { kind: 'btn-answer-yes', sign: <path d="M3 8.5l3.2 3.2L13 4.8" /> },
  reject: { kind: 'btn-answer-no', sign: <path d="M4 4l8 8M12 4l-8 8" /> },
  plain: {
    kind: 'btn-answer-ack',
    sign: (
      <>
        <path d="M1.5 8c1.8-3.2 4-4.8 6.5-4.8s4.7 1.6 6.5 4.8c-1.8 3.2-4 4.8-6.5 4.8S3.3 11.2 1.5 8z" />
        <circle cx="8" cy="8" r="1.6" fill="currentColor" />
      </>
    ),
  },
};

/**
 * One card: whose it is, where and why it waits, its answers as buttons and, under them in a quiet strip, what each
 * one does, so that the person knows before pressing. A card with no answers only says why it waits. `answered`: the
 * person has answered it; it stays a moment, quiet, with nothing to press. `fresh`: it has only just come and takes
 * no press yet. `held`: it takes no answer for the moment, and its keys keep the focus, which a browser takes from one
 * that is `disabled`. `led`: the person was led to it, and it flashes for that.
 */
export function PendingItem({ card, onAnswer, onReply, filled, onFill, answered = false, fresh = false, held = false, led = null }: { card: PendingCard; onAnswer: PendingListProps['onAnswer']; onReply?: PendingListProps['onReply']; filled?: Filled | undefined; onFill?: PendingListProps['onFill']; answered?: boolean; fresh?: boolean; held?: boolean; led?: Led | null }): React.JSX.Element {
  const { wants } = card;
  return (
    <li className={`pending-card vendor-${card.vendor}${wants === undefined ? '' : ' pending-card-wants'}${answered ? ' pending-card-answered' : ''}`}>
      <div className="pending-card-head">
        <HeadPicture vendor={card.vendor} size="card" />
        <span className="pending-card-name">{card.name}</span>
        {card.tryout && <span className="pending-tag">{tr`試玩`}</span>}
        {wants?.begins !== undefined && <span className="pending-tag">{tr`分工確認`}</span>}
      </div>
      <p className="pending-card-line">{tr`${card.room}・${card.reason}`}</p>
      {wants !== undefined && <WantsPart wants={wants} />}
      {wants !== undefined && wants.questions !== null && <QuestionForm questions={wants.questions} name={card.name} still={answered || fresh} held={held} was={filled} onFill={(now) => onFill?.(card.ask, now)} onReply={(answers) => onReply?.(card.ask, answers)} />}
      {card.answers.length > 0 && (
        <>
          <div className="pending-answers">
            {card.answers.map((answer) => (
              <button key={answer.id} type="button" className={`btn-answer ${ANSWER_LOOKS[answer.tone].kind}`} aria-label={tr`${card.name}：${answer.name}`} disabled={answered || fresh} aria-disabled={held || undefined} onClick={() => !held && onAnswer(card.vendor, answer.id, card.ask)}>
                <svg className="btn-answer-sign" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  {ANSWER_LOOKS[answer.tone].sign}
                </svg>
                {answer.name}
              </button>
            ))}
          </div>
          <div className="pending-does">
            {card.answers.map((answer) => (
              <p key={answer.id} className="pending-does-line">
                <b>{answer.name}</b>
                {tr`：${answer.does}`}
              </p>
            ))}
          </div>
        </>
      )}
      {led !== null && !answered && <span key={led.time} className={led.again === true ? 'pending-card-flash led-again' : 'pending-card-flash'} aria-hidden="true" />}
    </li>
  );
}

const keysOf = (cards: string): readonly string[] => (cards === '' ? [] : cards.split('\n'));

/**
 * The cards as they stand in the list. An answered one stays where it was while it is still shown, and `were` says
 * where that is: the cards as they stood before. A card for several looks at files stays where it was too when one more
 * comes to it, so that no other card gets under the hand. Outside the chat one of the four has one card at a time, so a new one
 * of its own waits until the answered one is gone.
 */
export function placed(cards: readonly PendingCard[], answered: readonly PendingCard[], were: readonly PendingCard[]): readonly PendingCard[] {
  const rest = cards.filter((card) => !answered.some((one) => standsFor(one, card)) && !(card.wants === undefined && answered.some((one) => one.wants === undefined && one.vendor === card.vendor)));
  const place = (card: PendingCard): number => {
    const at = were.findIndex((one) => standsFor(one, card));
    return at < 0 ? were.length : at;
  };
  return inOrder([...answered, ...rest].sort((a, b) => place(a) - place(b)));
}

/**
 * The 「待處理」 part of the chat card: one column of cards under a heading with their number, nothing at all when
 * nothing waits. It takes at most about a third of the card and scrolls inside, but never less than the first card
 * whole (or than half the chat card, when that card is taller still): the list is kept at least that tall, measured
 * whenever it changes size.
 *
 * An answered card stays in its place for `ANSWERED_MS`, quiet, and then goes; the keyboard's focus, which was on
 * its button, goes on to the next card that can be answered, or with no other card to the first thing that can be
 * used in the rest of the chat card. It never goes by itself to a card of the chat: what is allowed there is really
 * done, so a key pressed once too often must not allow it. Such a card also takes no press until it has been there for
 * half a second (`FIRST_PRESS_AFTER`).
 *
 * No card takes an answer, by the pointer or by the keyboard, while a menu or anything else lies over the page, and for
 * `MOVED_MS` after that has gone, the window came to the front, the list was scrolled, or the keys of a card came to be
 * elsewhere on the screen, whatever moved them: a card before it that came, went or grew, the side made narrower. A card
 * that comes where none was, or after the others, moves nothing.
 */
export function PendingList({ cards, onAnswer, onReply, filled, onFill, led = null, onLed }: PendingListProps): React.JSX.Element | null {
  const list = useRef<HTMLUListElement>(null);
  const [answered, setAnswered] = useState<readonly PendingCard[]>([]);
  const going = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => () => going.current.forEach(clearTimeout), []);
  const cardsWere = useRef<readonly PendingCard[]>([]);
  const shown = placed(cards, answered, cardsWere.current);
  const answer = (card: PendingCard, give: () => void) => {
    // Once more at the press itself: what moved or came since the last frame has not reached the keys yet.
    look();
    if (moving.current || layers.over()) return;
    setAnswered((was) => [...was.filter((one) => cardKey(one) !== cardKey(card)), card]);
    const gone = setTimeout(() => {
      going.current.delete(gone);
      // The focus is still on the quiet card (no other card took it): it goes on into the rest of the chat card and is not lost with the card.
      const at = document.activeElement;
      if (at === document.body || (at instanceof HTMLElement && at.closest('.pending-card-answered') !== null)) {
        const chat = list.current?.closest('.chat-card');
        const rest = [...(chat?.querySelectorAll<HTMLElement>('.talk-field:not(:disabled)') ?? []), ...(chat?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
        rest.find((one) => one.closest('.pending, [inert]') === null)?.focus({ preventScroll: true });
      }
      setAnswered((was) => was.filter((one) => one !== card));
    }, ANSWERED_MS);
    going.current.add(gone);
    give();
  };
  const cardsNow = shown.map(cardKey).join('\n');
  const [held, setHeld] = useState(layers.over);
  /** The same at this very moment, before the page is drawn anew for it; what lies over the page is asked for itself. */
  const moving = useRef(false);
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hold = () => {
    moving.current = true;
    setHeld(true);
    // One wait, begun again by each move: a card that comes while it runs (and moves nothing) must not end it early
    // and leave the list locked.
    clearTimeout(settling.current);
    settling.current = setTimeout(() => {
      moving.current = false;
      // Its going holds the cards once more.
      if (!layers.over()) setHeld(false);
    }, MOVED_MS);
  };
  useEffect(() => {
    if (layers.over()) hold();
    return layers.watch(hold);
  }, []);
  // The press that brings the window to the front is meant for the window, not for what it lands on.
  useEffect(() => {
    window.addEventListener('focus', hold);
    return () => window.removeEventListener('focus', hold);
  }, []);
  useEffect(() => void (cardsWere.current = shown));
  const places = useRef(new WeakMap<Element, Place>());
  /** Looks where the keys are, and holds the cards when one is elsewhere than it was. */
  const look = () => {
    const ul = list.current;
    if (ul === null) return;
    for (const key of ul.querySelectorAll<HTMLElement>('.pending-answers button')) {
      const [was, now] = [places.current.get(key), placeOf(key, ul)];
      // A slow glide is told of too: the place is kept until it is far enough from it.
      if (was !== undefined && !hasMoved(was, now)) continue;
      places.current.set(key, now);
      if (was !== undefined) hold();
    }
  };
  // Many things around the list can move it, and none of them tells of it: looked at in each frame while a card is there.
  const anyShown = shown.length > 0;
  useEffect(() => {
    if (!anyShown) return;
    let next = requestAnimationFrame(function again() {
      look();
      next = requestAnimationFrame(again);
    });
    return () => cancelAnimationFrame(next);
  }, [anyShown]);
  useEffect(() => () => clearTimeout(settling.current), []);
  // Which cards of the chat have been there long enough to take a press.
  const [ripe, setRipe] = useState<ReadonlySet<string>>(new Set());
  const ripening = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const here = new Set(keysOf(cardsNow));
    for (const card of here) if (!ripening.current.has(card)) ripening.current.set(card, setTimeout(() => setRipe((was) => new Set(was).add(card)), FIRST_PRESS_AFTER));
    for (const [card, timer] of ripening.current) {
      if (here.has(card)) continue;
      clearTimeout(timer);
      ripening.current.delete(card);
    }
    setRipe((was) => ([...was].every((card) => here.has(card)) ? was : new Set([...was].filter((card) => here.has(card)))));
  }, [cardsNow]);
  useEffect(
    () => () => {
      for (const timer of ripening.current.values()) clearTimeout(timer);
      ripening.current.clear();
    },
    [],
  );
  useLayoutEffect(() => {
    const ul = list.current;
    const first = ul?.firstElementChild;
    if (!ul || !(first instanceof HTMLElement)) return;
    const keep = () => void (ul.style.minHeight = `${Math.min(first.offsetHeight, Math.round((ul.closest('.chat-card')?.clientHeight ?? Infinity) / 2))}px`);
    keep();
    const watch = new ResizeObserver(keep);
    watch.observe(first);
    return () => watch.disconnect();
  }, [cardsNow]);
  // Led to a card that is not wholly in sight, or that another card moves out of it while it flashes: the list scrolls
  // to its top. Only the list: nothing around it moves.
  useEffect(() => {
    const [ul, card] = [list.current, led === null ? null : list.current?.querySelector(`.vendor-${led.vendor}`)];
    if (!ul || !card) return;
    const [view, box] = [ul.getBoundingClientRect(), card.getBoundingClientRect()];
    if (box.top < view.top || box.bottom > view.bottom) ul.scrollTop += box.top - view.top - parseFloat(getComputedStyle(ul).paddingTop);
  }, [led, cardsNow]);
  // The button that had the focus is quiet now: the focus goes on to the next card's first answer. Nothing is
  // scrolled for it: the next card must not come under the pointer while the answered one is still in its place.
  useLayoutEffect(() => {
    const at = document.activeElement;
    if (answered.length === 0 || (at !== document.body && !(at instanceof HTMLButtonElement && at.disabled && list.current?.contains(at)))) return;
    list.current?.querySelector<HTMLButtonElement>('.pending-card:not(.pending-card-wants) button:not(:disabled)')?.focus({ preventScroll: true });
  }, [answered]);
  if (shown.length === 0) return null;
  const waiting = shown.filter((card) => !answered.some((one) => cardKey(one) === cardKey(card))).length;
  return (
    <div className="pending-place">
      <section className="pending" aria-label={tr`待處理`}>
        <h3 className="pending-head">
          {tr`待處理`}<span className="pending-count">{waiting}</span>
        </h3>
        <ul ref={list} className={held ? 'pending-cards pending-cards-moved' : 'pending-cards'} onScroll={hold}>
          {shown.map((card) => (
            <PendingItem
              key={cardKey(card)}
              card={card}
              onAnswer={(vendor, id, ask) => answer(card, () => onAnswer(vendor, id, ask))}
              onReply={(ask, answers) => answer(card, () => onReply?.(ask, answers))}
              filled={filled?.get(card.ask)}
              onFill={onFill}
              answered={answered.some((one) => cardKey(one) === cardKey(card))}
              fresh={card.wants !== undefined && !ripe.has(cardKey(card))}
              held={held}
              led={led?.vendor === card.vendor ? led : null}
            />
          ))}
        </ul>
      </section>
      {/* Over the part's own border, and not in the part, which would cut it off. A key of its own for each time: led again, it flashes from the start. */}
      {led !== null && <div key={led.time} className={`pending-flash vendor-${led.vendor}${led.again === true ? ' led-again' : ''}`} aria-hidden="true" onAnimationEnd={onLed} />}
    </div>
  );
}
