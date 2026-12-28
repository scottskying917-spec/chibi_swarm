import { useEffect, useRef } from 'react';
import type { Painter, View } from '../../maker/painter.ts';
import { situationName } from '../../maker/names.ts';
import type { Situation } from '../../maker/wearing.ts';
import { tr } from '../../words/tr.ts';
import type { BuiltIn } from '../built-in.ts';
import type { Read } from '../looks/check-stage.tsx';
import { Sign, type SignName } from './bits.tsx';
import { createStage, type Shown, type Stage } from './stage.ts';

/** How it is looked at: it stays so from one screen of the page to the next. */
export type How = { readonly view: View; readonly walks: boolean; readonly near: boolean; readonly row: boolean };
export const HOW_FIRST: How = { view: 'dl', walks: false, near: false, row: false };

/** One after the other on the way round to the left. */
const ROUND: readonly View[] = ['dl', 'dr', 'ur', 'ul'];
const FRONTS: readonly View[] = ['dl', 'dr'];
/** Which way a view is where there is none from behind. */
const inFront = (view: View): View => (view === 'ul' ? 'dl' : view === 'ur' ? 'dr' : view);
const WORDS: Readonly<Record<View, string>> = { dl: tr`面向左邊`, dr: tr`面向右邊`, ul: tr`背對，朝左邊`, ur: tr`背對，朝右邊` };
/** So far a finger or the mouse is drawn aside for one turn. */
const TURN_AT = 46;

const waysOf = (shown: Shown, act: Situation): readonly View[] => {
  const ways = act === 'stand' || act === 'walk' ? ROUND : FRONTS;
  return shown.is === 'made' ? ways : ways.filter((view) => shown.at(`stand@${view}`) !== null);
};

type StageViewProps = {
  shown: Shown;
  name: string;
  /** What it does besides standing and walking, where that is being set. */
  act?: Situation | undefined;
  how: How;
  onHow(how: How): void;
  /** Null where nothing is being put together. */
  painter: Painter | null;
  images: BuiltIn;
  loaded: Read;
  effects: boolean;
};

/** The figure on its stage, and everything that can be done to look at it: beneath the picture, never over it. */
export function StageView({ shown, name, act, how, onHow, painter, images, loaded, effects }: StageViewProps): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const canWalk = shown.is === 'made' || shown.at('walk0@dl') !== null || shown.at('walk0@dr') !== null;
  const does: Situation = act ?? (how.walks && canWalk ? 'walk' : 'stand');
  const ways = waysOf(shown, does);
  const wanted = ways.includes(how.view) ? how.view : (ways.find((view) => view === inFront(how.view)) ?? ways[0] ?? 'dl');
  const row = how.row && act === undefined;
  const near = how.near && !row;

  useEffect(() => {
    const its = createStage(canvas.current!, { painter, images, loaded });
    stage.current = its;
    return () => {
      stage.current = null;
      its.end();
    };
  }, [painter, images, loaded]);
  useEffect(() => stage.current?.move(effects), [effects, painter, images, loaded]);
  useEffect(() => stage.current?.show({ shown, name, act: does, view: wanted, near, row }), [shown, name, does, wanted, near, row, painter, images, loaded]);

  const turn = (by: 1 | -1): void => onHow({ ...how, view: ways[(ways.indexOf(wanted) + by + ways.length) % ways.length] ?? wanted });
  const from = useRef<number | null>(null);
  const button = (sign: SignName, words: string, press: () => void, more: React.ComponentProps<'button'> = {}): React.JSX.Element => (
    <button type="button" className="btn btn-frame btn-small" onClick={press} {...more}>
      <Sign name={sign} />
      <span>{words}</span>
    </button>
  );
  const hasMore = ways.length > 1;
  return (
    <div className="dress-stage" role="group" aria-label={tr`造型的樣子`}>
      <div
        className="dress-screen"
        data-turns={hasMore ? '' : undefined}
        onPointerDown={(event) => {
          if (!hasMore || event.button !== 0) return;
          from.current = event.clientX;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (from.current === null || Math.abs(event.clientX - from.current) < TURN_AT) return;
          turn(event.clientX > from.current ? 1 : -1);
          from.current = event.clientX;
        }}
        onPointerUp={() => (from.current = null)}
        onPointerCancel={() => (from.current = null)}
      >
        <canvas ref={canvas} role="img" aria-label={tr`${name}，${WORDS[wanted]}`} />
        {act !== undefined && <p className="dress-plays">{tr`正在演：${situationName(act)}`}</p>}
      </div>
      <div className="dress-stage-tools">
        {button('left', tr`左轉`, () => turn(-1), { disabled: !hasMore })}
        {button('right', tr`右轉`, () => turn(1), { disabled: !hasMore })}
        {act === undefined && canWalk && button('walk', tr`走走看`, () => onHow({ ...how, walks: !how.walks }), { 'aria-pressed': how.walks })}
        {button('near', tr`看近一點`, () => onHow({ ...how, near: !how.near }), { 'aria-pressed': near, disabled: row })}
        {act === undefined && button('row', tr`和大家比`, () => onHow({ ...how, row: !how.row }), { 'aria-pressed': row })}
      </div>
    </div>
  );
}
