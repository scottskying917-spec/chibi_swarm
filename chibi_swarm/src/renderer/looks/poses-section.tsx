import { useEffect, useId, useState } from 'react';
import { LOOK_NATURE_MOST, type Look } from '../../contracts/looks.ts';
import type { NotDrawn } from '../../contracts/drawing.ts';
import { notDrawnWords } from '../../domain/draw-words.ts';
import { slotNames } from '../../domain/look-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { sheetsOf } from '../../domain/pose-sheets.ts';
import { givesWay, howLong, inTheWay, LEVELS, missingOf, natureLine, NATURES, takesUp, type Level } from '../../domain/pose-words.ts';
import { useDrawing, type Drawing } from './drawing.ts';
import { closed, HAND_NAMES, handOf } from './can-do.ts';
import { PageGoes } from './page-way.tsx';
import type { PageTrip } from './page-trip.ts';
import { PainterChoice, Since, WhoCan, type PainterParts } from './painters.tsx';
import { doneNow, usePosing, type Posing, type PosingState } from './posing.ts';
import { lastBy } from './took.ts';
import { sentences, tr } from '../../words/tr.ts';

export type PosesSectionProps = PainterParts & {
  look: Look;
  posing: Posing;
  /** Who draws is chosen once, for this and for drawing a character anew. */
  drawing: Drawing;
  /** False when it was not saved. */
  onNature(nature: string): Promise<boolean>;
  /** Has it do all it can, one after the other, for the person to look at. */
  onCheck(): void;
};

/** What the last run came to, in words. */
export function endedWords({ drawn, missed, why, vendor, until }: NonNullable<PosingState['ended']>): string {
  const kept = drawn === 0 ? '' : tr`畫好的 ${drawn} 張都存好了。`;
  if (why === 'stopped') return sentences(tr`停下來了。`, kept);
  if (why === 'gone') return tr`這個造型已經刪掉了，沒有再畫。`;
  if (why === 'unsaved') return sentences(tr`畫好了，可是存不起來，先停下來。看看磁碟還有沒有空間。`, kept);
  if (why !== null && why !== 'in-a-row') return sentences(notDrawnWords({ why: why as NotDrawn, ...(until !== undefined && { until }) }, vendor), kept);
  if (missed.length === 0) return drawn === 0 ? tr`這些動作都已經有圖了。` : tr`畫好了 ${drawn} 張！不滿意哪一張，點它就能請 AI 重畫。`;
  const whyOf = new Map(missed.map((one) => [one.slot, one.why]));
  const not = sheetsOf([...whyOf.keys()]).map((slots) => tr`${slotNames(slots)}（${inTheWay(slots.map((slot) => whyOf.get(slot)).find((one) => one !== undefined)!)}）`);
  // Refused for what can be told of the picture alone, and not by the person: they may think better of it.
  const isRefused = missed.some((one) => one.why === 'feet' || one.why === 'facing' || one.why === 'still');
  return sentences(why === 'in-a-row' ? tr`連續幾張都沒有畫成，先停下來。過一會兒再畫，或換一位來畫。` : '', kept, tr`還有 ${missed.length} 張沒畫成：${not.join(tr`、`)}。`, isRefused ? tr`再畫一次還是這樣的話，點那一格請 AI 畫，畫出來是什麼樣子都會放進去。` : '');
}

/** What goes on while poses are drawn: which, how far it is, and the way to end it. */
export function Going({ run, of, trip, onStop }: { run: NonNullable<PosingState['run']>; trip: PageTrip; /** The look's name, where it is told of beside another one. */ of?: string; onStop(): void }): React.JSX.Element {
  const now = slotNames(doneNow(run));
  if (run.onPage) {
    return (
      <div className="look-poses-going">
        <p>
          <span role="status">
            {of === undefined ? tr`正在請 Gemini 網頁版畫：${now}` : tr`正在請 Gemini 網頁版畫「${of}」：${now}`}
            {run.slots.length > run.together && tr`（共 ${run.slots.length} 張，前面 ${run.at} 張已經做完）`}
          </span>
        </p>
        {run.slots.length > run.together && <progress max={run.slots.length} value={run.at} aria-label={tr`畫到第幾張`} />}
        <PageGoes trip={trip} stops={tr`停下來`} onStop={onStop} />
      </div>
    );
  }
  return (
    <div className="look-poses-going">
      <p>
        <span role="status">
          {of === undefined ? tr`${NAMES[run.vendor]} 正在畫「${now}」` : tr`${NAMES[run.vendor]} 正在畫「${of}」的「${now}」`}
          {run.slots.length > run.together && (run.together === 1 ? tr`，第 ${run.at + 1} 張，共 ${run.slots.length} 張` : tr`，第 ${run.at + 1} 到 ${run.at + run.together} 張，共 ${run.slots.length} 張`)}
          {run.again && tr`（剛才那張不能用，再畫一次）`}
        </span>
        <Since since={run.since} />
      </p>
      {run.slots.length > run.together && <progress max={run.slots.length} value={run.at} aria-label={tr`畫到第幾張`} />}
      <div className="look-row">
        <button type="button" className="btn btn-plain btn-small" onClick={onStop}>
          {tr`停下來`}
        </button>
        <span className="look-draw-doing">{tr`可以先去做別的事。畫好一張就存一張，關掉程式會停，下次再接著畫。`}</span>
      </div>
    </div>
  );
}

