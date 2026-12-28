import { useEffect, useMemo, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { Look, LookSlot } from '../../contracts/looks.ts';
import type { RoomTemplate } from '../../contracts/office-data.ts';
import { kindsOf, takesOf, type Take } from '../../domain/look-check.ts';
import { NOT_TAKEN, takeName } from '../../domain/look-words.ts';
import { acrossOf, howLong, isBack, isHand } from '../../domain/pose-words.ts';
import { sentences, tr } from '../../words/tr.ts';
import type { BuiltIn } from '../built-in.ts';
import { closed, HAND_NAMES, handOf } from './can-do.ts';
import { CheckStage, type Read } from './check-stage.tsx';
import { useDrawing } from './drawing.ts';
import { makeEven, unevenIn, type Uneven } from './even-heads.ts';
import { behindOf, pictureOf } from './example.ts';
import { useHalf, type HalfMade } from './half-made.ts';
import { PainterChoice, WhoCan } from './painters.tsx';
import { aroundOf, PoseSquare } from './pose-square.tsx';
import { endedWords, Going } from './poses-section.tsx';
import { usePosing } from './posing.ts';
import type { SlotActs, SlotDraws } from './slot-editor.tsx';
import { lastBy } from './took.ts';

/** What was ticked is these pictures, and no other that comes in the place of one of them: what was drawn anew is not ticked any more. */
const fileIn = (slot: LookSlot, file: string): string => `${slot}:${file}`;
const tickOf = (look: Look, take: Take): string => take.map((slot) => fileIn(slot, look.pictures[slot]!.file)).join();

/** Says whether the heads are all as large as that of the one standing, and sets right those that are not. */
type Does = 'nothing' | 'evens' | 'evened';
function Heads({ look, does, left, busy, onEven }: { look: Look; does: Does; /** What was not done, one of them not having been saved. */ left: Uneven | null; busy: boolean; onEven(uneven: Uneven): void }): React.JSX.Element | null {
  /** Null while it is being measured. */
  const [uneven, setUneven] = useState<Uneven | null>(null);
  const now = useRef(look);
  now.current = look;
  const evens = does === 'evens';
  /** Measured anew when a picture is another one or is shown larger or smaller, and not for its name. */
  const pictures = Object.entries(look.pictures).map(([slot, { file, fit }]) => `${slot}${file}${fit.size}`).join();
  useEffect(() => {
    if (evens) return;
    if (left !== null) return setUneven(left);
    let isOver = false;
    setUneven(null);
    void unevenIn(now.current, () => isOver).then((found) => (isOver ? undefined : setUneven(found)));
    return () => void (isOver = true);
  }, [pictures, evens, left]);
  if (evens) return <p className="look-note" role="status">{tr`正在對齊頭的大小…`}</p>;
  if (uneven === null) return <p className="look-note">{tr`正在比對每一張的頭有沒有一樣大…`}</p>;
  const { slots, untold, sized } = uneven;
  // What was left out is said: nobody is to take it for looked at.
  const but = sentences(untold > 0 && tr`有 ${untold} 張比不出來，請你自己看一下。`, sized > 0 && tr`你自己調過大小的 ${sized} 張沒有動。`);
  const all = but === '';
  /** Those from behind have no face to go by: they are compared with one another. */
  const behind = (Object.keys(look.pictures) as LookSlot[]).filter((slot) => isBack(slot) && !isHand(slot)).length > 1 && tr`背面的圖只和背面站著的那張比。`;
  return (
    <>
      {left !== null && <p className="look-why" role="alert">{NOT_TAKEN.unsaved}</p>}
      {slots.size === 0 ? (
        <p className="look-note" role="status">
          {sentences(does === 'evened' ? (all ? tr`對齊好了，每個動作的頭都一樣大。` : tr`對齊好了。`) : all ? tr`每個動作的頭都和站著的時候一樣大。` : tr`比得出來的，頭都和站著的時候一樣大。`, but, behind)}
        </p>
      ) : (
        <div className="look-check-heads">
          <p>{tr`有 ${slots.size} 張的頭和站著的時候不一樣大。`}</p>
          <button type="button" className="btn btn-confirm btn-small" disabled={busy} onClick={() => onEven(uneven)}>
            {tr`幫我對齊`}
          </button>
          <small>{sentences(tr`只調圖的寬和高，不用重畫，也不花額度。`, but)}</small>
        </div>
      )}
    </>
  );
}

/**
 * A look looked at before it is taken as it is: it does all it can, one thing after the other, in a corner of the
 * person's room; they tick what is wrong, and those are drawn anew with one press.
 */
export function CheckLook({ look, at: from, who, room, effects, images, half, draws, onPut, onSlot, onStudio, frame }: { look: Look; /** The one to begin with; else all of them are gone through. */ at?: LookSlot | undefined; who: Vendor; room: RoomTemplate; /** The app is to have its movements. */ effects: boolean; images: BuiltIn | null; half: HalfMade; draws: SlotDraws; onPut: SlotActs['onPut']; onSlot(slot: LookSlot): void; /** Where it was put together, for one that was: it is changed there, and nobody has to draw it. */ onStudio: (() => void) | null; /** Puts the two parts where the page has them: what is played (null: it does nothing yet), and all there is to do about it. */ frame(played: React.ReactNode, rest: React.ReactNode): React.ReactNode }): React.ReactNode {
  const { run, ended } = usePosing(draws.posing);
  const chosen = useDrawing(draws.drawing).vendor;
  const hand = run === null ? handOf(chosen, draws) : null;
  const [ticked, setTicked] = useHalf(half, 'ticked');
  const takes = useMemo(() => takesOf(look), [look]);
  const around = useMemo(() => aroundOf(takes.map((one) => pictureOf(look, one[0]!))), [look, takes]);
  const [first, setFirst] = useState<LookSlot | null>(from ?? null);
  const at = Math.max(0, takes.findIndex((take) => (take as readonly (LookSlot | null)[]).includes(first)));
  const asked = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const still = asked || !effects;
  /** Goes on to the next by itself. */
  const [runs, setRuns] = useState(!still && from === undefined);
  const [isDone, setDone] = useState(false);
  const [does, setDoes] = useState<Does>('nothing');
  const [left, setLeft] = useState<Uneven | null>(null);
  /** Whoever goes on to something else has the rest of the heads left as they are: what is done there is not to be undone from here. */
  const isGone = useRef(false);
  useEffect(() => {
    isGone.current = false;
    return () => void (isGone.current = true);
  }, []);
  const pictures = useRef<Read>(new Map()).current;
  const own = run?.look === look.id ? run : null;
  const came = ended?.look === look.id ? ended : null;
  const take = takes[at];
  const wrong = onStudio === null ? takes.filter((one) => ticked.has(tickOf(look, one))) : [];
  const anew = new Set(wrong.flat());
  const followsOther = [...anew].some((slot) => acrossOf(look, slot, anew) !== null);
  const show = (next: number): void => {
    setRuns(false);
    setDone(false);
    setFirst(takes[(next + takes.length) % takes.length]![0]!);
  };
  const seen = (): void => {
    if (!runs) return;
    if (at + 1 < takes.length) return setFirst(takes[at + 1]![0]!);
    setRuns(false);
    setDone(true);
  };
  const tick = (one: Take): void => {
    const next = new Set(ticked);
    if (!next.delete(tickOf(look, one))) next.add(tickOf(look, one));
    setTicked(next);
  };
  const even = (uneven: Uneven): void => {
    setDoes('evens');
    setLeft(null);
    // It is the same drawing in another file: what was wrong with it still is.
    const changed = (slot: LookSlot, was: string, is: string): void => setTicked(new Set([...half.ticked].map((one) => one.replace(fileIn(slot, was), fileIn(slot, is)))));
    void makeEven(uneven, onPut, { isOver: () => isGone.current, changed })
      .catch(() => uneven)
      .then((rest) => {
        setLeft(rest);
        setDoes(rest === null ? 'evened' : 'nothing');
      });
  };
  const played = take !== undefined && (
    <div className="look-check-played">
      {images !== null && <CheckStage look={look} who={who} room={room} images={images} take={take} moves={runs || !still} pictures={pictures} label={takeName(take)} onSeen={seen} />}
      <p className="look-check-now">
        <strong>{takeName(take)}</strong>
        <small>{tr`第 ${at + 1} 個，共 ${takes.length} 個`}</small>
      </p>
      <div className="look-row look-check-row">
        <button type="button" className="btn btn-frame btn-small" aria-label={tr`上一個動作`} onClick={() => show(at - 1)}>
          ◀
        </button>
        <button
          type="button"
          className="btn btn-frame btn-small"
          onClick={() => {
            if (!runs && isDone) setFirst(takes[0]![0]!);
            setDone(false);
            setRuns(!runs);
          }}
        >
          {runs ? tr`暫停` : isDone ? tr`從頭再演一遍` : tr`繼續演`}
        </button>
        <button type="button" className="btn btn-frame btn-small" aria-label={tr`下一個動作`} onClick={() => show(at + 1)}>
          ▶
        </button>
        {onStudio === null && (
          <button type="button" className="btn btn-small look-check-wrong" aria-pressed={ticked.has(tickOf(look, take))} onClick={() => tick(take)}>
            {tr`✗ 這個不對`}
          </button>
        )}
      </div>
    </div>
  );
  const rest = (
    <div className="look-slot look-check" role="group" aria-label={tr`驗收動作`}>
      {take === undefined ? (
        <p className="look-note">{tr`現在只有站著的圖，先請 AI 畫幾個動作再來看。`}</p>
      ) : (
        <>
          {onStudio !== null && (
            <div className="look-check-heads">
              <p>{tr`想換哪個動作的姿勢、表情或拿的東西，到「改造型」的「動作」裡選。`}</p>
              <button type="button" className="btn btn-confirm btn-small" onClick={onStudio}>
                {tr`改造型`}
              </button>
            </div>
          )}
          {onStudio === null && <p className="look-note">{isDone && wrong.length === 0 ? tr`演完了。都對的話，這樣就好了；看到不對的，按「這個不對」。` : tr`旁邊站著不動的是同一個造型，拿來對照頭和身體的大小。看到不對的，按「這個不對」。`}</p>}
          {/* Those that were drawn here have the same head, all of them. */}
          {(onStudio === null || (look.made?.but.length ?? 0) > 0) && <Heads look={look} does={does} left={left} busy={own !== null} onEven={even} />}
          <ul className="look-check-all" aria-label={tr`全部的動作`}>
            {kindsOf(takes).map(({ name, takes: its }) => (
              <li key={name} style={{ '--takes': its.length } as React.CSSProperties}>
                <span>{name}</span>
                <div>
                  {its.map((one) => (
                    <button key={one[0]} type="button" className="look-check-one" aria-current={one === take ? 'true' : undefined} data-wrong={ticked.has(tickOf(look, one)) ? '' : undefined} aria-label={ticked.has(tickOf(look, one)) ? tr`${takeName(one)}，不對` : takeName(one)} title={takeName(one)} onClick={() => show(takes.indexOf(one))}>
                      {/* The hands are looked at where they are: on the one who types. */}
                      <PoseSquare example={null} own={behindOf(look, one[0]!) ?? pictureOf(look, one[0]!)} around={around} />
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {/* Of a set each picture has a page of its own: one of them by itself would be out of step with the others. */}
          {take.length === 1 ? (
            <button type="button" className="btn btn-plain btn-small look-check-own" onClick={() => onSlot(take[0]!)}>
              {tr`自己調「${takeName(take)}」的大小和位置 ›`}
            </button>
          ) : (
            <p className="look-note look-check-own">{tr`「${takeName(take)}」是好幾張圖輪流播的，這裡不能單獨調。`}</p>
          )}
        </>
      )}
      {own !== null ? (
        <Going run={own} trip={draws.trip} onStop={draws.posing.stop} />
      ) : (
        <>
          {came !== null && (
            <p className="look-poses-came" role="status">
              {endedWords(came)}
            </p>
          )}
          {wrong.length > 0 && (
            <section className="look-check-anew" aria-label={tr`重畫不對的`}>
              <PainterChoice {...draws} hand={hand} task="poses" disabled={run !== null} onChoose={draws.drawing.choose} />
              {hand === null ? (
                run === null && <WhoCan />
              ) : (
                <div className="look-row">
                  <button type="button" className="btn btn-confirm" disabled={draws.busy || does === 'evens'} onClick={() => void draws.posing.begin(look.id, hand, wrong.flat(), 'anew')}>
                    {closed(tr`請 ${HAND_NAMES[hand]} 重畫不對的 ${wrong.length} 個`)}
                  </button>
                  <span className="look-draw-doing">{draws.busy ? tr`正在畫一張新的角色圖，等它畫完再開始` : tr`${howLong(wrong.length, lastBy('poses', hand))}，用你自己的額度。畫好才會換掉現在的。`}</span>
                </div>
              )}
              {followsOther && <p className="look-note">{tr`只有一邊按「這個不對」的，會照另一邊的手勢和拿的東西畫，兩邊才會一樣。想換手勢，就兩邊都按。`}</p>}
              {run !== null && <p className="look-note">{tr`正在畫另一個造型，等它畫完再換這個`}</p>}
            </section>
          )}
        </>
      )}
    </div>
  );
  return frame(played === false ? null : played, rest);
}
