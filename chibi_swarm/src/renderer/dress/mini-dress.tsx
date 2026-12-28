import { useEffect, useRef, useState } from 'react';
import { plainLine } from '../../contracts/plain-text.ts';
import { allMinis, keptMini, MINI_NAME_MOST, OWN_MINIS_MOST, withMini, withoutMini, type MiniLook } from '../../domain/mini-looks.ts';
import { WARDROBE, type MiniAct, type MiniView, type MiniWear } from '../../minis/engine/mini.js';
import { MINI_HAIR, MINI_HEAD, MINI_NAMES, MINI_OUTFIT } from '../../minis/names.ts';
import { tr } from '../../words/tr.ts';
import { Popover } from '../frame/popover.tsx';
import { Sure } from '../frame/sure.tsx';
import { minis, useMinis } from '../minis.ts';
import { Roving } from '../frame/roving.tsx';
import { Card, NothingOn, Sign } from './bits.tsx';
import { COLOURS, HAIR_COLOURS, Swatches } from './dock.tsx';
import { MiniPicture, MiniStage } from './mini-picture.tsx';
import { Grid } from './wear.tsx';

/** The subagents on the page of the looks: which of them come into the room, and what they look like. They are changed from the ones there are, and are never one of the four. */

export const miniName = ({ id, name }: MiniLook): string => name ?? MINI_NAMES[id] ?? tr`子代理`;

const ACTS: readonly (readonly [act: MiniAct, name: string])[] = [['scold', tr`催人`], ['walk', tr`走路‖子代理`], ['proud', tr`做完了`]];
const ROUND: readonly MiniView[] = ['dl', 'dr', 'ur', 'ul'];

