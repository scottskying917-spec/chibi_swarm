import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { saidParts } from '../../domain/quote.ts';
import { layers } from '../frame/layers.ts';
import './quote.css';
import { tr } from '../../words/tr.ts';

/** Taking up a passage of the conversation again: the button beside what the person has marked, and how a quote looks in what they said. */

/** What can be quoted: the words of the person, and those of the one who leads. What stands in a card, on a button or in a field between them is none of it. */
const SAID = '.said-words, .answer > .words';
/** What has a line of its own on the page has one in the quote as well. */
const OWN_LINE = new Set(['P', 'DIV', 'LI', 'PRE', 'BLOCKQUOTE', 'TR', 'UL', 'OL', 'TABLE']);
/** Stands where one of those begins or ends, until all of them are known: several in a row are one new line. */
const EDGE = '\0';
function wordsIn(node: Node): string {
  if (node instanceof Text) return node.data;
  if (node instanceof Element && node.matches('br')) return '\n';
  // An address among the words is one of them, though it can be pressed.
  if (node instanceof Element && node.matches('button:not(.words-link), svg')) return '';
  const words = [...node.childNodes].map(wordsIn).join('');
  if (!(node instanceof Element)) return words;
  return OWN_LINE.has(node.tagName) ? `${EDGE}${words}${EDGE}` : node.matches('td, th') ? `${words} ` : words;
}
const passageOf = (range: Range): string => `${EDGE}${wordsIn(range.cloneContents())}${EDGE}`.replace(/\s*\0[\s\0]*/g, '\n').trim();

type Edges = { readonly right: number; readonly top: number; readonly bottom: number };
/** What is marked of what was said in `box`, and where that begins and ends in the window. Null: nothing. */
function markedIn(box: HTMLElement): { readonly passage: string; readonly from: Edges; readonly to: Edges } | null {
  const selection = window.getSelection();
  // It is this conversation's where the person began to mark in it.
  if (selection === null || selection.isCollapsed || !box.contains(selection.anchorNode)) return null;
  const all = selection.getRangeAt(0);
  const parts = [...box.querySelectorAll(SAID)].flatMap((said) => {
    if (!all.intersectsNode(said)) return [];
    const part = all.cloneRange();
    if (!said.contains(all.startContainer)) part.setStart(said, 0);
    if (!said.contains(all.endContainer)) part.setEnd(said, said.childNodes.length);
    const words = passageOf(part);
    return words === '' ? [] : [{ words, lines: [...part.getClientRects()].filter(({ width }) => width > 0) }];
  });
  const [from, to] = [parts.flatMap(({ lines }) => lines)[0], parts.flatMap(({ lines }) => lines).at(-1)];
  return from === undefined || to === undefined ? null : { passage: parts.map(({ words }) => words).join('\n\n'), from, to };
}

/** So long after the last key or move the marking is taken to be done. */
const SETTLES = 120;
/** So far from what is marked, and from the edges of the conversation. */
const [APART, EDGES] = [5, 8];

/** Whether something lies over the conversation: a file, a card, a list. */
export const isCovered = (box: HTMLElement): boolean => box.closest('[inert]') !== null || layers.over() || document.querySelector('dialog[open]') !== null;

/**
 * The button 「回覆這段」, beside what the person has marked in the conversation in `box`. It has its place beside `box`
 * and not in it: what grows in there is scrolled after. A press elsewhere, Escape and scrolling take it away until
 * something else is marked. For who marks with the keyboard, Tab leads to it.
 */
export function QuoteButton({ box, onQuote }: { box: React.RefObject<HTMLElement | null>; onQuote(passage: string): void }): React.JSX.Element | null {
  const [marked, setMarked] = useState<ReturnType<typeof markedIn>>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let [isHeld, isNew] = [false, false];
    const look = (): void => {
      clearTimeout(timer);
      timer = setTimeout(() => setMarked(isCovered(box.current!) ? null : markedIn(box.current!)), SETTLES);
    };
    const changed = (): void => {
      isNew = true;
      if (!isHeld) look();
    };
    const down = ({ target }: PointerEvent): void => {
      if (target instanceof Node && button.current?.contains(target) === true) return;
      clearTimeout(timer);
      [isHeld, isNew] = [true, false];
      setMarked(null);
    };
    const up = (): void => {
      isHeld = false;
      if (isNew) look();
    };
    const away = (): void => setMarked(null);
    const scrolled = box.current!;
    document.addEventListener('selectionchange', changed);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('resize', away);
    scrolled.addEventListener('scroll', away);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', changed);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      window.removeEventListener('resize', away);
      scrolled.removeEventListener('scroll', away);
    };
  }, [box]);
  const key = useEffectEvent((event: KeyboardEvent) => {
    if (event.isComposing) return;
    const at = document.activeElement;
    const isOnIt = at === button.current;
    // Whoever is somewhere else in the window by now has the keys to themselves.
    if (isCovered(box.current!) || !(isOnIt || at === null || at === document.body || box.current!.contains(at))) return;
    if (event.key === 'Tab' && !event.shiftKey && !isOnIt) {
      event.preventDefault();
      button.current!.focus();
    }
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    if (isOnIt) box.current!.focus({ preventScroll: true });
    setMarked(null);
  });
  const isThere = marked !== null;
  useEffect(() => {
    if (!isThere) return;
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [isThere]);
  // Under the end of what is marked; over its beginning where there is no room, and in sight in any case.
  useLayoutEffect(() => {
    if (marked === null) return;
    const [own, frame, seen] = [button.current!, button.current!.offsetParent!.getBoundingClientRect(), box.current!.getBoundingClientRect()];
    const [lowest, under, over] = [seen.bottom - own.offsetHeight - EDGES, marked.to.bottom + APART, marked.from.top - own.offsetHeight - APART];
    const top = under <= lowest ? under : over >= seen.top + EDGES ? over : lowest;
    own.style.top = `${Math.max(seen.top + EDGES, top) - frame.top}px`;
    own.style.left = `${Math.max(seen.left + EDGES, Math.min(marked.to.right - own.offsetWidth / 2, seen.right - own.offsetWidth - 2 * EDGES)) - frame.left}px`;
  }, [marked, box]);
  if (marked === null) return null;
  return (
    <button
      ref={button}
      type="button"
      className="quote-button"
      // The keyboard and what is marked stay where they are until it is pressed.
      onMouseDown={(event) => event.preventDefault()}
      // Gone on to somewhere else, the person has done with it.
      onBlur={({ relatedTarget }) => relatedTarget !== null && !box.current!.contains(relatedTarget) && setMarked(null)}
      onClick={() => {
        setMarked(null);
        onQuote(marked.passage);
      }}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M6.5 3.5L3 7l3.5 3.5M3 7h6a4 4 0 0 1 4 4v1.5" />
      </svg>
      {tr`回覆這段`}
    </button>
  );
}

/** What the person said. What they quoted in it has a line at its left, as in an answer. */
export function SaidWords({ text }: { text: string }): React.JSX.Element {
  const parts = saidParts(text);
  if (parts.every((part) => !part.isQuote)) return <p className="said-words">{text}</p>;
  return <div className="said-words">{parts.map((part, at) => (part.isQuote ? <blockquote key={at}>{part.text}</blockquote> : <p key={at}>{part.text}</p>))}</div>;
}
