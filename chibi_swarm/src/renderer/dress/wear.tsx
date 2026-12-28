import { useEffect, useMemo, useRef, useState } from 'react';
import { browName, kindName, lashName, lidName, nameOf } from '../../maker/names.ts';
import { RANK, type Piece } from '../../maker/painter.ts';
import { get, items, parts, type Item } from '../../maker/shelf.ts';
import { colours, eyeColours, farFrom, fit, hairColours, isDress, partOf, takeOff, toSide, wear, worn, type Channel, type Fitted, type Kind, type Lock, type Made, type Part, type Side, type Worn } from '../../maker/wearing.ts';
import { sentences, tr } from '../../words/tr.ts';
import { Roving } from '../frame/roving.tsx';
import { Card, Little, NothingOn, Sign, useSize, usePainter } from './bits.tsx';
import { BLUSH_COLOURS, Dock, EYE_COLOURS, HAIR_COLOURS, LastUsed, OwnColour, SKIN_COLOURS, type Slot } from './dock.tsx';
import type { Maker } from './draft.ts';
import { KindSign } from './kind-signs.tsx';

/** What the character looks like: the groups of things there are, what there is in each of them, and its colours. */

type Look = Pick<Piece, 'box' | 'part'>;
const HEAD: Look = { box: [-6, -26, 292], part: 'head' };
const EYES: Look = { box: [38, 74, 200], part: 'head' };
const ONE_EYE: Look = { box: [130, 76, 104], part: 'head' };
const HAIR: Look = { box: [-32, -16, 352], part: 'head' };

/** A page of things of one kind. `none`: it can be worn by nobody. `only`: which of the kind. */
type Shelf = { readonly kind: Kind; readonly name: string; readonly shows: Look; readonly none?: true; only?(item: Item): boolean };
const isHairy = (item: Item): boolean => item.hair === true;
const SHELVES = {
  front: { kind: 'front', name: kindName('front'), shows: HEAD },
  side: { kind: 'side', name: kindName('side'), shows: { box: [-10, 16, 300], part: 'head' } },
  backhair: { kind: 'backhair', name: kindName('backhair'), shows: { box: [-62, -14, 430] } },
  tuft: { kind: 'head', name: tr`髮束`, shows: { box: [-22, -50, 330], part: 'head' }, none: true, only: isHairy },
  ears: { kind: 'ears', name: kindName('ears'), shows: { box: [-10, -62, 310], part: 'head' } },
  head: { kind: 'head', name: kindName('head'), shows: { box: [-24, -62, 332], part: 'head' }, none: true, only: (item) => !isHairy(item) },
  face: { kind: 'face', name: kindName('face'), shows: EYES, none: true },
  neck: { kind: 'neck', name: kindName('neck'), shows: { box: [64, 168, 144], part: 'body' }, none: true },
  top: { kind: 'top', name: kindName('top'), shows: { box: [38, 178, 222], part: 'body' } },
  bottom: { kind: 'bottom', name: kindName('bottom'), shows: { box: [36, 236, 172], part: 'body' } },
  socks: { kind: 'socks', name: kindName('socks'), shows: { box: [72, 296, 116], part: 'legs' }, none: true },
  shoes: { kind: 'shoes', name: kindName('shoes'), shows: { box: [82, 324, 98], part: 'legs' }, none: true },
  wrist: { kind: 'wrist', name: kindName('wrist'), shows: { box: [10, 200, 170], part: 'body' }, none: true },
  back: { kind: 'back', name: kindName('back'), shows: { box: [-64, -10, 430] }, none: true },
} as const satisfies Record<string, Shelf>;
type ShelfId = keyof typeof SHELVES;
/** Where one of them is looked at from closer, or needs more room, than the others of its kind. */
const OWN_LOOK: Readonly<Record<string, Look>> = { batwings: { box: [-38, -78, 372], part: 'head' } };
const EAR: Look = { box: [196, 84, 128], part: 'head' };
const OTHER_WRIST: Look = { box: [140, 200, 170], part: 'body' };
const lookAt = (shelf: Shelf, look: Made, id: string): Look => {
  if (shelf.kind === 'face' && id.startsWith('ear-')) return EAR;
  if (shelf.kind === 'wrist' && partOf(look, 'wrist', id)?.side === 'left') return OTHER_WRIST;
  return OWN_LOOK[id] ?? shelf.shows;
};

