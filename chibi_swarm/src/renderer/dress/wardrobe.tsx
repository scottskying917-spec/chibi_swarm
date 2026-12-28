import { useRef, useState } from 'react';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import { LOOK_NAME_MOST, LOOKS_MOST, type Look, type Worn } from '../../contracts/looks.ts';
import { faceOf, lookPicture, standsAt } from '../../domain/looks.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { Painter } from '../../maker/painter.ts';
import type { Made } from '../../maker/wearing.ts';
import { sentences, tr } from '../../words/tr.ts';
import type { BuiltIn } from '../built-in.ts';
import { menuKeys, Popover } from '../frame/popover.tsx';
import { Sure } from '../frame/sure.tsx';
import { exampleOf } from '../looks/example.ts';
import { aroundOf, PoseSquare } from '../looks/pose-square.tsx';
import { NameForm } from '../rooms/room-panel.tsx';
import { Roving } from '../frame/roving.tsx';
import { Little, PainterIs, Sign, useSize } from './bits.tsx';
import type { Draft } from './draft.ts';
import { ALL_READY, figureOf } from './start.tsx';

/** The looks there are, whoever wears them: a press puts one on. */

/** What can be done with a look, whether it is worn or not. */
export type LookActs = { onName(look: Look, name: string): void; onGive(look: Look): void; onRemove(look: Look): void };

/** On the card of each look of the person's own: another name for it, a file of it for somebody else, or away with it. */
function LookMenu({ look, wearers, acts }: { look: Look; wearers: readonly Vendor[]; acts: LookActs }): React.JSX.Element {
  const [shows, setShows] = useState<null | 'menu' | 'name' | 'remove'>(null);
  const more = useRef<HTMLButtonElement>(null);
  const close = (): void => setShows(null);
  const label = tr`「${look.name}」的選單`;
  return (
    <>
      <button ref={more} type="button" className="dress-more" aria-label={label} title={tr`改名字、匯出、刪除`} aria-haspopup="menu" aria-expanded={shows === 'menu'} onClick={() => setShows(shows === 'menu' ? null : 'menu')}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      {shows !== null && (
        <Popover key={shows} at={more} edge="left" label={label} role={shows === 'menu' ? 'menu' : 'dialog'} className={shows === 'menu' ? 'dress-menu' : ''} onClose={close} {...(shows === 'menu' && { onKeyDown: menuKeys })}>
          {shows === 'menu' ? (
            <>
              <button type="button" className="popover-item" role="menuitem" data-first="" onClick={() => setShows('name')}>
                {tr`改名字`}
              </button>
              <button
                type="button"
                className="popover-item"
                role="menuitem"
                onClick={() => {
                  close();
                  acts.onGive(look);
                }}
              >
                {tr`匯出給別人`}
              </button>
              <hr className="popover-rule" />
              <button type="button" className="popover-item chat-row-remove" role="menuitem" onClick={() => setShows('remove')}>
                {tr`刪除造型`}
              </button>
            </>
          ) : shows === 'name' ? (
            <NameForm
              label={tr`造型的名字`}
              first={look.name}
              does={tr`改好了`}
              most={LOOK_NAME_MOST}
              onName={(name) => {
                close();
                if (name !== look.name) acts.onName(look, name);
              }}
              onClose={close}
            />
          ) : (
            <Sure
              asks={tr`要刪除「${look.name}」嗎？`}
              says={sentences(tr`裡面的圖會一起刪掉，找不回來。`, wearers.length > 0 && tr`${wearers.map((vendor) => NAMES[vendor]).join(tr`、`)} 會換回原本的樣子。`)}
              does={tr`刪除`}
              onDo={() => acts.onRemove(look)}
              onClose={close}
            />
          )}
        </Popover>
      )}
    </>
  );
}

/** One that is not in the wardrobe yet: on with it, or away with it. */
function DraftCard({ draft, painter, onOpen, onDrop }: { draft: Draft; painter: Painter | null; onOpen(): void; onDrop(): void }): React.JSX.Element {
  const [asks, setAsks] = useState(false);
  const bin = useRef<HTMLButtonElement>(null);
  const name = draft.look.name || tr`還沒取名字`;
  return (
    <li>
      <button type="button" className="look-card look-card-new" onClick={onOpen}>
        <span className="pose-square dress-draft">
          {painter !== null && (
            <PainterIs value={painter}>
              <Little look={draft.look} piece={{ box: [-41, -52, 398], px: 128 }} />
            </PainterIs>
          )}
        </span>
        <span>{name}</span>
        <small>{tr`接著做`} ›</small>
      </button>
      <button ref={bin} type="button" className="dress-more" aria-label={tr`丟掉沒做完的「${name}」`} title={tr`丟掉`} aria-haspopup="dialog" aria-expanded={asks} onClick={() => setAsks(!asks)}>
        <Sign name="bin" size={15} />
      </button>
      {asks && (
        <Popover at={bin} edge="right" label={tr`丟掉沒做完的「${name}」`} role="dialog" onClose={() => setAsks(false)}>
          <Sure asks={tr`要丟掉「${name}」嗎？`} says={tr`它還沒有存進衣櫃，丟掉就找不回來。`} does={tr`丟掉`} onDo={onDrop} onClose={() => setAsks(false)} />
        </Popover>
      )}
    </li>
  );
}

