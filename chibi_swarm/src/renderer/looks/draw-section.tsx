import { useId, useState } from 'react';
import { DRAW_CHANGE_MOST, DRAW_WISH_MOST, DRAW_WORDS_MOST, DRAWINGS_MOST, type KeptDrawing, type Painter } from '../../contracts/drawing.ts';
import type { Dots } from '../../domain/cut-out.ts';
import { DRAW_PROMPT, notDrawnWords } from '../../domain/draw-words.ts';
import { NOT_TAKEN } from '../../domain/look-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { lengthWords } from '../../domain/took-words.ts';
import type { BuiltIn } from '../built-in.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { onWhite, styleSheet, useDrawing, type Drawing } from './drawing.ts';
import { DrawnList } from './drawn-list.tsx';
import { closed, HAND_NAMES, handOf } from './can-do.ts';
import { isTheirs, usePageTrip } from './page-trip.ts';
import { PageGoes } from './page-way.tsx';
import { PainterChoice, Since, WhoCan, type PainterParts } from './painters.tsx';
import { openedFor } from './take-in.ts';
import { stillAt, type HalfMade } from './half-made.ts';
import { took } from './took.ts';
import { TakePicture } from './trial.tsx';
import { tr } from '../../words/tr.ts';

export type DrawSectionProps = PainterParts & {
  drawing: Drawing;
  /** What was drawn before, the newest first. */
  drawings: readonly KeptDrawing[];
  images: BuiltIn | null;
  /** What the person is in the middle of: a picture that takes a while to open is only for the step it was chosen at. */
  half: HalfMade;
  /** No more looks can be made. */
  full: boolean;
  /** Whoever draws is at the poses of a look: one thing at a time. */
  busy: boolean;
  /** What was drawn is to be made a look of; `drawing`: what it is kept as. */
  onUse(dots: Dots, drawing: string | null): void;
  /** False when it was not done. */
  onRemoveDrawing(id: string): Promise<boolean>;
};

/** That one of them is at it, and how long that takes: as long as it took them the last time, or, before there was one, what is usual. */
function goesWords({ vendor, changes }: { readonly vendor: Painter; readonly changes: boolean }): string {
  const last = took.last(changes ? 'change' : 'picture', vendor);
  if (last === null) return changes ? tr`${NAMES[vendor]} 正在照你說的改，通常要一到四分鐘。可以先去做別的事。` : tr`${NAMES[vendor]} 正在畫，通常要一到四分鐘。可以先去做別的事。`;
  return changes ? tr`${NAMES[vendor]} 正在照你說的改，上次花了 ${lengthWords(last)}。可以先去做別的事。` : tr`${NAMES[vendor]} 正在畫，上次花了 ${lengthWords(last)}。可以先去做別的事。`;
}

