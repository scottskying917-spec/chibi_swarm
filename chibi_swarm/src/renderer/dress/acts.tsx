import { faceName, gestureName, nameOf, natureName, natureSays, situationName } from '../../maker/names.ts';
import { RANK, type Piece } from '../../maker/painter.ts';
import { act, faces, gestures, things } from '../../maker/shelf.ts';
import { actOf, isWide, NATURES, poseOf, resetAct, sameActs, setAct, SITUATIONS, thingColours, withNature, type Made, type Part, type Situation } from '../../maker/wearing.ts';
import { sentences, tr } from '../../words/tr.ts';
import { Roving } from '../frame/roving.tsx';
import { Card, Little, Sign } from './bits.tsx';
import { Dock } from './dock.tsx';
import SEEN from './seen.json' with { type: 'json' };
import { Grid, Roomy, type WorkProps } from './wear.tsx';

/** What the character does in each situation: its gesture, its face, and what it holds. */

type Box = Piece['box'];
const WHOLE: Box = [-64, -58, 462];
/** The head and the hands, for the small pictures in the rail. */
const CLOSE: Box = [-32, -34, 382];
const tallOf = (look: Made): readonly [number, number, number, number] => (isWide(look) ? [-56, -62, 412, 470] : [-22, -62, 348, 470]);
const FACE: Box = [4, 40, 262];
const HELD: Readonly<Record<string, Box>> = { cup: [6, 146, 190], console: [38, 186, 190], book: [38, 186, 190], magnifier: [-34, 118, 170] };
/** By the pose, the thing and the gesture: which colours of the thing are seen. */
const seenIn = SEEN as unknown as Readonly<Record<string, Readonly<Record<string, readonly (readonly number[])[]>>>>;

type PageId = 'gesture' | 'face' | 'thing';
export type ActsAt = { readonly of: Situation | 'nature'; readonly page: PageId };
export const ACTS_FIRST: ActsAt = { of: 'nature', page: 'gesture' };
/** What the stage plays meanwhile. */
export const playedAt = ({ of }: ActsAt): Situation => (of === 'nature' ? 'yay' : of);

const SHOWN = ['stand', 'yay', 'talk', 'cup', 'search', 'oops'] as const;

/** Four ways to be: one press sets every situation. */
function Natures({ maker, px, onTell }: WorkProps): React.JSX.Element {
  const { settled: look, put } = maker;
  return (
    <div className="dress-choices" role="tabpanel" aria-label={tr`照個性`}>
      <p className="dress-lead">{tr`選一種個性，全部動作一次換好。之後每個動作還可以再改。`}</p>
      <Roving className="dress-natures" role="group" aria-label={tr`個性`}>
        {NATURES.map((nature) => {
          const as = withNature(look, nature);
          const isIt = sameActs(as.acts, look.acts);
          return (
            <button
              key={nature.id}
              type="button"
              className="dress-nature"
              aria-pressed={isIt}
              onClick={() => {
                put(as);
                onTell(tr`全部動作換成「${natureName(nature.id)}」。`);
              }}
            >
              <span className="dress-nature-pictures">
                {SHOWN.map((pose) => (
                  <Little key={pose} look={as} piece={{ box: WHOLE, px: px > 100 ? 118 : 72, as: { pose, gesture: undefined } }} />
                ))}
              </span>
              <b>{natureName(nature.id)}</b>
              <span>{natureSays(nature.id)}</span>
            </button>
          );
        })}
      </Roving>
    </div>
  );
}

