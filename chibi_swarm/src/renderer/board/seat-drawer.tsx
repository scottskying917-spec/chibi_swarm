import { useEffect, useRef, useState } from 'react';
import { SEATS_MOST, type Board, type Seat } from '../../contracts/board.ts';
import { boardWords, canAskFirst, canBeOwn, canBeTold, canSend, canTalk, DOES_MOST, helperAdded, helperRemoved, helperTold, isFull, isGone, isOwn, NAME_MOST, NEW_HELPER, nextBackup, PICKS_MOST, pickOfVendor, switched, talkAdded, withAsking, withDoes, withOwn, withoutPick, withPick, withTurn } from '../../domain/board-edit.ts';
import { isBlock, leadOf } from '../../domain/board.ts';
import { troubleOf } from '../../domain/meeting.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { TalkSign } from '../frame/talk-sign.tsx';
import type { SeatActs } from '../setup/setup-acts.tsx';
import { ELSEWHERE_WORDS, GONE_WORDS, LOCKED_WORDS, looksElsewhere, OWN_WORDS, pickWords, searchWords, seatShown, vendorAside, type Known } from './board-words.ts';
import { RECOMMENDED } from './model-parts.tsx';
import { PickEditor } from './pick-editor.tsx';
import { TalkSettings } from './talk-settings.tsx';
import { tr } from '../../words/tr.ts';

/** The settings of one block, at the board's right side: who fills the seat, who takes over, and its helpers. */
export type SeatDrawerProps = {
  board: Board;
  seat: Seat;
  known: Known;
  acts: SeatActs;
  /** `words`: it was done in one go, and a button is there to take it back. `run`: more of the same are one step with it, when it is taken back. */
  onEdit(board: Board, words?: string, run?: string): void;
  onOpen(seat: string | null): void;
  /** Someone is at work: the settings are there to be read, and nothing of them is changed. */
  locked?: boolean;
};

const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d={path} />
  </svg>
);
const CROSS = 'M4 4l8 8M12 4l-8 8';

/** A line with a switch at its end, as in the settings of the app. */
function Switch({ label, hint, on, onSwitch }: { label: string; hint: string; on: boolean; onSwitch(on: boolean): void }) {
  return (
    <button type="button" className="setting" role="switch" aria-checked={on} onClick={() => onSwitch(!on)}>
      <span className="setting-words">
        {label}
        <small>{hint}</small>
      </span>
      <span className="setting-switch" aria-hidden="true" />
    </button>
  );
}

/** What the field shows once the board has `value`: what was typed as long as it comes to that, or else the board was changed from elsewhere (「回到最初」, 「復原」) and the field follows. */
export const toldNow = (text: string, value: string, most: number): string => (boardWords(text, most) === value ? text : value);

/** The name of a helper or of one who talks questions over, or what it is for, typed. What is typed is kept as long as it is nothing the board can hold. */
function Told({ label, value, most, begin, onTold }: { label: string; value: string; most: number; begin: boolean; onTold(text: string): void }) {
  const [text, setText] = useState(value);
  const [had, setHad] = useState(value);
  if (had !== value) {
    setHad(value);
    setText(toldNow(text, value, most));
  }
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!begin) return;
    field.current!.focus({ preventScroll: true });
    field.current!.select();
    // Only as it opens: what is typed later is not marked again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const wrong = boardWords(text, most) === null;
  return (
    <label className="drawer-field">
      <span className="drawer-label">{label}</span>
      <input
        ref={field}
        value={text}
        maxLength={most}
        aria-invalid={wrong}
        onChange={(event) => {
          setText(event.target.value);
          onTold(event.target.value);
        }}
        // Left empty: what the board has kept is there again.
        onBlur={() => setText(value)}
      />
      {wrong && <small>{tr`要寫 1 到 ${most} 個字`}</small>}
    </label>
  );
}