type FacePage = 'eyes' | 'lid' | 'lash' | 'brow' | 'blush' | 'fang' | 'skin';
type PageId = ShelfId | FacePage | 'mixes';
const PAGE_NAMES: Readonly<Record<FacePage | 'mixes', string>> = { mixes: tr`漸層髮色`, eyes: tr`眼睛`, lid: tr`眼皮`, lash: tr`睫毛`, brow: tr`眉毛`, blush: tr`腮紅`, fang: tr`小虎牙`, skin: tr`膚色` };
const pageName = (id: PageId): string => (id in SHELVES ? SHELVES[id as ShelfId].name : PAGE_NAMES[id as FacePage | 'mixes']);

/** The groups in the rail, and the pages in each: `lock` is what stays as it is when the rest is drawn by lot. */
export type GroupId = Lock;
const GROUPS: readonly { readonly id: GroupId; readonly name: string; readonly pages: readonly PageId[] }[] = [
  { id: 'hair', name: tr`頭髮`, pages: ['front', 'side', 'backhair', 'tuft', 'mixes'] },
  { id: 'face', name: tr`臉`, pages: ['eyes', 'lid', 'lash', 'brow', 'blush', 'fang', 'skin'] },
  { id: 'ears', name: kindName('ears'), pages: ['ears'] },
  { id: 'head', name: kindName('head'), pages: ['head'] },
  { id: 'things', name: kindName('face'), pages: ['face'] },
  { id: 'neck', name: kindName('neck'), pages: ['neck'] },
  { id: 'top', name: kindName('top'), pages: ['top'] },
  { id: 'bottom', name: kindName('bottom'), pages: ['bottom'] },
  { id: 'socks', name: kindName('socks'), pages: ['socks'] },
  { id: 'shoes', name: kindName('shoes'), pages: ['shoes'] },
  { id: 'wrist', name: kindName('wrist'), pages: ['wrist'] },
  { id: 'back', name: kindName('back'), pages: ['back'] },
];

/** Hair that is another colour at its ends. Of one colour alone there are enough below each of its shapes. */
const MIXES: readonly (readonly [colour: string, tip: string, name: string])[] = [
  ['#f6cdd6', '#ee95ad', tr`櫻花`],
  ['#41385c', '#8d6bd0', tr`夜空`],
  ['#fbf7f2', '#a9c9ee', tr`初雪`],
  ['#d9763f', '#f6c979', tr`夕陽`],
  ['#9fb6cf', '#f3a9c4', tr`棉花糖`],
  ['#262530', '#c9435a', tr`紅玫瑰`],
  ['#c9b2ea', '#8fd3e0', tr`極光`],
  ['#8f6247', '#e9c08a', tr`焦糖`],
  ['#a9d8cf', '#5a8fc0', tr`海洋`],
  ['#e7e9f1', '#4a4560', tr`水墨`],
];
const CHEEKS: readonly (readonly [strength: number, name: string])[] = [[0, tr`不要`], [0.45, tr`淡淡的`], [0.85, tr`一般‖腮紅`], [1, tr`紅通通`]];
const FANGS: readonly (readonly [fang: 0 | 1 | 2, name: string])[] = [[0, tr`不要`], [1, tr`一顆`], [2, tr`兩顆`]];

export type WorkProps = {
  readonly maker: Maker;
  /** So large the small pictures are, in the grids and in the rail. */
  readonly px: number;
  onTell(words: string): void;
  /** Has the figure turned so that this side of it is seen. */
  onSide(side: Side): void;
};

// ---------- the grids ----------

/** Many of them: as many in a row as there is room for. */
export const Grid = ({ label, many = false, bare = false, children }: { label: string; many?: boolean; bare?: boolean; children: React.ReactNode }): React.JSX.Element => (
  <Roving className="dress-grid" data-bare={bare ? '' : undefined} role={many ? 'group' : 'radiogroup'} aria-label={label}>
    {children}
  </Roving>
);
const [GAP, EDGE, WORDS] = [12, 17, 44];
/** So much wider than its picture a card may be. */
const LOOSE = 1.35;
/**
 * Few of them: each as large as the room lets it be, from the top left on as in the other grids, and the row as wide as
 * the room. `tall`: how much higher than wide its picture is.
 */
