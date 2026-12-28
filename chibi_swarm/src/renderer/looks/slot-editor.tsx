import { useState } from 'react';
import { AS_IT_CAME, ASIDE_MOST, FIRST_SLOTS, HAND_SLOTS, SIZE_LEAST, SIZE_MOST, type Fit, type Look, type LookPicture, type LookSlot } from '../../contracts/looks.ts';
import { shownFor } from '../../domain/head-size.ts';
import { NOT_TAKEN, slotName } from '../../domain/look-words.ts';
import { artOf, faceOf, lookPicture } from '../../domain/looks.ts';
import { acrossOf, howLong, isHand, posePrompt, setOf } from '../../domain/pose-words.ts';
import { fitAcross, handAcross, wideAt } from '../../domain/typing-hands.ts';
import { useCopy } from '../use-copy.ts';
import { useDrawing, type Drawing } from './drawing.ts';
import { useHalf, type HalfMade } from './half-made.ts';
import { closed, HAND_NAMES, handOf } from './can-do.ts';
import { CopyPicture } from './page-way.tsx';
import { BeforePage, WhoCan, type PainterParts } from './painters.tsx';
import { endedWords, Going } from './poses-section.tsx';
import { doneNow, usePosing, type Posing } from './posing.ts';
import { PoseSquare, type InSquare } from './pose-square.tsx';
import { turnedRound, type Without } from './take-in.ts';
import { lastBy } from './took.ts';
import { TakePicture, TrialView } from './trial.tsx';
import { tr } from '../../words/tr.ts';

export type SlotActs = {
  onPut(slot: LookSlot, picture: Without & { readonly fit: Fit; readonly came?: Fit }): Promise<boolean>;
  onFit(slot: LookSlot, fit: Fit): Promise<boolean>;
  onTakeOut(slot: LookSlot): Promise<boolean>;
};

export type SlotDraws = PainterParts & { readonly posing: Posing; readonly drawing: Drawing; /** A character is being drawn anew. */ readonly busy: boolean };

/** Has a model of the person's draw this one picture, or another in its place; and tells how it goes. */
function DrawOne({ look, slot, again, draws }: { look: Look; slot: LookSlot; again: boolean; draws: SlotDraws }): React.JSX.Element {
  const { run, ended } = usePosing(draws.posing);
  const hand = handOf(useDrawing(draws.drawing).vendor, draws);
  const set = setOf(slot);
  const long = howLong(1, lastBy('poses', hand));
  const change = set === null ? again : set.some((one) => look.pictures[one] !== undefined);
  const came = ended !== null && ended.look === look.id && (ended.why !== null || ended.missed.some((one) => one.slot === slot)) ? ended : null;
  if (run !== null && run.look === look.id && doneNow(run).includes(slot)) return <Going run={run} trip={draws.trip} onStop={draws.posing.stop} />;
  if (hand === null) return <WhoCan />;
  return (
    <>
      <div className="look-row">
        <button type="button" className={again ? 'btn btn-plain btn-small' : 'btn btn-confirm'} disabled={run !== null || draws.busy} onClick={() => void draws.posing.begin(look.id, hand, [slot], 'anew')}>
          {closed(
            set === null
              ? again ? tr`請 ${HAND_NAMES[hand]} 重畫` : tr`請 ${HAND_NAMES[hand]} 畫這張`
              : isHand(slot)
                ? change ? tr`請 ${HAND_NAMES[hand]} 重畫這 ${set.length} 隻手` : tr`請 ${HAND_NAMES[hand]} 畫這 ${set.length} 隻手`
                : change ? tr`請 ${HAND_NAMES[hand]} 重畫這四格` : tr`請 ${HAND_NAMES[hand]} 畫這四格`,
          )}
        </button>
        <span className="look-draw-doing">{run !== null || draws.busy ? tr`正在畫別張，等它畫完再試` : !change ? tr`${long}，用你自己的額度` : set === null ? tr`${long}，用你自己的額度。畫好才會換掉現在這張。` : tr`${long}，用你自己的額度。畫好才會換掉現在的。`}</span>
      </div>
      {set !== null && <p className="look-note">{isHand(slot) ? tr`左右手、按下和抬起、兩個方向都一起畫，袖子才會一樣。` : tr`走路的四格一起畫，才會是同一個人在走。`}</p>}
      {acrossOf(look, slot) !== null && <p className="look-note">{again ? tr`會照另一邊那張的手勢和拿的東西畫，兩邊才會一樣。想換手勢的話，到「驗收動作」把兩邊都按「這個不對」，再一起重畫。` : tr`會照另一邊那張的手勢和拿的東西畫，兩邊才會一樣。`}</p>}
      {came !== null && (
        <p className="look-why" role="alert">
          {endedWords(came)}
        </p>
      )}
      {hand === 'gemini-web' && run === null && !draws.busy && <BeforePage vendors={draws.vendors} allowances={draws.allowances} trip={draws.trip} onSetup={draws.onSetup} />}
    </>
  );
}

