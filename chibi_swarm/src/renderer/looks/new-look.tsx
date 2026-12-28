import { useEffect, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { AS_IT_CAME, LOOK_NAME_MOST, type FIRST_SLOTS, type Fit, type Look } from '../../contracts/looks.ts';
import { plainLine } from '../../contracts/plain-text.ts';
import { FIRST_PROMPT } from '../../domain/look-words.ts';
import { faceOf, lookPicture, standsAt } from '../../domain/looks.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { BuiltIn } from '../built-in.ts';
import { useCopy } from '../use-copy.ts';
import { DrawSection, type DrawSectionProps } from './draw-section.tsx';
import { useDrawing } from './drawing.ts';
import { exampleOf } from './example.ts';
import { useHalf, type HalfMade, type Way } from './half-made.ts';
import { aroundOf, PoseSquare } from './pose-square.tsx';
import { PosesSection, type PosesSectionProps } from './poses-section.tsx';
import { usePosing } from './posing.ts';
import type { Without } from './take-in.ts';
import { TakePicture, TrialView } from './trial.tsx';
import { tr } from '../../words/tr.ts';

export type FirstSlot = (typeof FIRST_SLOTS)[number];
export type Picture = Without & { readonly fit: Fit };
/** Null when it was not done; else what the look is known by. `drawing`: what the picture is of, where it was drawn for the person. */
export type MakeLook = (name: string, slot: FirstSlot, picture: Picture, vendor: Vendor, drawing: string | null) => Promise<string | null>;

/** The first name of a new one, with a number where that is taken. */
export function nameForNew(looks: readonly Pick<Look, 'name'>[]): string {
  const taken = new Set(looks.map(({ name }) => name));
  for (let i = 1; ; i++) {
    const name = i === 1 ? tr`新造型` : tr`新造型 ${i}`;
    if (!taken.has(name)) return name;
  }
}

/** The way to a new look is the same three steps, whoever drew its picture. */
export const STEPS = [tr`放圖片`, tr`看樣子`, tr`選動作`] as const;
function StepsHead({ at, onBack }: { at: number; onBack?: (() => void) | undefined }): React.JSX.Element {
  return (
    <div className="look-slot-head">
      {onBack !== undefined && (
        <button type="button" className="btn btn-plain btn-small look-back" autoFocus onClick={onBack}>
          {tr`← 回上一頁`}
        </button>
      )}
      <ol className="look-steps" aria-label={tr`做造型的步驟`}>
        {STEPS.map((name, i) => (
          <li key={name} aria-current={i === at ? 'step' : undefined} data-done={i < at ? '' : undefined}>
            <span>{i + 1}</span>
            {name}
          </li>
        ))}
      </ol>
    </div>
  );
}

const FACES: readonly { readonly slot: FirstSlot; readonly name: string }[] = [
  { slot: 'stand@dl', name: tr`朝左` },
  { slot: 'stand@dr', name: tr`朝右` },
];

/** What picture does well as one, and what does not: shown on one of the four. */
const LIKE = [
  { is: 'good', says: tr`從頭到腳都在，站著` },
  { is: 'cut', says: tr`腳被切掉了` },
  { is: 'turned', says: tr`背對著，看不到臉` },
] as const;

export type NewLookProps = Omit<DrawSectionProps, 'images' | 'onUse'> & {
  who: Vendor;
  looks: readonly Look[];
  images: BuiltIn | null;
  half: HalfMade;
  /** Which of the two ways the person took. */
  way: Exclude<Way, 'ask'>;
  onMake: MakeLook;
};

/** Making one, up to where it is worn: a picture that a model of the person's draws first, or one they have; then how it looks, which way it faces and a name. */
export function NewLook({ who, looks, images, half, way, onMake, ...draws }: NewLookProps): React.JSX.Element {
  const [dots, setDots] = useHalf(half, 'dots');
  const [, setPoints] = useHalf(half, 'points');
  const [of, setOf] = useHalf(half, 'drawing');
  const [slot, setSlot] = useHalf(half, 'faces');
  const [offered] = useState(() => nameForNew(looks));
  const [typed, setText] = useHalf(half, 'name');
  const [said, copy] = useCopy();
  const { character } = useDrawing(draws.drawing);
  const text = typed ?? offered;
  const name = plainLine(text).replace(/\s+/g, ' ').trim();
  const another = (): void => {
    setDots(null);
    setPoints([]);
    setOf(null);
  };
  if (dots !== null)
    return (
      <div className="look-new" role="group" aria-label={tr`新造型`}>
        <StepsHead key="trial" at={1} onBack={another} />
        <TrialView dots={dots} half={half} does={tr`做好了，給 ${NAMES[who]} 穿上`} ready={name !== ''} onUse={async (picture) => (await onMake(name, slot, { ...picture, fit: AS_IT_CAME }, who, of)) !== null} onAnother={another}>
          <fieldset className="look-faces">
            <legend>{tr`圖裡的他面向哪一邊？`}</legend>
            {FACES.map((one) => (
              <label key={one.slot}>
                <input type="radio" name="look-faces" checked={slot === one.slot} onChange={() => setSlot(one.slot)} />
                {images !== null && <PoseSquare example={null} own={exampleOf(images, who, one.slot)} />}
                {one.name}
              </label>
            ))}
          </fieldset>
          <label className="look-name">
            <span>{tr`名字`}</span>
            <input type="text" className="template-field" maxLength={LOOK_NAME_MOST} value={text} onFocus={(event) => event.target.select()} onChange={(event) => setText(event.target.value)} />
          </label>
        </TrialView>
      </div>
    );
  return (
    <div className="look-new" role="group" aria-label={tr`新造型`}>
      <StepsHead key={way} at={way === 'draw' && character !== null ? 1 : 0} />
      {way === 'draw' ? (
        <DrawSection
          {...draws}
          images={images}
          half={half}
          onUse={(drawn, kept) => {
            setPoints([]);
            setOf(kept);
            setDots(drawn);
          }}
        />
      ) : (
        <>
          <p className="look-note">{tr`一張站著的全身圖就夠了。其他動作先用它代替，之後想補再補。`}</p>
          <TakePicture label={tr`選一張圖`} half={half} onDots={setDots} />
          {images !== null && (
            <ul className="look-like" aria-label={tr`什麼樣的圖好用`}>
              {LIKE.map(({ is, says }) => (
                <li key={is} data-is={is}>
                  <PoseSquare example={null} own={exampleOf(images, who, is === 'turned' ? 'stand@ul' : 'stand@dl')} />
                  <span>{says}</span>
                </li>
              ))}
            </ul>
          )}
          <section className="look-ask">
            <h4>{tr`還沒有圖？可以請別的 AI 畫`}</h4>
            <p>{tr`複製一段寫好的說明，貼給會畫圖的 AI，再加上你想要的樣子。畫好以後把圖放進來。`}</p>
            <button type="button" className="btn btn-plain btn-small" onClick={() => copy(FIRST_PROMPT)}>
              {said ?? tr`複製這段說明`}
            </button>
          </section>
        </>
      )}
    </div>
  );
}

/** It is made and worn: how much of what the four do it is to do as well, drawn for the person or put in by them, now or some other time. */
export function MadeLook({ who, onOwn, onDone, ...poses }: PosesSectionProps & { who: Vendor; /** They have pictures of the poses themselves. */ onOwn(): void; onDone(): void }): React.JSX.Element {
  const { look } = poses;
  const { run } = usePosing(poses.posing);
  const goes = run?.look === look.id;
  const face = { src: lookPicture(faceOf(look).file), art: standsAt(faceOf(look)) };
  /** The button that led here is gone, and the keyboard with it: so it is here, where it is read out what was made. */
  const made = useRef<HTMLDivElement>(null);
  useEffect(() => made.current?.focus({ preventScroll: true }), []);
  return (
    <div className="look-new" role="group" aria-label={tr`新造型`}>
      <StepsHead at={2} />
      <div ref={made} className="look-made" tabIndex={-1}>
        <PoseSquare example={null} own={face} around={aroundOf([face])} />
        <p>
          <strong role="status">{tr`「${look.name}」做好了，${NAMES[who]} 穿上了！`}</strong>
          <span>{tr`要讓他也會走路、打字、舉手嗎？現在選，或之後再點開他來加都可以。`}</span>
        </p>
      </div>
      <PosesSection {...poses} />
      <div className="look-row">
        {!goes && (
          <button type="button" className="btn btn-plain" onClick={onOwn}>
            {tr`我自己放動作的圖`}
          </button>
        )}
        <button type="button" className="btn btn-plain" onClick={onDone}>
          {goes ? tr`回衣櫃` : tr`先這樣就好`}
        </button>
      </div>
    </div>
  );
}