export function Roomy({ label, count, least, most = 240, tall = 1, many = false, children }: { label: string; count: number; least: number; most?: number; tall?: number; many?: boolean; children(px: number): React.ReactNode }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const [w, h] = useSize(box);
  const { px, across, wide } = useMemo(() => {
    let best = { px: 0, across: 1, wide: 0, worth: 0 };
    // Four and more are no larger than those of the pages beside them have to be: four in a row at the least.
    for (let across = count > 3 ? 4 : 1; across <= count; across++) {
      const rows = Math.ceil(count / across);
      const cell = (w - (across - 1) * GAP) / across - EDGE;
      const px = Math.floor(Math.min(cell, ((h - (rows - 1) * GAP) / rows - WORDS) / tall, most));
      // Rows that are full, unless the pictures get much smaller by that; and no more ground beside them than there has to be.
      // One left over by itself is worse, but for whole figures that would get too small for what their hands do.
      const alone = rows > 1 && count % across === 1 && (tall === 1 || cell >= 180);
      const worth = px * (count % across === 0 ? 1.25 : alone ? 0.7 : 1) * Math.min(1, (px / cell) * 1.15);
      if (worth > best.worth + 4) best = { px, across, wide: Math.min(cell, px * LOOSE) + EDGE, worth };
    }
    return best;
  }, [w, h, count, most, tall]);
  /** There is no room for all of them so: they stand as those of a larger number do, and are scrolled. */
  const isMany = px < least;
  return (
    <div className="dress-roomy" ref={box}>
      {w > 0 && (
        <Roving className={isMany ? 'dress-grid' : 'dress-grid dress-few'} role={many ? 'group' : 'radiogroup'} aria-label={label} style={isMany ? undefined : { gridTemplateColumns: `repeat(${across}, minmax(0, ${Math.floor(wide)}px))` }}>
          {children(isMany ? least : px)}
        </Roving>
      )}
    </div>
  );
}

const listed = (some: readonly Worn[]): string => some.map(({ kind, id }) => nameOf(kind, id)).join(tr`、`);
/** What was put on, and what had to go for it: the way back brings all of it back. */
const putOnWords = (kind: Kind, id: string, { off, moved, up, dress }: Fitted): string =>
  sentences(
    tr`換上「${nameOf(kind, id)}」。`,
    moved !== null && (moved === 'left' ? tr`另一邊已經有東西，所以戴在左邊。` : tr`另一邊已經有東西，所以戴在右邊。`),
    up && tr`頭髮跟著盤起來了。`,
    off.length > 0 && tr`不能一起穿戴的先拿掉了：${listed(off)}。`,
    dress && tr`它自己有裙子，下身先收起來。`,
  );

/** What one has on of this page, with its side and its colours, below the choices. */
function Wearing({ shelf, on, maker, onTell, onSide }: { shelf: Shelf; on: readonly Part[] } & Omit<WorkProps, 'px'>): React.JSX.Element | null {
  const { kind } = shelf;
  const { look, settled } = maker;
  const [picked, setPicked] = useState<string | null>(null);
  const now = on.find(({ id }) => id === picked) ?? on.at(-1);
  // The one that was put on last is the one whose colours are shown.
  const count = on.length;
  useEffect(() => setPicked(null), [count]);
  const item = now === undefined ? undefined : get(kind, now.id);
  const own = now === undefined ? [] : colours(look, kind, now.id);
  const hidden = useCovered(own, settled, now?.side);
  const isOfHair = kind === 'front' || kind === 'side' || kind === 'backhair' || item?.hair === true;
  const slots: readonly Slot[] = [...own, ...(isOfHair ? hairColours(look).map((channel) => ({ ...channel, palette: HAIR_COLOURS })) : [])];
  if (now === undefined) return isOfHair ? <Dock slots={slots} maker={maker} onTell={onTell} /> : null;
  const side = now.side ?? 'left';
  const turn = (to: Side): void => {
    if (side === to) return;
    const { look: next, swapped } = toSide(look, kind, now.id, to);
    onSide(to);
    maker.put(next);
    onTell(sentences(to === 'left' ? tr`「${nameOf(kind, now.id)}」換到左邊。` : tr`「${nameOf(kind, now.id)}」換到右邊。`, swapped.length > 0 && tr`${listed(swapped)}換到另一邊。`));
  };
  return (
    <Dock key={now.id} slots={slots} maker={maker} onTell={onTell}>
      {(on.length > 1 || item?.side === true) && (
        <div className="dress-ask">
          {on.length > 1 && (
            <Roving className="dress-some" role="radiogroup" aria-label={tr`身上戴著的`}>
              {on.map(({ id }) => (
                <button key={id} type="button" className="btn btn-plain btn-small" role="radio" aria-checked={id === now.id} onClick={() => setPicked(id)}>
                  {nameOf(kind, id)}
                </button>
              ))}
            </Roving>
          )}
          {item?.side === true && (
            <Roving className="dress-some" role="radiogroup" aria-label={tr`${nameOf(kind, now.id)}戴在哪一邊`}>
              <span className="dress-word">{tr`戴在哪一邊？`}</span>
              {(['left', 'right'] as const).map((to) => (
                <button key={to} type="button" className="btn btn-plain btn-small" role="radio" aria-checked={side === to} onClick={() => turn(to)}>
                  {to === 'left' ? tr`角色的左邊` : tr`角色的右邊`}
                </button>
              ))}
            </Roving>
          )}
        </div>
      )}
      {hidden.length > 0 && <p className="dress-word">{tr`${hidden.join(tr`、`)}現在被別的東西遮住，換顏色看不出來。`}</p>}
    </Dock>
  );
}

