import { useEffect, useId, useRef } from 'react';
import type { Allowance, VendorState } from '../../contracts/vendor-state.ts';
import { DRAW_WORDS_MOST, PAGE_PICTURES_MOST, type Shape } from '../../contracts/drawing.ts';
import { offerWords, type PageOffer } from '../../domain/page-picture.ts';
import { tr } from '../../words/tr.ts';
import type { PageTrip } from '../looks/page-trip.ts';
import { PageGoes, PageWays } from '../looks/page-way.tsx';
import { Thumb, type ReadPicture } from './attached.tsx';
import type { Job, NotBegun, PagePictures, PagePicturesState } from './page-picture.ts';
import { turnKey } from './page-picture.ts';
import '../looks/looks.css';
import '../frame/wish-form.css';
import './discussion.css';
import './better-card.css';
import './page-picture-card.css';

/**
 * Under a turn that was to make a picture and could not, for the allowance for pictures is used up: Gemini's page on the
 * web can make it instead. First only a question; then what is to be made, who presses there, and how it goes.
 */

const SHAPES: readonly { readonly shape: Shape; readonly name: string }[] = [
  { shape: '1:1', name: tr`方形 1:1` },
  { shape: '3:4', name: tr`直的 3:4` },
  { shape: '4:3', name: tr`橫的 4:3` },
  { shape: '16:9', name: tr`寬的 16:9` },
];
/** Who is at something of which there is one at a time: the one is waited for. */
export type Others = 'looks' | 'room' | 'piece' | 'chat';
const WAITS: Readonly<Record<Others, string>> = {
  looks: tr`「換造型」正在畫圖或搭角色，一次只能做一件。等那邊好了，這裡就能開始。`,
  room: tr`正在幫你排房間，一次只能做一件。等那邊好了，這裡就能開始。`,
  piece: tr`正在畫房間的家具，一次只能做一件。等那邊好了，這裡就能開始。`,
  chat: tr`另一個對話正在用 Gemini 網頁版畫圖，一次只能畫一張。等那邊好了，這裡就能開始。`,
};
const NOT: Readonly<Record<NotBegun, string>> = {
  'picture-gone': tr`有一張圖已經不在了。先不要帶那張，再按一次「開始畫」。`,
  taken: tr`別的地方剛好也在用 Gemini 網頁版畫圖。等那邊好了再按一次。`,
};

export type PagePictureCardProps = {
  chat: string;
  /** What is offered under the last turn; null: nothing, and only what is under way is shown. */
  offer: PageOffer | null;
  pictures: PagePictures;
  state: PagePicturesState;
  trip: PageTrip;
  others: Others | null;
  vendors: readonly VendorState[];
  allowances: readonly Allowance[];
  read: ReadPicture;
  /** It was put away: the person goes on where they write. */
  onAway(): void;
};

export function PagePictureCard({ chat, offer, pictures, state, trip, ...more }: PagePictureCardProps): React.JSX.Element | null {
  const { job } = state;
  if (job !== null && job.chat === chat) return <UnderWay job={job} pictures={pictures} trip={trip} />;
  if (offer === null) return null;
  if (state.drafts.has(turnKey(chat, offer.turn))) return <Form chat={chat} offer={offer} pictures={pictures} state={state} trip={trip} {...more} />;
  return (
    <section className="talk-card page-picture" aria-label={tr`用 Gemini 網頁版畫`}>
      <p>{offerWords(offer, Date.now())}</p>
      <div className="better-go">
        <button type="button" className="btn btn-confirm btn-small" onClick={() => pictures.open(chat, offer)}>
          {tr`用網頁版畫`}
        </button>
        <Away chat={chat} turn={offer.turn} pictures={pictures} onAway={more.onAway} />
      </div>
    </section>
  );
}

const Away = ({ chat, turn, pictures, onAway }: { turn: number } & Pick<PagePictureCardProps, 'chat' | 'pictures' | 'onAway'>): React.JSX.Element => (
  <button
    type="button"
    className="btn btn-plain btn-small"
    onClick={() => {
      pictures.putAway(chat, turn);
      onAway();
    }}
  >
    {tr`先不用`}
  </button>
);

