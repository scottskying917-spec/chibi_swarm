import { useId, useState } from 'react';
import type { OwnPiece } from '../../contracts/own-pieces.ts';
import type { StyledRoom } from '../../domain/own-room.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { noPieceWords, PIECE_SIZES, PIECE_WISH_MOST, pieceName, type PieceSize } from '../../domain/piece-words.ts';
import { lengthWords } from '../../domain/took-words.ts';
import { sentences, tr } from '../../words/tr.ts';
import { closed, HAND_NAMES, handOf } from '../looks/can-do.ts';
import { isTheirs, usePageTrip } from '../looks/page-trip.ts';
import { PageGoes } from '../looks/page-way.tsx';
import { PainterChoice, Since, WhoCan, type PainterParts } from '../looks/painters.tsx';
import { took } from '../looks/took.ts';
import '../looks/looks.css';
import { isStopped, madeWords, useMaking, WANTED_MOST, type Making, type MakingState } from './making.ts';
import { PieceCard, useDrawn } from './piece-card.tsx';
import { roomArrange } from './room-arrange.ts';

export type OwnPiecesProps = PainterParts & {
  readonly making: Making;
  /** The furniture that was drawn for the person, the newest first. */
  readonly pieces: readonly OwnPiece[];
  /** No more can be kept. */
  readonly full: boolean;
  /** Something else is being drawn or put together: one thing at a time. */
  readonly inTheWay: string | null;
  /** In how many rooms and templates of theirs that one is. */
  uses(id: string): number;
  /** False when it was not done. */
  onRemovePiece(id: string): Promise<boolean>;
};
type Here = { readonly room: StyledRoom; onAdd(kind: string): void };

const SIZE_NAMES: Readonly<Record<PieceSize, string>> = { '1x1': tr`小（1 格）`, '2x1': tr`長（2 格）`, '2x2': tr`大（4 格）`, '3x2': tr`特大（6 格）` };
const SIZES = Object.keys(PIECE_SIZES) as readonly PieceSize[];

/** One that was just drawn: it is in the list already, and here the person says what becomes of it. */
function CameCard({ one, room: { style, room }, making, onAdd, onRemove }: { one: MakingState['came'][number]; making: Making; onRemove(): void } & Here): React.JSX.Element {
  const name = pieceName(one.wish);
  const url = useDrawn(`${style}:${one.id}`, () => roomArrange.card(room, one.id));
  return (
    <li className="made-card" aria-label={name}>
      <span className="made-picture">{url !== null && <img src={url} alt="" draggable={false} />}</span>
      <div className="asked-words">
        <p className="template-name">{name}</p>
        <p>{tr`${NAMES[one.vendor]} 畫好了！喜歡就放進房間，可以拖、可以轉、可以收起來。`}</p>
      </div>
      <div className="look-row">
        <button
          type="button"
          className="btn btn-confirm btn-small"
          onClick={() => {
            making.seen(one.id);
            onAdd(one.id);
          }}
        >
          {tr`放進房間`}
        </button>
        <button
          type="button"
          className="btn btn-plain btn-small"
          title={tr`這件會刪掉，再畫一件新的`}
          onClick={() => {
            const { wish, size, style: as } = one;
            // Only what is sure to be drawn anew is deleted.
            if (making.want([{ wish, size, style: as }])) onRemove();
          }}
        >
          {tr`重畫`}
        </button>
        <button type="button" className="btn btn-plain btn-small" onClick={onRemove}>
          {tr`不要`}
        </button>
      </div>
    </li>
  );
}