const COVERED = 'covered';
const covered = new Map<string, readonly string[]>();
/** Which of these colours something else lies over: the person is told, for changing one does nothing that can be seen. */
function useCovered(own: readonly Channel[], look: Made, side: Side | undefined): readonly string[] {
  const painter = usePainter();
  const [, setKnown] = useState(0);
  const { name: _, acts: __, ...as } = look;
  const key = JSON.stringify([as, own.map(({ name }) => name), side]);
  const now = useRef({ own, look });
  now.current = { own, look };
  useEffect(() => {
    const { own: channels, look: its } = now.current;
    if (channels.length === 0 || covered.has(key)) return;
    let isOver = false;
    const soon = setTimeout(
      () =>
        void painter
          .seen(its, channels.map((channel) => channel.set(its, farFrom(channel.value ?? its.hair.colour))), side === 'right' ? ['dr', 'ur'] : ['dl', 'ul'], { rank: RANK.moving, group: COVERED })
          .then((dots) => {
            if (typeof dots === 'string') return;
            if (covered.size > 200) covered.clear();
            covered.set(key, channels.filter((__, i) => dots[i]! <= 20).map(({ name }) => tr`「${name}」`));
            if (!isOver) setKnown((n) => n + 1);
          }),
      400,
    );
    return () => {
      isOver = true;
      clearTimeout(soon);
      painter.drop(COVERED);
    };
  }, [painter, key, side]);
  return covered.get(key) ?? [];
}

function Things({ id, maker, px, onTell, onSide }: { id: ShelfId } & WorkProps): React.JSX.Element {
  const shelf: Shelf = SHELVES[id];
  const { kind, name, none = false, only = () => true } = shelf;
  const { settled: look, had } = maker;
  const list = items(kind).filter(only);
  const isOf = (part: Part): boolean => list.some((item) => item.id === part.id);
  const on = worn(look, kind).filter(isOf);
  const many = kind === 'head' || kind === 'face' || kind === 'back' || kind === 'wrist';
  if (kind === 'bottom' && isDress(look)) return <OverDress maker={maker} px={px} onTell={onTell} />;
  /** What is put on is shown on her without the others of this page. */
  const bare = many ? on.reduce((its, part) => takeOff(its, kind, part.id), look) : look;
  const hadOf = (thing: string): Part | null => had.get(`${kind}/${thing}`) ?? null;
  const remember = (): void => {
    for (const part of worn(look, kind)) had.set(`${kind}/${part.id}`, part);
  };
  const press = (thing: string): void => {
    remember();
    if (on.some((part) => part.id === thing)) {
      if (!many && !none) return;
      maker.put(takeOff(look, kind, thing));
      return onTell(tr`拿掉「${nameOf(kind, thing)}」。`);
    }
    const fitted = fit(look, kind, thing, hadOf(thing));
    const side = partOf(fitted.look, kind, thing)?.side;
    if (side !== undefined) onSide(side);
    maker.put(fitted.look);
    onTell(putOnWords(kind, thing, fitted));
  };
  const cards = (size: number): React.ReactNode => (
    <>
      {none && (
        <Card name={tr`不要`} chosen={on.length === 0} many={many} onPress={() => on.length > 0 && (remember(), maker.put(bare === look ? takeOff(look, kind) : bare))}>
          <NothingOn px={size} />
        </Card>
      )}
      {list.map((item) => {
        const as = wear(bare, kind, item.id, on.find((part) => part.id === item.id) ?? hadOf(item.id));
        return (
          <Card key={item.id} name={nameOf(kind, item.id)} chosen={on.some((part) => part.id === item.id)} many={many} onPress={() => press(item.id)}>
            <Little look={as} piece={{ ...lookAt(shelf, as, item.id), px: size }} />
          </Card>
        );
      })}
    </>
  );
  const count = list.length + (none ? 1 : 0);
  return (
    <>
      <div className="dress-choices" role="tabpanel" aria-label={name}>
        {count <= 10 ? (
          <Roomy label={name} count={count} least={px} most={200} many={many}>
            {cards}
          </Roomy>
        ) : (
          <Grid label={name} many={many}>
            {cards(px)}
          </Grid>
        )}
      </div>
      <Wearing shelf={shelf} on={on} maker={maker} onTell={onTell} onSide={onSide} />
    </>
  );
}

