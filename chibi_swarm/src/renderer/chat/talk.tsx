import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { changedOf, drawnFrom, endWords, TURNS_DRAWN, turnView, type ChatLog, type TurnLog } from '../../domain/chat-view.ts';
import { cameBackIn, canBeChanged, notTakenOver, tookOver } from '../../domain/handover.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { conclusionWords } from '../../domain/meeting.ts';
import { readMarkdown, wordsOf } from '../../domain/markdown.ts';
import type { Rewriting } from './chat-room.ts';
import { QuoteButton } from './quote.tsx';
import './talk.css';
import { ChangedTurn, TurnBlock, type TurnActs } from './turn.tsx';
import { tr } from '../../words/tr.ts';

/** A conversation's turns, one under another, held at the end while the person is at the end. Each has the face of the one who led it; `vendor` leads now. */

/** This near the end counts as at the end. */
const NEAR = 24;
/** So long after the wheel or a key that goes up the person is on their way there: about as long as a smooth scroll takes. */
const GOES_MS = 400;
/** The keys that go up in what is scrolled. */
const UP_KEYS = new Set(['ArrowUp', 'PageUp', 'Home']);
/** So much is left over a turn the person is led to. */
const ABOVE = 12;

/** What was said last and is whole, in words alone, with a key that tells it from what was said before. */
export function lastSaid(turn: TurnLog | undefined, vendor: Vendor): { readonly key: string; readonly words: string } {
  if (turn === undefined) return { key: '', words: '' };
  const { parts, end } = turnView(turn);
  const text = parts.findLast((part) => (part.is === 'text' && part.whole) || (part.is === 'talk' && part.conclusion !== null));
  const over = end === null ? null : endWords(end.reason, end.why, vendor);
  const words = [text?.is === 'text' ? wordsOf(readMarkdown(text.text)) : text?.is === 'talk' ? conclusionWords(text.conclusion!) : '', over?.words ?? ''].filter((one) => one !== '').join('\n');
  return { key: `${turn.number}:${text?.key ?? ''}:${over === null ? '' : end!.reason}`, words };
}

/** Reads aloud what is said from now on, each thing once it is whole; not what was there before. */
function Aloud({ turn, vendor }: { turn: TurnLog | undefined; vendor: Vendor }): React.JSX.Element {
  const { key, words } = useMemo(() => lastSaid(turn, vendor), [turn, vendor]);
  const [before] = useState(key);
  return (
    <div className="only-heard" aria-live="polite">
      {key === before ? '' : words}
    </div>
  );
}

/** What the person said after a turn; null when they have said nothing since that was taken: that another one took over is no word of theirs, and what they have changed (`changed`) they do not say any more. */
export function saidAfter(turns: readonly TurnLog[], at: number, changed: ReadonlySet<string> = new Set()): string | null {
  const next = turns.slice(at + 1).find((turn) => turn.lost?.how !== 'failed' && tookOver(turn) === null && !changed.has(turn.prompt?.message ?? ''));
  return next === undefined ? null : (next.prompt?.text ?? '');
}

