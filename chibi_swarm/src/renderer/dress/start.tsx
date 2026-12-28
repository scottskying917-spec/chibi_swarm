import type { Way } from '../looks/half-made.ts';
import { Roving } from '../frame/roving.tsx';
import { MORE_READY, PLAIN, READY } from '../../maker/ready.ts';
import type { Painter } from '../../maker/painter.ts';
import { NATURES, withNature, type Lock, type Made } from '../../maker/wearing.ts';
import { tr } from '../../words/tr.ts';
import { Little, PainterIs, Sign, type SignName } from './bits.tsx';
import type { Draft } from './draft.ts';
import { KindSign } from './kind-signs.tsx';

/** The first step to a new look: put together by hand, by one of the four, or out of one of those that are ready; and, apart from them, by pictures. */

/** All of a figure, with what stands above and beside it. */
export const FIGURE = [-36, -76, 389, 490] as const;
/** The same from a little further off, for one with wings: their tips are seen with ground around them. */
const WINGED = [-52, -116, 421, 530] as const;
export const figureOf = (look: Made): [number, number, number, number] => [...(look.back.some(({ id }) => !id.endsWith('-tail')) ? WINGED : FIGURE)];
/** Three that show how much there is in the wardrobe. */
const SHOWN = MORE_READY.filter(({ id }) => id === 'librarian' || id === 'shrine-fox' || id === 'rain-boots');
/** One of nothing much, with the quietest of the natures: what it does is of a piece from the beginning. */
export const BEGINS = withNature(PLAIN, NATURES.find(({ id }) => id === 'polite')!);
/** What there is to choose, around it: from the top left down, and then at the right. */
const AROUND: readonly Lock[] = ['hair', 'face', 'ears', 'head', 'top', 'shoes'];
/** All that are ready, those with the most to see first. */
export const ALL_READY = [...READY, ...MORE_READY];

const QUIET: readonly { readonly way: Way; readonly sign: SignName; readonly name: string; readonly says: string }[] = [
  { way: 'draw', sign: 'pen', name: tr`照我的圖請 AI 畫`, says: tr`放任何角色的圖，AI 照我們的畫風畫，用你的額度；不滿意可以重畫。` },
  { way: 'own', sign: 'picture', name: tr`直接用我的圖`, says: tr`已經有站著的全身圖，去掉背景就能穿。` },
];

export function Start({ painter, drafts, full, drew, onStudio, onDraft, onWay }: { painter: Painter; drafts: readonly Draft[]; full: boolean; /** One is being drawn, or was and waits to be looked at. */ drew: string | null; onStudio(first: Made): void; onDraft(of: string): void; onWay(way: Way): void }): React.JSX.Element {
  return (
    <PainterIs value={painter}>
      <div className="dress-start">
        <div className="dress-ways">
          <button type="button" className="dress-way" onClick={() => onStudio(BEGINS)}>
            <span className="dress-way-picture dress-way-kinds">
              <Little look={BEGINS} piece={{ box: [...FIGURE], px: 122 }} />
              {AROUND.map((kind) => (
                <i key={kind}>
                  <KindSign of={kind} size={26} />
                </i>
              ))}
            </span>
            <span className="dress-way-words">
              <strong>{tr`自己捏`}</strong>
              <small>{tr`從零開始，髮型、衣服、表情、動作一樣一樣選`}</small>
              <b>{tr`開始捏`} ›</b>
            </span>
          </button>
          <button type="button" className="dress-way" onClick={() => onWay('ask')}>
            <span className="dress-way-picture">
              {SHOWN.map(({ id, look }) => (
                <Little key={id} look={look} piece={{ box: [...FIGURE], px: 100 }} />
              ))}
            </span>
            <span className="dress-way-words">
              <strong>{tr`AI 幫我搭`}</strong>
              <small>{tr`寫一句話或放一張圖，AI 幫你配好髮型和衣服，之後都能再改`}</small>
              <b>{tr`去許願`} ›</b>
            </span>
          </button>
        </div>
        {drafts.length > 0 && (
          <>
            <h2>{tr`上次沒做完的`}</h2>
            <Roving className="dress-people" role="group" aria-label={tr`上次沒做完的`}>
              {drafts.map(({ of, look }) => (
                <button key={of} type="button" className="dress-person" onClick={() => onDraft(of)}>
                  <Little look={look} piece={{ box: figureOf(look), px: 118 }} />
                  <span>{look.name || tr`還沒取名字`}</span>
                </button>
              ))}
            </Roving>
          </>
        )}
        <h2>{tr`從現成的開始改`}</h2>
        <Roving className="dress-people" role="group" aria-label={tr`現成的角色`}>
          {ALL_READY.map(({ id, look }) => (
            <button key={id} type="button" className="dress-person" onClick={() => onStudio(look)}>
              <Little look={look} piece={{ box: figureOf(look), px: 118 }} />
              <span>{look.name}</span>
            </button>
          ))}
        </Roving>
        <h2>
          {tr`用圖片做`} <em className="is-trial">{tr`實驗性功能`}</em>
        </h2>
        <div className="dress-quiet">
          {QUIET.map(({ way, sign, name, says }) => (
            <button key={way} type="button" className="dress-quiet-one" disabled={full && (way === 'own' || drew === null)} onClick={() => onWay(way)}>
              <i>
                <Sign name={sign} size={24} />
              </i>
              <span>
                <strong>{name}</strong>
                <small>{way === 'draw' && drew !== null ? drew : says}</small>
              </span>
              <b aria-hidden="true">›</b>
            </button>
          ))}
        </div>
      </div>
    </PainterIs>
  );
}
