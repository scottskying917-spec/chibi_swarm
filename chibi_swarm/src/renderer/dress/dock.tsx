import { Children, useEffect, useRef, useState } from 'react';
import { LIKE_HAIR } from '../../maker/names.ts';
import type { Channel, Made } from '../../maker/wearing.ts';
import { tr } from '../../words/tr.ts';
import { Roving } from '../frame/roving.tsx';
import type { Maker } from './draft.ts';

/** The colours there are to choose from: for what is worn, for hair, for eyes, for the skin and for the blush. */
export const COLOURS = ['#ffffff', '#fdf3df', '#efe2cc', '#d5cfe0', '#a7abbb', '#6f7488', '#3d4157', '#23212e', '#f9c9d2', '#ee8fa6', '#d9506e', '#a83245', '#f7c6a3', '#ef9350', '#cf6a34', '#8a5136', '#fbe39a', '#f0bd45', '#c3dca4', '#83b06c', '#4c7a56', '#a8dcd4', '#52a7a4', '#2c6470', '#b5d6f2', '#6ba3dc', '#3f66ad', '#2b3a68', '#d3c4f2', '#a083d8', '#6b4ba6', '#c07ac0'];
export const HAIR_COLOURS = ['#fbf7f2', '#e7e9f1', '#c6d9e7', '#9fb6cf', '#6f86ab', '#3c4668', '#262530', '#4a3a3f', '#7a5644', '#99694b', '#b98a5e', '#d9b27c', '#f1d9a6', '#f3c877', '#e59a4e', '#d9763f', '#b7503f', '#8a3341', '#f6cdd6', '#ee95ad', '#d472a5', '#c9b2ea', '#9a7fd6', '#6b51a8', '#a9d8cf', '#6fb0a0', '#5b7f68', '#b7cf95'];
export const EYE_COLOURS = ['#f0af52', '#e3b03a', '#c98a3c', '#8a5a3c', '#5b4034', '#d9607f', '#e24c5b', '#b5303f', '#e58fc0', '#a56fd6', '#7a5ed0', '#5a6fd8', '#4f97d8', '#5fbfe0', '#4fb8a8', '#5aa06e', '#93b84a', '#8d93a6'];
export const SKIN_COLOURS = ['#fffaf5', '#fff1e6', '#ffe6d6', '#fbd9c2', '#f3c9a8', '#e3b08a', '#cf9670', '#b27a55', '#8f5c40', '#6b4331'];
export const BLUSH_COLOURS = ['#fbc3ba', '#f9b0b0', '#f69fb2', '#f4b6cc', '#f7bfa6', '#f0a184', '#e58d78', '#d9a0c8'];

/** What a colour goes to: a channel of the maker's, and what there is to choose from for it. */
export type Slot = Pick<Channel, 'name' | 'value' | 'own' | 'likeHair' | 'auto'> & { readonly palette?: readonly string[]; set(look: Made, colour: string | null): Made };

/** So many of them stand in a row at the most. */
const ROW = 16;
/** In rows that are all as long, so that the last one is not a few left over. */
export function Swatches({ colours, value, label, onTake }: { colours: readonly string[]; value: string | null; label: string; onTake(colour: string): void }): React.JSX.Element {
  const across = Math.ceil(colours.length / Math.ceil(colours.length / ROW));
  return (
    <Roving className="dress-swatches" role="group" aria-label={label} style={{ '--across': across } as React.CSSProperties}>
      {colours.map((colour) => (
        <button key={colour} type="button" className="dress-swatch" style={{ '--its': colour } as React.CSSProperties} aria-label={tr`顏色 ${colour}`} title={colour} aria-pressed={value?.toLowerCase() === colour} onClick={() => onTake(colour)} />
      ))}
    </Roving>
  );
}