/** A dress has its own skirt: in the place of what would not be seen below it there are the tops to change to. */
function OverDress({ maker, px, onTell }: Omit<WorkProps, 'onSide'>): React.JSX.Element {
  const { settled: look, had } = maker;
  return (
    <div className="dress-choices" role="tabpanel" aria-label={SHELVES.bottom.name}>
      <p className="dress-lead">{sentences(tr`「${nameOf('top', look.top.id)}」自己就有裙子。`, tr`換成上衣才能選下身：`)}</p>
      <Grid label={tr`換成上衣`}>
        {items('top')
          .filter((item) => item.skirt === undefined)
          .map(({ id }) => (
            <Card
              key={id}
              name={nameOf('top', id)}
              chosen={false}
              onPress={() => {
                had.set(`top/${look.top.id}`, look.top);
                maker.put(wear(look, 'top', id, had.get(`top/${id}`) ?? null));
                onTell(tr`換上「${nameOf('top', id)}」，現在可以選下身了。`);
              }}
            >
              <Little look={wear(look, 'top', id, had.get(`top/${id}`) ?? null)} piece={{ ...SHELVES.top.shows, px }} />
            </Card>
          ))}
      </Grid>
    </div>
  );
}

// ---------- the face, and the colour of the hair ----------

/** Colours on the figure itself: without names, for a colour has none. They are what is pressed, so there is no second row of them below. */
const Tones = <T,>({ name, all, shows, px, is, label, as, onTake, children }: { name: string; all: readonly T[]; shows: Look; px: number; is(one: T): boolean; label(i: number): string; as(one: T): Made; onTake(one: T): void; /** What is asked first. */ children?: React.ReactNode }): React.JSX.Element => (
  <div className="dress-choices" role="tabpanel" aria-label={name}>
    {children}
    <Grid label={name} bare>
      {all.map((one, i) => (
        <Card key={i} name={label(i)} words={false} chosen={is(one)} onPress={() => onTake(one)}>
          <Little look={as(one)} piece={{ ...shows, px }} />
        </Card>
      ))}
    </Grid>
  </div>
);

/** Over colours that are pressed on the figure itself: what else there is to have one from. `children`: what the colour is for, where that can be chosen. */
const OnTop = ({ slot, known, maker, children }: { slot: Slot; known: readonly string[]; maker: Maker; children?: React.ReactNode }): React.JSX.Element => (
  <div className="dress-free dress-on-top">
    {children}
    <LastUsed slot={slot} maker={maker} most={4} />
    <span className="dress-gap" />
    <OwnColour slot={slot} known={known} maker={maker} />
  </div>
);

