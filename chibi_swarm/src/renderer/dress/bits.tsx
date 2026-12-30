import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { RANK, type Painter, type Piece } from '../../maker/painter.ts';
import type { Made } from '../../maker/wearing.ts';

/** Small parts that the whole page is made of: signs, groups the arrow keys go through, and small pictures of the figure. */

/** Drawn on 24 by 24. */
const SIGNS = {
  left: 'M9.5 4.5 4 10l5.5 5.5M4.6 10H14a6 6 0 0 1 0 12h-2',
  right: 'M14.5 4.5 20 10l-5.5 5.5M19.4 10H10a6 6 0 0 0 0 12h2',
  undo: 'M8.5 5 4 9.5 8.5 14M4.6 9.5H14a5.2 5.2 0 0 1 0 10.4H8',
  redo: 'M15.5 5 20 9.5 15.5 14M19.4 9.5H10a5.2 5.2 0 0 0 0 10.4h6',
  dice: 'M5 4.5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1ZM8.4 9h.02M15.6 9h.02M12 12h.02M8.4 15h.02M15.6 15h.02',
  lock: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M6 11h12v8.5H6Z',
  open: 'M7.5 11V8a4.5 4.5 0 0 1 8.7-1.6M6 11h12v8.5H6Z',
  none: 'M5.6 5.6l12.8 12.8M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  check: 'M5 12.5 10 17.5 19 7',
  plus: 'M12 5v14M5 12h14',
  bin: 'M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13',
  back: 'M14.5 5 7.5 12l7 7',
  walk: 'M13.2 4.4h.02M11 21l1.6-5.2-2.8-3 1-5 3.4 2.4 2.8 1M9.8 7.8 7 10.4l-.4 3M12.6 15.8l3.2 5.2',
  near: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.4 15.4 20 20M10.5 7.8v5.4M7.8 10.5h5.4',
  row: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM16.5 11a2.5 2.5 0 1 0 0-5M2.8 19c.4-3.4 2.4-5 5.2-5s4.8 1.6 5.2 5M16.4 14c2.6 0 4.2 1.6 4.6 4.6',
  out: 'M12 14.5V4M8 7.8 12 4l4 3.8M5 14v6h14v-6',
  into: 'M12 4v10.5M8 10.7l4 3.8 4-3.8M5 14v6h14v-6',
  picture: 'M4.5 5h15v14h-15ZM5 16l4.4-4.6 3.4 3.4 2.4-2.2 4 3.8M15.4 9h.02',
  pen: 'M5 19l1-4L16.4 4.6l3 3L9 18ZM14 7l3 3',
  star: 'M12 3.6l2.3 5.6 6 .5-4.6 3.9 1.4 5.9-5.1-3.2-5.1 3.2 1.4-5.9L3.7 9.7l6-.5Z',
} as const;
export type SignName = keyof typeof SIGNS;
export const Sign = ({ name, size = 18 }: { name: SignName; size?: number }): React.JSX.Element => (
  <svg className="dress-sign" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d={SIGNS[name]} />
  </svg>
);

const PainterOf = createContext<Painter | null>(null);
export const PainterIs = PainterOf.Provider;
/** Who draws for this page. */
export function usePainter(): Painter {
  const painter = useContext(PainterOf);
  if (painter === null) throw new Error('nothing is drawn here');
  return painter;
}

export const dotsToPoint = (): number => Math.min(2, window.devicePixelRatio || 1);
/** A small picture of a look, so many points of the page wide, or less where there is no room for it: never narrower alone. While it is drawn anew the one before is seen. */
export function Little({ look, piece, rank = RANK.small }: { look: Made; piece: Piece; rank?: number }): React.JSX.Element {
  const painter = usePainter();
  const group = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [, , w, h = w] = piece.box;
  const asked = JSON.stringify({ ...piece, px: Math.round(piece.px * dotsToPoint()) });
  useLayoutEffect(() => {
    const on = canvas.current!;
    const its = JSON.parse(asked) as Piece;
    const paint = (picture: ImageBitmap): void => {
      [on.width, on.height] = [picture.width, picture.height];
      on.getContext('2d')!.drawImage(picture, 0, 0);
      delete on.dataset['waits'];
    };
    const ready = painter.ready(look, its);
    if (ready !== undefined) return paint(ready);
    let isOver = false;
    on.dataset['waits'] = '';
    void painter.small(look, its, { rank, group }).then((got) => {
      if (isOver) return;
      if (typeof got === 'object') paint(got);
      else delete on.dataset['waits'];
    });
    return () => {
      isOver = true;
      painter.drop(group);
    };
  }, [painter, look, asked, rank, group]);
  return <canvas ref={canvas} className="dress-little" style={{ width: piece.px, aspectRatio: `${w} / ${h}` }} />;
}

/** One of several to choose from: its picture, its name, and whether it is the one. */
export function Card({ name, chosen, many = false, words = true, onPress, children }: { name: string; chosen: boolean; /** Several of them can be chosen at once. */ many?: boolean; /** Its name is written below it. */ words?: boolean; onPress(): void; children: React.ReactNode }): React.JSX.Element {
  return (
    <button type="button" className="dress-card" role={many ? undefined : 'radio'} {...(many ? { 'aria-pressed': chosen } : { 'aria-checked': chosen })} aria-label={name} onClick={onPress}>
      <span className="dress-card-picture">{children}</span>
      {words && <span className="dress-card-name">{name}</span>}
      {chosen && (
        <span className="dress-tick">
          <Sign name="check" size={14} />
        </span>
      )}
    </button>
  );
}
export const NothingOn = ({ px, tall = 1 }: { px: number; tall?: number }): React.JSX.Element => (
  <span className="dress-nothing" style={{ width: px, height: px * tall }}>
    <Sign name="none" size={Math.round(px * 0.37)} />
  </span>
);

/** How wide and how high something is on the page, as it is now. */
export function useSize(of: React.RefObject<HTMLElement | null>): readonly [w: number, h: number] {
  const [size, setSize] = useState<readonly [number, number]>([0, 0]);
  useLayoutEffect(() => {
    const its = of.current;
    if (its === null) return;
    const measure = (): void => setSize((was) => (was[0] === its.clientWidth && was[1] === its.clientHeight ? was : [its.clientWidth, its.clientHeight]));
    const watch = new ResizeObserver(measure);
    watch.observe(its);
    measure();
    return () => watch.disconnect();
  }, [of]);
  return size;
}

/** What just happened, in a line that goes by itself; `n` tells one from the next with the same words. */
export type Told = { readonly n: number; readonly words: string };
export function Telling({ told }: { told: Told | null }): React.JSX.Element {
  const [shown, setShown] = useState<Told | null>(null);
  useEffect(() => {
    setShown(told);
    if (told === null) return;
    const over = setTimeout(() => setShown(null), told.words.length > 24 ? 8000 : 3400);
    return () => clearTimeout(over);
  }, [told]);
  return (
    <p className="dress-told" role="status" data-shows={shown === null ? undefined : ''}>
      {shown?.words}
    </p>
  );
}