/** Those that take over, in their order: each can be changed, moved up or down, and taken out. */
function Backups({ board, seat, known, acts, onRow }: { board: Board; seat: Seat; known: Known; acts: SeatActs; onRow(change: (board: Board) => Board, run?: string): void }) {
  const [changing, setChanging] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  /** How often one was taken hold of: however far it is drawn, that is one change. */
  const drags = useRef(0);
  const list = useRef<HTMLOListElement>(null);
  /** Which of the choices the keyboard was at when another one was picked: the row is a new one then, and the keyboard is put back there. */
  const back = useRef<string | null>(null);
  useEffect(() => {
    const at = back.current;
    back.current = null;
    if (at !== null && document.activeElement === document.body) list.current!.querySelector<HTMLElement>(`${at} [aria-checked="true"]`)?.focus({ preventScroll: true });
  });
  const move = (from: number, to: number, run?: string) => {
    onRow((board) => withTurn(board, seat.id, from, to), run);
    setChanging(null);
  };
  const next = nextBackup(board, seat, known.vendors);
  return (
    <>
      <p className="drawer-label">
        {tr`備用順序`}<small>{tr`不能用的時候，照順序請下一位接手`}</small>
      </p>
      <ol
        ref={list}
        className="backups"
        onPointerMove={(event) => {
          if (dragging === null) return;
          const rows = [...list.current!.children].map((row) => row.getBoundingClientRect());
          const at = rows.findIndex((row) => event.clientY < row.bottom);
          const to = (at < 0 ? rows.length - 1 : at) + 1;
          if (to === dragging) return;
          move(dragging, to, `turn ${seat.id} ${drags.current}`);
          setDragging(to);
        }}
        onPointerUp={() => setDragging(null)}
        onLostPointerCapture={() => setDragging(null)}
      >
        {seat.picks.slice(1).map((pick, i) => {
          const index = i + 1;
          const words = pickWords(pick, known.vendors);
          const aside = vendorAside(pick.vendor, known);
          return (
            <li key={`${pick.vendor} ${pick.model}`} className={`backup vendor-${pick.vendor}`} data-dragged={dragging === index ? '' : undefined}>
              <div className="backup-row">
                <span
                  className="backup-grip"
                  aria-hidden="true"
                  title={tr`按住拖動，換順序`}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    // The list holds the pointer: the row itself is taken out and put in again as it changes places.
                    list.current!.setPointerCapture(event.pointerId);
                    drags.current++;
                    setChanging(null);
                    setDragging(index);
                  }}
                >
                  <Icon path="M3 5h10M3 8h10M3 11h10" />
                </span>
                <button type="button" className="backup-who" aria-expanded={changing === index} aria-label={tr`備用 ${index}：${words}，${aside.whole}，點一下可以換`} title={tr`${aside.whole}，點一下可以換`} onClick={() => setChanging(changing === index ? null : index)}>
                  <HeadPicture vendor={pick.vendor} size="toolbar" />
                  <span>
                    {words}
                    <small>{troubleOf(pick.vendor, known)?.short ?? (isGone(pick, known.vendors) ? GONE_WORDS : looksElsewhere(seat, pick.vendor) ? ELSEWHERE_WORDS : aside.short)}</small>
                  </span>
                </button>
                <button type="button" className="drawer-icon" aria-label={tr`備用 ${index} 往前`} title={tr`往前`} disabled={index === 1} onClick={() => move(index, index - 1)}>
                  <Icon path="M4 10l4-4 4 4" />
                </button>
                <button type="button" className="drawer-icon" aria-label={tr`備用 ${index} 往後`} title={tr`往後`} disabled={index === seat.picks.length - 1} onClick={() => move(index, index + 1)}>
                  <Icon path="M4 6l4 4 4-4" />
                </button>
                <button
                  type="button"
                  className="drawer-icon"
                  aria-label={tr`拿掉備用 ${index}`}
                  title={tr`拿掉`}
                  onClick={() => {
                    onRow((board) => withoutPick(board, seat.id, index));
                    setChanging(null);
                  }}
                >
                  <Icon path={CROSS} />
                </button>
              </div>
              {changing === index && (
                <PickEditor
                  board={board}
                  seat={seat}
                  index={index}
                  known={known}
                  acts={acts}
                  onPick={(one) => {
                    back.current = one.vendor === pick.vendor ? '.pick-models' : '.pick-vendors';
                    onRow((board) => withPick(board, seat.id, index, one));
                  }}
                />
              )}
            </li>
          );
        })}
      </ol>
      {seat.picks.length < PICKS_MOST && (
        <button
          type="button"
          className="drawer-add"
          disabled={next === null}
          onClick={() => {
            onRow((board) => withPick(board, seat.id, seat.picks.length, next!));
            setChanging(seat.picks.length);
          }}
        >
          {tr`＋ 新增備用`}
        </button>
      )}
    </>
  );
}