/** The colour of both eyes, or of each by itself. */
function Eyes({ maker, px }: Omit<WorkProps, 'onSide' | 'onTell'>): React.JSX.Element {
  const { look: live, settled: look } = maker;
  const [at, setAt] = useState(0);
  const slotsOf = (its: Made): readonly Slot[] => {
    const { left, right } = its.eyes;
    return [{ name: tr`兩眼一起`, value: left === right ? left : null, own: null, likeHair: false, auto: false, set: (to, colour) => (colour === null ? to : { ...to, eyes: { ...to.eyes, left: colour, right: colour } }) }, ...eyeColours(its)];
  };
  const slot = slotsOf(live)[at]!;
  const now = slotsOf(look)[at]!.value;
  return (
    <>
      <p className="dress-lead dress-lead-top">{tr`眼睛是他們的特色，所以畫法固定，只能換顏色和小地方。`}</p>
      <Tones name={PAGE_NAMES.eyes} all={EYE_COLOURS} shows={{ box: [58, 62, 164], part: 'head' }} px={px} is={(one) => now === one} label={(i) => tr`眼睛的顏色 ${i + 1}`} as={(one) => slot.set(look, one)} onTake={(one) => (maker.used(one), maker.put(slot.set(look, one)))}>
        <OnTop slot={{ ...slot, value: slot.value ?? live.eyes.left }} known={EYE_COLOURS} maker={maker}>
          <Roving className="dress-slots" role="radiogroup" aria-label={tr`要改哪個顏色`}>
            {slotsOf(live).map(({ name, value }, i) => (
              <button key={name} type="button" className="dress-slot" role="radio" aria-checked={i === at} onClick={() => setAt(i)}>
                <i style={{ background: value ?? `linear-gradient(90deg, ${live.eyes.right} 50%, ${live.eyes.left} 50%)` }} />
                {name}
              </button>
            ))}
          </Roving>
        </OnTop>
      </Tones>
    </>
  );
}

function Face({ id, maker, px, onTell }: { id: Exclude<FacePage, 'eyes'> | 'mixes' } & Omit<WorkProps, 'onSide'>): React.JSX.Element {
  const { look: live, settled: look, put } = maker;
  const name = PAGE_NAMES[id];
  /** One of a few: each as large as there is room for. */
  const few = <T,>(all: readonly T[], shows: Look, is: (one: T) => boolean, nameIt: (one: T) => string, as: (one: T) => Made, key: (one: T) => string | number, below: React.ReactNode = null): React.JSX.Element => (
    <>
      <div className="dress-choices" role="tabpanel" aria-label={name}>
        <Roomy label={name} count={all.length} least={px} most={250}>
          {(size) =>
            all.map((one) => (
              <Card key={key(one)} name={nameIt(one)} chosen={is(one)} onPress={() => put(as(one))}>
                <Little look={as(one)} piece={{ ...shows, px: size }} />
              </Card>
            ))
          }
        </Roomy>
      </div>
      {below}
    </>
  );
  const { eyes, blush, hair } = look;
  if (id === 'lid') return few(parts.lids, ONE_EYE, (one) => eyes.lid === one.id, (one) => lidName(one.id), (one) => ({ ...look, eyes: { ...eyes, lid: one.id } }), (one) => one.id);
  if (id === 'lash') return few([0, 1, 2] as const, ONE_EYE, (one) => eyes.lash === one, lashName, (lash) => ({ ...look, eyes: { ...eyes, lash } }), (one) => one);
  if (id === 'brow') return few(parts.brows, ONE_EYE, (one) => look.brow.id === one.id, (one) => browName(one.id), (one) => ({ ...look, brow: { id: one.id } }), (one) => one.id);
  if (id === 'fang') {
    const { fang: now = 0, ...rest } = look;
    // It is seen where the mouth is open.
    return (
      <>
        <p className="dress-lead dress-lead-top">{tr`嘴巴張開的時候看得到。`}</p>
        <div className="dress-choices" role="tabpanel" aria-label={name}>
          <Roomy label={name} count={FANGS.length} least={px} most={250}>
            {(size) =>
              FANGS.map(([fang, its]) => {
                const as: Made = fang === 0 ? rest : { ...rest, fang };
                return (
                  <Card key={fang} name={its} chosen={now === fang} onPress={() => put(as)}>
                    <Little look={as} piece={{ box: [60, 96, 150], part: 'head', as: { pose: 'stand', face: 'laugh' }, px: size }} />
                  </Card>
                );
              })
            }
          </Roomy>
        </div>
      </>
    );
  }
  if (id === 'blush') {
    const slot: Slot = { name, value: live.blush.colour, own: null, likeHair: false, auto: false, palette: BLUSH_COLOURS, set: (to, colour) => (colour === null ? to : { ...to, blush: { ...to.blush, colour } }) };
    return few(CHEEKS, EYES, ([strength]) => Math.abs(blush.strength - strength) < 0.12, ([, its]) => its, ([strength]) => ({ ...look, blush: { ...blush, strength } }), ([strength]) => strength, blush.strength > 0 && <Dock slots={[slot]} maker={maker} onTell={onTell} />);
  }
  if (id === 'skin') {
    const slot: Slot = { name, value: live.skin, own: null, likeHair: false, auto: false, set: (to, colour) => (colour === null ? to : { ...to, skin: colour }) };
    return (
        <Tones name={name} all={SKIN_COLOURS} shows={{ box: [30, 92, 206], part: 'head' }} px={px} is={(one) => look.skin === one} label={(i) => tr`膚色 ${i + 1}`} as={(skin) => ({ ...look, skin })} onTake={(skin) => (maker.used(skin), put({ ...look, skin }))}>
          <OnTop slot={slot} known={SKIN_COLOURS} maker={maker} />
        </Tones>
    );
  }
  return (
    <>
      <div className="dress-choices" role="tabpanel" aria-label={name}>
        <Grid label={name}>
          {([[hair.colour, null, tr`不要漸層`], ...MIXES] as const).map(([colour, tip, its]) => {
            const as: Made = { ...look, hair: { ...hair, colour, tip } };
            return (
              <Card key={its} name={its} chosen={hair.colour === colour && hair.tip === tip} onPress={() => put(as)}>
                <Little look={as} piece={{ ...HAIR, px }} />
              </Card>
            );
          })}
        </Grid>
      </div>
      <Dock slots={hairColours(live).map((slot) => ({ ...slot, palette: HAIR_COLOURS }))} maker={maker} onTell={onTell} />
    </>
  );
}

