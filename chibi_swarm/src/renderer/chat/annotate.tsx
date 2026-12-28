import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { plainLine } from '../../contracts/plain-text.ts';
import { badgeAt, badgeOf, circleAt, circleFrom, lineOf, movedBy, NO_CIRCLES, remarksOf, undone, withCircle, withMoved, withoutCircle, type Circle, type Point, type Size } from '../../domain/circles.ts';
import type { PictureHere } from './beside.ts';
import type { Attachment } from './chat-room.ts';
import { drawnAnew, holdPicture, sizeFor } from './pictures.ts';
import './annotate.css';
import { tr } from '../../words/tr.ts';

/** The person draws circles on a picture and writes at each what is to be other there (「圈出要改的地方」). */

/** A light line in a dark one: one of the two is seen on any picture. The number stands on the light one, in the dark one. */
const LIGHT = '#FFE14D';
const DARK = '#1F1B2E';
const NUMBERS = 'system-ui, sans-serif';
type Drawn = Omit<Circle, 'id'>;

function Ring({ circle, number, size, held }: { circle: Drawn; number: number; size: Size; held: boolean }): React.JSX.Element {
  const [line, radius, badge] = [lineOf(size), badgeOf(size), badgeAt(circle, size)];
  const { x: cx, y: cy, rx, ry } = circle;
  return (
    <g className={held ? 'circle circle-held' : 'circle'} data-circle={number}>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={DARK} strokeWidth={line * 2} />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={LIGHT} strokeWidth={line} />
      <circle cx={badge.x} cy={badge.y} r={radius} fill={LIGHT} stroke={DARK} strokeWidth={line / 1.5} />
      <text x={badge.x} y={badge.y} dy="0.36em" textAnchor="middle" fontFamily={NUMBERS} fontWeight="700" fontSize={radius * 1.3} fill={DARK}>
        {number}
      </text>
    </g>
  );
}

/** The picture with the circles in it, as it goes out: as they were seen on it. Null: it could not be made. */
async function withCirclesIn(image: HTMLImageElement, size: Size, circles: readonly Circle[]): Promise<Blob | null> {
  const { width, height } = sizeFor(size.width, size.height);
  const canvas = new OffscreenCanvas(width, height);
  const at = canvas.getContext('2d');
  if (at === null) return null;
  at.imageSmoothingQuality = 'high';
  at.scale(width / size.width, height / size.height);
  at.drawImage(image, 0, 0, size.width, size.height);
  const [line, radius] = [lineOf(size), badgeOf(size)];
  circles.forEach((circle, n) => {
    const badge = badgeAt(circle, size);
    for (const [colour, wide] of [[DARK, line * 2], [LIGHT, line]] as const) {
      at.beginPath();
      at.ellipse(circle.x, circle.y, circle.rx, circle.ry, 0, 0, Math.PI * 2);
      [at.strokeStyle, at.lineWidth] = [colour, wide];
      at.stroke();
    }
    at.beginPath();
    at.arc(badge.x, badge.y, radius, 0, Math.PI * 2);
    [at.fillStyle, at.strokeStyle, at.lineWidth] = [LIGHT, DARK, line / 1.5];
    at.fill();
    at.stroke();
    at.fillStyle = DARK;
    at.font = `700 ${radius * 1.3}px ${NUMBERS}`;
    at.textAlign = 'center';
    at.fillText(String(n + 1), badge.x, badge.y + radius * 1.3 * 0.36);
  });
  return canvas.convertToBlob({ type: 'image/png' });
}

/** What the pointer is doing: drawing a new circle, or moving one that is there. */
type Doing = { readonly pointer: number; readonly from: Point; readonly to: Point; readonly holds: Circle | null };

