import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import type { HookRow, SetupRow } from '../../contracts/app-api.ts';
import type { VendorState } from '../../contracts/vendor-state.ts';
import { BEGIN_LEAST, usable } from '../../domain/board.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { Theme } from '../../domain/prefs.ts';
import { BoardScene } from '../board/board-scene.tsx';
import { PosePicture } from '../looks/dressed.tsx';
import { useOutside, type OnHook } from './outside.tsx';
import { CardActs, NewerOffer, SignInAgain, type SetupActs } from './setup-acts.tsx';
import { SetupDrawer } from './setup-drawer.tsx';
import type { SetupScreens, SetupSide } from './setup-screens.ts';
import { ACCOUNTS, endsSoon, isWaiting, MARK_WORDS, MARKS, needOf, NEEDS, readyWords, STEPS, stepOf, updatedWords, type Mark, type NoStart, type SetupStep } from './setup-words.ts';
import { useClock } from './use-clock.ts';
import { useGone } from './use-gone.ts';
import { Waving } from './waving.tsx';
import { Languages, type LanguagesProps } from '../frame/settings-menu.tsx';
import './setup.css';
import { tr } from '../../words/tr.ts';

/** Where on the board the person was: at `seat`, and for whom they came, for whom nothing could be begun, and why, when `failed`. */
export type FromBoard = { readonly seat: string | null; readonly vendor: Vendor | null; readonly failed: NoStart | null };

/**
 * Getting the four ready: a card each, with how far it is and the one thing to do next. It is the first thing a new
 * person sees, and is there again from the menu. `first`: nothing has been set up yet, so it leads on to the board
 * once enough of them are ready.
 */
export type SetupPageProps = {
  readonly first: boolean;
  /** The person came from the board, and goes back there. */
  readonly from?: FromBoard | null;
  readonly vendors: readonly VendorState[];
  readonly setups: readonly SetupRow[];
  /** How each stands that is to tell the app what it does in the person's own windows. */
  readonly hooks: readonly HookRow[];
  readonly onHook: OnHook;
  /** The screens of what is under way, and what is to be told from them. */
  readonly screens: SetupScreens;
  readonly sides: ReadonlyMap<string, SetupSide>;
  readonly acts: SetupActs;
  /** In which language all is said: at the first start it is Windows' own, and may be another than the person reads. */
  readonly languages: LanguagesProps;
  /** The four are being looked at just now. */
  readonly looking: boolean;
  readonly theme: Theme;
  /** Whether what moves for the look of it moves. */
  readonly moves: boolean;
  /** False: the page could not be opened. */
  openLink(url: string): Promise<boolean>;
  onLook(): void;
  onBoard(): void;
  /** To the first steps, and back here after them. */
  onLearn(): void;
  /** Back to the office. */
  onClose(): void;
};

/** How high the four stand on their cards, and how long each begins to wave after the one before. */
const TALL = 156;
const ONE_BY_ONE = 350;

const MARK_SIGNS: Readonly<Record<Mark, (which: number) => string>> = { done: () => '✓', now: () => '', bad: () => '!', todo: (which) => String(which + 1) };
/** The two things there are to do for one of them, and how each stands. */
const Steps = ({ marks }: { marks: readonly [Mark, Mark] }): React.JSX.Element => (
  <ol className="setup-steps">
    {([tr`安裝程式`, tr`登入帳號`] as const).map((words, i) => (
      <li key={words} data-mark={marks[i]} aria-label={tr`${words}：${MARK_WORDS[marks[i]!]}`}>
        <span aria-hidden="true">{MARK_SIGNS[marks[i]!](i)}</span>
        {words}
      </li>
    ))}
  </ol>
);