/** Of a look the person made: has a model of theirs draw what it does, as much of it as they like, with the nature they say it has. */
export function PosesSection({ look, posing, drawing, vendors, allowances, trip, onSetup, onNature, onCheck }: PosesSectionProps): React.JSX.Element {
  const { run, ended } = usePosing(posing);
  const { vendor: chosen, doing } = useDrawing(drawing);
  const [level, setLevel] = useState<Level>(() => LEVELS.find((one) => missingOf(one, look).length > 0) ?? LEVELS.at(-1)!);
  const [text, setText] = useState(look.nature ?? '');
  const [unsaved, setUnsaved] = useState(false);
  const field = useId();
  const own = run?.look === look.id ? run : null;
  const came = ended?.look === look.id ? ended : null;
  const hand = run === null ? handOf(chosen, { vendors, allowances }) : run.onPage ? 'gemini-web' : run.vendor;
  const missing = missingOf(level, look);
  const times = sheetsOf(missing).length;
  // Another window's change, or what was saved: shown as it is, unless the person is writing.
  useEffect(() => setText(look.nature ?? ''), [look.nature]);
  const keep = async (words: string): Promise<boolean> => {
    const line = natureLine(words);
    if (line === (look.nature ?? '')) return true;
    const done = await onNature(line).catch(() => false);
    setUnsaved(!done);
    return done;
  };
  const begin = (): void => {
    // Whoever draws is told what is saved: so that is saved first.
    if (hand !== null) void keep(text).then((done) => (done ? posing.begin(look.id, hand, missing, 'missing') : undefined));
  };
  return (
    <section className="look-poses" aria-label={tr`請 AI 畫動作`}>
      <h4>{tr`請 AI 畫「${look.name}」的動作`}</h4>
      <p className="look-note">{tr`照 Claude 他們會做的動作，畫成他的樣子。還沒有圖的動作，先用相近的圖代替。`}</p>
      <div className="look-nature">
        <label htmlFor={field}>{tr`他的個性`}</label>
        <textarea
          id={field}
          rows={2}
          maxLength={LOOK_NATURE_MOST}
          placeholder={tr`寫下他是什麼樣的人，手勢和表情會照著畫。例如：很愛逞強，被誇獎會臉紅`}
          disabled={run !== null}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => void keep(text)}
        />
        <div className="look-natures" role="group" aria-label={tr`現成的個性`}>
          {NATURES.map(({ name, says }) => (
            <button
              key={name}
              type="button"
              className="look-nature-one"
              aria-pressed={natureLine(text) === says}
              disabled={run !== null}
              onClick={() => {
                setText(says);
                void keep(says);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {unsaved && (
          <p className="look-why" role="alert">
            {tr`個性沒有存起來，再試一次。`}
          </p>
        )}
      </div>
      <div className="look-levels" role="radiogroup" aria-label={tr`要畫多少動作`}>
        {LEVELS.map((one) => {
          const left = missingOf(one, look).length;
          return (
            <button key={one.id} type="button" role="radio" aria-checked={one.id === level.id} className="look-level" disabled={run !== null} onClick={() => setLevel(one)}>
              <strong>{one.name}</strong>
              <span>{tr`${one.slots.length} 張・約 ${takesUp(one.slots)}`}</span>
              <small>{one.says}</small>
              <em>{left === 0 ? tr`都有圖了` : left === one.slots.length ? tr`都還沒畫` : tr`還差 ${left} 張`}</em>
            </button>
          );
        })}
      </div>
      {own !== null ? (
        <Going run={own} trip={trip} onStop={posing.stop} />
      ) : (
        <>
          <PainterChoice hand={hand} task="poses" vendors={vendors} allowances={allowances} trip={trip} disabled={run !== null} onChoose={drawing.choose} onSetup={onSetup} />
          {came !== null && (
            <div className="look-poses-came">
              <p role="status">{endedWords(came)}</p>
              {came.drawn > 0 && (
                <button type="button" className="btn btn-confirm btn-small" onClick={onCheck}>
                  {tr`看他演一遍`}
                </button>
              )}
            </div>
          )}
          {hand === null ? (
            <WhoCan />
          ) : (
            <div className="look-row">
              <button type="button" className="btn btn-confirm" disabled={missing.length === 0 || run !== null || doing !== null} onClick={begin}>
                {missing.length === 0 ? tr`都有圖了` : closed(tr`請 ${HAND_NAMES[hand]} 畫 ${missing.length} 張`)}
              </button>
              <span className="look-draw-doing">
                {run !== null
                  ? tr`正在畫另一個造型，等它畫完再換這個`
                  : doing !== null
                    ? tr`正在畫一張新的角色圖，等它畫完再開始`
                    : missing.length === 0
                      ? tr`想重畫哪一張，點下面那一格`
                      : hand === 'gemini-web'
                        ? tr`分 ${times} 趟畫，每一趟要幾分鐘。隨時可以停，畫好的都會留著。`
                        : tr`要畫 ${times} 次，${howLong(times, lastBy('poses', hand))}，用你自己的額度；畫壞的會自動再畫一次，會多用一點。隨時可以停，畫好的都會留著。`}
              </span>
            </div>
          )}
          {hand !== null && run === null && givesWay(look, missing) && <p className="look-note">{tr`走路的四格、打字的 8 隻手（朝左和朝右算同一組）都是整組一起畫。缺了圖的那一組，畫好會整組換掉，你自己放的也會。`}</p>}
        </>
      )}
    </section>
  );
}