/** What is to be made, and who presses. Nothing is begun before 「開始畫」. */
function Form({ chat, offer, pictures, state, trip, others, vendors, allowances, read, onAway }: PagePictureCardProps & { offer: PageOffer }): React.JSX.Element {
  const { turn } = offer;
  const id = useId();
  const key = turnKey(chat, turn);
  const { words, shape, goes } = state.drafts.get(key)!;
  const fill = (part: Parameters<PagePictures['fill']>[2]): void => pictures.fill(chat, turn, part);
  const field = useRef<HTMLTextAreaElement>(null);
  // What was pressed to come here is gone: the person goes on with what is to be made. Where the form is only shown again, with the conversation, they are at something else.
  useEffect(() => void ((document.activeElement ?? document.body) === document.body && field.current!.focus({ preventScroll: true })), []);
  const why = others !== null ? WAITS[others] : state.not?.key === key ? NOT[state.not.why] : words.trim() === '' ? tr`先寫要畫什麼` : null;
  return (
    // It is higher than what is seen of the chat: read from its beginning.
    <section className="talk-card page-picture" aria-label={tr`用 Gemini 網頁版畫`} data-stay="">
      <h3>{tr`用 Gemini 網頁版畫`}</h3>
      <p className="page-picture-aside">{tr`按「開始畫」才會動。畫好先給你看，你說可以，才會放進這個對話和專案的 pictures 資料夾。`}</p>
      <h4>
        <label htmlFor={`${id}-words`}>{tr`要畫什麼`}</label>
      </h4>
      <textarea ref={field} id={`${id}-words`} className="wish-field" rows={3} maxLength={DRAW_WORDS_MOST} value={words} onChange={(event) => fill({ words: event.target.value })} />
      <h4 id={`${id}-shape`}>{tr`圖的形狀`}</h4>
      <div className="page-picture-shapes" role="radiogroup" aria-labelledby={`${id}-shape`}>
        {SHAPES.map((one) => (
          <button key={one.shape} type="button" role="radio" aria-checked={one.shape === shape} className="wish-chip" onClick={() => fill({ shape: one.shape })}>
            {one.name}
          </button>
        ))}
      </div>
      {offer.pictures.length > 0 && (
        <>
          <h4 id={`${id}-with`}>{offer.pictures.length > PAGE_PICTURES_MOST ? tr`一起給它看的圖，最多 ${PAGE_PICTURES_MOST} 張` : tr`一起給它看的圖`}</h4>
          <ul className="page-picture-with" aria-labelledby={`${id}-with`}>
            {offer.pictures.map((one) => {
              const isIn = goes.some((other) => other.id === one.id);
              return (
                <li key={one.id}>
                  <Thumb picture={one} read={read} />
                  <label>
                    <input
                      type="checkbox"
                      aria-label={tr`把「${one.name}」一起給它看`}
                      checked={isIn}
                      disabled={!isIn && goes.length >= PAGE_PICTURES_MOST}
                      // In the order they were sent in, whichever was ticked first.
                      onChange={() => fill({ goes: offer.pictures.filter(({ id: other }) => (other === one.id ? !isIn : goes.some((its) => its.id === other))) })}
                    />
                    {tr`帶這張`}
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <h4>{tr`誰去網頁上按`}</h4>
      <PageWays trip={trip} vendors={vendors} allowances={allowances} />
      <div className="better-go">
        <button type="button" className="btn btn-confirm" disabled={others !== null || words.trim() === ''} onClick={() => void pictures.begin(chat, turn)}>
          {tr`開始畫`}
        </button>
        <Away chat={chat} turn={turn} pictures={pictures} onAway={onAway} />
        <span role="status">{why}</span>
      </div>
    </section>
  );
}

const UnderWay = ({ job, pictures, trip }: { job: Job } & Pick<PagePictureCardProps, 'pictures' | 'trip'>): React.JSX.Element => (
  <section className="talk-card page-picture" aria-label={tr`用 Gemini 網頁版畫`}>
    <h3>{tr`用 Gemini 網頁版畫`}</h3>
    {job.stands === 'goes' ? (
      <PageGoes trip={trip} stops={tr`不畫了`} onStop={pictures.stop} />
    ) : (
      <div className="look-page-goes">
        {job.stands === 'saves' ? (
          <p role="status">{tr`正在把圖放進對話…`}</p>
        ) : (
          <>
            <p role="alert">{tr`圖畫好了，但是沒有放進對話。再試一次看看；原來的圖檔也還在你的電腦裡。`}</p>
            <div className="look-row">
              <button type="button" className="btn btn-confirm btn-small" onClick={() => void pictures.again()}>
                {tr`再試一次`}
              </button>
              <button type="button" className="btn btn-plain btn-small" onClick={pictures.stop}>
                {tr`不放了`}
              </button>
            </div>
          </>
        )}
      </div>
    )}
  </section>
);