/** Whether the leading one does this part itself or another model does. */
function OwnChoice({ board, seat, known, onRow }: { board: Board; seat: Seat; known: Known; onRow(change: (board: Board) => Board): void }) {
  const own = seat.picks.length === 0;
  const lead = leadOf(board).picks[0]!;
  const other = pickOfVendor(board, seat, 0, lead.vendor, known.vendors) ?? lead;
  return (
    <div className="own" role="radiogroup" aria-label={tr`由誰來做`}>
      <button type="button" className="setting-choice" role="radio" aria-checked={own} onClick={() => onRow((board) => withOwn(board, seat.id))}>
        {OWN_WORDS}
        <span className="pick-aside">{RECOMMENDED}</span>
      </button>
      <button type="button" className="setting-choice" role="radio" aria-checked={!own} onClick={() => own && onRow((board) => withPick(board, seat.id, 0, other))}>
        {tr`請別的模型做`}
      </button>
    </div>
  );
}

export function SeatDrawer({ board, seat, known, acts, onEdit, onOpen, locked = false }: SeatDrawerProps): React.JSX.Element {
  const card = useRef<HTMLElement>(null);
  // Opened: the keyboard goes on from here.
  useEffect(() => {
    if (!card.current!.contains(document.activeElement)) card.current!.focus({ preventScroll: true });
  }, []);
  const { who } = seatShown(board, seat, known);
  const isTalk = seat.kind === 'talk';
  const block = seat.kind === 'voice' ? board.seats.find((one) => one.id === seat.under) : undefined;
  const onRow = (change: (board: Board) => Board, run?: string) => onEdit(change(board), undefined, run);
  const search = searchWords(seat);
  const add = () => {
    const added = helperAdded(board, seat.id);
    onEdit(added.board);
    onOpen(added.id);
  };
  const talk = () => {
    const changed = talkAdded(board);
    onEdit(changed);
    onOpen(changed.seats.find((one) => one.kind === 'talk')!.id);
  };
  const edit = (changed: Board, words?: string) => {
    onEdit(changed, words);
    // One was taken out, and the button that was pressed with it.
    if (words !== undefined) card.current!.focus({ preventScroll: true });
  };
  return (
    <aside ref={card} className="drawer" aria-label={tr`${seat.name}的設定`} tabIndex={-1}>
      <header className={who !== null ? `drawer-head vendor-${who}` : isTalk ? 'drawer-head drawer-head-talk' : 'drawer-head'}>
        {who !== null && <HeadPicture vendor={who} size="card" />}
        <div>
          <h2>
            {isTalk && <TalkSign />}
            {seat.name}
          </h2>
          <p>{seat.does}</p>
        </div>
        <button type="button" className="drawer-icon" aria-label={tr`關上設定`} title={tr`關上`} onClick={() => onOpen(null)}>
          <Icon path={CROSS} />
        </button>
      </header>
      <div className="drawer-body">
        {block !== undefined && (
          <button type="button" className="drawer-back" onClick={() => onOpen(block.id)}>
            <Icon path="M10 4L6 8l4 4" />
            {tr`回到「${block.name}」`}
          </button>
        )}
        {locked && <p className="drawer-note">{LOCKED_WORDS}</p>}
        <fieldset className="drawer-set" disabled={locked}>
          {seat.talk !== undefined && <TalkSettings board={board} seat={seat} ways={seat.talk} known={known} onEdit={edit} onOpen={onOpen} />}
          {isOwn(seat) && (
            <>
              <Told label={tr`名字`} value={seat.name} most={NAME_MOST} begin={seat.name === NEW_HELPER} onTold={(text) => onRow((now) => helperTold(now, seat.id, 'name', text), `name ${seat.id}`)} />
              <Told label={tr`做什麼`} value={seat.does} most={DOES_MOST} begin={false} onTold={(text) => onRow((now) => helperTold(now, seat.id, 'does', text), `does ${seat.id}`)} />
            </>
          )}
          {canBeTold(seat) && !isOwn(seat) && <Told label={tr`做什麼、什麼時候做`} value={seat.does} most={DOES_MOST} begin={false} onTold={(text) => onRow((now) => withDoes(now, seat.id, text), `does ${seat.id}`)} />}
          {canBeOwn(seat) && <OwnChoice board={board} seat={seat} known={known} onRow={onRow} />}
          {seat.picks.length > 0 && (
            <>
              {search !== null && <p className="drawer-note">{search}</p>}
              <PickEditor board={board} seat={seat} index={0} known={known} acts={acts} onPick={(pick) => onRow((now) => withPick(now, seat.id, 0, pick))} />
              <Backups board={board} seat={seat} known={known} acts={acts} onRow={onRow} />
            </>
          )}
          {canSend(seat) && (
            <button type="button" className="drawer-add" disabled={isFull(board)} title={isFull(board) ? tr`分工板最多放 ${SEATS_MOST} 個方塊` : tr`多一位幫手，掛在它下面`} onClick={add}>
              {tr`＋ 加一位子代理`}
            </button>
          )}
          {seat.kind === 'controller' && canTalk(board) && (
            <button type="button" className="drawer-add" title={tr`有幾種做法要選的時候，請大家各說各的，主控整理`} onClick={talk}>
              {tr`＋ 加上「一起討論」`}
            </button>
          )}
          {canAskFirst(seat) && (
            <Switch
              label={tr`開始前先問我`}
              hint={tr`每次請它做事之前，先等你說可以。聊天的權限開「自動」也一樣會問`}
              on={seat.asks === true}
              onSwitch={(asks) => onRow((now) => withAsking(now, seat.id, asks))}
            />
          )}
          {seat.kind !== 'controller' && (
            <Switch
              label={isBlock(seat) ? tr`這一組都先不用` : tr`先不用這個席位`}
              hint={isBlock(seat) ? tr`底下的席位一次全部關掉或打開` : tr`留在板子上，但不會請它做事`}
              on={!seat.on}
              onSwitch={(off) => onRow((now) => switched(now, seat.id, !off))}
            />
          )}
          {(isTalk || (isOwn(seat) && seat.kind !== 'voice')) && (
            <button
              type="button"
              className="drawer-remove"
              onClick={() => {
                onEdit(helperRemoved(board, seat.id), tr`已經移除「${seat.name}」`);
                onOpen(seat.under);
              }}
            >
              {isTalk ? tr`移除這一組` : seat.kind === 'helper' ? tr`移除這位子代理` : tr`移除這個席位`}
            </button>
          )}
          {isTalk && <p className="drawer-quiet">{tr`討論時可以看檔案、查資料，不會改任何檔案。`}</p>}
        </fieldset>
      </div>
    </aside>
  );
}
