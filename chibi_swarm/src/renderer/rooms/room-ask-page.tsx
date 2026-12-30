import { useEffect, useRef, useState } from 'react';
import { TEMPLATES_MOST, type SavedRoom } from '../../contracts/rooms.ts';
import { notArrangedWords } from '../../domain/draw-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { roomWith, sameRoom, type StyledRoom } from '../../domain/own-room.ts';
import { nameIn } from '../../domain/room-edit.ts';
import { ROOMS } from '../../domain/room.ts';
import { sentences, tr } from '../../words/tr.ts';
import { AskForm, type AskFormProps, type AskSays } from '../dress/ask-form.tsx';
import { useAsking, type Asking } from '../dress/asking.ts';
import { Sign } from '../dress/bits.tsx';
import { Popover } from '../frame/popover.tsx';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { Sure } from '../frame/sure.tsx';
import { nothingHalf } from '../looks/half-made.ts';
import { askedRooms, useAskedRooms, type AskedRoom } from './asked-rooms.ts';
import type { Wanted } from './making.ts';
import { arrangementOf } from './arranging.ts';
import { useDrawn } from './piece-card.tsx';
import { roomArrange } from './room-arrange.ts';
import { freeName } from './template-name.ts';
import type { RoomCame } from './the-room-asking.ts';

const SAYS: AskSays = {
  wish: tr`想要什麼樣的房間？`,
  hint: tr`是什麼地方、什麼顏色、大家在裡面做什麼，想到什麼寫什麼`,
  wishes: [tr`下雨天的圖書館`, tr`大家下班後打電動的客廳`, tr`有很多植物的安靜茶室`],
  picture: tr`有照片的話，也可以照著排（可以不放）`,
  take: tr`放一張房間的照片`,
  given: tr`你放的房間照片`,
  who: tr`請誰幫你排？`,
  whoName: tr`請誰排`,
  note: sentences(tr`先用現有的家具排，用的額度很少。沒有的家具，排好以後可以請 AI 畫。`, tr`排好先給你看，現在的房間不會變。`, tr`四個人都會有位子。`),
  nobody: tr`現在沒有人能幫忙排，先去串接一位。`,
  asks: (name) => tr`請 ${name} 排`,
  goesOn: (name, last) => sentences(last === null ? tr`${name} 正在幫你排，通常一到三分鐘。` : tr`${name} 正在幫你排，上次花了 ${last}。`, tr`可以先去做別的事，排好會留在這裡。`),
  failed: notArrangedWords,
};
/** Nothing here is half made but the picture that is being opened: that one is taken also when the person has gone on. */
const HALF = nothingHalf();

/** What found no place, each kind once, with how many of it there were. */
export function leftWords({ style, left }: Pick<AskedRoom, 'style' | 'left'>): string {
  const many = new Map<string, number>();
  for (const kind of left) many.set(kind, (many.get(kind) ?? 0) + 1);
  return [...many].map(([kind, count]) => (count === 1 ? nameIn(ROOMS[style]!, kind) : tr`${nameIn(ROOMS[style]!, kind)} ${count} 件`)).join(tr`、`);
}

type Kept = 'rest' | 'saving' | 'saved' | 'failed' | 'full';
export type RoomAskPageProps = {
  readonly asking: Asking<RoomCame>;
  /** The room as it is now. */
  readonly room: StyledRoom;
  readonly templates: readonly SavedRoom[];
  onUse(room: Pick<AskedRoom, 'name' | 'style' | 'own'>): void;
  /** Saves it as a template. False: it was not saved. */
  onKeep(room: Pick<AskedRoom, 'name' | 'style' | 'own'>): Promise<boolean>;
  /** Has what there was not drawn. */
  onMake(some: readonly Wanted[]): void;
} & Pick<AskFormProps, 'inTheWay' | 'vendors' | 'allowances' | 'onSetup'>;