type CardProps = { readonly vendor: Vendor; readonly step: SetupStep; readonly row: SetupRow | undefined; readonly side: SetupSide | undefined; readonly now: number; readonly state: VendorState | undefined; readonly acts: SetupActs; readonly from: FromBoard | null; readonly first: boolean; readonly moves: boolean; /** What is said of the newer one that has just taken its place. */ readonly updated: string | undefined; onDetails(): void; words(): string };
function SetupCard({ vendor, step, row, side, now, state, acts, from, first, moves, updated, onDetails, words }: CardProps): React.JSX.Element {
  const need = needOf(step, row, side, now);
  const { chip, pose } = need === null ? STEPS[step] : NEEDS[need];
  const marks = MARKS[step];
  const ending = state === undefined ? null : endsSoon(state, now);
  const own = useRef<HTMLLIElement>(null);
  const cameFor = from?.vendor === vendor;
  const changes = step === 'updating' || step === 'not-updated';
  // The button that led here is gone, and what was pressed goes on in this card.
  useEffect(() => {
    if (cameFor) own.current?.focus();
  }, [cameFor]);
  return (
    <li ref={own} className={`setup-card vendor-${vendor}`} data-step={step} data-need={need ?? undefined} data-came-for={cameFor ? '' : undefined} tabIndex={cameFor ? -1 : undefined}>
      <div className="setup-stage">
        {pose === 'wave' ? <Waving vendor={vendor} tall={TALL} moves={moves} wait={VENDORS.indexOf(vendor) * ONE_BY_ONE} /> : <PosePicture key={pose} vendor={vendor} pose={pose} />}
        {step === 'missing' && (
          <span className="setup-zzz" aria-hidden="true">
            Zzz
          </span>
        )}
      </div>
      <h2>{NAMES[vendor]}</h2>
      <p className="setup-chip" data-blinks={step === 'checking' || (isWaiting(step) && need === null) ? '' : undefined} aria-live="polite">
        {chip}
      </p>
      {marks !== null ? <Steps marks={marks} /> : <p className="setup-account">{!changes ? tr`需要：${ACCOUNTS[vendor]}` : state?.newer === undefined ? '' : `${state.version ?? tr`？`} → ${state.newer}`}</p>}
      {(step === 'installing' || step === 'updating') && (
        <div className="setup-bar" aria-hidden="true">
          <i />
        </div>
      )}
      {step === 'ready' && ending !== null ? (
        <SignInAgain vendor={vendor} ending={ending} acts={acts} />
      ) : step === 'ready' ? (
        <p className="setup-words">
          {readyWords(state!, first, updated).map((words) => (
            <span key={words} className="setup-sentence">
              {words}
            </span>
          ))}
        </p>
      ) : (
        <CardActs vendor={vendor} step={step} row={row} side={side} now={now} acts={acts} failing={cameFor ? from.failed : null} onDetails={onDetails} words={words} />
      )}
      {!first && row === undefined && state?.newer !== undefined && state.version !== null && step !== 'checking' && <NewerOffer vendor={vendor} version={state.version} newer={state.newer} step={step} acts={acts} />}
    </li>
  );
}

/** How many more are needed, in words. */
export function missingWords(vendors: readonly VendorState[]): string | null {
  const more = BEGIN_LEAST - vendors.filter(usable).length;
  return more > 0 ? tr`還差 ${more} 家` : null;
}

/** Whose screen is shown. One that asks something, has a code to show, or puts a newer one in its place shows itself once, unless the person is at another one. */
function useDetails(setups: readonly SetupRow[], calls: readonly SetupRow[]): readonly [SetupRow | undefined, (vendor: Vendor | null) => void] {
  const [open, setOpen] = useState<Vendor | null>(null);
  const shown = setups.find((row) => row.vendor === open);
  const called = calls.map((row) => row.terminal).join(' ');
  const before = useRef('');
  useEffect(() => {
    const fresh = calls.find((row) => !before.current.split(' ').includes(row.terminal));
    before.current = called;
    if (fresh !== undefined && shown === undefined) setOpen(fresh.vendor);
  }, [called]);
  const isGone = open !== null && shown === undefined;
  useEffect(() => {
    if (isGone) setOpen(null);
  }, [isGone]);
  return [shown, setOpen];
}

