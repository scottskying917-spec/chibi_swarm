import { useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { AppAsk, SetupRow } from '../../contracts/app-api.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { useCopy } from '../use-copy.ts';
import type { SetupSide } from './setup-screens.ts';
import { afterTry, BY_CODE, DOCS, DOES_WORDS, isWaiting, needOf, noStart, STEPS, stepWords, underWay, type NoStart, type SetupStep } from './setup-words.ts';
import { tr } from '../../words/tr.ts';

/** What the person can have done about a vendor's program. */
export type SetupActs = {
  /** Why it could not be begun, if it could not. */
  setUp(vendor: Vendor, does: Extract<AppAsk, { type: 'vendor-setup' }>['does']): Promise<NoStart | null>;
  openPage(url: string): void;
};
/** The same at a seat of the board, from where it is also gone to where all of it is to be seen. */
export type SeatActs = SetupActs & { see(vendor: Vendor): void };

/** Has something begun for one of the four, and remembers at which step that could not be: it is no longer so once there is another one to be done. `failing`: it was just tried elsewhere, and could not. */
function useBegin(vendor: Vendor, step: SetupStep, acts: SetupActs, failing: NoStart | null = null): readonly [string | null, (does: SetupRow['does']) => Promise<void>] {
  const [failed, setFailed] = useState<{ readonly at: SetupStep; readonly words: string } | null>(failing === null ? null : { at: step, words: noStart(failing, 'install') });
  return [failed?.at === step ? failed.words : null, (does) => acts.setUp(vendor, does).then((why) => setFailed(why === null ? null : { at: step, words: noStart(why, does) }))];
}

/** One that could not be put there is tried again. */
const beginWords = (step: SetupStep, does: SetupRow['does']): string => (step === 'failed' || step === 'not-updated' ? tr`再試一次` : DOES_WORDS[does]);

function BeginButton({ vendor, step, begin }: { vendor: Vendor; step: SetupStep; begin(does: SetupRow['does']): void }): React.JSX.Element | null {
  const { does } = STEPS[step];
  if (does === null) return null;
  const words = beginWords(step, does);
  return (
    <button type="button" className={step === 'unsure' || step === 'cut-off' ? 'btn btn-plain' : 'btn btn-confirm'} aria-label={tr`${words} ${NAMES[vendor]}‖按鈕`} onClick={() => begin(does)}>
      {words}
    </button>
  );
}
const Docs = ({ vendor, acts }: { vendor: Vendor; acts: SetupActs }): React.JSX.Element => (
  <button type="button" className="setup-docs" onClick={() => acts.openPage(DOCS[vendor])}>
    {tr`看官方說明`}
  </button>
);

/** Copies what is on a screen. */
function CopyScreen({ words, small = false }: { words(): string; small?: boolean }): React.JSX.Element {
  const [said, copy] = useCopy();
  return (
    <button type="button" className={small ? 'btn btn-plain btn-small' : 'btn btn-plain'} onClick={() => copy(words())}>
      {said ?? tr`複製錯誤`}
    </button>
  );
}

/** A newer one did not get into the old one's place: that is put away, and the old one gone on with. */
const KeepOld = ({ vendor, acts, small = false }: { vendor: Vendor; acts: SetupActs; small?: boolean }): React.JSX.Element => (
  <button type="button" className={small ? 'btn btn-plain btn-small' : 'btn btn-plain'} aria-label={tr`先用原本的 ${NAMES[vendor]}`} onClick={() => void acts.setUp(vendor, 'stop')}>
    {tr`先用原本的`}
  </button>
);

/** What there is to do about one whose screen is looked at: what is on its card is folded away meanwhile. */
export function DrawerActs({ row, step, side, acts, words }: { row: SetupRow; step: SetupStep; side: SetupSide | undefined; acts: SetupActs; words(): string }): React.JSX.Element | null {
  const page = side?.signIn ?? null;
  const { does } = STEPS[step];
  const [failed, begin] = useBegin(row.vendor, step, acts);
  if (row.stands === 'going')
    return step === 'signing-in' && page !== null ? (
      <button type="button" className="btn btn-confirm btn-small" title={new URL(page).hostname} onClick={() => acts.openPage(page)}>
        {tr`打開登入頁`}
      </button>
    ) : null;
  return (
    <span className="setup-say-acts">
      {failed !== null && <span role="alert">{failed}</span>}
      <CopyScreen words={words} small />
      {step === 'not-updated' && <KeepOld vendor={row.vendor} acts={acts} small />}
      {does !== null && (
        <button type="button" className="btn btn-confirm btn-small" onClick={() => begin(does)}>
          {beginWords(step, does)}
        </button>
      )}
    </span>
  );
}

export type CardActsProps = {
  readonly vendor: Vendor;
  readonly step: SetupStep;
  readonly row: SetupRow | undefined;
  readonly side: SetupSide | undefined;
  readonly now: number;
  readonly acts: SetupActs;
  readonly failing: NoStart | null;
  onDetails(): void;
  words(): string;
};
/** What is to be done next for one of the four, in words and with its buttons, on its card. */
export function CardActs({ vendor, step, row, side, now, acts, failing, onDetails, words }: CardActsProps): React.JSX.Element {
  const [failed, begin] = useBegin(vendor, step, acts, failing);
  const going = row?.stands === 'going';
  const need = needOf(step, row, side, now);
  const details = (main: boolean) => (
    <button type="button" className={main ? 'btn btn-confirm' : 'btn btn-plain'} aria-label={tr`看細節：${NAMES[vendor]}`} onClick={onDetails}>
      {tr`看細節`}
    </button>
  );
  const page = side?.signIn ?? null;
  return (
    <>
      <p className="setup-words" role={failed === null ? undefined : 'alert'}>
        {failed ?? (going && isWaiting(step) ? underWay(step, row, side, now) : (afterTry(step, row) ?? stepWords(step, vendor)))}
      </p>
      <div className="setup-acts">
        <BeginButton vendor={vendor} step={step} begin={begin} />
        {going && need !== null && details(true)}
        {going && need === null && step === 'signing-in' && (
          <>
            {page !== null ? (
              <button type="button" className="btn btn-confirm" title={new URL(page).hostname} onClick={() => acts.openPage(page)}>
                {tr`打開登入頁`}
              </button>
            ) : (
              // It ends the one under way, which may still wait for the browser: not the first thing to press.
              <button type="button" className="btn btn-plain" onClick={() => begin(row.does === 'sign-in-code' ? 'sign-in-code' : 'sign-in')}>
                {tr`重新登入`}
              </button>
            )}
            {BY_CODE.includes(vendor) && row.does !== 'sign-in-code' && (
              <button type="button" className="btn btn-plain" onClick={() => begin('sign-in-code')}>
                {DOES_WORDS['sign-in-code']}
              </button>
            )}
          </>
        )}
        {row !== undefined && isWaiting(step) && (
          <div className="setup-row">
            {need === null && details(false)}
            {/* Half of a newer one in its place would be neither: only one that does not get on is to be given up. */}
            {(step !== 'updating' || need !== null) && (
              <button type="button" className="btn btn-plain" aria-label={tr`取消 ${NAMES[vendor]}`} onClick={() => void acts.setUp(vendor, 'stop')}>
                {tr`取消`}
              </button>
            )}
          </div>
        )}
        {row?.stands === 'over' && !isWaiting(step) && (
          <div className="setup-row">
            {details(false)}
            {(step === 'failed' || step === 'not-updated') && <CopyScreen words={words} />}
          </div>
        )}
        {step === 'not-updated' && <KeepOld vendor={vendor} acts={acts} />}
        {step !== 'checking' && !isWaiting(step) && <Docs vendor={vendor} acts={acts} />}
      </div>
    </>
  );
}

/** Its sign-in soon ends (`ending`: when): the button for another one before that. */
export function SignInAgain({ vendor, ending, acts }: { vendor: Vendor; ending: string; acts: SetupActs }): React.JSX.Element {
  const [failed, begin] = useBegin(vendor, 'ready', acts);
  return (
    <>
      <p className="setup-words" role={failed === null ? undefined : 'alert'}>
        {failed ?? tr`登入${ending}，現在就能先換新的。`}
      </p>
      <div className="setup-acts">
        <button type="button" className="btn btn-confirm" aria-label={tr`重新登入 ${NAMES[vendor]}`} onClick={() => void begin('sign-in')}>
          {tr`重新登入`}
        </button>
      </div>
    </>
  );
}

/** There is a newer one of its program: which, and the button that has it take this one's place. */
export function NewerOffer({ vendor, version, newer, step, acts }: { vendor: Vendor; version: string; newer: string; step: SetupStep; acts: SetupActs }): React.JSX.Element {
  const [failed, begin] = useBegin(vendor, step, acts);
  const [busy, setBusy] = useState(false);
  const press = (): void => {
    setBusy(true);
    void begin('update').finally(() => setBusy(false));
  };
  return (
    <div className="setup-newer">
      <p className="setup-words" role={failed === null ? undefined : 'alert'}>
        {failed ?? tr`有新版 ${newer}，你的是 ${version}。`}
      </p>
      <button type="button" className={step === 'ready' ? 'btn btn-confirm' : 'btn btn-plain'} aria-label={tr`更新 ${NAMES[vendor]}`} disabled={busy} onClick={press}>
        {busy ? tr`準備中…` : tr`更新`}
      </button>
    </div>
  );
}

/** The same in the settings of a seat, where there is no room for how it goes on. */
export function SeatStep({ vendor, step, row, acts }: { vendor: Vendor; step: SetupStep; row: SetupRow | undefined; acts: SeatActs }): React.JSX.Element {
  const [failed, begin] = useBegin(vendor, step, acts);
  return (
    <>
      <p className="setup-words" role={failed === null ? undefined : 'alert'}>
        {failed ?? afterTry(step, row) ?? stepWords(step, vendor)}
      </p>
      <div className="setup-acts">
        <BeginButton vendor={vendor} step={step} begin={begin} />
        {isWaiting(step) ? (
          <button type="button" className="btn btn-plain" onClick={() => acts.see(vendor)}>
            {tr`看進度`}
          </button>
        ) : (
          <Docs vendor={vendor} acts={acts} />
        )}
      </div>
    </>
  );
}