function AskedCard({ one, room, templates, onUse, onKeep, onMake, onDrop }: { one: AskedRoom; onDrop(): void } & Pick<RoomAskPageProps, 'room' | 'templates' | 'onUse' | 'onKeep' | 'onMake'>): React.JSX.Element {
  const { name, style, own, vendor, wish, says, missing, drawable } = one;
  const [kept, setKept] = useState<Kept>('rest');
  const [asks, setAsks] = useState(false);
  const bin = useRef<HTMLButtonElement>(null);
  const picture = useDrawn(`asked:${one.id}:${own.pieces.length}`, () => roomArrange.photo(roomWith(style, own).room));
  const isOn = sameRoom(one, { style: room.style, own: arrangementOf(room.room) });
  const isKept = templates.some((other) => sameRoom(one, { style: other.style, own: other }));
  const left = leftWords(one);
  const keep = (): void => {
    if (templates.length >= TEMPLATES_MOST) return setKept('full');
    setKept('saving');
    void onKeep({ name: freeName(name, templates), style, own })
      .catch(() => false)
      .then((done) => setKept(done ? 'saved' : 'failed'));
  };
  return (
    <li className="asked-card" aria-label={name} data-on={isOn ? '' : undefined}>
      {picture === null ? <span className="template-picture" /> : <img className="template-picture" src={picture} alt="" draggable={false} />}
      <div className="asked-words">
        <p className="template-name">{name}</p>
        <p className="template-style">
          <HeadPicture vendor={vendor} size="toolbar" />
          {tr`${ROOMS[style]!.name}・${NAMES[vendor]} 排的`}
        </p>
        {says !== '' && <p>{says}</p>}
        {wish !== '' && (
          <p className="asked-wish" title={wish}>
            {tr`你說的：${wish}`}
          </p>
        )}
        {missing.length > 0 && <p className="asked-not">{tr`沒有這些家具：${missing.join(tr`、`)}`}</p>}
        {drawable.length > 0 && (
          <button type="button" className="btn btn-plain btn-small asked-draw" title={tr`排進「家具」那頁要畫的清單`} onClick={() => onMake(drawable.map(({ what, size }) => ({ wish: what, size, style })))}>
            {drawable.length === 1 ? tr`請 AI 畫「${drawable[0]!.what}」` : tr`請 AI 畫出這 ${drawable.length} 件`}
          </button>
        )}
        {left !== '' && <p className="asked-not">{tr`放不下：${left}`}</p>}
      </div>
      <button ref={bin} type="button" className="asked-drop" aria-label={tr`丟掉「${name}」`} title={tr`丟掉`} aria-haspopup="dialog" aria-expanded={asks} onClick={() => setAsks(!asks)}>
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
      {asks && (
        <Popover at={bin} edge="right" label={tr`丟掉「${name}」`} role="dialog" onClose={() => setAsks(false)}>
          <Sure asks={tr`要丟掉「${name}」嗎？`} says={isOn || isKept ? tr`只會從這裡拿掉，房間和模板都不變。` : tr`它還沒有存成模板，丟掉就找不回來。`} does={tr`丟掉`} onDo={onDrop} onClose={() => setAsks(false)} />
        </Popover>
      )}
      <div className="asked-row">
        <button type="button" className="btn btn-confirm btn-small" aria-label={isOn ? undefined : tr`套用「${name}」`} disabled={isOn} onClick={() => onUse(one)}>
          {isOn ? (
            <>
              <Sign name="check" size={14} />
              {tr`使用中`}
            </>
          ) : (
            tr`套用`
          )}
        </button>
        <button type="button" className="btn btn-plain btn-small" aria-label={isKept ? undefined : tr`把「${name}」存成模板`} disabled={isKept || kept === 'saving'} onClick={keep}>
          {isKept ? tr`已經在「模板」裡` : tr`存成模板`}
        </button>
        {(kept === 'failed' || kept === 'full') && (
          <p className="template-why" role="alert">
            {kept === 'full' ? tr`模板已經有 ${TEMPLATES_MOST} 個了，要先刪掉幾個。` : tr`這次沒有存起來，再試一次。`}
          </p>
        )}
      </div>
    </li>
  );
}

/** 「AI 幫我排」: one of the four arranges a room out of the furniture there is. What came lies above the form, and changes nothing until it is used. */
export function RoomAskPage({ asking, room, templates, onUse, onKeep, onMake, ...form }: RoomAskPageProps): React.JSX.Element {
  const rooms = useAskedRooms();
  const { came, doing } = useAsking(asking);
  const page = useRef<HTMLElement>(null);
  const newest = came !== null && rooms[0]?.id === came.of ? rooms[0] : null;
  // The person waits at the button, far below where it comes.
  const seen = useRef(came);
  useEffect(() => {
    if (came !== null && came !== seen.current) page.current?.closest('.room-panel-page')?.scrollTo({ top: 0 });
    seen.current = came;
  }, [came]);
  return (
    <section ref={page} className="dress-ask-page room-ask" aria-label={tr`AI 幫我排`}>
      {rooms.length > 0 && (
        <div>
          <div className="room-ask-head">
            <p role={doing === null ? 'status' : undefined}>{doing !== null ? tr`${NAMES[doing.vendor]} 正在幫你排，排好會放在這裡。` : newest === null ? tr`排好的房間` : tr`${NAMES[newest.vendor]} 排好了！喜歡就套用，原本的房間不會不見。`}</p>
            {/* The form is under them, mostly out of sight. */}
            {doing === null && (
              <button
                type="button"
                className="btn btn-plain btn-small"
                onClick={() => {
                  const field = page.current!.querySelector('textarea')!;
                  field.parentElement!.scrollIntoView();
                  field.focus({ preventScroll: true });
                }}
              >
                {tr`再排一間`}
              </button>
            )}
          </div>
          <ul className="asked-list">
            {rooms.map((one) => (
              <AskedCard
                key={one.id}
                one={one}
                room={room}
                templates={templates}
                onUse={onUse}
                onKeep={onKeep}
                onMake={onMake}
                onDrop={() => {
                  // The button that was pressed goes with it: the keyboard goes on from the next, or from the form.
                  const next = [...(page.current?.querySelectorAll<HTMLElement>('.asked-card .asked-drop') ?? [])].filter((_, at) => rooms[at]?.id !== one.id)[0];
                  askedRooms.drop(one.id);
                  (next ?? page.current?.querySelector<HTMLElement>('textarea'))?.focus({ preventScroll: true });
                }}
              />
            ))}
          </ul>
        </div>
      )}
      <AskForm {...form} id="room-wish" asking={asking} says={SAYS} task="room" half={HALF} />
    </section>
  );
}