export function SetupPage({ first, from = null, vendors, setups, hooks, onHook, screens, sides, acts, languages, looking, theme, moves, openLink, onLook, onBoard, onLearn, onClose }: SetupPageProps): React.JSX.Element {
  const more = missingWords(vendors);
  const now = useClock(setups.some((row) => row.stands === 'going'));
  const step = (vendor: Vendor) => stepOf(vendor, vendors, setups, sides);
  const [details, setDetails] = useDetails(setups, setups.filter((row) => row.stands === 'going' && (row.does === 'sign-in-code' || row.does === 'update' || needOf(step(row.vendor), row, sides.get(row.terminal), now) === 'asks')));
  const [updated, setUpdated] = useState<Readonly<Partial<Record<Vendor, string>>>>({});
  useGone(setups, (gone) => {
    const words = updatedWords(gone, vendors);
    if (words !== null) setUpdated((others) => ({ ...others, [gone.vendor]: words }));
  });
  const outside = useOutside({ hooks: first ? [] : hooks, vendors, onHook });
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
    if (details !== undefined) setDetails(null);
    else (from === null ? onClose : onBoard)();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => escape(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const look = (
    <button type="button" className="btn btn-frame board-tool" disabled={looking} onClick={onLook}>
      {looking ? tr`檢查中…` : tr`再檢查一次`}
    </button>
  );
  // Back to where they were, however many are ready; else the board is of use only once enough of them are.
  const board = from !== null ? (
    <button type="button" className="btn btn-confirm board-save" onClick={onBoard}>
      {tr`回分工板`}
    </button>
  ) : (
    <button type="button" className="btn btn-confirm board-save" disabled={more !== null} title={more === null ? undefined : tr`至少要 ${BEGIN_LEAST} 家可以用`} onClick={onBoard}>
      {first ? tr`下一步：排分工` : tr`到分工板`}
    </button>
  );
  return (
    <div className="board setup" data-details={details === undefined ? undefined : ''}>
      <header className="board-head">
        {!first && (
          <button type="button" className="btn btn-frame btn-icon board-tool" aria-label={tr`回到辦公室`} title={tr`回到辦公室`} onClick={onClose}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M10 3L5 8l5 5" />
            </svg>
          </button>
        )}
        <h1>{tr`串接 AI`}</h1>
        <span className="board-hint" />
        {first && (
          <div className="setup-language">
            <Languages {...languages} />
          </div>
        )}
        {look}
        {!first && board}
      </header>
      <div className="setup-ground">
        <BoardScene theme={theme} />
        <div className="setup-body">
          <div className="setup-title">
            <strong>{first ? tr`歡迎！先把你的 AI 夥伴叫醒` : tr`你的 AI 夥伴`}</strong>
            <span>{tr`用你自己的帳號登入，有一家可以用就能開始。接兩家以上，他們還能互相討論、互相檢查。`}</span>
            <button type="button" className="setup-learn" onClick={onLearn}>
              {tr`第一次用？先看新手教學`}
            </button>
          </div>
          <ul className="setup-cards">
            {VENDORS.map((vendor) => {
              const row = setups.find((one) => one.vendor === vendor);
              return (
                <SetupCard
                  key={vendor}
                  vendor={vendor}
                  step={step(vendor)}
                  row={row}
                  side={row && sides.get(row.terminal)}
                  now={now}
                  state={vendors.find((one) => one.vendor === vendor)}
                  acts={acts}
                  from={from}
                  first={first}
                  moves={moves}
                  updated={updated[vendor]}
                  onDetails={() => {
                    setDetails(vendor);
                    if (row?.stands === 'going') screens.focus(row.terminal);
                  }}
                  words={() => (row === undefined ? '' : screens.words(row.terminal))}
                />
              );
            })}
          </ul>
          {outside.panel}
          {first && (
            <div className="setup-on">
              <button type="button" className="btn btn-frame" onClick={onClose}>
                {tr`先逛逛辦公室`}
              </button>
              {board}
              <span aria-live="polite">{more === null ? tr`準備好了！` : tr`${more}可以用就能繼續`}</span>
            </div>
          )}
        </div>
        {details !== undefined && <SetupDrawer row={details} rows={setups} vendors={vendors} screens={screens} sides={sides} now={now} acts={acts} openLink={openLink} onTurn={setDetails} onFold={() => setDetails(null)} />}
        {outside.over}
      </div>
    </div>
  );
}