export type WardrobeProps = {
  who: Vendor;
  looks: readonly Look[];
  worn: Worn;
  images: BuiltIn | null;
  /** The look that has just come in. */
  just: string | undefined;
  drafts: readonly Draft[];
  painter: Painter | null;
  acts: LookActs;
  onWear(id: string | null): void;
  onTakeIn(): void;
  onDraft(of: string): void;
  onDrop(of: string): void;
  /** Begins a new one with this. */
  onStudio(first: Made): void;
  /** To all the ways to a new one. */
  onNew(): void;
};
/** So many of the ready ones are shown here, a row; in a wide window as many as there is room for, each so wide at the least with the gap beside it. */
const [TO_TRY, WIDE, EACH] = [5, 860, 172];

export function Wardrobe({ who, looks, worn, images, just, drafts, painter, acts, onWear, onTakeIn, onDraft, onDrop, onStudio, onNew }: WardrobeProps): React.JSX.Element {
  const now = looks.find(({ id }) => id === worn[who])?.id ?? null;
  const full = looks.length >= LOOKS_MOST;
  const row = useRef<HTMLDivElement>(null);
  const [room] = useSize(row);
  const toTry = room < WIDE ? TO_TRY : Math.min(ALL_READY.length, Math.floor(room / EACH));
  return (
    <>
      <div className="dress-list-head">
        <h2>{tr`${NAMES[who]} 要穿哪一套？`}</h2>
        <small>{tr`按一下就換上，做好的造型四個人都能穿`}</small>
        <button type="button" className="btn btn-plain btn-small" disabled={full} onClick={onTakeIn}>
          <Sign name="into" size={16} />
          {tr`加入別人給的`}
        </button>
      </div>
      <ul className="looks-list" role="radiogroup" aria-label={tr`${NAMES[who]} 的造型`}>
        <li>
          <button type="button" role="radio" aria-checked={now === null} className="look-card" onClick={() => onWear(null)}>
            <PoseSquare example={null} own={images === null ? null : exampleOf(images, who, 'stand@dl')} />
            <span>{tr`原本的樣子`}</span>
          </button>
        </li>
        {looks.map((one) => {
          const wearers = VENDORS.filter((vendor) => worn[vendor] === one.id);
          const face = { src: lookPicture(faceOf(one).file), art: standsAt(faceOf(one)) };
          return (
            <li key={one.id}>
              <button type="button" role="radio" aria-checked={one.id === now} className="look-card" data-just={one.id === just ? '' : undefined} onClick={() => onWear(one.id)}>
                <PoseSquare example={null} own={face} around={aroundOf([face])} />
                <span>{one.name}</span>
              </button>
              <LookMenu look={one} wearers={wearers} acts={acts} />
            </li>
          );
        })}
        {!full && (
          <li>
            <button type="button" className="look-card dress-another" data-first={looks.length === 0 ? '' : undefined} onClick={onNew}>
              <span className="pose-square">
                <Sign name="plus" size={34} />
              </span>
              <span>{looks.length === 0 ? tr`做第一個` : tr`再做一個`}</span>
            </button>
          </li>
        )}
      </ul>
      {full && <p className="look-note">{tr`已經有 ${LOOKS_MOST} 個了，要先刪掉幾個。`}</p>}
      {looks.length === 0 && <p className="look-note">{tr`只有外表會換，名字、個性和說的話都不變。`}</p>}
      {drafts.length > 0 && (
        <>
          <h3 className="dress-list-more">{tr`還沒做完的`}</h3>
          <ul className="looks-list" aria-label={tr`還沒做完的`}>
            {drafts.map((one) => (
              <DraftCard key={one.of} draft={one} painter={painter} onOpen={() => onDraft(one.of)} onDrop={() => onDrop(one.of)} />
            ))}
          </ul>
        </>
      )}
      <div className="dress-list-head dress-list-more">
        <h3>{tr`從現成的開始改`}</h3>
        <small>{tr`按一下，拿它當底接著改`}</small>
        <button type="button" className="dress-all" onClick={onNew}>
          {tr`看全部 ${ALL_READY.length} 個`} ›
        </button>
      </div>
      <PainterIs value={painter}>
        <div ref={row} />
        <Roving className="dress-people dress-people-few" role="group" aria-label={tr`現成的角色`} style={{ gridTemplateColumns: `repeat(${toTry}, minmax(0, 1fr))` }}>
          {ALL_READY.slice(0, toTry).map(({ id, look }) => (
            <button key={id} type="button" className="dress-person" onClick={() => onStudio(look)}>
              {painter === null ? <span className="dress-little" /> : <Little look={look} piece={{ box: figureOf(look), px: 118 }} />}
              <span>{look.name}</span>
            </button>
          ))}
        </Roving>
      </PainterIs>
    </>
  );
}