const OTHER: Readonly<Record<string, string>> = { dl: 'dr', dr: 'dl', ul: 'ur', ur: 'ul' };
/** The same pose the other way round, of a look that has it, and how it is set right there. */
const otherOf = (look: Look, slot: LookSlot): LookPicture | undefined => {
  const at = slot.indexOf('@') + 1;
  if (isHand(slot)) return look.pictures[handAcross(slot)];
  return (look.pictures as Readonly<Record<string, LookPicture | undefined>>)[`${slot.slice(0, at)}${OTHER[slot.slice(at)]}`];
};

/** `none`: where nothing is changed; what is changed is told from there. */
const SLIDERS = [
  { of: 'size', name: tr`大小`, least: SIZE_LEAST, most: SIZE_MOST, step: 0.01, none: 1, says: (at: number) => `${Math.round(at * 100)}%` },
  { of: 'x', name: tr`左右`, least: -ASIDE_MOST, most: ASIDE_MOST, step: 1, none: 0, says: (at: number) => `${at > 0 ? '+' : ''}${Math.round(at)}` },
  { of: 'y', name: tr`上下`, least: -ASIDE_MOST, most: ASIDE_MOST, step: 1, none: 0, says: (at: number) => `${at > 0 ? '+' : ''}${Math.round(at)}` },
] as const;