/** The first of the two ways to a new look: any character, drawn anew in the four's own way by a model of the person's that makes pictures. */
export function DrawSection({ drawing, drawings, images, half, vendors, allowances, trip, full, busy, onSetup, onUse, onRemoveDrawing }: DrawSectionProps): React.JSX.Element {
  const { character, vendor: chosen, wish, prompt, change, doing, came, not } = useDrawing(drawing);
  const [whole, setWhole] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [field, changing] = [useId(), useId()];
  /** Nothing of one's own: the app's words are sent. */
  const usual = prompt.trim() === '' || prompt === DRAW_PROMPT;
  const ready = handOf(chosen, { vendors, allowances });
  const hand = doing === null ? ready : doing.onPage ? 'gemini-web' : doing.vendor;
  const waits = isTheirs(usePageTrip(trip));
  /** Who is at it this moment. */
  const at = doing === null || (doing.onPage && waits) ? null : doing.vendor;
  const crowded = drawings.length >= DRAWINGS_MOST;
  const cannot = character === null || images === null || busy || crowded;
  const inTheWay = busy ? tr`正在畫造型的動作，等它畫完，或先按「停下來」` : crowded ? tr`「畫過的」已經有 ${DRAWINGS_MOST} 張，先刪掉幾張` : null;
  /** The one that is here was changed from this one, which is still kept. */
  const was = drawings.find(({ id }) => id === came?.before);
  const begin = (): void => {
    setWhy(null);
    if (hand !== null && images !== null) void drawing.begin(hand, () => styleSheet(images));
  };
  const next = (): void => {
    setWhy(null);
    drawing.take(null);
  };
  const open = (one: KeptDrawing): void => {
    setWhy(null);
    void drawing.open(one).then((how) => how === 'unreadable' && setWhy(NOT_TAKEN.unreadable));
  };
  // On the page on the web it is told below how it goes.
  const goes = doing === null || doing.onPage ? null : goesWords(doing);
  return (
    <section className="look-draw" aria-label={tr`把角色變成我們的畫風`}>
      {/* Read out once as it begins, not again at every second, and once more when the picture is there. It stays on the page, or what is new in it would not be told. */}
      <span className="only-heard" role="status">
        {goes ?? (doing !== null || came === null || not !== null ? '' : came.changed ? tr`${NAMES[came.vendor]} 改好了，圖在上面。` : tr`${NAMES[came.vendor]} 畫的圖在上面。`)}
      </span>
      <h3>{tr`把角色變成我們的畫風`}</h3>
      <p className="look-note">{tr`放一張任何角色的圖，AI 會照 Claude 他們的畫風先畫一張。喜歡了，再決定要畫多少動作。用的是你自己的額度。`}</p>
      {character === null ? (
        <TakePicture
          label={tr`放一張角色圖`}
          half={half}
          says={tr`也可以拖進來，或按 Ctrl＋V 貼上。動畫角色、吉祥物、寵物、玩具都可以。`}
          onDots={(dots) => {
            setWhy(null);
            void onWhite(dots)
              .catch(() => null)
              .then((given) => (given === null ? setWhy(NOT_TAKEN.unreadable) : drawing.take(given)));
          }}
        />
      ) : (
        <div className="look-draw-two">
          <figure>
            <img src={character.src} alt={tr`你放的角色圖`} />
            <figcaption>
              {tr`你放的圖`}
              {doing === null && (
                <button type="button" className="look-link" onClick={next}>
                  {tr`換一張`}
                </button>
              )}
            </figcaption>
          </figure>
          <span className="look-draw-to" aria-hidden="true">
            →
          </span>
          <figure>
            {came !== null ? (
              <span className="look-draw-came" data-doing={at === null ? undefined : ''}>
                <img src={came.src} alt={tr`畫好的圖`} />
                {at !== null && (
                  <span className="look-draw-over">
                    <HeadPicture vendor={at} size="toolbar" />
                    {tr`正在改…`}
                  </span>
                )}
              </span>
            ) : (
              <span className="look-draw-none" data-doing={at === null ? undefined : ''}>
                {at !== null && <HeadPicture vendor={at} size="toolbar" />}
                {at === null ? tr`畫好會出現在這裡` : tr`正在畫…`}
              </span>
            )}
            <figcaption>
              {came === null ? tr`我們的畫風` : tr`${NAMES[came.vendor]} 畫的`}
              {came !== null && doing === null && was !== undefined && (
                <button type="button" className="look-link" title={came.id === null ? tr`改過的這張沒有存下來，回去以後就拿不回來了` : tr`改過的這張也留在下面「畫過的」`} onClick={() => open(was)}>
                  {tr`回到改之前`}
                </button>
              )}
              {came !== null && doing === null && (
                <button type="button" className="look-link" title={came.id === null ? undefined : tr`只從這裡拿開，下面「畫過的」還有`} onClick={drawing.drop}>
                  {tr`移除`}
                </button>
              )}
            </figcaption>
          </figure>
        </div>
      )}
      {/* What goes on, and what can be done with what came of it, stands right under the two pictures. */}
      {doing?.onPage === true && <PageGoes trip={trip} stops={doing.changes ? tr`不改了` : tr`不畫了`} onStop={drawing.stop} />}
      {doing !== null && !doing.onPage && (
        <div className="look-row">
          <span className="look-draw-doing">
            <span aria-hidden="true">{goes}</span>
            <Since since={doing.since} />
          </span>
          <button type="button" className="btn btn-plain btn-small" onClick={drawing.stop}>
            {doing.changes ? tr`不改了` : tr`不畫了`}
          </button>
        </div>
      )}
      {came !== null && doing === null && (
        <>
          <div className="look-row look-draw-use">
            <button
              type="button"
              className="btn btn-confirm"
              disabled={full}
              onClick={() => {
                setWhy(null);
                void openedFor(stillAt(half), came.file).then((dots) => (typeof dots === 'string' ? setWhy(NOT_TAKEN[dots]) : dots !== null && onUse(dots, came.id)));
              }}
            >
              {tr`喜歡，用這張`}
            </button>
            {ready !== null && (
              <button type="button" className="btn btn-plain" disabled={cannot} onClick={begin}>
                {tr`再畫一次`}
              </button>
            )}
            <button type="button" className="btn btn-plain" onClick={next}>
              {tr`做下一張`}
            </button>
            {full && <span className="look-draw-doing">{tr`造型已經放滿了，先刪掉一個。`}</span>}
          </div>
          {came.id === null && (
            <p className="look-why" role="alert">
              {tr`這張沒有存進「畫過的」，關掉程式就會不見。想留著的話，先做成造型。`}
            </p>
          )}
        </>
      )}
      {came !== null && (
        <div className="look-draw-prompt look-draw-change">
          <label htmlFor={changing}>{tr`想改哪裡？`}</label>
          <textarea id={changing} rows={2} maxLength={DRAW_CHANGE_MOST} placeholder={tr`例如：頭髮再長一點、外套改成藍色、笑得開心一點`} disabled={doing !== null} value={change} onChange={(event) => drawing.say(event.target.value)} />
          {doing === null && ready !== null && (
            <div className="look-row">
              <button
                type="button"
                className="btn btn-confirm btn-small"
                disabled={cannot || change.trim() === ''}
                onClick={() => {
                  setWhy(null);
                  void drawing.alter(ready);
                }}
              >
                {closed(tr`請 ${HAND_NAMES[ready]} 改`)}
              </button>
              <span className="look-draw-doing">{inTheWay ?? (came.id === null ? tr`照上面這張改，沒說到的地方不動。上面這張沒有存下來，改了就拿不回來。` : tr`照上面這張改，沒說到的地方不動。可以一次一次慢慢改，每一張都會留著。`)}</span>
            </div>
          )}
        </div>
      )}
      {(why !== null || not !== null) && (
        <p className="look-why" role="alert">
          {why ?? notDrawnWords(not!, not!.vendor, not!.changes)}
        </p>
      )}
      <h4 className="look-who">{tr`請哪一位畫？`}</h4>
      <PainterChoice hand={hand} task="picture" vendors={vendors} allowances={allowances} trip={trip} disabled={doing !== null} onChoose={drawing.choose} onSetup={onSetup} />
      <label className="look-name look-draw-wish">
        <span>{came === null ? tr`想補充的` : tr`重畫時想補充的`}</span>
        <input type="text" className="template-field" placeholder={tr`可以不寫。例如：改成笑著揮手`} maxLength={DRAW_WISH_MOST} disabled={doing !== null} value={wish} onChange={(event) => drawing.wish(event.target.value)} />
      </label>
      <div className="look-draw-prompt">
        <div className="look-draw-prompt-head">
          <span>{usual ? tr`用預設的提示詞` : tr`用你改過的提示詞`}</span>
          <button type="button" className="look-link" aria-expanded={whole} aria-controls={whole ? field : undefined} onClick={() => setWhole(!whole)}>
            {(whole ? tr`收起來 ▴` : tr`看完整提示詞 ▾`).slice(0, -2)}
            <i aria-hidden="true">{whole ? '▴' : '▾'}</i>
          </button>
        </div>
        {whole && (
          <>
            <textarea id={field} aria-label={tr`完整提示詞`} rows={14} maxLength={DRAW_WORDS_MOST - DRAW_WISH_MOST - 20} spellCheck={false} disabled={doing !== null} value={prompt} onChange={(event) => drawing.ask(event.target.value)} />
            <button type="button" className="look-link" disabled={doing !== null || prompt === DRAW_PROMPT} onClick={() => drawing.ask(DRAW_PROMPT)}>
              {tr`回到預設`}
            </button>
          </>
        )}
      </div>
      {doing !== null ? null : ready === null ? (
        <WhoCan />
      ) : (
        <div className="look-row">
          <button type="button" className={came === null ? 'btn btn-confirm' : 'btn btn-plain'} disabled={cannot} onClick={begin}>
            {closed(came === null ? tr`請 ${HAND_NAMES[ready]} 畫` : tr`請 ${HAND_NAMES[ready]} 再畫一次`)}
          </button>
          {(inTheWay !== null || character === null) && <span className="look-draw-doing">{inTheWay ?? tr`先放一張角色圖`}</span>}
        </div>
      )}
      {drawings.length > 0 && (
        <DrawnList
          drawings={drawings}
          here={came?.id ?? null}
          disabled={doing !== null}
          onOpen={open}
          onRemove={(one) => {
            setWhy(null);
            void onRemoveDrawing(one.id).then((done) => {
              if (!done) setWhy(tr`這次沒有刪掉，再試一次。`);
              // What lies above is gone as well, or it would look as if it were still kept.
              else if (drawing.state().came?.id === one.id) drawing.drop();
            });
          }}
        />
      )}
    </section>
  );
}