function Stage({ wear, name, effects }: { wear: MiniWear; name: string; effects: boolean }): React.JSX.Element {
  const [act, setAct] = useState<MiniAct>('scold');
  const [view, setView] = useState<MiniView>('dl');
  const turn = (by: 1 | 3): void => setView(ROUND[(ROUND.indexOf(view) + by) % 4]!);
  return (
    <div className="dress-stage" role="group" aria-label={tr`造型的樣子`}>
      <div className="dress-screen">
        <MiniStage wear={wear} act={act} view={view} name={name} moves={effects} />
      </div>
      <div className="dress-stage-tools">
        <button type="button" className="btn btn-frame btn-small" onClick={() => turn(3)}>
          <Sign name="left" />
          <span>{tr`左轉`}</span>
        </button>
        <button type="button" className="btn btn-frame btn-small" onClick={() => turn(1)}>
          <Sign name="right" />
          <span>{tr`右轉`}</span>
        </button>
        {ACTS.map(([one, words]) => (
          <button key={one} type="button" className="btn btn-frame btn-small" aria-pressed={one === act} onClick={() => setAct(one)}>
            <span>{words}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

type Tab = 'hair' | 'tint' | 'head' | 'outfit';
const TABS: readonly (readonly [tab: Tab, name: string])[] = [['hair', tr`髮型`], ['tint', tr`髮色`], ['head', tr`頭飾`], ['outfit', tr`衣服`]];
const PX = 116;

/** The colours of what is worn on the head, or of the clothes: first which of them, then the colour. */
function Colours({ names, own, now, onTake }: { names: readonly string[]; own: readonly string[]; now: readonly string[] | undefined; onTake(colours: readonly string[]): void }): React.JSX.Element {
  const [at, setAt] = useState(0);
  const which = Math.min(at, own.length - 1);
  const all = own.map((colour, i) => now?.[i] ?? colour);
  const isOwn = all.every((colour, i) => colour === own[i]);
  return (
    <section className="dress-dock" aria-label={tr`顏色`}>
      <div className="dress-free">
        <Roving className="dress-slots" role="radiogroup" aria-label={tr`要改哪個顏色`}>
          {all.map((colour, i) => (
            <button key={names[i]} type="button" className="dress-slot" role="radio" aria-checked={i === which} onClick={() => setAt(i)}>
              <i style={{ background: colour }} />
              {names[i]}
            </button>
          ))}
        </Roving>
        <span className="dress-gap" />
        <button type="button" className="btn btn-plain btn-small" disabled={isOwn} onClick={() => onTake(own)}>
          {tr`原本的顏色`}
        </button>
      </div>
      <Swatches colours={COLOURS} value={all[which]!} label={tr`${names[which]!}的顏色`} onTake={(colour) => onTake(all.with(which, colour))} />
    </section>
  );
}

const oneOf = <T,>(all: readonly T[]): T => all[Math.floor(Math.random() * all.length)]!;
/** Another one by lot, of what goes together: things keep the colours they came with. */
export const byLot = (): MiniWear => ({
  hair: oneOf(WARDROBE.hair).id,
  tint: oneOf(WARDROBE.tint).colour,
  head: Math.random() < 0.4 ? null : { id: oneOf(WARDROBE.head).id },
  outfit: { id: oneOf(WARDROBE.outfit).id },
});

/** One of them being changed: what it is to wear, a page for each kind of thing. */
function Change({ wear, onWear }: { wear: MiniWear; onWear(wear: MiniWear): void }): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('hair');
  const its = tab === 'head' ? WARDROBE.head.find(({ id }) => id === wear.head?.id) : tab === 'outfit' ? WARDROBE.outfit.find(({ id }) => id === wear.outfit.id) : undefined;
  return (
    <>
      <div className="dress-tabs" role="tablist" aria-label={tr`子代理的造型`}>
        {TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={id === tab} onClick={() => setTab(id)}>
            {name}
          </button>
        ))}
      </div>
      <div className="dress-panel dress-scrolls looks-panel">
        {tab === 'hair' && (
          <Grid label={tr`髮型`}>
            {WARDROBE.hair.map(({ id }) => (
              <Card key={id} name={MINI_HAIR[id]!} chosen={id === wear.hair} onPress={() => onWear({ ...wear, hair: id })}>
                <MiniPicture wear={{ ...wear, hair: id, head: wear.head?.id === 'hood' ? null : wear.head }} part="head" px={PX} />
              </Card>
            ))}
          </Grid>
        )}
        {tab === 'tint' && (
          <section className="dress-dock" aria-label={tr`髮色`}>
            <Swatches colours={[...new Set([...WARDROBE.tint.map(({ colour }) => colour), ...HAIR_COLOURS])]} value={wear.tint} label={tr`髮色`} onTake={(tint) => onWear({ ...wear, tint })} />
          </section>
        )}
        {tab === 'head' && (
          <Grid label={tr`頭飾`}>
            <Card name={tr`不要`} chosen={wear.head === null} onPress={() => onWear({ ...wear, head: null })}>
              <NothingOn px={PX} tall={0.9} />
            </Card>
            {WARDROBE.head.map(({ id }) => (
              <Card key={id} name={MINI_HEAD[id]![0]} chosen={id === wear.head?.id} onPress={() => id !== wear.head?.id && onWear({ ...wear, head: { id } })}>
                <MiniPicture wear={{ ...wear, head: id === wear.head?.id ? wear.head : { id } }} part="head" px={PX} />
              </Card>
            ))}
          </Grid>
        )}
        {tab === 'outfit' && (
          <Grid label={tr`衣服`}>
            {WARDROBE.outfit.map(({ id }) => (
              <Card key={id} name={MINI_OUTFIT[id]![0]} chosen={id === wear.outfit.id} onPress={() => id !== wear.outfit.id && onWear({ ...wear, outfit: { id } })}>
                <MiniPicture wear={{ ...wear, outfit: id === wear.outfit.id ? wear.outfit : { id } }} part="body" px={PX} />
              </Card>
            ))}
          </Grid>
        )}
        {its !== undefined && (
          <Colours
            key={its.id}
            names={(tab === 'head' ? MINI_HEAD : MINI_OUTFIT)[its.id]!.slice(1)}
            own={its.colours}
            now={tab === 'head' ? wear.head?.colours : wear.outfit.colours}
            onTake={(colours) => onWear(tab === 'head' ? { ...wear, head: { id: its.id, colours } } : { ...wear, outfit: { id: its.id, colours } })}
          />
        )}
      </div>
    </>
  );
}

/** Another name than those there are. */
const freeName = (all: readonly MiniLook[]): string => {
  for (let n = 1; ; n++) if (!all.some((one) => miniName(one) === tr`子代理 ${n}`)) return tr`子代理 ${n}`;
};

const Two = ({ stage, tabs = false, children }: { stage: React.ReactNode; /** They stand above what is at the right. */ tabs?: boolean; children: React.ReactNode }): React.JSX.Element => (
  <div className="dress-main">
    <div className="dress-left">{stage}</div>
    <div className="dress-side" data-tabs={tabs ? '' : undefined}>
      {children}
    </div>
  </div>
);

/** All of them, below the bar of the page. `picked`: the one that is on the stage, which stays that while another is changed. */
export function MiniList({ effects, picked, onPick, onChange }: { effects: boolean; picked: string | null; onPick(id: string): void; onChange(of: MiniLook): void }): React.JSX.Element {
  const prefs = useMinis();
  const all = allMinis(prefs);
  const now = all.find(({ id }) => id === picked) ?? all[0]!;
  const isOwn = prefs.own.includes(now);
  const comes = !prefs.out.includes(now.id);
  const full = prefs.own.length >= OWN_MINIS_MOST;
  const [asks, setAsks] = useState(false);
  const bin = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // What was pressed last is gone, with a look that was taken away or the page it was changed on: the keyboard goes on from the one that is chosen.
  useEffect(() => {
    if (document.activeElement === document.body) list.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [prefs.own.length]);
  const fresh = (wear: MiniWear): MiniLook => ({ id: `own-${crypto.randomUUID().slice(0, 8)}`, wear });
  return (
    <Two
      stage={
        <>
          <Stage wear={now.wear} name={miniName(now)} effects={effects} />
          <div className="dress-under">
            <h2>{miniName(now)}</h2>
            <div className="dress-under-row">
              <button type="button" className="btn btn-confirm btn-small mini-change" disabled={!isOwn && full} onClick={() => onChange(isOwn ? now : fresh(now.wear))}>
                <Sign name="pen" size={16} />
                {isOwn ? tr`改造型` : tr`拿它來改`}
              </button>
              <button type="button" className="btn btn-frame btn-small" onClick={() => minis.set(withMini(prefs, now.id, !comes))}>
                {comes ? tr`不要讓它進房間` : tr`讓它進房間`}
              </button>
              {isOwn && (
                <button ref={bin} type="button" className="btn btn-frame btn-small" aria-haspopup="dialog" aria-expanded={asks} onClick={() => setAsks(!asks)}>
                  <Sign name="bin" size={16} />
                  {tr`刪除`}
                </button>
              )}
              {asks && isOwn && (
                <Popover at={bin} edge="right" label={tr`刪除「${miniName(now)}」`} role="dialog" onClose={() => setAsks(false)}>
                  <Sure asks={tr`要刪除「${miniName(now)}」嗎？`} says={tr`刪掉就找不回來。`} does={tr`刪除`} onDo={() => minis.set(withoutMini(prefs, now.id))} onClose={() => setAsks(false)} />
                </Popover>
              )}
            </div>
          </div>
        </>
      }
    >
      <div className="dress-panel dress-scrolls looks-panel">
        <button type="button" className="setting mini-shown" role="switch" aria-checked={prefs.shown} onClick={() => minis.set({ ...prefs, shown: !prefs.shown })}>
          <span className="setting-words">
            {tr`在房間裡顯示子代理`}
            <small>{tr`AI 找幫手一起做事時，幫手會從大門走進來催主控，做完就離開。關掉只是看不到，工作照樣進行。`}</small>
          </span>
          <span className="setting-switch" aria-hidden="true" />
        </button>
        <div className="dress-list-head">
          <h2>{tr`子代理的造型`}</h2>
          <small>{tr`每次進房間都從這裡面隨機挑`}</small>
          <button type="button" className="btn btn-confirm btn-small" disabled={full} onClick={() => onChange(fresh(byLot()))}>
            <Sign name="plus" size={16} />
            {tr`做一個新的`}
          </button>
        </div>
        <ul ref={list} className="looks-list" role="radiogroup" aria-label={tr`子代理的造型`}>
          {all.map((one) => (
            <li key={one.id}>
              <button type="button" role="radio" aria-checked={one === now} className="look-card" data-out={prefs.out.includes(one.id) ? '' : undefined} onClick={() => onPick(one.id)}>
                <MiniPicture wear={one.wear} px={112} />
                <span>{miniName(one)}</span>
                {prefs.out.includes(one.id) && <small>{tr`不進房間`}</small>}
              </button>
            </li>
          ))}
        </ul>
        {full && <p className="look-note">{tr`已經有 ${OWN_MINIS_MOST} 個了，要先刪掉幾個。`}</p>}
      </div>
    </Two>
  );
}

/** One that is being changed: under the name it has among the person's own, or a new one. */
export function MiniChange({ change, effects, onChange, onDone, onClose, children }: { change: MiniLook; effects: boolean; onChange(to: MiniLook): void; onDone(id: string): void; onClose(): void; /** What is told of meanwhile. */ children?: React.ReactNode }): React.JSX.Element {
  const prefs = useMinis();
  const offered = freeName(allMinis(prefs));
  const [asks, setAsks] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  /** Nothing would be lost: one like it is there. */
  const isThere = allMinis(prefs).some((one) => (change.name ?? '') === (one.id === change.id ? (one.name ?? '') : '') && JSON.stringify(one.wear) === JSON.stringify(change.wear));
  return (
    <>
      <div className="dress-head">
        <button ref={back} type="button" className="btn btn-frame btn-small look-back" autoFocus {...(!isThere && { 'aria-haspopup': 'dialog', 'aria-expanded': asks })} onClick={() => (isThere ? onClose() : setAsks(!asks))}>
          <Sign name="back" />
          <span>{tr`不改了`}</span>
        </button>
        {asks && (
          <Popover at={back} edge="left" label={tr`不改了`} role="dialog" onClose={() => setAsks(false)}>
            <Sure asks={tr`不存就離開嗎？`} says={tr`剛才改的會丟掉，原來的造型不變。`} does={tr`不存，離開`} onDo={onClose} onClose={() => setAsks(false)} />
          </Popover>
        )}
        <label className="dress-name">
          <span className="look-hidden">{tr`名字`}</span>
          <input type="text" maxLength={MINI_NAME_MOST} placeholder={offered} value={change.name ?? ''} onChange={(event) => onChange({ ...change, name: event.target.value })} />
          <Sign name="pen" size={16} />
        </label>
        <button type="button" className="btn btn-frame btn-small" onClick={() => onChange({ ...change, wear: byLot() })}>
          <Sign name="dice" />
          <span>{tr`隨機`}</span>
        </button>
        <span className="dress-gap" />
        <button
          type="button"
          className="btn btn-confirm dress-go"
          onClick={() => {
            minis.set(keptMini(prefs, { ...change, name: plainLine(change.name ?? '').trim() || offered }));
            onDone(change.id);
          }}
        >
          {tr`存起來`}
        </button>
      </div>
      {children}
      <Two stage={<Stage wear={change.wear} name={change.name ?? offered} effects={effects} />} tabs>
        <Change wear={change.wear} onWear={(wear) => onChange({ ...change, wear })} />
      </Two>
    </>
  );
}
