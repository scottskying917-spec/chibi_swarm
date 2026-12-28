import { useEffect, useRef, useState } from 'react';
import { isOfPage } from '../../contracts/drawing.ts';
import { NOT_TAKEN, type NotTaken } from '../../domain/look-words.ts';
import { notOnPageWords } from '../../domain/page-words.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { tr } from '../../words/tr.ts';
import { useCopy } from '../use-copy.ts';
import { cannotDo } from './can-do.ts';
import { tripWaits, usePageTrip, type PageTrip, type Presser } from './page-trip.ts';
import { Since, type PainterParts } from './painters.tsx';
import { copyPicture } from './take-in.ts';

/** Drawing on Gemini's page on the web, as the person sees it: who presses there, what that means, and how it goes. */

const PRESSES: readonly { readonly by: Presser; readonly name: string; readonly says: string }[] = [
  { by: 'claude', name: tr`請 Claude 幫我按`, says: tr`他在你的 Chrome 放圖、送出、下載` },
  { by: 'person', name: tr`我自己按`, says: tr`圖和提示詞都準備好，你貼上去` },
];

/** Who presses there. Shown where that page was chosen, before anything is begun. */
export function PageWays({ trip, vendors, allowances }: Omit<PainterParts, 'onSetup'>): React.JSX.Element {
  const { presser } = usePageTrip(trip);
  const cannot = cannotDo('claude', vendors, allowances);
  const by = cannot === null ? presser : 'person';
  return (
    <div className="look-page">
      <div className="look-page-who" role="radiogroup" aria-label={tr`誰在 Gemini 網頁上按`}>
        {PRESSES.map((one) => (
          <button key={one.by} type="button" role="radio" aria-checked={one.by === by} className="look-page-one" disabled={one.by === 'claude' && cannot !== null} onClick={() => trip.choose(one.by)}>
            <strong>{one.name}</strong>
            <small>{one.by === 'claude' && cannot !== null ? cannot : one.says}</small>
          </button>
        ))}
      </div>
      <ul className="look-page-notes">
        <li>{tr`用的是 Gemini 網頁版的額度，和 App 裡 Gemini 的額度分開算。`}</li>
        {by === 'claude' ? (
          <>
            <li>
              {tr`Chrome 要開著、登入 Gemini，並裝好 Claude 的外掛。`}
              <button type="button" className="look-link" onClick={trip.extension}>
                {tr`外掛在這裡`}
              </button>
            </li>
            <li>{tr`Claude 看得到那一頁，包括旁邊的對話標題，也能按上面的按鈕。別的網站、別的檔案和別的字，App 都不放行。會用掉一點 Claude 的額度。`}</li>
            <li>{tr`Google 的條款禁止用程式自動操作它沒有開放的網頁，Gemini 的對話頁就在其中。請 AI 幫你按算不算，條款沒有寫明；如果算，帳號可能被停用。不放心就選「我自己按」。`}</li>
          </>
        ) : (
          <li>{tr`按「下載」以後，App 會在「下載」資料夾找到新的圖，先給你看過才放進來。`}</li>
        )}
      </ul>
    </div>
  );
}

/** Puts a picture on the clipboard, and says for a moment that it did; `turned`: left for right. */
export function CopyPicture({ address, turned, children }: { address: string; turned?: boolean; children: string }): React.JSX.Element {
  const [said, setSaid] = useState<boolean | null>(null);
  return (
    <button
      type="button"
      className="btn btn-plain btn-small"
      onClick={() =>
        void copyPicture(address, turned).then((done) => {
          setSaid(done);
          setTimeout(() => setSaid(null), 1500);
        })
      }
    >
      {said === null ? children : said ? tr`已複製` : tr`沒複製到`}
    </button>
  );
}

/** A picture that did not come to where it is looked for. */
function GiveFile({ trip }: { trip: PageTrip }): React.JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const [not, setNot] = useState<NotTaken | null>(null);
  return (
    <>
      {not !== null && (
        <span className="look-note" role="alert">
          {NOT_TAKEN[not]}
        </span>
      )}
      <button type="button" className="btn btn-plain btn-small" onClick={() => input.current!.click()}>
        {tr`自己選圖檔`}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file === undefined) return;
          setNot(null);
          void trip.give(file).then(setNot);
        }}
      />
    </>
  );
}