/** A colour none of those there are to press: the person mixes it. */
export function OwnColour({ slot, known, maker }: { slot: Slot; /** Those there are to press. */ known: readonly string[]; maker: Maker }): React.JSX.Element {
  const { look } = maker;
  const free = useRef<HTMLInputElement>(null);
  const shown = slot.value ?? look.hair.colour;
  // React's own `onChange` is told of each colour on the way: the end of it is the page's event.
  const done = useRef<(colour: string) => void>(() => undefined);
  done.current = (colour) => {
    maker.used(colour);
    maker.put(slot.set(maker.look, colour));
  };
  useEffect(() => {
    const on = free.current!;
    const over = (): void => done.current(on.value);
    on.addEventListener('change', over);
    return () => on.removeEventListener('change', over);
  }, []);
  const isOwn = !slot.auto && !known.includes(shown.toLowerCase()) && shown.toLowerCase() !== slot.own?.toLowerCase();
  return (
    <label className="btn btn-plain btn-small dress-own-colour" data-is={isOwn ? '' : undefined}>
      <input ref={free} type="color" value={shown} aria-label={tr`${slot.name}：自己調顏色`} onChange={(event) => maker.drag(slot.set(look, event.target.value))} />
      {tr`自己調`}
    </label>
  );
}

/** The colours that were used last, to use them again elsewhere. */
export function LastUsed({ slot, maker, most = ROW }: { slot: Slot; maker: Maker; most?: number }): React.JSX.Element | null {
  if (maker.colours.length === 0) return null;
  const take = (colour: string): void => {
    maker.used(colour);
    maker.put(slot.set(maker.look, colour));
  };
  return (
    <>
      <span className="dress-word">{tr`最近用過`}</span>
      <Swatches colours={maker.colours.slice(0, most)} value={slot.value} label={tr`最近用過的顏色`} onTake={take} />
    </>
  );
}

/**
 * The colours of what is chosen, below the choices: which of its parts, the colours there are, those used last, and one
 * of the person's own. `children`: what else there is to say or to choose about it, first.
 */
export function Dock({ slots, maker, onTell, children }: { slots: readonly Slot[]; maker: Maker; onTell(words: string): void; children?: React.ReactNode }): React.JSX.Element | null {
  const [at, setAt] = useState(0);
  const its = slots[at] ?? slots[0];
  // Of something without a colour there may be nothing to say either: then there is no room taken for it.
  if (its === undefined) return Children.toArray(children).length > 0 ? <section className="dress-dock">{children}</section> : null;
  const { look, settled } = maker;
  const take = (colour: string): void => {
    maker.used(colour);
    maker.put(its.set(look, colour));
  };
  const palette = its.palette ?? COLOURS;
  const last = maker.colours.length === 0 ? null : <LastUsed slot={its} maker={maker} />;
  return (
    <section className="dress-dock" aria-label={tr`顏色`}>
      {children}
      <div className="dress-free">
        {slots.length > 1 ? (
          <Roving className="dress-slots" role="radiogroup" aria-label={tr`要改哪個顏色`}>
            {slots.map((slot, i) => (
              <button key={`${slot.name}${i}`} type="button" className="dress-slot" role="radio" aria-checked={slot === its} onClick={() => setAt(i)}>
                <i style={{ background: slot.value ?? look.hair.colour }} data-like={slot.auto ? '' : undefined} />
                {slot.name}
              </button>
            ))}
          </Roving>
        ) : (
          last
        )}
        <span className="dress-gap" />
        {its.likeHair ? (
          <button type="button" className="btn btn-plain btn-small" aria-pressed={its.auto} onClick={() => (maker.put(its.set(settled, null)), onTell(tr`「${its.name}」換成和頭髮一樣的顏色。`))}>
            {LIKE_HAIR}
          </button>
        ) : (
          its.own !== null && (
            <button type="button" className="btn btn-plain btn-small" disabled={its.value === its.own} onClick={() => maker.put(its.set(settled, null))}>
              {tr`原本的顏色`}
            </button>
          )
        )}
        <OwnColour slot={its} known={palette} maker={maker} />
      </div>
      {palette.length > 0 && <Swatches colours={palette} value={its.value} label={tr`${its.name}的顏色`} onTake={take} />}
      {slots.length > 1 && last !== null && <div className="dress-free">{last}</div>}
    </section>
  );
}