export function Annotate({ picture, onClose, onDone }: { picture: PictureHere; onClose(): void; onDone(drawn: Attachment, words: string): void }): React.JSX.Element {
  const box = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const paper = useRef<SVGSVGElement>(null);
  const fields = useRef(new Map<number, HTMLTextAreaElement>());
  const [size, setSize] = useState<Size | null>(null);
  const [circles, setCircles] = useState(NO_CIRCLES);
  /** What was written at each circle, by its id: one that is taken away and brought back has it again. */
  const [notes, setNotes] = useState<ReadonlyMap<number, string>>(new Map());
  const [doing, setDoing] = useState<Doing | null>(null);
  /** The pointer is over a circle's line or number, where it can be taken hold of. */
  const [over, setOver] = useState(false);
  const [stands, setStands] = useState<'open' | 'leaving' | 'making' | 'failed'>('open');
  useEffect(() => box.current!.showModal(), []);
  // One just drawn is written at next.
  const newest = useRef(circles.next);
  useEffect(() => {
    if (circles.next > newest.current) fields.current.get(circles.next - 1)?.focus();
    newest.current = circles.next;
  }, [circles.next]);

  const pointOf = (event: React.PointerEvent): Point => {
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(paper.current!.getScreenCTM()!.inverse());
    return { x, y };
  };
  /** What comes of it with the pointer there: the circle that is held, moved, or a new one. */
  const made = ({ from, holds }: Doing, to: Point) => ({ moved: holds === null ? null : movedBy(holds, { x: to.x - from.x, y: to.y - from.y }, size!), drawing: holds === null ? circleFrom(from, to, size!) : null });
  const { moved, drawing } = doing === null ? { moved: null, drawing: null } : made(doing, doing.to);
  const seen = circles.now.map((one) => (one.id === moved?.id ? moved : one));
  const letGo = (event: React.PointerEvent): void => {
    if (event.pointerId !== doing?.pointer) return;
    // Where it is let go of, which may be farther than it was last seen.
    const { moved, drawing } = made(doing, pointOf(event));
    if (drawing !== null) setCircles(withCircle(circles, drawing));
    else if (moved !== null && (moved.x !== doing.holds!.x || moved.y !== doing.holds!.y)) setCircles(withMoved(circles, moved));
    setDoing(null);
  };
  const [attaches, undoes] = [useRef<HTMLButtonElement>(null), useRef<HTMLButtonElement>(null)];
  const leave = (): void => (circles.now.length === 0 ? box.current!.close() : setStands('leaving'));
  /** The person stays: they were about to put it to the next message. */
  const stay = (): void => {
    flushSync(() => setStands('open'));
    attaches.current?.focus();
  };
  /** Takes one away. The keyboard goes on at the one that has its place now, or the one before it. */
  const takeAway = (id: number): void => {
    const at = circles.now.findIndex((one) => one.id === id);
    const left = withoutCircle(circles, id);
    flushSync(() => setCircles(left));
    const next = left.now[at] ?? left.now.at(-1);
    (next === undefined ? undoes.current : fields.current.get(next.id))?.focus();
  };
  const attach = async (): Promise<void> => {
    setStands('making');
    const blob = await withCirclesIn(image.current!, size!, circles.now).catch(() => null);
    const drawn = blob === null ? null : await drawnAnew(blob).catch(() => null);
    if (drawn === null) return setStands('failed');
    const id = crypto.randomUUID();
    holdPicture(id, drawn);
    onDone({ is: 'picture', id, ...drawn, name: plainLine(tr`圈過的 ${picture.name}`).slice(0, 200) }, remarksOf(circles.now, notes));
  };
  return (
    <dialog
      ref={box}
      className="circling"
      aria-label={tr`圈出要改的地方`}
      onClose={onClose}
      onCancel={(event) => {
        // While it is made there is nothing to take back: it is there in a moment.
        if (stands === 'making') return event.preventDefault();
        if (circles.now.length === 0 || stands === 'leaving') return;
        event.preventDefault();
        setStands('leaving');
      }}
      onKeyDown={(event) => {
        if (event.key !== 'z' || !event.ctrlKey || event.target instanceof HTMLTextAreaElement) return;
        event.preventDefault();
        setCircles(undone(circles));
      }}
    >
      <div className="circling-picture">
        <img ref={image} src={picture.url} alt={picture.name} hidden onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) => setSize({ width: Math.max(1, width), height: Math.max(1, height) })} />
        {size !== null && (
          <svg
            ref={paper}
            viewBox={`0 0 ${size.width} ${size.height}`}
            role="img"
            aria-label={picture.name}
            className={doing?.holds != null || over ? 'circling-holds' : undefined}
            onPointerDown={(event) => {
              if (doing !== null || event.button !== 0 || stands === 'making') return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const from = pointOf(event);
              setDoing({ pointer: event.pointerId, from, to: from, holds: circleAt(circles.now, from, size) });
            }}
            onPointerMove={(event) => {
              const to = pointOf(event);
              if (doing === null) setOver(circleAt(circles.now, to, size) !== null);
              else if (event.pointerId === doing.pointer) setDoing({ ...doing, to });
            }}
            onPointerUp={letGo}
            onPointerCancel={() => setDoing(null)}
          >
            {/* What can be seen through in it is white, as it is where it is shown large. */}
            <rect width={size.width} height={size.height} fill="#FFFFFF" />
            <image href={picture.url} width={size.width} height={size.height} />
            {seen.map((circle, at) => (
              <Ring key={circle.id} circle={circle} number={at + 1} size={size} held={circle === moved} />
            ))}
            {drawing !== null && <Ring circle={drawing} number={circles.now.length + 1} size={size} held />}
          </svg>
        )}
      </div>
      <div className="circling-side">
        <h2>{tr`圈出要改的地方`}</h2>
        <p className="circling-how">{tr`在圖上按住拖一下，就畫一個圈。拖圈的邊或號碼，可以移到別的地方。原本的圖不會變。`}</p>
        <ol>
          {circles.now.map(({ id }, at) => (
            <li key={id}>
              <b aria-hidden="true">{at + 1}</b>
              <textarea
                ref={(field) => void (field === null ? fields.current.delete(id) : fields.current.set(id, field))}
                rows={2}
                maxLength={1000}
                aria-label={tr`第 ${at + 1} 個圈要改什麼`}
                placeholder={tr`這裡要…`}
                value={notes.get(id) ?? ''}
                onChange={({ target }) => setNotes(new Map(notes).set(id, target.value))}
              />
              <button type="button" className="btn btn-icon" aria-label={tr`拿掉第 ${at + 1} 個圈`} title={tr`拿掉這個圈`} onClick={() => takeAway(id)}>
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" />
                </svg>
              </button>
            </li>
          ))}
        </ol>
        {stands === 'failed' && (
          <p className="talk-note" role="alert">
            {tr`圖沒有做好，再按一次看看。`}
          </p>
        )}
        {stands === 'leaving' ? (
          <div className="circling-row" role="alert">
            <p>{tr`圈好的還沒有附到下一句，不要了嗎？`}</p>
            <button type="button" className="btn btn-plain btn-small" onClick={() => box.current!.close()}>
              {tr`不要了`}
            </button>
            <button type="button" className="btn btn-confirm btn-small" autoFocus onClick={stay}>
              {tr`繼續圈`}
            </button>
          </div>
        ) : (
          <div className="circling-row">
            <button ref={undoes} type="button" className="btn btn-plain btn-small" disabled={circles.before.length === 0} title={tr`回到上一步`} onClick={() => setCircles(undone(circles))}>
              {tr`復原`}
            </button>
            <button type="button" className="btn btn-plain btn-small" disabled={stands === 'making'} onClick={leave}>
              {tr`取消`}
            </button>
            <button ref={attaches} type="button" className="btn btn-confirm btn-small" disabled={circles.now.length === 0 || stands === 'making'} onClick={() => void attach()}>
              {tr`附到下一句`}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
