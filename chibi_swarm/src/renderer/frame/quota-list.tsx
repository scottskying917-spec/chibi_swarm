import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { type QuotaEvent, quotaAfter, quotaOpen, type QuotaShow, quotaShowAt, quotaStilled, waitOf } from '../../domain/quota-peek.ts';
import { quotaLeft, quotaMood, quotaPicture, quotaSaid, type QuotaMood } from '../../domain/quota.ts';
import { QUOTA_PICTURES } from './quota-art.ts';
import './quota-list.css';
import { tr } from '../../words/tr.ts';

/**
 * One character's row: whose it is, the name shown, what is left in percent (null: not known), and whether it leads.
 * `short`: said in place of the number, where there is none or it says too little. `span`: before the number, which allowance it is of, when
 * not the five hours. `aside`: in small under the bar. `said`: the row read out, where it says more than the number
 * and the look.
 */
export type QuotaRow = { vendor: Vendor; name: string; left: number | null; lead: boolean; short?: string | null; span?: string; aside?: string | null; said?: string };

/**
 * What is left of each character's allowance, as a list over the room's top left: the rows in the order given (the
 * leader first); whether it has once been open (so that it need not show by itself that it opens), and what to call
 * the first time it is.
 */
export type QuotaListProps = {
  rows: readonly QuotaRow[];
  taught: boolean;
  onTaught(): void;
};

/** The small sign before the number, so that a look is told by more than colour: a star when full, 「!」 when low, 「×」 when empty. */
const SIGNS: Readonly<Partial<Record<QuotaMood | 'none', string>>> = { lively: '✦', poor: '!', out: '×' };

/**
 * A wheel turned over the list zooms the room as it would over the room itself. The list stands over the room's canvas
 * but is not inside it, so the turn does not reach the canvas by itself: it is handed on to the canvas beside the
 * list, where the pointer is.
 */
export function passWheel(event: WheelEvent, list: Element): void {
  list.parentElement?.querySelector('canvas')?.dispatchEvent(new WheelEvent('wheel', event));
}

/**
 * One row: the face in the look of what is left (the drawn picture of that look, or the ordinary head before it is
 * connected), the name with 「主控」 after it for the leader, the number with its sign and a bar
 * filled to it, and the number again in a small pill under the face for when only the faces show. The row is read out
 * as one sentence, which is also its hint; everything in it is hidden from that reading.
 */
function Row({ row }: { row: QuotaRow }) {
  const left = row.left === null ? null : quotaLeft(row.left);
  const mood = left === null ? 'none' : quotaMood(left);
  const picture = mood === 'none' ? null : QUOTA_PICTURES[quotaPicture(row.vendor, mood)];
  const words = row.said ?? quotaSaid(row.vendor, left);
  const said = row.lead ? tr`主控 ${words}` : words;
  const number = row.short ?? (left === null ? '--' : `${row.span ?? ''}${left}%`);
  const sign = SIGNS[mood];
  return (
    <li className={`quota-row vendor-${row.vendor}`} data-mood={mood} aria-label={said} title={said}>
      <span aria-hidden="true" className={picture === null ? 'quota-face quota-stand' : 'quota-face'}>
        <img src={picture ?? `./characters/${row.vendor}/stand.dl.webp`} alt="" draggable={false} />
      </span>
      <span aria-hidden="true" className="quota-info">
        <span className="quota-top">
          <span className="quota-name">{row.name}</span>
          {row.lead && <span className="quota-tag">{tr`主控`}</span>}
          <span className="quota-number" data-words={row.short != null ? '' : undefined}>
            {sign !== undefined && <span className="quota-sign">{sign}</span>}
            {number}
          </span>
        </span>
        <span className="quota-track">{left !== null && <span className="quota-fill" style={{ width: `${left}%` }} />}</span>
        {row.aside != null && <span className="quota-aside">{row.aside}</span>}
      </span>
      <span aria-hidden="true" className="quota-pill" data-words={row.short != null ? '' : undefined}>
        {number}
      </span>
    </li>
  );
}

/** The list drawn as `show` has it (quota-peek.ts), telling `send` what the pointer does on it; `ref` is given the card. */
export type QuotaCardProps = { rows: readonly QuotaRow[]; show: QuotaShow; send(event: QuotaEvent): void; ref?: React.Ref<HTMLDivElement> };

/**
 * The allowances over the room: a small card at its top left with 「額度」 over one row a character, folded to the
 * faces or open (then with 「5 小時」 over the numbers, which they are of), as `show` says, with a faint 「›」 at its right edge while folded to hint that it opens. Nothing in it
 * is to be pressed or takes the keyboard. It takes the pointer only where it is, and hands a wheel turn on to the room.
 */
