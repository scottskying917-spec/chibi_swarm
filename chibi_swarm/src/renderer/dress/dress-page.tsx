import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import { LOOKS_MOST, type Fit, type Look, type LookGiven, type LookSlot, type LookTaken, type Worn } from '../../contracts/looks.ts';
import type { RoomTemplate } from '../../contracts/office-data.ts';
import { allMinis } from '../../domain/mini-looks.ts';
import { poseArtIn } from '../../domain/figure-view.ts';
import { takesOf } from '../../domain/look-check.ts';
import { slotName } from '../../domain/look-words.ts';
import { FIRST_ROWS, MORE_ROWS, type SlotRow } from '../../domain/looks.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { isHand } from '../../domain/pose-words.ts';
import { openPainter, type Painter } from '../../maker/painter.ts';
import { PLAIN } from '../../maker/ready.ts';
import { readMade, type Made } from '../../maker/wearing.ts';
import { sentences, tr } from '../../words/tr.ts';
import { useBuiltIn, type BuiltIn } from '../built-in.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { CheckLook } from '../looks/check-look.tsx';
import type { Read } from '../looks/check-stage.tsx';
import type { DrawSectionProps } from '../looks/draw-section.tsx';
import { useDrawing } from '../looks/drawing.ts';
import { behindOf, drawnAfter, exampleOf, pictureOf } from '../looks/example.ts';
import { nothingHalf, useHalf, useHalfNow, type HalfMade, type Open } from '../looks/half-made.ts';
import { useMinis } from '../minis.ts';
import { MadeLook, NewLook, type MakeLook, type Picture } from '../looks/new-look.tsx';
import { isTheirs, tripWaits, usePageTrip } from '../looks/page-trip.ts';
import { aroundOf, PoseSquare, type InSquare } from '../looks/pose-square.tsx';
import { endedWords, Going, PosesSection } from '../looks/poses-section.tsx';
import { doneNow, usePosing, type Posing } from '../looks/posing.ts';
import { SlotEditor } from '../looks/slot-editor.tsx';
import '../looks/looks.css';
import { AskPage } from './ask-page.tsx';
import { useAsking, type Asking } from './asking.ts';
import { Sign } from './bits.tsx';
import { draftOf, DRAFTS_MOST, keepDraft, newDraft, tidyDrafts, useNewDrafts } from './draft.ts';
import './dress.css';
import { MiniChange, MiniList } from './mini-dress.tsx';
import { MiniPicture } from './mini-picture.tsx';
import { PageHead } from './page-head.tsx';
import { HOW_FIRST, StageView, type How } from './stage-view.tsx';
import type { Shown } from './stage.ts';
import { Start } from './start.tsx';
import { Studio, type SaveLook, type SaidOf, type StudioProps } from './studio.tsx';
import { Wardrobe, type LookActs } from './wardrobe.tsx';

/**
 * 「換造型」, a page on the office's back: at the left the figure on its stage, at the right what can be done with it.
 * Whatever is pressed in the wardrobe is so at once. What is half made stays when the person goes elsewhere.
 */
export type DressPageProps = Pick<DrawSectionProps, 'drawing' | 'drawings' | 'vendors' | 'allowances' | 'trip' | 'onSetup' | 'onRemoveDrawing'> & {
  posing: Posing;
  asking: Asking;
  /** Something is being made for the rooms, and what is said of that: one thing at a time. */
  elsewhere: string | null;
  looks: readonly Look[];
  worn: Worn;
  who: Vendor;
  /** The room of the project on show: what a look does is looked at in a corner of it. */
  room: RoomTemplate;
  /** The app is to have its movements. */
  effects: boolean;
  onWho(who: Vendor): void;
  /** What is half made, kept by the page around it. */
  half: HalfMade;
  /** Something waits for the person in the chat. */
  waits: boolean;
  onClose(): void;
  /** Null: the look it came with. This and the ones below: false when it was not done. */
  onWear(vendor: Vendor, id: string | null): Promise<boolean>;
  onMake: MakeLook;
  onSave: SaveLook;
  onPut(id: string, slot: LookSlot, picture: Picture): Promise<boolean>;
  onFit(id: string, slot: LookSlot, fit: Fit): Promise<boolean>;
  onTakeOut(id: string, slot: LookSlot): Promise<boolean>;
  onRename(id: string, name: string): Promise<boolean>;
  onNature(id: string, nature: string): Promise<boolean>;
  onRemove(id: string): Promise<boolean>;
  /** Has the person save it in a file for somebody else; and choose such a file to be taken in. */
  onGive(id: string): Promise<LookGiven>;
  onTakeIn(): Promise<LookTaken>;
};