/** One picture of a look: put in, set right over the app's own of the same pose, changed for another, or taken out. */
export function SlotEditor({ look, slot, example, pattern, half, acts, draws, backTo, onBack }: { /** What the way back goes to. */ backTo: string; draws: SlotDraws; look: Look; half: HalfMade; slot: LookSlot; /** The app's own picture of this pose. */ example: InSquare | null; /** The one to draw it after: whose legs are seen, where it walks. */ pattern: InSquare | null; acts: SlotActs; onBack(): void }): React.JSX.Element {
  const picture = look.pictures[slot];
  const other = otherOf(look, slot);
  const [dots, setDots] = useHalf(half, 'dots');
  const [, setPoints] = useHalf(half, 'points');
  const [another, setAnother] = useHalf(half, 'another');
  /** Goes to choosing a picture (`another`), or to the one there is: nothing of one that was tried stays. */
  const leave = (next: boolean): void => {
    setDots(null);
    setPoints([]);
    setAnother(next);
  };
  /** As it is while a slider is held: saved when it is let go. */
  const [held, setHeld] = useState<Fit | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [said, copy] = useCopy();
  const fit = held ?? picture?.fit ?? AS_IT_CAME;
  const does = (work: Promise<boolean>): Promise<boolean> =>
    work.catch(() => false).then((done) => {
      setUnsaved(!done);
      return done;
    });
  // A pose more is as large as the person has made the one it stands in: what is on its head is there in every pose.
  // A hand lies at the keys, however large the figure is.
  const comes = picture?.fit ?? { ...AS_IT_CAME, size: isHand(slot) ? 1 : faceOf(look).fit.size };
  /** So it came: written wherever it is not as large as its picture, or it would be taken for sized by the person. */
  const cameSo = isHand(slot) ? undefined : picture === undefined ? (comes.size === AS_IT_CAME.size ? undefined : comes) : picture.came;
  const put = async (its: Without): Promise<boolean> => {
    const done = await acts.onPut(slot, { ...its, fit: comes, ...(cameSo !== undefined && { came: cameSo }) });
    if (done) leave(false);
    return done;
  };
  const keep = (next: Fit): void => {
    setHeld(next);
    // It may have been taken up again before this one was saved: then that is what is held.
    void does(acts.onFit(slot, next)).then(() => setHeld((now) => (now === next ? null : now)));
  };
  /** How the one there is was when it came: what the person set themselves is taken back to that. */
  const own = picture?.came ?? AS_IT_CAME;
  /** Set right as the one the other way round is. */
  const across = (its: Fit): Fit => (isHand(slot) ? fitAcross(slot, its) : { ...its, x: -its.x });
  /** Of the four hands that lie at the keys together, those there is no picture of. */
  const absent = isHand(slot) ? HAND_SLOTS.filter((one) => one.endsWith(slot.slice(-3)) && look.pictures[one] === undefined).length : 0;
  /** The picture of the character that goes with the words, as whoever draws for the app is given it. */
  const shown = shownFor(look, slot);
  /** And the pattern: the look's own the other way round, turned over, where it has that. */
  const after = acrossOf(look, slot);
  const isLast = (FIRST_SLOTS as readonly LookSlot[]).includes(slot) && other === undefined;
  return (
    <div className="look-slot" role="group" aria-label={slotName(slot)}>
      <div className="look-slot-head">
        <button type="button" className="btn btn-plain btn-small look-back" autoFocus onClick={dots === null && !another ? onBack : () => leave(false)}>
          ← {dots === null && !another ? backTo : tr`回上一步`}
        </button>
        <h3>{slotName(slot)}</h3>
      </div>
      {absent > 0 && dots === null && <p className="look-note">{tr`朝這個方向的四隻手都有圖，打字時手才會出現。還差 ${absent} 隻。`}</p>}
      {dots !== null ? (
        <TrialView dots={dots} half={half} does={tr`就用這張`} {...(isHand(slot) && { wide: wideAt(slot, comes) })} onUse={put} onAnother={() => leave(true)} />
      ) : picture !== undefined && !another ? (
        <div className="look-slot-set">
          <PoseSquare className="look-slot-stage" around={90} example={example} own={{ src: lookPicture(picture.file), art: artOf(slot, { ...picture, fit }) }} />
          <div>
          <p className="look-note">{isHand(slot) ? tr`後面淡淡的是手在鍵盤上該放的位置，拿它來對大小和位置。` : tr`後面淡淡的是原本的樣子，拿它來對大小和腳的位置。`}</p>
          {SLIDERS.map(({ of, name, least, most, step, none, says }) => (
            <label key={of} className="look-slider" style={{ '--from': (none - least) / (most - least), '--to': (fit[of] - least) / (most - least) } as React.CSSProperties}>
              <span>{name}</span>
              <input
                type="range"
                min={least}
                max={most}
                step={step}
                value={fit[of]}
                onChange={(event) => setHeld({ ...fit, [of]: Number(event.target.value) })}
                onPointerUp={() => held !== null && keep(held)}
                onKeyUp={() => held !== null && keep(held)}
                onBlur={() => held !== null && keep(held)}
              />
              <output>{says(fit[of])}</output>
            </label>
          ))}
          <div className="look-row">
            <button type="button" className="btn btn-plain btn-small" disabled={fit.size === own.size && fit.x === own.x && fit.y === own.y} onClick={() => keep(own)}>
              {tr`重設位置`}
            </button>
            <button type="button" className="btn btn-plain btn-small" onClick={() => setAnother(true)}>
              {tr`換一張`}
            </button>
            <button type="button" className="btn btn-plain btn-small" disabled={isLast} title={isLast ? tr`站著的圖至少要留一張` : undefined} onClick={() => void does(acts.onTakeOut(slot))}>
              {tr`清除這張`}
            </button>
          </div>
          {isLast && <p className="look-note">{tr`站著的圖至少要留一張，其他動作都靠它代替。`}</p>}
          <p className="look-note">{tr`調好會自動存起來。`}</p>
          <DrawOne look={look} slot={slot} again draws={draws} />
          </div>
        </div>
      ) : (
        <>
          {picture === undefined && <DrawOne look={look} slot={slot} again={false} draws={draws} />}
          <TakePicture label={tr`選一張圖`} half={half} onDots={setDots} />
          {other !== undefined && picture === undefined && (
            <div className="look-other">
              <button
                type="button"
                className="btn btn-plain btn-small"
                onClick={() =>
                  void turnedRound(other).then((its) => (its === null ? setUnsaved(true) : void does(acts.onPut(slot, { ...its, fit: across(other.fit), ...(other.came !== undefined && { came: across(other.came) }) }))))
                }
              >
                {tr`把另一邊那張翻過來用`}
              </button>
              <small>{tr`衣服、頭髮的左右也會跟著反過來。`}</small>
            </div>
          )}
          <section className="look-ask">
            <h4>{tr`想自己去別的地方畫？`}</h4>
            <p>{tr`把下面三樣依序貼給會畫圖的 AI（Gemini、ChatGPT 都可以），畫好再放進來。`}</p>
            <div className="look-row">
              {after !== null ? <CopyPicture address={lookPicture(look.pictures[after]!.file)} turned>{tr`① 動作參考圖`}</CopyPicture> : pattern !== null && <CopyPicture address={pattern.src}>{tr`① 動作參考圖`}</CopyPicture>}
              <CopyPicture address={lookPicture(look.pictures[shown.slot]!.file)}>{tr`② 我的角色`}</CopyPicture>
              <button type="button" className="btn btn-plain btn-small" onClick={() => copy(posePrompt(slot, look.nature, { toRight: shown.toRight, across: after !== null }))}>
                {said ?? tr`③ 說明文字`}
              </button>
            </div>
            {after !== null && <p className="look-note">{tr`① 是他自己朝另一邊的那張，翻了面：照著畫，兩邊才會一樣。`}</p>}
          </section>
        </>
      )}
      {unsaved && (
        <p className="look-why" role="alert">
          {NOT_TAKEN.unsaved}
        </p>
      )}
    </div>
  );
}