export function QuotaCard(props: QuotaCardProps): React.JSX.Element {
  const { send } = props;
  const over = (event: React.PointerEvent) => send({ kind: 'over', mouse: event.pointerType === 'mouse', buttons: event.buttons });
  return (
    <div
      ref={props.ref}
      className="quota-list"
      data-open={quotaOpen(props.show)}
      onWheel={(event) => passWheel(event.nativeEvent, event.currentTarget)}
      onPointerEnter={over}
      onPointerMove={over}
      onPointerUp={over}
      onPointerLeave={() => send({ kind: 'leave' })}
      onPointerDown={(event) => send({ kind: 'press', mouse: event.pointerType === 'mouse' })}
    >
      <div className="quota-head">
        <span aria-hidden="true" className="quota-title">
          {tr`額度`}
        </span>
        <span aria-hidden="true" className="quota-of">
          {tr`5 小時`}
        </span>
      </div>
      <ul className="quota-rows" aria-label={tr`額度`}>
        {props.rows.map((row) => (
          <Row key={row.vendor} row={row} />
        ))}
      </ul>
      <span aria-hidden="true" className="quota-mark">
        ›
      </span>
    </div>
  );
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
/** Follows whether the person asked for reduced motion. */
function subscribeMotion(changed: () => void): () => void {
  const query = matchMedia(REDUCED_MOTION);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
}

/** The room's width under which the list is the faces alone and never opens: the same as in quota-list.css. */
export const NARROW_ROOM = 540;

/** Whether the room the list stands over (the box it is in) is narrower than the list needs to open. */
function useNarrow(card: React.RefObject<HTMLDivElement | null>): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const room = card.current?.parentElement;
    if (room == null) return;
    const measure = () => setNarrow(room.clientWidth < NARROW_ROOM);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(room);
    return () => watch.disconnect();
  }, [card]);
  return narrow;
}

/**
 * The list of allowances, opening and folding by itself (quota-peek.ts): moved on by the pointer on it, by a press
 * anywhere else while a tap holds it open, and by the end of each state's wait. The first time ever it shows itself
 * once; the first time it is open, by itself or by the person, it says so through `onTaught`. Over a room too narrow
 * for it to open nothing moves it and no wait runs: the first showing waits until there is room. A wait under way is
 * not begun again by anything but its own state: reduced motion turned on ends a first showing at once.
 */
export function QuotaList(props: QuotaListProps): React.JSX.Element {
  const still = useSyncExternalStore(subscribeMotion, () => matchMedia(REDUCED_MOTION).matches, () => false);
  const [show, setShow] = useState(() => quotaShowAt(props.taught));
  const card = useRef<HTMLDivElement>(null);
  const narrow = useNarrow(card);
  const send = (event: QuotaEvent) => {
    if (!narrow) setShow((now) => quotaAfter(now, event, still, props.taught));
  };
  const timeUp = useEffectEvent((of: QuotaShow) => setShow((now) => (now === of ? quotaAfter(now, { kind: 'time' }, still, props.taught) : now)));
  useEffect(() => {
    const wait = waitOf(show);
    if (wait === null || narrow) return;
    const timer = setTimeout(() => timeUp(show), wait);
    return () => clearTimeout(timer);
  }, [show, narrow]);
  const shut = useEffectEvent(() => setShow(quotaShowAt(props.taught)));
  useEffect(() => {
    if (narrow) shut();
  }, [narrow]);
  useEffect(() => {
    if (still) setShow(quotaStilled);
  }, [still]);
  const taught = useEffectEvent(() => {
    if (!props.taught) props.onTaught();
  });
  const open = quotaOpen(show);
  useEffect(() => {
    if (open) taught();
  }, [open]);
  // Opened by a tap: a press anywhere else folds it.
  const tapped = show === 'tapped';
  useEffect(() => {
    if (!tapped) return;
    const onPress = (event: PointerEvent) => {
      if (!(event.target instanceof Node && card.current?.contains(event.target))) setShow((now) => quotaAfter(now, { kind: 'outside' }, still, props.taught));
    };
    // Heard on the way down, before the room or anything else can keep the press to itself.
    window.addEventListener('pointerdown', onPress, true);
    return () => window.removeEventListener('pointerdown', onPress, true);
  }, [tapped, still, props.taught]);
  return <QuotaCard ref={card} rows={props.rows} show={show} send={send} />;
}