/** What is to be drawn, by whom, and how it goes with it. */
function MakeForm({ making, room: { style }, full, inTheWay, onClose, ...painters }: Omit<OwnPiecesProps, 'pieces' | 'uses' | 'onRemovePiece'> & { room: StyledRoom; onClose(): void }): React.JSX.Element {
  const made = useMaking(making);
  const { vendor, next, doing, not } = made;
  const [wish, setWish] = useState('');
  const [size, setSize] = useState<PieceSize>('2x1');
  const field = useId();
  const waits = isTheirs(usePageTrip(painters.trip));
  const ready = handOf(vendor, painters);
  const hand = doing === null ? ready : doing.onPage ? 'gemini-web' : doing.vendor;
  const written = wish.trim() !== '';
  const count = next.length + (written ? 1 : 0);
  const last = doing === null ? null : took.last('piece', doing.vendor);
  const add = (): void => {
    if (!written) return;
    making.want([{ wish, size, style }]);
    setWish('');
  };
  const goes = doing === null || doing.onPage ? null : sentences(last === null ? tr`${NAMES[doing.vendor]} 正在畫「${pieceName(doing.wish)}」，通常要一到三分鐘。` : tr`${NAMES[doing.vendor]} 正在畫「${pieceName(doing.wish)}」，上次花了 ${lengthWords(last)}。`, tr`可以先去做別的事。`);
  return (
    <form
      className="make-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (count === 0 || full) return;
        add();
        // While one is being drawn the others follow by themselves.
        if (doing === null && ready !== null && inTheWay === null) making.begin(ready);
      }}
    >
      <span className="only-heard" role="status">
        {goes ?? ''}
      </span>
      {doing?.onPage === true && <PageGoes trip={painters.trip} stops={tr`不畫了`} onStop={making.stop} />}
      {doing !== null && !doing.onPage && (
        <div className="look-row">
          <span className="look-draw-doing">
            <span aria-hidden="true">{goes}</span>
            <Since since={doing.since} />
          </span>
          <button type="button" className="btn btn-plain btn-small" onClick={making.stop}>
            {tr`不畫了`}
          </button>
        </div>
      )}
      {not !== null && !isStopped(not) && (
        <p className="look-why" role="alert">
          {madeWords(made)}
        </p>
      )}
      {next.length > 0 && (
        <div className="make-next">
          <span>{doing === null ? tr`要畫的：` : tr`接著畫：`}</span>
          <ul>
            {next.map((one, at) => (
              <li key={`${one.style}:${one.wish}`}>
                {one.wish}
                <button type="button" aria-label={tr`不畫「${one.wish}」`} title={tr`不畫這件`} onClick={() => making.leave(at)}>
                  <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <label htmlFor={field}>{next.length > 0 || doing !== null ? tr`還想要什麼家具？` : tr`想要什麼家具？`}</label>
      <input id={field} type="text" className="template-field" autoFocus={next.length === 0 && doing === null} maxLength={PIECE_WISH_MOST} placeholder={tr`例如：放著三塊衝浪板的木架`} disabled={next.length >= WANTED_MOST} value={wish} onChange={(event) => setWish(event.target.value)} />
      {written && (
        <div className="make-sizes" role="radiogroup" aria-label={tr`多大`}>
          {SIZES.map((one) => (
            <button key={one} type="button" role="radio" aria-checked={one === size} onClick={() => setSize(one)}>
              {SIZE_NAMES[one]}
            </button>
          ))}
        </div>
      )}
      {doing === null && (ready === null ? <WhoCan /> : <PainterChoice {...painters} hand={hand} task="piece" disabled={false} onChoose={making.choose} />)}
      <div className="look-row">
        {(doing === null || written) && (
          <button type="submit" className="btn btn-confirm btn-small" disabled={count === 0 || full || (doing === null && (ready === null || inTheWay !== null))}>
            {doing !== null ? tr`排在後面畫` : ready === null ? tr`開始畫` : closed(count > 1 ? tr`請 ${HAND_NAMES[ready]} 畫這 ${count} 件` : tr`請 ${HAND_NAMES[ready]} 畫`)}
          </button>
        )}
        {doing === null && (
          <button type="button" className="btn btn-plain btn-small" onClick={onClose}>
            {tr`收起來`}
          </button>
        )}
      </div>
      <p className="look-note">
        {full ? noPieceWords('full', 'claude') : doing === null && inTheWay !== null ? inTheWay : waits ? '' : sentences(tr`照這個房間的畫風畫，一次畫一件，用的是你自己的畫圖額度。`, tr`只能畫放在地上的家具，畫好會留在這裡，每個房間都能用。`)}
      </p>
    </form>
  );
}

/** The person's own furniture (「自己畫的」): what was drawn for them, and one more to be drawn. */
export function OwnPieces({ pieces, uses, onRemovePiece, room, onAdd, ...form }: OwnPiecesProps & Here): React.JSX.Element {
  const { making } = form;
  const { next, doing, came } = useMaking(making);
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  const isOpen = opened || next.length > 0 || doing !== null;
  const there = came.filter(({ id }) => pieces.some((one) => one.id === id));
  const remove = (id: string): void => {
    setFailed(false);
    void onRemovePiece(id).then((done) => (done ? making.seen(id) : setFailed(true)));
  };
  const goneWords = (id: string): string => {
    const count = uses(id);
    return count === 0 ? tr`刪掉就找不回來了。` : tr`刪掉就找不回來了。有 ${count} 個房間或模板擺著它，那裡的也會不見。`;
  };
  return (
    <section className="piece-group own-pieces">
      <h3>{tr`自己畫的`}</h3>
      {there.length > 0 && (
        <ul className="made-list">
          {there.map((one) => (
            <CameCard key={one.id} one={one} room={room} making={making} onAdd={onAdd} onRemove={() => remove(one.id)} />
          ))}
        </ul>
      )}
      {isOpen && (
        <MakeForm
          {...form}
          room={room}
          onClose={() => {
            for (let at = next.length - 1; at >= 0; at--) making.leave(at);
            setOpened(false);
          }}
        />
      )}
      {failed && (
        <p className="template-why" role="alert">
          {tr`這次沒有刪掉，再試一次。`}
        </p>
      )}
      <ul>
        {!isOpen && (
          <li>
            <button type="button" className="piece-card piece-new" onClick={() => setOpened(true)}>
              <span className="piece-card-picture" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
              <span className="piece-card-name">{tr`請 AI 畫一件`}</span>
            </button>
          </li>
        )}
        {pieces
          .filter(({ id }) => !there.some((one) => one.id === id))
          .map(({ id, name }) => (
            <PieceCard key={id} style={room.style} room={room.room} id={id} name={name} onAdd={() => onAdd(id)} remove={{ says: goneWords(id), does: () => remove(id) }} />
          ))}
      </ul>
    </section>
  );
}
