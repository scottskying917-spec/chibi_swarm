import { useEffect, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { LOOK_NAME_MOST, LOOK_SLOTS, LOOKS_MOST, type Look } from '../../contracts/looks.ts';
import { plainLine } from '../../contracts/plain-text.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { Painter } from '../../maker/painter.ts';
import { makePictures, type MadePictures } from '../../maker/pictures.ts';
import { chance, chanceActs, writeMade, type Made } from '../../maker/wearing.ts';
import { sentences, tr } from '../../words/tr.ts';
import type { BuiltIn } from '../built-in.ts';
import type { Read } from '../looks/check-stage.tsx';
import { nameForNew } from '../looks/new-look.tsx';
import { ActsWork, ACTS_FIRST, playedAt } from './acts.tsx';
import { PainterIs, Sign, Telling, useSize, type Told } from './bits.tsx';
import { useMaker } from './draft.ts';
import { PageHead } from './page-head.tsx';
import { StageView, type How } from './stage-view.tsx';
import { WearWork, WEAR_FIRST } from './wear.tsx';

/** Where a character is put together: the stage, and beside it all there is to choose from. */

/** What is kept of a look: `id` null for a new one. Null when it was not kept, else what the look is known by. */
export type SaveLook = (look: { readonly id: string | null; /** How it was when it was opened: is it another by now, what comes is saved beside it. */ readonly was?: Look['made']; readonly name: string; readonly how: string; readonly pictures: MadePictures }) => Promise<string | null>;
/** From how wide on the small pictures are larger. */
const [WIDE, HIGH] = [980, 700];

export type SaidOf = { readonly who: Vendor; readonly says: string; readonly missing: readonly string[] };
export type StudioProps = {
  who: Vendor;
  /** What it is kept by while it is not finished: the look it is of, or a name of its own. */
  draft: string;
  /** The look of the wardrobe that is changed; null: a new one. */
  of: Look | null;
  first: Made;
  /** How it is in the wardrobe, where it was put together there before. */
  saved: Made | null;
  /** It was begun before, and is gone on with. */
  wasLeft: boolean;
  /** What the one who put it together said of it. */
  said: SaidOf | null;
  onRead(): void;
  looks: readonly Look[];
  painter: Painter;
  images: BuiltIn;
  loaded: Read;
  effects: boolean;
  how: How;
  onHow(how: How): void;
  onSave: SaveLook;
  /** It is in the wardrobe, and worn. */
  onDone(id: string, name: string): void;
  onClose(): void;
  /** What is to be told of meanwhile, below the bar. */
  children?: React.ReactNode;
};

type Saving = { readonly done: number; readonly all: number; /** Ends it; null once all is drawn, and on its way into the wardrobe. */ readonly gives: AbortController | null };

export function Studio({ who, draft, of, first, saved, wasLeft, said, onRead, looks, painter, images, loaded, effects, how, onHow, onSave, onDone, onClose, children }: StudioProps): React.JSX.Element {
  const maker = useMaker(draft, { first, saved, wasLeft });
  const { look, settled, isTouched } = maker;
  const [tab, setTab] = useState<'wear' | 'acts'>('wear');
  const [wearAt, setWearAt] = useState(WEAR_FIRST);
  const [actsAt, setActsAt] = useState(ACTS_FIRST);
  const [saving, setSaving] = useState<Saving | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [told, setTold] = useState<Told | null>(null);
  const tell = (words: string): void => setTold((was) => ({ n: (was?.n ?? 0) + 1, words }));
  const work = useRef<HTMLDivElement>(null);
  const [w, h] = useSize(work);
  const px = w >= WIDE && h >= HIGH ? 128 : 92;
  const [offered] = useState(() => nameForNew(looks));
  const [was] = useState(of?.made);
  const name = plainLine(maker.name).replace(/\s+/g, ' ').trim() || (of?.name ?? offered);
  const full = looks.length >= LOOKS_MOST;
  const changed = of?.made?.but.length ?? 0;

  // Whoever leaves in the middle of it has nothing kept: what was put together is still there the next time.
  const gives = useRef<AbortController | null>(null);
  useEffect(() => () => gives.current?.abort(), []);
  const save = async (id: string | null): Promise<void> => {
    const its = new AbortController();
    gives.current = its;
    setFailed(null);
    setSaving({ done: 0, all: LOOK_SLOTS.length, gives: its });
    const as = { ...settled, name };
    const pictures = await makePictures(painter, as, { signal: its.signal, onDone: (done, all) => setSaving({ done, all, gives: its }) });
    if (its.signal.aborted) return setSaving(null);
    setSaving({ done: LOOK_SLOTS.length, all: LOOK_SLOTS.length, gives: null });
    const kept = typeof pictures === 'string' ? null : await onSave({ id, ...(id !== null && was !== undefined && { was }), name, how: writeMade(as), pictures }).catch(() => null);
    // It is in the wardrobe, though the person has gone elsewhere meanwhile: it is not among what is not finished any more.
    if (kept !== null) maker.forget();
    if (its.signal.aborted) return;
    setSaving(null);
    if (kept === null) return setFailed(typeof pictures === 'string' ? tr`有一張圖沒畫成，這次沒有存起來，再試一次。` : tr`這次沒有存起來，再試一次。`);
    onDone(kept, name);
  };
  /** Of one that was left half changed: whether it still is, and is to be told of. */
  const [isOld, setOld] = useState(wasLeft && saved !== null);
  const keys = (event: React.KeyboardEvent): void => {
    if (saving !== null || !(event.ctrlKey || event.metaKey) || event.altKey || (event.target as Element).matches('input[type="text"]')) return;
    const key = event.key.toLowerCase();
    const does = key === 'z' ? (event.shiftKey ? maker.redo : maker.undo) : key === 'y' ? maker.redo : null;
    if (does === null) return;
    event.preventDefault();
    does();
  };
  const props = { maker, px, onTell: tell, onSide: (side: 'left' | 'right') => onHow({ ...how, view: side === 'left' ? 'dl' : 'dr' }) };
  return (
    <PainterIs value={painter}>
      <div className="dress-one" onKeyDown={keys}>
        <PageHead backTo={tr`回衣櫃`} onBack={onClose}>
          <label className="dress-name">
            <span className="look-hidden">{tr`名字`}</span>
            <input type="text" maxLength={LOOK_NAME_MOST} placeholder={of?.name ?? offered} value={maker.name} disabled={saving !== null} onChange={(event) => maker.rename(event.target.value)} />
            <Sign name="pen" size={16} />
          </label>
          <button type="button" className="btn btn-frame btn-small" disabled={maker.undo === null || saving !== null} title="Ctrl + Z" onClick={() => maker.undo?.()}>
            <Sign name="undo" />
            <span>{tr`復原`}</span>
          </button>
          <button type="button" className="btn btn-frame btn-small" disabled={maker.redo === null || saving !== null} title="Ctrl + Y" onClick={() => maker.redo?.()}>
            <Sign name="redo" />
            <span>{tr`重做`}</span>
          </button>
          <button
            type="button"
            className="btn btn-frame btn-small"
            disabled={saving !== null}
            onClick={() => {
              // What is open is what changes.
              maker.put(tab === 'acts' ? chanceActs(settled) : chance(settled, maker.locks));
              tell(tab === 'acts' ? tr`動作換了一組，衣服沒有變。按「復原」就能回去。` : maker.locks.size > 0 ? tr`換了一套，鎖住的沒有變。` : tr`換了一套。按「復原」就能回去。`);
            }}
          >
            <Sign name="dice" />
            <span>{tr`隨機`}</span>
          </button>
          <span className="dress-gap" />
          {of !== null && (
            <button type="button" className="btn btn-frame btn-small" disabled={saving !== null || full} title={full ? tr`造型已經放滿了` : undefined} onClick={() => void save(null)}>
              {tr`另存一個`}
            </button>
          )}
          {saving === null ? (
            <button type="button" className="btn btn-confirm dress-go" disabled={of === null ? full : !isTouched} onClick={() => void save(of?.id ?? null)}>
              {of === null ? tr`存進衣櫃並穿上` : tr`存起來`}
            </button>
          ) : (
            <span className="dress-saving">
              <progress max={saving.all} value={saving.done} aria-label={tr`正在畫每一個動作的圖`} />
              <span role="status">{tr`正在畫 ${saving.done}／${saving.all}`}</span>
              <button type="button" className="btn btn-frame btn-small" disabled={saving.gives === null} onClick={() => saving.gives?.abort()}>
                {tr`停下來`}
              </button>
            </span>
          )}
        </PageHead>
        {children}
        {(failed !== null || maker.isLost || (full && of === null) || (changed > 0 && isTouched)) && (
          <p className="dress-strip" role={failed === null ? 'status' : 'alert'}>
            {sentences(
              failed,
              full && of === null && tr`已經有 ${LOOKS_MOST} 個造型了，要先刪掉幾個才存得進去。這一個會先幫你留著。`,
              maker.isLost && tr`這台電腦沒有空間暫存了，離開之前請先存進衣櫃。`,
              changed > 0 && isTouched && tr`你自己換過的 ${changed} 張圖，存的時候會換成新畫的。想留著的話，按「另存一個」。`,
            )}
          </p>
        )}
        {said !== null && (
          <div className="dress-strip dress-said">
            <p role="status">
              {sentences(said.says === '' ? tr`${NAMES[said.who]} 幫你搭好了。每一樣都可以再改。` : tr`${NAMES[said.who]}：「${said.says}」`, said.missing.length > 0 && tr`衣櫃裡還沒有：${said.missing.join(tr`、`)}。`)}
            </p>
            <button type="button" className="btn btn-plain btn-small" onClick={onRead}>
              {tr`知道了`}
            </button>
          </div>
        )}
        {isOld && isTouched && saved !== null && (
          <div className="dress-strip">
            <p role="status">{tr`這是上次改到一半的樣子。`}</p>
            <button
              type="button"
              className="btn btn-plain btn-small"
              onClick={() => {
                maker.put(saved);
                maker.rename(saved.name);
                setOld(false);
              }}
            >
              {tr`回到存著的樣子`}
            </button>
          </div>
        )}
        <div className="dress-main" inert={saving !== null}>
          <div className="dress-left">
            <StageView shown={useShown(look)} name={name} act={tab === 'acts' ? playedAt(actsAt) : undefined} how={how} onHow={onHow} painter={painter} images={images} loaded={loaded} effects={effects} />
            <Telling told={told} />
          </div>
          <div className="dress-side">
            <div className="dress-tabs" role="tablist" aria-label={tr`${NAMES[who]} 的造型`}>
              {(['wear', 'acts'] as const).map((id) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                  {id === 'wear' ? tr`外觀` : tr`動作`}
                </button>
              ))}
            </div>
            <div className="dress-panel" ref={work}>
              {w > 0 && (tab === 'wear' ? <WearWork at={wearAt} onAt={setWearAt} {...props} /> : <ActsWork at={actsAt} onAt={setActsAt} {...props} />)}
            </div>
          </div>
        </div>
      </div>
    </PainterIs>
  );
}

/** The same for as long as the look is: the stage begins nothing anew for a drawing of the page. */
function useShown(look: Made): { readonly is: 'made'; readonly look: Made } {
  const kept = useRef({ is: 'made' as const, look });
  if (kept.current.look !== look) kept.current = { is: 'made', look };
  return kept.current;
}