type PageGoesProps = { trip: PageTrip; /** What giving it up is called there. */ stops: string; onStop(): void };
/** How it goes with the one that is under way; and what the person has to say to it. */
export function PageGoes(props: PageGoesProps): React.JSX.Element {
  const state = usePageTrip(props.trip);
  return (
    <>
      {/* It stays on the page through all of it: what comes with its words already in it is not read out. */}
      <span className="only-heard" role="status">
        {state.trip?.found == null ? '' : tripWaits(state)?.words}
      </span>
      <Goes {...props} />
    </>
  );
}
/** The pictures for the page are made ready, or one that came down is put in: that one is finished also where no more is wanted. */
function InHand({ stops, onStop }: Pick<PageGoesProps, 'stops' | 'onStop'>): React.JSX.Element {
  const [ends, setEnds] = useState(false);
  return (
    <div className="look-page-goes">
      <p role="status">{ends ? tr`手上這張做完就停。` : tr`正在準備圖片…`}</p>
      <div className="look-row">
        <button
          type="button"
          className="btn btn-plain btn-small"
          disabled={ends}
          onClick={() => {
            setEnds(true);
            onStop();
          }}
        >
          {stops}
        </button>
      </div>
    </div>
  );
}
function Goes({ trip, stops, onStop }: PageGoesProps): React.JSX.Element {
  const { trip: now } = usePageTrip(trip);
  const [said, copy] = useCopy();
  const card = useRef<HTMLDivElement>(null);
  /** Something is asked of the person: whole in sight, with what there is to press. */
  const asks = now !== null && (now.found !== null || now.not !== null);
  useEffect(() => {
    if (asks) card.current?.scrollIntoView({ block: 'nearest' });
  }, [asks]);
  const end = (
    <button type="button" className="btn btn-plain btn-small" onClick={onStop}>
      {stops}
    </button>
  );
  if (now === null) return <InHand stops={stops} onStop={onStop} />;
  if (now.found !== null)
    return (
      <div ref={card} className="look-page-goes">
        <p className="look-page-asks">{tr`「下載」資料夾裡有一張新的圖，是這張嗎？`}</p>
        <img className="look-page-found" src={now.found.src} alt={tr`剛下載的圖`} onLoad={() => card.current?.scrollIntoView({ block: 'nearest' })} />
        <div className="look-row">
          <button type="button" className="btn btn-confirm btn-small" onClick={() => trip.take()}>
            {tr`是，放進來`}
          </button>
          {now.more && isOfPage(now.found.name) && (
            <button type="button" className="btn btn-plain btn-small" onClick={() => trip.take(true)}>
              {tr`放進來，後面的不用再問`}
            </button>
          )}
          <button type="button" className="btn btn-plain btn-small" onClick={trip.another}>
            {tr`不是這張`}
          </button>
          {end}
        </div>
      </div>
    );
  if (now.not !== null)
    return (
      <div ref={card} className="look-page-goes">
        <p role="alert">{notOnPageWords(now.not)}</p>
        <div className="look-row">
          <button type="button" className="btn btn-confirm btn-small" onClick={() => trip.again('claude')}>
            {tr`再請 Claude 試一次`}
          </button>
          <button type="button" className="btn btn-plain btn-small" onClick={() => trip.again('person')}>
            {tr`我自己按`}
          </button>
          <GiveFile trip={trip} />
          {now.not === 'no-browser' && (
            <button type="button" className="btn btn-plain btn-small" onClick={trip.extension}>
              {tr`看 Claude 的外掛`}
            </button>
          )}
          {end}
        </div>
      </div>
    );
  if (now.by === 'claude')
    return (
      <div className="look-page-goes">
        <p>
          <HeadPicture vendor="claude" size="toolbar" />
          <span>
            <span role="status">{tr`Claude 正在 Gemini 網頁上幫你畫，要幾分鐘。可以去做別的事，先別關掉他開的分頁。`}</span>
            <Since since={now.since} />
          </span>
        </p>
        <div className="look-row">{end}</div>
      </div>
    );
  const [one, two] = now.pictures;
  return (
    <div className="look-page-goes">
      <p role="status">{one === undefined ? tr`照順序做這三步，App 會自己找到下載好的圖。` : tr`照順序做這四步，App 會自己找到下載好的圖。`}</p>
      <ol>
        <li>
          {tr`打開網頁，登入你的帳號。`}
          <button type="button" className="btn btn-plain btn-small" onClick={trip.open}>
            {tr`打開 Gemini 網頁`}
          </button>
        </li>
        {one !== undefined && two === undefined && (
          <li>
            {tr`把圖貼上。`}
            <CopyPicture address={one}>{tr`複製這張圖`}</CopyPicture>
          </li>
        )}
        {one !== undefined && two !== undefined && (
          <li>
            {tr`把兩張圖依序貼上。`}
            <CopyPicture address={one}>{tr`複製圖一`}</CopyPicture>
            <CopyPicture address={two}>{tr`複製圖二`}</CopyPicture>
          </li>
        )}
        <li>
          {tr`貼上提示詞，比例選 ${now.shape}，按送出。`}
          <button type="button" className="btn btn-plain btn-small" onClick={() => copy(now.words)}>
            {said ?? tr`複製提示詞`}
          </button>
        </li>
        <li>{tr`畫好以後，按那張圖的「下載」。`}</li>
      </ol>
      <div className="look-row">
        <GiveFile trip={trip} />
        {end}
      </div>
    </div>
  );
}