/** How a look was put together, with the name it has now; null where it was not put together here, or by an app that knows more than this one. */
function madeOf(look: Look): Made | null {
  const made = look.made === undefined ? null : (readMade(look.made.how)?.look ?? null);
  return made === null ? null : { ...made, name: look.name };
}

/** One of the four in the look it came with: its own pictures, and none of another's where it has none. */
const cameWith = (images: BuiltIn, who: Vendor, slot: string): InSquare | null => {
  const art = poseArtIn(images)(`${who}-${slot}`);
  return art === undefined ? null : { src: `./${images[`${who}-${slot}`]!.file}`, art };
};
function useShown(look: Look | null, who: Vendor, images: BuiltIn | null): Shown {
  const key = look === null ? who : `${look.id} ${JSON.stringify(look.pictures)}`;
  return useMemo<Shown>(() => ({ is: 'pictures', key, at: (slot) => (look !== null ? pictureOf(look, slot as LookSlot) : images === null ? null : cameWith(images, who, slot)) }), [key, images]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The helpers that draw: there from when they are first wanted until the page is left. */
function usePainterFrom(wanted: boolean): Painter | null {
  const [paints, setPaints] = useState(wanted);
  if (wanted && !paints) setPaints(true);
  const [painter, setPainter] = useState<Painter | null>(null);
  useEffect(() => {
    if (!paints) return;
    const its = openPainter();
    setPainter(its);
    return () => {
      setPainter(null);
      its.end();
    };
  }, [paints]);
  return painter;
}

const NOT_KEPT = tr`這次沒有存起來，再試一次。`;

/** One row of poses: a press on one opens its own page. */
function Row({ row, look, who, images, drawn, onOpen }: { row: SlotRow; look: Look; who: Vendor; images: BuiltIn | null; /** Those that are being drawn. */ drawn: readonly LookSlot[]; onOpen(slot: LookSlot): void }): React.JSX.Element {
  const around = aroundOf(row.slots.map(({ slot }) => pictureOf(look, slot)));
  return (
    <li className="look-row-card">
      <p className="look-row-name">
        {row.name}
        <small>{row.says}</small>
      </p>
      <div className="look-row-slots">
        {row.slots.map(({ slot, name }) => {
          const own = pictureOf(look, slot);
          return (
            <button key={slot} type="button" className="look-cell" data-has={own === null ? undefined : ''} data-slot={slot} data-drawn={drawn.includes(slot) ? '' : undefined} aria-label={drawn.includes(slot) ? tr`${slotName(slot)}，正在畫` : own === null ? tr`${slotName(slot)}，還沒有圖` : tr`${slotName(slot)}，已經有圖`} onClick={() => onOpen(slot)}>
              <PoseSquare example={own !== null ? behindOf(look, slot) : images === null ? null : exampleOf(images, who, slot)} own={own} around={around} />
              <span>{drawn.includes(slot) ? tr`正在畫…` : own === null ? tr`＋ ${name}` : name}</span>
            </button>
          );
        })}
      </div>
    </li>
  );
}

/** Where one is put together: how it begins is settled as it is opened. */
function StudioAt({ open, of, ...studio }: { open: Extract<Open, { is: 'studio' }>; of: Look | null } & Omit<StudioProps, 'draft' | 'first' | 'saved' | 'wasLeft' | 'who' | 'of'>): React.JSX.Element {
  const [begins] = useState(() => {
    const saved = of === null ? null : madeOf(of);
    const left = draftOf(open.draft);
    return { first: left ?? open.first ?? saved ?? PLAIN, saved, wasLeft: left !== null };
  });
  return <Studio {...studio} {...begins} who={open.who} draft={open.draft} of={of} />;
}

export function DressPage(props: DressPageProps): React.JSX.Element {
  const { looks, worn, who, half, effects, asking, onWho } = props;
  const known = useBuiltIn();
  const images = known === 'none' ? null : known;
  const loaded = useRef<Read>(new Map()).current;
  const [open, setOpen] = useHalf(half, 'open');
  const [how, setHow] = useState<How>(HOW_FIRST);
  /** Where the keyboard was when a page was opened over the wardrobe: it is there again when that is. */
  const from = useRef<string | null>(null);
  const page = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState(false);
  /** What came of what was done last; `just`: the look that came in by it. */
  const [outcome, setOutcome] = useState<{ readonly words: string; readonly just?: string } | 'not-one' | null>(null);
  /** Opens a page in the place of the wardrobe, with nothing half made on it, or goes back to that. */
  const goTo = (next: Open | null): void => {
    if (open === null && next !== null) from.current = next.is === 'new' ? '.dress-new' : next.is === 'check' ? '.dress-check-open' : next.is === 'poses' ? '.dress-poses-open' : next.is === 'studio' ? '.dress-studio-open' : null;
    // What was ticked as wrong is so until another is in its place.
    Object.assign(half, nothingHalf(), { ticked: half.ticked });
    setFailed(false);
    setOutcome(null);
    setOpen(next);
  };
  const onList = open === null;
  const littles = useMinis();
  /** The one of the subagents on the stage. */
  const [littleOne, setLittleOne] = useState<string | null>(null);
  useEffect(() => {
    if (onList && from.current !== null) page.current?.querySelector<HTMLElement>(from.current)?.focus();
  }, [onList]);
  // Another window, or a day before: what was not finished of a look that is gone meanwhile goes too.
  useEffect(() => tidyDrafts(looks), []); // eslint-disable-line react-hooks/exhaustive-deps

  const look = looks.find(({ id }) => id === worn[who]) ?? null;
  // A picture is of the look it was opened in, whoever of the four is picked meanwhile.
  const inHand = open !== null && open.is !== 'new' && open.is !== 'minis' ? looks.find(({ id }) => id === open.look) : undefined;
  const { doing: asks, came: dressed } = useAsking(asking);
  const drafts = useNewDrafts();
  const painter = usePainterFrom(open === null || open.is === 'studio' || (open.is === 'new' && open.way === null));
  const full = looks.length >= LOOKS_MOST;
  const shown = useShown(inHand ?? look, who, images);
  const canRework = useMemo(() => look !== null && madeOf(look) !== null, [look]);

  // What one of the four put together opens by itself where the person waits for it.
  const awaits = open?.is === 'new' && open.way === 'ask';
  useEffect(() => {
    if (awaits && dressed !== null) goTo({ is: 'studio', draft: dressed.of, look: null, first: null, who });
  }, [awaits, dressed]); // eslint-disable-line react-hooks/exhaustive-deps

  const just = outcome !== null && typeof outcome === 'object' && looks.some(({ id }) => id === outcome.just) ? outcome.just : undefined;
  useEffect(() => {
    if (just !== undefined) page.current?.querySelector<HTMLElement>('.look-card[data-just]')?.focus();
  }, [just]);
  const does = (work: Promise<boolean>, after?: () => void): void => {
    setFailed(false);
    setOutcome(null);
    void work
      .catch(() => false)
      .then((done) => {
        setFailed(!done);
        if (done) after?.();
      });
  };
  const give = (id: string): void =>
    does(
      props.onGive(id).then((gave) => {
        if (typeof gave === 'object') setOutcome({ words: gave.without === 0 ? tr`存好了，把這個檔案傳給對方就可以了。` : tr`存好了，但有 ${gave.without} 張圖打不開，沒有放進檔案。` });
        return gave !== 'failed';
      }),
    );
  /** One dialog at a time, however often the button is pressed before it comes. */
  const choosing = useRef(false);
  const takeIn = (): void => {
    if (choosing.current) return;
    choosing.current = true;
    does(
      props
        .onTakeIn()
        .then((took) => {
          if (typeof took === 'object') setOutcome({ words: tr`加入了「${took.name}」。按一下就能換上。`, just: took.id });
          else if (took === 'not-one') setOutcome('not-one');
          // As many as there can be: the list says so by itself.
          return took !== 'failed';
        })
        .finally(() => (choosing.current = false)),
    );
  };
  const acts: LookActs = {
    onName: (one, name) => does(props.onRename(one.id, name)),
    onGive: (one) => give(one.id),
    // The button that was pressed goes with it, and the keyboard is on the first of those that stay.
    onRemove: (one) =>
      does(props.onRemove(one.id), () => {
        keepDraft(one.id, null);
        page.current?.querySelector<HTMLElement>('.look-card')?.focus();
      }),
  };

  // One screen back, as on the board. What is open over the page goes first, and a picture that is being set right is not lost by it.
  const escape = useEffectEvent((event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || half.dots !== null || document.querySelector(':popover-open') !== null) return;
    (page.current?.querySelector<HTMLElement>('.look-back') ?? page.current?.querySelector<HTMLElement>('.dress-back'))?.click();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => escape(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const { run, ended } = usePosing(props.posing);
  const { doing, came } = useDrawing(props.drawing);
  const trip = usePageTrip(props.trip);
  const [dots, another] = [useHalfNow(half, 'dots'), useHalfNow(half, 'another')];
  const drew = doing !== null ? (doing.onPage && isTheirs(trip) ? tr`等你看一下` : tr`正在畫…`) : came !== null ? tr`畫好了，去看看` : null;
  const drawn = run !== null && run.look === inHand?.id ? doneNow(run) : [];
  /** A picture of the person's own is in the place where a slot tells of its drawing. */
  const covered = open?.is === 'slot' && (dots !== null || (another && inHand?.pictures[open.slot] !== undefined));
  /** Whether the page itself tells how the drawing of this look's poses goes: else it is told above. */
  const tellsOf = (id: string): boolean => open !== null && (open.is === 'made' || open.is === 'check' || open.is === 'poses' || open.is === 'slot') && open.look === id && !covered;
  const goesOn = run !== null && !(tellsOf(run.look) && (open?.is !== 'slot' || doneNow(run).includes(open.slot))) ? run : null;
  // One the person ended is told of by that.
  const over = run === null && ended !== null && ended.why !== 'stopped' && !tellsOf(ended.look) ? ended : null;
  const nameOf = (id: string): string | undefined => looks.find((one) => one.id === id)?.name;
  const overOf = over === null ? undefined : nameOf(over.look);
  /** A character is being drawn on the page on the web, and waits for a word of the person's, who sees something else here. */
  const waitsFor = doing?.onPage === true && !(open?.is === 'new' && open.way === 'draw' && dots === null) ? tripWaits(trip) : null;
  /** What was put together meanwhile, where the person is at something else. */
  const isThere = dressed !== null && !awaits && !(open?.is === 'studio' && open.draft === dressed.of) ? dressed : null;
  /** Something is half made here that would be gone if the page went elsewhere by a press on what is told. */
  const holds = dots !== null || (open?.is === 'minis' && open.change !== null);

  const posesOf = (its: Look) => ({
    look: its,
    posing: props.posing,
    drawing: props.drawing,
    vendors: props.vendors,
    allowances: props.allowances,
    trip: props.trip,
    onSetup: props.onSetup,
    onNature: (nature: string) => props.onNature(its.id, nature),
    onCheck: () => goTo({ is: 'check', look: its.id, who }),
  });
  const drawsWith = { posing: props.posing, drawing: props.drawing, vendors: props.vendors, allowances: props.allowances, trip: props.trip, onSetup: props.onSetup, busy: doing !== null };

  const strips = (
    <>
      {goesOn !== null && (
        <div className="dress-strip look-elsewhere">
          <Going run={goesOn} of={nameOf(goesOn.look) ?? ''} trip={props.trip} onStop={props.posing.stop} />
        </div>
      )}
      {asks !== null && !awaits && (
        <div className="dress-strip">
          <p role="status">{tr`${NAMES[asks.vendor]} 正在幫你搭新造型。`}</p>
          <button type="button" className="btn btn-plain btn-small" onClick={asking.stop}>
            {tr`停下來`}
          </button>
        </div>
      )}
      {isThere !== null && (
        <div className="dress-strip">
          <p role="status">{tr`${NAMES[isThere.vendor]} 幫你搭好「${isThere.name}」了。`}</p>
          {!holds && (
            <button type="button" className="btn btn-confirm btn-small" onClick={() => goTo({ is: 'studio', draft: isThere.of, look: null, first: null, who })}>
              {tr`去看看`}
            </button>
          )}
          <button type="button" className="btn btn-plain btn-small" onClick={asking.read}>
            {tr`等一下再看`}
          </button>
        </div>
      )}
      {waitsFor !== null && (
        <div className="dress-strip">
          <p role="status">{waitsFor.words}</p>
          {!holds && (
            <button type="button" className="btn btn-plain btn-small" onClick={() => goTo({ is: 'new', way: 'draw' })}>
              {tr`去看看`}
            </button>
          )}
        </div>
      )}
      {over !== null && (
        <div className="dress-strip">
          <p role="status">{overOf === undefined ? endedWords(over) : sentences(tr`「${overOf}」的動作：`, endedWords(over))}</p>
          {overOf !== undefined && over.drawn > 0 && !holds && (
            <button type="button" className="btn btn-confirm btn-small" onClick={() => goTo({ is: 'check', look: over.look, who })}>
              {tr`看他演一遍`}
            </button>
          )}
          <button type="button" className="btn btn-plain btn-small" onClick={props.posing.read}>
            {tr`知道了`}
          </button>
        </div>
      )}
      {failed && !onList && (
        <p className="dress-strip" role="alert">
          {NOT_KEPT}
        </p>
      )}
    </>
  );
  /** What came of what was done last stands in the bar of the wardrobe: nothing below it moves for that. */
  const says = failed ? NOT_KEPT : outcome === 'not-one' ? tr`這個檔案不是造型，或是壞掉了。` : outcome?.words;
  const told = says !== undefined && (
    <p className="dress-came" role={failed || outcome === 'not-one' ? 'alert' : 'status'} key={says} title={says}>
      <span>{says}</span>
    </p>
  );

  const toList = (): void => goTo(null);
  const stage = (of: Look | null): React.ReactNode => images !== null && <StageView shown={shown} name={of?.name ?? NAMES[who]} how={how} onHow={setHow} painter={null} images={images} loaded={loaded} effects={effects} />;
  const two = (left: React.ReactNode, right: React.ReactNode, tabs: React.ReactNode = null): React.JSX.Element => (
    <div className="dress-main">
      <div className="dress-left">{left}</div>
      <div className="dress-side" data-tabs={tabs === null ? undefined : ''}>
        {tabs}
        <div className="dress-panel dress-scrolls looks-panel">{right}</div>
      </div>
    </div>
  );
  /** The two ways to look at one that is of pictures: all it does, and what else it could do. */
  const tabsOf = (its: Look, at: 'check' | 'poses'): React.JSX.Element | null =>
    madeOf(its) !== null ? null : (
      <div className="dress-tabs" role="tablist" aria-label={tr`「${its.name}」的動作`}>
        {(['check', 'poses'] as const).map((is) => (
          <button key={is} type="button" role="tab" aria-selected={is === at} onClick={() => is !== at && goTo({ is, look: its.id, who: open !== null && 'who' in open ? open.who : who })}>
            {is === 'check' ? tr`驗收動作` : tr`加動作`}
          </button>
        ))}
      </div>
    );

  /** The bar of the wardrobe and of the subagents, who are chosen beside the four. */
  const bar = (
    <PageHead backTo={props.waits ? tr`有事等你決定，回辦公室` : tr`回辦公室`} onBack={props.onClose} title={tr`換造型`} first>
      <div className="dress-who" role="radiogroup" aria-label={tr`換誰的造型`}>
        {VENDORS.map((vendor) => (
          <button
            key={vendor}
            type="button"
            role="radio"
            aria-checked={onList && vendor === who}
            className={`dress-who-one vendor-${vendor}`}
            onClick={() => {
              if (onList) {
                setFailed(false);
                setOutcome(null);
              } else goTo(null);
              onWho(vendor);
            }}
          >
            <HeadPicture vendor={vendor} size="toolbar" />
            {NAMES[vendor]}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={!onList} className="dress-who-one dress-who-minis" onClick={() => onList && goTo({ is: 'minis', change: null })}>
          <MiniPicture wear={allMinis(littles)[0]!.wear} part="head" px={34} />
          {tr`子代理`}
        </button>
      </div>
      <span className="dress-gap" />
      {told}
      {onList && (
        <button type="button" className="btn btn-confirm dress-go dress-new" onClick={() => goTo({ is: 'new', way: null })}>
          <Sign name="plus" />
          {tr`做新造型`}
        </button>
      )}
    </PageHead>
  );

  const screen = (): React.JSX.Element => {
    if (open?.is === 'minis') {
      const { change } = open;
      return change === null ? (
        <>
          {bar}
          {strips}
          <MiniList effects={effects} picked={littleOne} onPick={setLittleOne} onChange={(of) => goTo({ is: 'minis', change: of })} />
        </>
      ) : (
        <MiniChange
          change={change}
          effects={effects}
          // What is half made of it stays when the person goes elsewhere.
          onChange={(to) => setOpen({ is: 'minis', change: to })}
          onDone={(id) => {
            setLittleOne(id);
            goTo({ is: 'minis', change: null });
          }}
          onClose={() => goTo({ is: 'minis', change: null })}
        >
          {strips}
        </MiniChange>
      );
    }
    if (open?.is === 'studio' && (open.look === null || inHand !== undefined)) {
      const said: SaidOf | null = dressed?.of === open.draft ? { who: dressed.vendor, says: dressed.says, missing: dressed.missing } : null;
      return painter === null || images === null ? (
        <PageHead backTo={tr`回衣櫃`} onBack={toList} />
      ) : (
        <StudioAt
          key={open.draft}
          open={open}
          of={inHand ?? null}
          said={said}
          onRead={asking.read}
          looks={looks}
          painter={painter}
          images={images}
          loaded={loaded}
          effects={effects}
          how={how}
          onHow={setHow}
          onSave={props.onSave}
          onDone={(id, name) => {
            if (said !== null) asking.read();
            goTo(null);
            setOutcome({ words: worn[who] === id || open.look !== id ? tr`「${name}」存好了，${NAMES[open.who]} 穿上了！` : tr`「${name}」存好了。`, just: id });
          }}
          onClose={toList}
        >
          {strips}
        </StudioAt>
      );
    }
    if (open?.is === 'new' && open.way === null)
      return (
        <>
          <PageHead backTo={tr`回衣櫃`} onBack={toList} title={tr`做新造型`} />
          {strips}
          {painter !== null && <Start painter={painter} drafts={drafts} full={full} drew={drew} onStudio={(first) => goTo({ is: 'studio', draft: newDraft(), look: null, first, who })} onDraft={(draft) => goTo({ is: 'studio', draft, look: null, first: null, who })} onWay={(way) => goTo({ is: 'new', way })} />}
        </>
      );
    if (open?.is === 'new' && open.way !== null) {
      const { way } = open;
      return (
        <>
          <PageHead backTo={tr`回做新造型`} onBack={() => goTo({ is: 'new', way: null })} title={way === 'ask' ? tr`AI 幫我搭` : way === 'draw' ? tr`照我的圖請 AI 畫` : tr`直接用我的圖`}>
            {way !== 'ask' && <em className="is-trial">{tr`實驗性功能`}</em>}
          </PageHead>
          {strips}
          <div className="dress-sheet looks-panel">
            {way === 'ask' ? (
              <AskPage asking={asking} half={half} inTheWay={run !== null || doing !== null ? tr`正在畫圖，等它畫完再開始` : props.elsewhere} left={drafts.length >= DRAFTS_MOST ? drafts.length : null} vendors={props.vendors} allowances={props.allowances} onSetup={props.onSetup} />
            ) : (
              <NewLook
                who={who}
                looks={looks}
                images={images}
                half={half}
                way={way}
                drawing={props.drawing}
                drawings={props.drawings}
                busy={run !== null ? tr`正在畫造型的動作，等它畫完，或先按「停下來」` : props.elsewhere}
                onRemoveDrawing={props.onRemoveDrawing}
                vendors={props.vendors}
                allowances={props.allowances}
                trip={props.trip}
                full={full}
                onSetup={props.onSetup}
                onMake={async (...made) => {
                  const id = await props.onMake(...made);
                  if (id !== null) {
                    // What was drawn is a look now: the next new one begins with nothing.
                    if (way === 'draw') props.drawing.take(null);
                    goTo({ is: 'made', look: id, who });
                  }
                  return id;
                }}
              />
            )}
          </div>
        </>
      );
    }
    if (open !== null && open.is !== 'new' && open.is !== 'studio' && inHand !== undefined) {
      return (
        <>
          <PageHead backTo={tr`回衣櫃`} onBack={toList} title={open.is === 'check' ? tr`驗收動作：${inHand.name}` : inHand.name} />
          {strips}
          {open.is === 'check' ? (
            <CheckLook
              key={inHand.id}
              look={inHand}
              at={open.at}
              who={open.who}
              room={props.room}
              effects={effects}
              images={images}
              half={half}
              draws={drawsWith}
              onPut={(slot, picture) => props.onPut(inHand.id, slot, picture)}
              onSlot={(slot) => goTo({ is: 'slot', look: inHand.id, slot, who: open.who, checks: true })}
              onStudio={madeOf(inHand) === null ? null : () => goTo({ is: 'studio', draft: inHand.id, look: inHand.id, first: null, who: open.who })}
              frame={(played, rest) => two(played ?? stage(inHand), rest, tabsOf(inHand, 'check'))}
            />
          ) : open.is === 'made' ? (
            two(
              stage(inHand),
              <MadeLook
                {...posesOf(inHand)}
                who={open.who}
                onOwn={() => {
                  goTo({ is: 'poses', look: inHand.id, who: open.who });
                  // To the first pose there is no picture of yet.
                  requestAnimationFrame(() => page.current?.querySelector<HTMLElement>('.look-cell:not([data-has])')?.focus());
                }}
                onDone={toList}
              />,
            )
          ) : open.is === 'poses' ? (
            two(
              stage(inHand),
              <>
                <PosesSection key={inHand.id} {...posesOf(inHand)} />
                <h4 className="dress-list-more">{tr`自己放圖，或一張一張請 AI 畫`}</h4>
                <ul className="look-rows">
                  {[...FIRST_ROWS, ...MORE_ROWS].map((row) => (
                    <Row key={row.name} row={row} look={inHand} who={open.who} images={images} drawn={drawn} onOpen={(slot) => goTo({ is: 'slot', look: inHand.id, slot, who: open.who })} />
                  ))}
                </ul>
              </>,
              tabsOf(inHand, 'poses'),
            )
          ) : (
            two(
              stage(inHand),
              <SlotEditor
                key={open.slot}
                look={inHand}
                slot={open.slot}
                example={images === null ? null : exampleOf(images, isHand(open.slot) ? drawnAfter(open.who, open.slot) : open.who, open.slot)}
                pattern={images === null ? null : exampleOf(images, drawnAfter(open.who, open.slot), open.slot)}
                half={half}
                draws={drawsWith}
                backTo={open.checks === true ? tr`回驗收動作` : tr`回全部動作`}
                acts={{ onPut: (slot, picture) => props.onPut(inHand.id, slot, picture), onFit: (slot, fit) => props.onFit(inHand.id, slot, fit), onTakeOut: (slot) => props.onTakeOut(inHand.id, slot) }}
                onBack={() => goTo(open.checks === true ? { is: 'check', look: open.look, who: open.who, at: open.slot } : { is: 'poses', look: open.look, who: open.who })}
              />,
            )
          )}
        </>
      );
    }
    return (
      <>
        {bar}
        {strips}
        {two(
          <>
            {stage(look)}
            <div className="dress-under">
              <h2>{look?.name ?? tr`原本的樣子`}</h2>
              {look === null ? (
                <p>{tr`${NAMES[who]} 本來的樣子。`}</p>
              ) : (
                <div className="dress-under-row">
                  {canRework && (
                    <button type="button" className="btn btn-confirm btn-small dress-studio-open" onClick={() => goTo({ is: 'studio', draft: look.id, look: look.id, first: null, who })}>
                      <Sign name="pen" size={16} />
                      {tr`改造型`}
                    </button>
                  )}
                  {takesOf(look).length > 0 && (
                    <button type="button" className="btn btn-frame btn-small dress-check-open" onClick={() => goTo({ is: 'check', look: look.id, who })}>
                      {tr`驗收動作`}
                    </button>
                  )}
                  {!canRework && (
                    <button type="button" className="btn btn-frame btn-small dress-poses-open" onClick={() => goTo({ is: 'poses', look: look.id, who })}>
                      {tr`加動作`}
                    </button>
                  )}
                  <button type="button" className="btn btn-frame btn-small" onClick={() => give(look.id)}>
                    <Sign name="out" size={16} />
                    {tr`匯出給別人`}
                  </button>
                </div>
              )}
            </div>
          </>,
          <Wardrobe
            who={who}
            looks={looks}
            worn={worn}
            images={images}
            just={just}
            drafts={drafts}
            painter={painter}
            acts={acts}
            onWear={(id) => {
              if (id !== (look?.id ?? null)) does(props.onWear(who, id));
            }}
            onTakeIn={takeIn}
            onDraft={(draft) => goTo({ is: 'studio', draft, look: null, first: null, who })}
            onStudio={(first) => goTo({ is: 'studio', draft: newDraft(), look: null, first, who })}
            onDrop={(of) => keepDraft(of, null)}
            onNew={() => goTo({ is: 'new', way: null })}
          />,
        )}
      </>
    );
  };
  return (
    <section ref={page} className="board setup dress" aria-label={tr`換造型`}>
      {screen()}
    </section>
  );
}