export function Talk({ turns, vendor, branched = null, acts, idle = false, goal = null, onGoal, writing, onWriting, onChange, onQuote = null, below, saidBelow }: { turns: readonly TurnLog[]; vendor: Vendor; /** The conversation it was branched from, and how many of the turns are from there. */ branched?: ChatLog['branched']; acts: TurnActs; /** Something can be said now, and nothing is on its way. */ idle?: boolean; /** The turn the person is to be shown; told when that is done. */ goal?: number | null; onGoal?(): void; /** The message being changed, with what stands in its field; it is held outside, for this is drawn anew where another conversation was looked at. */ writing: Rewriting | null; onWriting(now: Rewriting | null): void; /** Says other words in the place of the person's last message. */ onChange(message: string, words: string): void; /** Puts a passage that is marked into the input; null while nothing can be written there. */ onQuote?: ((passage: string) => void) | null; /** A card after the last turn, which also tells why it came to a stand when `saidBelow`. */ below: React.ReactNode; saidBelow: boolean }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [atEnd, setAtEnd] = useState(true);
  const [from, setFrom] = useState(0);
  const first = drawnFrom(from, turns.length, atEnd);
  const changed = useMemo(() => changedOf(turns), [turns]);
  const last = turns.at(-1);
  const does = useRef({ onChange, onWriting });
  useLayoutEffect(() => void (does.current = { onChange, onWriting }));
  const mine = idle && last !== undefined && canBeChanged(last) ? last.prompt!.message : null;
  const words = writing !== null && writing.message === mine ? writing.words : null;
  const change = useMemo(
    () =>
      mine === null
        ? null
        : {
            words,
            onWords: (next: string | null) => does.current.onWriting(next === null ? null : { message: mine, words: next }),
            onSend: (next: string) => does.current.onChange(mine, next),
          },
    [mine, words],
  );
  const held = useRef(true);
  /** The first turn that is drawn, for whoever is told of it later than it was drawn. */
  const drawn = useRef(first);
  useLayoutEffect(() => void (drawn.current = first), [first]);
  /** How far from the foot the person was looking when they asked for earlier ones. */
  const looking = useRef<number | null>(null);
  /** Where it was last brought to, from the top. */
  const put = useRef(0);
  /** How far down it went then. */
  const deep = useRef(0);
  /** The person is on their way up: for a moment after the wheel or a key, or for as long as they have hold of the scrollbar. */
  const goes = useRef<'moment' | 'bar' | null>(null);
  const moment = useRef(0);
  /** Something has grown or shrunk meanwhile. */
  const missed = useRef(false);
  const isPut = (at: HTMLElement) => {
    put.current = at.scrollTop;
    deep.current = at.scrollHeight - at.clientHeight;
  };
  const toFoot = () => {
    if (box.current === null) return;
    box.current.scrollTop = box.current.scrollHeight;
    isPut(box.current);
  };
  /** The conclusion under the newest turn, or a form that is open under all of them; and the one that has been brought to its beginning, or that was there when the person went to the end. */
  const conclusion = () => content.current!.querySelector(':scope > [data-stay]') ?? content.current!.querySelector(':scope > .turn:last-of-type [data-stay]');
  const shown = useRef<Element | null>(null);
  /** Follows the end, but never past the head of a conclusion: it is read from its beginning, though more was said under it before it came. */
  const follow = () => {
    const [at, stay] = [box.current!, conclusion()];
    const comes = stay !== shown.current;
    shown.current = stay;
    const head = stay === null ? Infinity : at.scrollTop + stay.getBoundingClientRect().top - at.getBoundingClientRect().top - ABOVE;
    at.scrollTop = !comes && head < at.scrollTop - 2 ? at.scrollHeight : Math.min(at.scrollHeight, head);
    isPut(at);
    // Whoever reads there is no longer at the end, whether or not anything had to be moved for it.
    if (at.scrollHeight - at.scrollTop - at.clientHeight >= NEAR) leaveEnd(drawn.current);
  };
  const goToEnd = () => {
    held.current = true;
    // They are on their way no longer, but for the scrollbar in their hand.
    if (goes.current === 'moment') goes.current = null;
    shown.current = conclusion();
    setAtEnd(true);
    toFoot();
  };
  const leaveEnd = (start: number) => {
    held.current = false;
    setFrom(start);
    setAtEnd(false);
  };
  /** Whoever has not left the end on their way sees what has come there. */
  const arrive = () => {
    goes.current = null;
    if (missed.current && held.current) follow();
    missed.current = false;
  };
  const goUp = () => {
    if (goes.current === 'bar') return;
    clearTimeout(moment.current);
    goes.current = 'moment';
    moment.current = window.setTimeout(() => goes.current === 'moment' && arrive(), GOES_MS);
  };
  // Whatever grows or shrinks, in the conversation or around it, the end stays in sight while it is held; while the person is on their way up it waits.
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => {
      if (goes.current !== null) missed.current = true;
      else if (held.current) follow();
    });
    watch.observe(box.current!);
    watch.observe(content.current!);
    // Also when it was let go where nobody told of it: the pointer comes back with nothing pressed.
    const letGo = ({ buttons }: PointerEvent) => void (goes.current === 'bar' && buttons === 0 && arrive());
    const ends = ['pointerup', 'pointercancel', 'pointermove'] as const;
    for (const end of ends) window.addEventListener(end, letGo);
    return () => {
      watch.disconnect();
      clearTimeout(moment.current);
      for (const end of ends) window.removeEventListener(end, letGo);
    };
  }, []);
  // A turn begins with something the person said: they want to see it.
  useLayoutEffect(goToEnd, [turns.length]);
  // Led to a turn: it is drawn, brought to the top, and flashes there.
  const [found, setFound] = useState<{ readonly turn: number; readonly time: number } | null>(null);
  useEffect(() => {
    if (goal === null) return;
    onGoal?.();
    const at = turns.findIndex((turn) => turn.number === goal);
    if (at < 0) return;
    leaveEnd(Math.min(first, at));
    setFound((was) => ({ turn: goal, time: (was?.time ?? 0) + 1 }));
    // Each goal is gone to once, however the conversation goes on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal]);
  useLayoutEffect(() => {
    const turn = found === null ? null : content.current!.querySelector(`[data-turn="${found.turn}"]`);
    if (turn) box.current!.scrollTop += turn.getBoundingClientRect().top - box.current!.getBoundingClientRect().top - ABOVE;
  }, [found]);
  useLayoutEffect(() => {
    if (looking.current === null) return;
    box.current!.scrollTop = box.current!.scrollHeight - looking.current;
    looking.current = null;
  }, [first]);
  const begins = branched !== null && <p className="talk-led talk-branched">{tr`從「${branched.title}」分出來的，前面的內容都在；原本的對話不會變。`}</p>;
  return (
    <div className="talk">
      <div
        ref={box}
        className="talk-scroll"
        tabIndex={0}
        role="region"
        aria-label={tr`對話內容`}
        onWheel={({ deltaY }) => void (deltaY < 0 && goUp())}
        onKeyDown={({ key, shiftKey }) => void ((UP_KEYS.has(key) || (key === ' ' && shiftKey)) && goUp())}
        // Right of what is in it there is only its scrollbar.
        onPointerDown={({ target, currentTarget, nativeEvent }) => void (target === currentTarget && nativeEvent.offsetX >= currentTarget.clientWidth && (goes.current = 'bar'))}
        onScroll={({ currentTarget: at }) => {
          const end = at.scrollHeight - at.scrollTop - at.clientHeight < NEAR;
          // Also where the person has gone themselves.
          if (end) isPut(at);
          if (end === held.current) return;
          // What has grown meanwhile, as a picture does that is there now, is followed: only who goes up leaves the end.
          // Where it is higher up and another length besides, and the person is not on their way there, it was shorter for a moment: a card went, and a picture came.
          // With the scrollbar in hand it is always the person, and lower down as well: what has grown meanwhile is under the same bar.
          const leaves = goes.current === 'bar' ? at.scrollTop !== put.current : at.scrollTop < put.current;
          if (!end && leaves) return goes.current !== null || at.scrollHeight - at.clientHeight === deep.current ? leaveEnd(first) : follow();
          if (!end) return;
          held.current = true;
          setAtEnd(true);
        }}
      >
        <div ref={content} className="talk-turns">
          {first > 0 && (
            <button
              type="button"
              className="talk-earlier"
              onClick={() => {
                looking.current = box.current!.scrollHeight - box.current!.scrollTop;
                leaveEnd(Math.max(0, first - TURNS_DRAWN));
              }}
            >
              {tr`看更早的`}
            </button>
          )}
          {turns.slice(first).map((turn, at) => {
            const [leads, before] = [turn.vendor ?? vendor, turns[first + at - 1]];
            const next = saidAfter(turns, first + at, changed);
            const from = tookOver(turn);
            const not = notTakenOver(turn);
            // The same one goes on, or another whom the board has lead by now.
            const back = cameBackIn(turn.prompt?.text ?? '');
            return (
              <Fragment key={turn.prompt?.message ?? `turn:${turn.number}`}>
                {first + at === branched?.turns && begins}
                {back !== null ? (
                  <p className="talk-led">{not !== null ? tr`${NAMES[back]} 的額度補滿了，但是沒能接著做` : tr`${NAMES[back]} 的額度補滿了，自己接著做`}</p>
                ) : not !== null ? (
                  <p className="talk-led">{tr`換 ${NAMES[leads]} 接手沒有成功`}</p>
                ) : from !== null ? (
                  <p className="talk-led">{tr`${NAMES[from]} 額度用完了，換 ${NAMES[leads]} 接著做`}</p>
                ) : (
                  before !== undefined && (before.vendor ?? vendor) !== leads && <p className="talk-led">{tr`換 ${NAMES[leads]} 當主控`}</p>
                )}
                {changed.has(turn.prompt?.message ?? '') ? (
                  <ChangedTurn turn={turn} vendor={leads} acts={acts} next={next} same={turns.some(({ prompt }) => prompt?.instead === turn.prompt!.message && prompt.text === turn.prompt!.text)} />
                ) : (
                  <TurnBlock turn={turn} vendor={leads} acts={acts} saidBelow={(saidBelow && first + at === turns.length - 1) || (turns[first + at + 1] !== undefined && (tookOver(turns[first + at + 1]!) ?? notTakenOver(turns[first + at + 1]!)) !== null)} found={found?.turn === turn.number ? found.time : null} last={idle && next === null} next={next} change={turn === last ? change : null} />
                )}
              </Fragment>
            );
          })}
          {branched?.turns === turns.length && begins}
          {below}
        </div>
      </div>
      {onQuote !== null && <QuoteButton box={box} onQuote={onQuote} />}
      {!atEnd && (
        <button type="button" className="btn btn-plain btn-small talk-newest" onClick={goToEnd}>
          {tr`回到最新`}
        </button>
      )}
      <Aloud turn={turns.at(-1)} vendor={turns.at(-1)?.vendor ?? vendor} />
    </div>
  );
}