function One({ of, at, onAt, maker, px, onTell }: { of: Situation; at: ActsAt; onAt(at: ActsAt): void } & WorkProps): React.JSX.Element {
  const { look: live, settled: look, put, had } = maker;
  const pose = poseOf(of);
  const mine = actOf(look, of);
  const now = act(look, { pose });
  const all = gestures(pose);
  const gesture = all[mine.gesture ?? 0] === undefined ? 0 : (mine.gesture ?? 0);
  const held = things(pose, gesture);
  const pages: readonly PageId[] = [...(all.length > 1 ? (['gesture'] as const) : []), 'face', ...(held.length > 0 ? (['thing'] as const) : [])];
  const page = pages.includes(at.page) ? at.page : pages[0]!;
  const names: Readonly<Record<PageId, string>> = { gesture: tr`手勢`, face: tr`表情`, thing: tr`手上拿的` };
  const thing = now.thing?.id;
  const hadOf = (id: string): Part | null => had.get(`thing/${id}`) ?? null;
  const take = (id: string): void => {
    if (id === thing) return;
    if (thing !== undefined) had.set(`thing/${thing}`, { id: thing, c: mine.c ?? [] });
    const c = hadOf(id)?.c ?? [];
    put(setAct(look, of, { thing: id, c: c.length > 0 ? c : null }));
    onTell(tr`換成「${nameOf('thing', id)}」。`);
  };
  const seen = thing === undefined ? undefined : seenIn[pose]?.[thing];
  const channels = thing === undefined ? [] : thingColours(live, of, thing).filter((_, i) => seen === undefined || seen.flat().includes(i));
  /** Colours that another gesture shows and this one does not: said, for changing them does nothing that can be seen. */
  const unseen = thing === undefined || seen === undefined ? [] : thingColours(live, of, thing).flatMap(({ name }, i) => (seen.flat().includes(i) && !seen[gesture]?.includes(i) ? [name] : []));
  const [, , w, h] = tallOf(look);
  const before = resetAct(look, of);
  return (
    <>
      <header className="dress-work-head">
        <h2>{situationName(of)}</h2>
        {pages.length > 1 && (
          <Roving className="dress-pages" role="tablist" aria-label={situationName(of)}>
            {pages.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={id === page} onClick={() => onAt({ of, page: id })}>
                {names[id]}
              </button>
            ))}
          </Roving>
        )}
        <span className="dress-gap" />
        {before !== null && (
          <button
            type="button"
            className="btn btn-plain btn-small"
            onClick={() => {
              put(before);
              onTell(tr`「${situationName(of)}」回到原本的樣子。`);
            }}
          >
            {tr`重設這個動作`}
          </button>
        )}
      </header>
      <div className="dress-choices" key={page} role="tabpanel" aria-label={names[page]}>
        {page === 'gesture' ? (
          <Roomy label={names.gesture} count={all.length} least={px} most={300} tall={h / w}>
            {(size) =>
              all.map(({ id }) => (
                <Card key={id} name={gestureName(pose, id)} chosen={id === gesture} onPress={() => put(setAct(look, of, { gesture: id }))}>
                  <Little look={setAct(look, of, { gesture: id })} piece={{ box: tallOf(look), px: size, as: { pose, gesture: id } }} />
                </Card>
              ))
            }
          </Roomy>
        ) : page === 'face' ? (
          <Grid label={names.face}>
            {faces().map(({ id }) => (
              <Card key={id} name={faceName(id)} chosen={now.face.id === id} onPress={() => put(setAct(look, of, { face: id }))}>
                <Little look={look} piece={{ box: FACE, part: 'head', px, as: { pose: 'stand', face: id } }} />
              </Card>
            ))}
          </Grid>
        ) : (
          <Roomy label={names.thing} count={held.length} least={px} most={230}>
            {(size) =>
              held.map((item) => {
                const c = hadOf(item.id)?.c ?? (item.id === thing ? (mine.c ?? []) : []);
                return (
                  <Card key={item.id} name={nameOf('thing', item.id)} chosen={item.id === thing} onPress={() => take(item.id)}>
                    <Little look={setAct(look, of, { thing: item.id, c: c.length > 0 ? c : null })} piece={{ box: HELD[item.sort ?? item.id] ?? HELD['cup']!, px: size, as: { pose, gesture } }} />
                  </Card>
                );
              })
            }
          </Roomy>
        )}
      </div>
      {page === 'thing' && thing !== undefined && (
        <Dock key={thing} slots={channels} maker={maker} onTell={onTell}>
          {unseen.length > 0 && <p className="dress-word">{sentences(tr`用「${gestureName(pose, gesture)}」這個手勢時，看不到${unseen.join(tr`、`)}。`)}</p>}
        </Dock>
      )}
    </>
  );
}

export function ActsWork({ at, onAt, ...work }: { at: ActsAt; onAt(at: ActsAt): void } & WorkProps): React.JSX.Element {
  const { maker, px } = work;
  return (
    <>
      <Roving className="dress-rail" role="tablist" aria-orientation="vertical" aria-label={tr`要改哪個動作`}>
        <button type="button" className="dress-rail-one dress-rail-all" role="tab" aria-selected={at.of === 'nature'} onClick={() => onAt({ ...at, of: 'nature' })}>
          <Sign name="star" size={17} />
          {tr`照個性`}
        </button>
        {SITUATIONS.map((id) => (
          <button key={id} type="button" className="dress-rail-one" role="tab" aria-selected={id === at.of} data-act={id} onClick={() => onAt({ ...at, of: id })}>
            <span className="dress-rail-picture">
              <Little look={maker.settled} piece={{ box: CLOSE, px: px > 100 ? 50 : 42, as: { pose: poseOf(id), gesture: undefined } }} rank={RANK.rail} />
            </span>
            <span className="dress-rail-name">{situationName(id)}</span>
          </button>
        ))}
      </Roving>
      <div className="dress-work">
        {at.of === 'nature' ? (
          <>
            <header className="dress-work-head">
              <h2>{tr`照個性`}</h2>
            </header>
            <Natures {...work} />
          </>
        ) : (
          <One key={at.of} of={at.of} at={at} onAt={onAt} {...work} />
        )}
      </div>
    </>
  );
}