// ---------- all of it ----------

/** Which group and which page of each was open the last time: as long as the page is there. */
export type WearAt = { readonly group: GroupId; readonly pages: Readonly<Partial<Record<GroupId, PageId>>> };
export const WEAR_FIRST: WearAt = { group: 'hair', pages: {} };

export function WearWork({ at, onAt, ...work }: { at: WearAt; onAt(at: WearAt): void } & WorkProps): React.JSX.Element {
  const { maker, px } = work;
  const group = GROUPS.find(({ id }) => id === at.group)!;
  const page = at.pages[group.id] ?? group.pages[0]!;
  const isLocked = maker.locks.has(group.id);
  return (
    <>
      <Roving className="dress-rail" role="tablist" aria-orientation="vertical" aria-label={tr`要改哪裡`}>
        {GROUPS.map(({ id, name }) => (
          <button key={id} type="button" className="dress-rail-one" role="tab" aria-selected={id === group.id} data-group={id} onClick={() => onAt({ ...at, group: id })}>
            <span className="dress-rail-picture">
              <KindSign of={id} size={px > 100 ? 40 : 29} />
            </span>
            <span className="dress-rail-name">{name}</span>
            {maker.locks.has(id) && (
              <span className="dress-locked" role="img" aria-label={tr`鎖住了`}>
                <Sign name="lock" size={14} />
              </span>
            )}
          </button>
        ))}
      </Roving>
      <div className="dress-work">
        <header className="dress-work-head">
          <h2>{group.name}</h2>
          {group.pages.length > 1 && (
            <Roving className="dress-pages" role="tablist" aria-label={group.name}>
              {group.pages.map((id) => (
                <button key={id} type="button" role="tab" aria-selected={id === page} onClick={() => onAt({ group: group.id, pages: { ...at.pages, [group.id]: id } })}>
                  {pageName(id)}
                </button>
              ))}
            </Roving>
          )}
          <span className="dress-gap" />
          <button
            type="button"
            className="btn btn-plain btn-small dress-lock"
            aria-pressed={isLocked}
            aria-label={tr`鎖住「${group.name}」，按「隨機」時不變`}
            onClick={() => {
              maker.lock(group.id);
              work.onTell(isLocked ? tr`按「隨機」時，「${group.name}」會跟著換。` : tr`按「隨機」時，「${group.name}」不會變。`);
            }}
          >
            <Sign name={isLocked ? 'lock' : 'open'} size={16} />
            <span>{isLocked ? tr`鎖住了` : tr`鎖住，隨機不變`}</span>
          </button>
        </header>
        {page in SHELVES ? <Things key={page} id={page as ShelfId} {...work} /> : page === 'eyes' ? <Eyes key={page} {...work} /> : <Face key={page} id={page as Exclude<FacePage, 'eyes'> | 'mixes'} {...work} />}
      </div>
    </>
  );
}
