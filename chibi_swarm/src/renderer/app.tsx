import { lazy, Suspense, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Vendor } from '../contracts/activity.ts';
import { effectsOn, type AppState, type SeatsAtWork } from '../contracts/app-api.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import { OWN_PIECES_MOST } from '../contracts/own-pieces.ts';
import type { Arrangement } from '../contracts/rooms.ts';
import { keptIn } from '../domain/board-set.ts';
import { aloneOf, leadOf, readiness } from '../domain/board.ts';
import { LIMIT_TEXT, MOOD_SHOWS } from '../domain/character.ts';
import { headsOf } from '../domain/heads.ts';
import { liveDesks, OPEN_CHAT, outsideCards, seatedDesks, SEEN } from '../domain/live-room.ts';
import { notArrangedWords, notDressedWords } from '../domain/draw-words.ts';
import { moveEnd, type MoveEnd } from '../domain/move-words.ts';
import { NAMES } from '../domain/name-tags.ts';
import { dressedIn, type Dressed } from '../domain/looks.ts';
import { roomWith, type StyledRoom } from '../domain/own-room.ts';
import { answerByBubble, answersFor, pendingOf } from '../domain/pending.ts';
import { parsePrefs, pinnedAfter, printPrefs, type Prefs } from '../domain/prefs.ts';
import { nameIn, turns } from '../domain/room-edit.ts';
import { DEFAULT_ROOM, ROOMS } from '../domain/room.ts';
import { summaryOf } from '../domain/room-summary.ts';
import { asleep, helped, ledBy, paused, played, rested, shownLive, steppedOn, type Day, type LiveDesks } from '../domain/room-day.ts';
import { allowanceWords, leadFirst, shownOf } from '../domain/quota-words.ts';
import { moodScript, RUNS } from '../domain/tryout.ts';
import { whereIs } from '../domain/tryout-play.ts';
import { newsDue } from '../domain/update-words.ts';
import ABOUT_THIS from '../../news.json' with { type: 'json' };
import { appLink, ask, toldAt, useApp } from './app-link.ts';
import { BoardPage } from './board/board-page.tsx';
import type { Shown } from './board/proposal-panel.tsx';
import { useLooking } from './board/use-looking.ts';
import { leadsHere } from './chat/chat-panel.tsx';
import { useAsking } from './dress/asking.ts';
import { asking } from './dress/the-asking.ts';
import { chatsOf, doneHere, othersOf, useOpenChat, useSeen } from './chat/open-chat.ts';
import { useBrings } from './chat/brings.ts';
import { pictureWaits, usePagePictures } from './chat/page-picture.ts';
import { pagePictures } from './chat/the-page-picture.ts';
import { chatRoom, useChatCards } from './chat/use-chat.ts';
import { terminals, useTerminals } from './chat/use-terminals.ts';
import { Anew } from './frame/anew.tsx';
import { ChatCard } from './frame/chat-card.tsx';
import type { Led } from './frame/led.ts';
import { OfficeFrame } from './frame/office-frame.tsx';
import { QuotaList, type QuotaRow } from './frame/quota-list.tsx';
import { keepWhere, whereWas } from './frame/where.ts';
import { keepHost } from './frame/meeting-turn.ts';
import { MeetingButton, type Question } from './frame/meeting.tsx';
import { DrawnNotice, ModelNotice } from './frame/model-notice.tsx';
import { OfficeMenu } from './frame/office-menu.tsx';
import { DressedAs } from './looks/dressed.tsx';
import { nothingHalf } from './looks/half-made.ts';
import { drawnOver, useDrawing } from './looks/drawing.ts';
import { drawing } from './looks/the-drawing.ts';
import { endedWords } from './looks/poses-section.tsx';
import { usePosing } from './looks/posing.ts';
import { posing } from './looks/the-posing.ts';
import { tripWaits, usePageTrip } from './looks/page-trip.ts';
import { pageTrip } from './looks/the-page-trip.ts';
import { RoomToolbar } from './frame/room-toolbar.tsx';
import { TopBar } from './frame/top-bar.tsx';
import { HelpPage, type HelpTab } from './help/help-page.tsx';
import { NewsCard } from './frame/news-card.tsx';
import { endsWithApp, UpdateAway } from './frame/update-card.tsx';
import { useWindowColour } from './frame/window-colour.ts';
import { hearFilms, leaveMusicBehind, music } from './music.ts';
import { redrawn } from './looks/the-redrawing.ts';
import { minis, useMinis } from './minis.ts';
import { hearRing, ringFor } from './ring.ts';
import { useRoomChange, type Place } from './room-change.ts';
import { isStopped, madeWords, useMaking } from './rooms/making.ts';
import { parcel } from './rooms/parcel.ts';
import { mountRoom, roomDay, roomLooks, roomPlace, roomView, setRoomCosts } from './room-stage.ts';
import { ArrangeBar, ArrangeButton, PieceButtons, PieceSteps } from './rooms/arrange-controls.tsx';
import { arrangementOf, roomOfArranging } from './rooms/arranging.ts';
import { askedRooms } from './rooms/asked-rooms.ts';
import { keepingOwn } from './rooms/keep-own.ts';
import { roomArrange } from './rooms/room-arrange.ts';
import { RoomPanel, type RoomTab } from './rooms/room-panel.tsx';
import { making } from './rooms/the-making.ts';
import { roomAsking } from './rooms/the-room-asking.ts';
import { arranger, useArranging, useArrangingRoom } from './rooms/use-arranging.ts';
import type { SetupActs } from './setup/setup-acts.tsx';
import { NewerAway, SetupAway, SetupHere } from './setup/setup-here.tsx';
import type { FromBoard } from './setup/setup-page.tsx';
import { mountStage } from './stage.ts';
import type { LanguagesProps } from './frame/settings-menu.tsx';
import { TryoutPanel } from './tryout-panel.tsx';
import { tr } from '../words/tr.ts';

const asked = new URLSearchParams(location.search);
/** The measuring stage is shown only where a start asks for it by saying which pictures it is to load. */
const measuring = asked.has('load');
/** The room alone, filling the window: for what is asked of the stage itself, and for measuring. */
const bare = asked.has('bare');
/** Whether a new person is met by the page that gets the four ready. An isolated run has a new person every time: there only where it asks for it. */
const welcomes = !asked.has('isolated') || asked.has('welcome');

function Measuring() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => mountStage(host.current!), []);
  return <div ref={host} style={{ width: '100%', height: '100%' }} />;
}

/** The element the room is drawn in: it fills whatever holds it. */
function RoomHost() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => mountRoom(host.current!), []);
  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}

/** Under this name the frame's preferences are kept in the window's own storage. */
const PREFS_KEY = 'chibi.prefs';

/** What the frame remembers between starts, and a way to change part of it. Storage that cannot be read or written is done without. */
function usePrefs(): [Prefs, (change: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState<Prefs>(() => {
    try {
      return parsePrefs(localStorage.getItem(PREFS_KEY));
    } catch {
      return parsePrefs(null);
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, printPrefs(prefs));
    } catch {
      // Not kept: the next start begins with the defaults.
    }
  }, [prefs]);
  return [prefs, (change) => setPrefs((was) => ({ ...was, ...change }))];
}

/**
 * What a character was last told: the name the 「試玩」 panel shows for it, its id when it is a whole run or an
 * answer, which telling it was (every telling has its own number, a replay too: a card says which one it asks
 * about), and the telling itself, done again by 「重播」.
 */
type Telling = (room: RoomTemplate, day: Day, vendor: Vendor, now: number) => Day;
type Told = { name: string; id: string | null; ask: number; to: Telling };

/** The styles a room can have, as the office's menu offers them. */
const STYLES = Object.entries(ROOMS).map(([id, room]) => ({ id, name: room.name }));
/** The project's name where there is none: everything shown is of the try-out. */
const TRYOUT_NAME = tr`示範辦公室`;
/** What the four have left as the try-out opens: made-up numbers, moved from the 「試玩」 panel, so that every look of the faces can be seen. */
const DEMO_QUOTAS: Readonly<Record<Vendor, number>> = { claude: 100, gpt: 80, gemini: 45, grok: 20 };
const VENDORS = Object.keys(DEMO_QUOTAS) as Vendor[];
/** Whose the leading place in the room is as long as nobody works: the board's first to lead, or the only one there is. */
const firstLead = ({ board, vendors }: AppState): Vendor => aloneOf(vendors) ?? leadOf(board).picks[0]!.vendor;
/** What the four do in a project, by what was told last of it, with the one leading who is the board's first to lead. Null: there is no project. */
function liveIn(app: AppState, project: string | null): LiveDesks | null {
  if (project === null) return null;
  const news = app.rooms[project];
  return liveDesks(news, firstLead(app), news === undefined ? Date.now() : toldAt(news), app.talks[project] ?? null);
}
/** The room of a project as it is arranged, in this style: by the person, or as it came. */
const ownRoom = (app: AppState, { project, style }: Place): StyledRoom => roomWith(style, project === null ? null : app.arranged[project]?.[style]);
const AS_THEY_CAME: Dressed = {};
/** Whether a picture was put into a look: the room then looks again for any it could not read before. */
const putIn = ({ ok }: { ok: boolean }): boolean => {
  if (ok) void roomLooks.lookAgain();
  return ok;
};
/** Whether the try-out is shown in place of the person's own work. */
const isPlaying = (prefs: Prefs): boolean => prefs.tryoutOpen && !prefs.chatFolded;
/** How long the card the person was led to may take to come, in a conversation that is only now opening. */
const OPENING_MS = 1500;

/** What is on the office's back: the board, or the page that gets the four ready, `first` when that is what a new person begins with. `from`: they went from the board to that page, and come back to where they were. */
type Back = { readonly page: 'board' | 'setup' | 'looks'; readonly first: boolean; readonly from: FromBoard | null; /** The proposed board they came to look at. */ readonly shown?: Shown };
const BACK_NAMES: Readonly<Record<Back['page'], string>> = { board: tr`分工板`, setup: tr`串接 AI`, looks: tr`換造型` };
/** With the whole wardrobe and what draws it: loaded when it is first opened. */
const DressPage = lazy(() => import('./dress/dress-page.tsx').then((its) => ({ default: its.DressPage })));
const NOBODY_AT_WORK: SeatsAtWork = {};
const modelsSeen = (): void => void ask({ type: 'models-seen' });
const openLink = async (url: string): Promise<boolean> => (await ask({ type: 'link-open', url })).ok;
const setupActs: SetupActs = {
  async setUp(vendor, does) {
    const reply = await ask({ type: 'vendor-setup', vendor, does });
    return reply.ok ? null : reply.why === 'all-busy' ? 'busy' : reply.why === 'busy' ? 'at-work' : 'cannot';
  },
  openPage: (url) => void openLink(url),
};

/**
 * The office: the frame around the room, and what the frame is told. The room shows the real work of the project
 * chosen, as the main process tells it. While the 「試玩」 drawer is open, or there is no project yet, it shows
 * made-up work in its place: then the room's day is turned into what each part of the frame shows, and what the person
 * presses is turned into changes of that day. The parts themselves know nothing of where their words come from.
 */
function Office({ app, prefs, change }: { app: AppState; prefs: Prefs; change(part: Partial<Prefs>): void }) {
  const seen = useSyncExternalStore(roomDay.watch, roomDay.seen);
  const view = useSyncExternalStore(roomView.watch, roomView.seen);
  const keepZoom = useEffectEvent(() => change({ zoom: view.own }));
  useEffect(() => keepZoom(), [view.own]);
  // Before the room's place takes its new width: opening the chat beside a large room leaves the room as large.
  useLayoutEffect(() => roomView.keep(), [prefs.chatFolded]);
  const effects = effectsOn(app.settings);
  const littles = useMinis();
  const [was] = useState(whereWas);
  const [back, setBack] = useState<Back>(() => {
    const first = welcomes && !app.board.confirmed && !prefs.welcomed;
    return { page: first ? 'setup' : (was?.page ?? 'board'), first, from: null };
  });
  /** What is new in this version, once after an update: a person who begins with it has nothing to compare it with. */
  const [tellsNews, setTellsNews] = useState(() => welcomes && newsDue(ABOUT_THIS.version, prefs.newsSeen, back.first));
  const beginsWithThis = useEffectEvent(() => welcomes && !tellsNews && prefs.newsSeen === null && change({ newsSeen: ABOUT_THIS.version }));
  useEffect(() => void beginsWithThis(), []);
  const [turned, setTurned] = useState(back.first || was?.turned === true);
  /** Help lies over what is on the back; `alone`: the office was turned over for it, and turns back after it. */
  const [help, setHelp] = useState<{ readonly tab: HelpTab; readonly alone: boolean } | null>(was?.help ?? null);
  useEffect(() => keepWhere({ page: back.page, turned, help }), [back.page, turned, help]);
  const looking = useLooking(app.vendors);
  /** Turns the office over to one of the pages on its back. The board asks the four first which models they have. */
  const turnTo = (page: Back['page'], from: FromBoard | null = null, shown?: Shown) => {
    if (back.first) change({ welcomed: true });
    setBack({ page, first: false, from, ...(shown !== undefined && { shown }) });
    setHelp(null);
    setTurned(true);
    if (page === 'board') looking.look();
    // Somebody else may have written in the same files.
    if (page === 'setup') void ask({ type: 'hooks-look' });
  };
  // Back from the board, by whatever way: what was new there has been seen.
  const wasOnBoard = useRef(false);
  const hasNews = useEffectEvent(() => app.newModels.length > 0);
  const onBoard = turned && back.page === 'board' && help === null;
  useEffect(() => {
    if (wasOnBoard.current && !onBoard && hasNews()) modelsSeen();
    wasOnBoard.current = onBoard;
  }, [onBoard]);
  const [covered, setCovered] = useState(false);
  const { saver } = app.settings;
  useEffect(() => setRoomCosts({ effects, saver, covered }), [effects, saver, covered]);
  // A room being arranged is as the person has it this moment, its style too: what is saved comes after it.
  const arranging = useArranging();
  const arranged = arranging !== null;
  const place = placeOf(app, prefs.project);
  const wanted = arranging?.project === place.project ? { ...place, style: arranging.history.now.style } : place;
  const roomOf = (at: Place): StyledRoom => (arranging !== null && arranging.project === at.project ? roomOfArranging(arranging, at.style) : ownRoom(app, at));
  // The one who leads, by the board; and what the four do in a project, or null where made-up work is shown.
  const boardLead = firstLead(app);
  const playing = isPlaying(prefs);
  const inWindow = useTerminals();
  /** Which version of the app this is. */
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => void ask({ type: 'about' }).then((reply) => setVersion(reply.ok ? reply.value.version : null)), []);
  /** What was told of a newer one of the app when the person put that away. */
  const [updatePut, setUpdatePut] = useState<string | null>(null);
  const isUpdate = app.update.is !== 'none';
  useEffect(() => {
    parcel.shines(isUpdate ? () => setUpdatePut(null) : null);
    return () => parcel.shines(null);
  }, [isUpdate]);
  const liveOf = (project: string | null): LiveDesks | null => {
    const live = playing ? null : liveIn(app, project);
    return live !== null && arranging?.project === project ? seatedDesks(live) : live;
  };
  const { shown, changing } = useRoomChange(wanted, effects, liveOf, roomOf, (place) => nowAt(app, place));
  // A project that is at another folder now has another key: what is written there and not sent goes along, also while another one is looked at.
  const moved = JSON.stringify(app.projects.flatMap(({ was, key }) => (was === undefined ? [] : [[was, key]])));
  /** Where each was last seen to have gone. Each way once: by the next time the person may have given the project where it is now other rights. */
  const followed = useRef<Map<string, string> | null>(null);
  const follow = useEffectEvent((pairs: readonly (readonly [string, string])[]) => {
    // What had moved before the page began was seen to by the page before, but for the one that is still to be shown.
    followed.current ??= new Map(pairs.filter(([from]) => from !== prefs.project));
    for (const [from, to] of pairs) {
      if (followed.current.get(from) === to) continue;
      followed.current.set(from, to);
      // Back where it was, it can go the same way again.
      followed.current.delete(to);
      chatRoom.moved(from, to);
      if (from === prefs.project) change({ project: to });
    }
  });
  useEffect(() => follow(JSON.parse(moved) as [string, string][]), [moved]);
  const project = app.projects.find((one) => one.key === shown.project);
  /** The one the office is at, or on its way to: its tab is the one that is lit, so what is chosen for a room is for that one's. */
  const goingTo = app.projects.find((one) => one.key === wanted.project);
  const demo = shown.project === null || playing;
  const name = project?.label ?? TRYOUT_NAME;
  const news = shown.project === null ? undefined : app.rooms[shown.project];
  const talk = shown.project === null ? undefined : app.talks[shown.project];
  // The board is one for all the projects: nobody's hand is at it while someone is at work in any of them, or is just taking over.
  const atWorkIn = Object.keys(app.atWork);
  const locked = atWorkIn.length > 0 || Object.keys(app.takenOver).length > 0;
  const busyOther = app.projects.find(({ key }) => atWorkIn.includes(key) && (playing || key !== shown.project))?.label ?? null;
  const started = seen !== null;
  // The room follows the real work, or goes back to the try-out's own.
  useEffect(() => {
    const live = liveOf(shown.project);
    roomDay.change((room, day, now) => shownLive(room, day, live, now));
    // `liveOf` is made of these and nothing else. What was told while the room was still starting reached nobody: `started`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [news, talk, demo, boardLead, shown.project, started, arranged]);
  useArrangingRoom(arranging);
  // The room on show was arranged anew: here, or by what was saved. Where arranging begins or ends the four are at their places at once.
  const here = roomOf(shown);
  const wasArranged = useRef(arranged);
  useEffect(() => {
    if (changing !== null || !started) return;
    const turnedTo = wasArranged.current !== arranged;
    wasArranged.current = arranged;
    if (turnedTo || roomPlace.room() !== here.room) void roomPlace.show(here, liveOf(shown.project));
    // As above: `here` is made of the room and the style on show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here.room, changing, arranged, started]);
  // Gone to another project, to the try-out or to the office's back: what was arranged is saved, and it is over.
  const elsewhere = arranging !== null && (arranging.project !== place.project || playing || turned);
  useEffect(() => {
    if (elsewhere) arranger.leave();
  }, [elsewhere]);
  /** What the person is in the middle of on the page on which the four are given looks. */
  const halfMade = useRef(nothingHalf());
  /** What the drawing of a look's poses came to, while the person is somewhere else: it takes many minutes. */
  const { run: posesRun, ended: posesEnded } = usePosing(posing);
  const drawn = useDrawing(drawing);
  const dresses = useAsking(asking);
  const paints = drawn.doing !== null || posesRun !== null;
  const draws = paints || dresses.doing !== null;
  const arranges = useAsking(roomAsking);
  /** One of the four is at something that ends with the page: a picture, a character or a room. */
  const onPage = usePageTrip(pageTrip);
  const forChat = usePagePictures(pagePictures);
  /** Furniture that is being drawn for the rooms. */
  const made = useMaking(making);
  const makes = draws || arranges.doing !== null || made.doing !== null || forChat.job !== null;
  const languages: LanguagesProps = {
    settings: app.settings,
    waits: draws || made.doing !== null || forChat.job !== null ? 'picture' : arranges.doing !== null ? 'room' : [...inWindow.values()].some(({ stands }) => stands === 'starting' || stands === 'open') ? 'terminal' : null,
    onSettings: (settings) => void ask({ type: 'settings-save', settings }),
  };
  /** What is under way of the characters, before anything for the rooms can begin. */
  const inTheWay = paints ? tr`正在畫圖，等它畫完再開始` : dresses.doing !== null ? tr`正在搭角色，等搭好再開始` : null;
  const pageAsks = onPage.trip?.whose === 'looks' ? tripWaits(onPage) : null;
  const pictureAsks = pictureWaits(forChat, onPage);
  /** That page is before the person. */
  const dressesHere = turned && back.page === 'looks' && help === null;
  const [posesSeen, setPosesSeen] = useState(posesEnded);
  if (dressesHere && posesSeen !== posesEnded) setPosesSeen(posesEnded);
  const posesOver = dressesHere || posesEnded === null || posesEnded === posesSeen || posesEnded.why === 'stopped' ? null : posesEnded;
  /** The same of a character that was being drawn anew: the person says whether they like it before anything else is made of it. */
  // One that could not be changed is still there: what is news is that it could not.
  const drew = drawn.not ?? drawn.came;
  const [drewSeen, setDrewSeen] = useState(drew);
  if (dressesHere && drewSeen !== drew) setDrewSeen(drew);
  /** And of one that was put together out of the wardrobe for them. */
  const wore = dresses.not ?? dresses.came;
  const [woreSeen, setWoreSeen] = useState(wore);
  if (dressesHere && woreSeen !== wore) setWoreSeen(wore);
  const wearOver = dressesHere || wore === null || wore === woreSeen || dresses.not?.why === 'stopped' ? null : { vendor: wore.vendor, words: 'why' in wore ? notDressedWords(wore, wore.vendor) : tr`${NAMES[wore.vendor]} 幫你搭好「${wore.name}」了！去換造型看看。` };
  /** And of a room that was arranged for them: that is told in the panel, where they ask for one. */
  const [roomTab, setRoomTab] = useState<RoomTab>('pieces');
  const asksHere = arranged && roomTab === 'ask' && !prefs.chatFolded && !turned;
  const laid = arranges.not ?? arranges.came;
  const [laidSeen, setLaidSeen] = useState(laid);
  if (asksHere && laidSeen !== laid) setLaidSeen(laid);
  const roomOver = asksHere || laid === null || laid === laidSeen || arranges.not?.why === 'stopped' ? null : { vendor: laid.vendor, words: 'why' in laid ? notArrangedWords(laid, laid.vendor) : tr`${NAMES[laid.vendor]} 幫你排好「${laid.name}」了！去佈置看看。` };
  /** And of the furniture that was drawn: once all of it is there, or it does not go on. */
  const piecesHere = arranged && roomTab === 'pieces' && !prefs.chatFolded && !turned;
  const madeLast = made.doing !== null ? null : (made.not ?? made.came[0] ?? null);
  const [madeSeen, setMadeSeen] = useState(madeLast);
  if (piecesHere && madeSeen !== madeLast) setMadeSeen(madeLast);
  const madeOver = piecesHere || madeLast === null || madeLast === madeSeen || isStopped(made.not) ? null : { vendor: madeLast.vendor, words: madeWords(made) };
  const pieceAsks = onPage.trip?.whose === 'rooms' ? tripWaits(onPage) : null;
  // Furniture is seen in the room of a project: with none open there is nobody to ask what a page is waiting for.
  const asksNobody = pieceAsks !== null && app.projects.length === 0;
  useEffect(() => {
    if (asksNobody) making.stop();
  }, [asksNobody]);
  const drawOver = dressesHere || drew === null || drew === drewSeen || drawn.not?.why === 'stopped' ? null : { vendor: drew.vendor, words: drawnOver(drawn) };
  /** The looks they are in. The same as long as what they wear is: news of a look that nobody wears changes nothing in the room. */
  const wear = JSON.stringify(dressedIn(app.looks, app.worn));
  const dressed = useMemo(() => JSON.parse(wear) as Dressed, [wear]);
  useEffect(() => void roomLooks.dress(dressed), [dressed]);
  useEffect(() => redrawn.see(app.looks, app.worn), [app.looks, app.worn]);
  /** The chat was folded away when the arranging began, whose panel is in its place: it is folded away again after it. */
  const foldAfter = useRef(false);
  const folds = useEffectEvent(() => {
    if (foldAfter.current) change({ chatFolded: true });
    foldAfter.current = false;
  });
  useEffect(() => {
    if (!arranged) folds();
  }, [arranged]);
  /** The panel is in the chat's card: asked for while that is folded away, the card comes back with it, and stays. */
  const onTryout = (tryoutOpen: boolean) => {
    if (tryoutOpen) {
      foldAfter.current = false;
      // It is asked for from the bar, which is there over the board too.
      setTurned(false);
      setHelp(null);
    }
    change({ tryoutOpen, chatFolded: tryoutOpen ? false : prefs.chatFolded });
  };
  /** Has the room of the project on show arranged, with this page of the panel open; where it is arranged already, that page. */
  const arrangeAt = (tab: RoomTab) => {
    if (arranging !== null) {
      setRoomTab(tab);
      return change({ chatFolded: false });
    }
    if (shown.project === null) return;
    setRoomTab(tab);
    foldAfter.current = prefs.chatFolded;
    change({ chatFolded: false, tryoutOpen: false });
    arranger.begin(shown.project, { style: shown.style, kept: app.arranged[shown.project] ?? {} });
  };
  const onArrange = () => (arranging !== null ? void arranger.done() : arrangeAt('pieces'));
  /** Saves a room under this name, as a new template or in the place of one there is. */
  const saveRoom = async (name: string, id: string | null, { style, room }: StyledRoom): Promise<boolean> => {
    const picture = await roomArrange.photo(room);
    return picture !== null && (await ask({ type: 'template-save', id, name, style, ...arrangementOf(room), picture })).ok;
  };
  /** Another room in the place of the person's: theirs is kept. */
  const putInPlace = (style: string, own: Arrangement | null, use: () => void): void =>
    void keepingOwn({ arranger, templates: app.templates, asked: askedRooms.all(), save: (name, room) => saveRoom(name, null, roomWith(room.style, room.own)), isThere: async (id) => (await ask({ type: 'template-there', id })).ok }, { style, own }, use);
  const onDress = () => turnTo('looks');
  const chats = useMemo(() => chatsOf(app.chats, shown.project), [app.chats, shown.project]);
  const others = useMemo(() => othersOf(app.chats, app.projects, shown.project), [app.chats, app.projects, shown.project]);
  const { open: openChat, choose: setOpenChat, onceMade, gone } = useOpenChat(shown.project, chats, prefs.open, (open) => change({ open }), project?.was);
  const chatCards = useChatCards(openChat, name);
  // Looked at anew after each turn: what was done in it can have put something there.
  const brings = useBrings(shown.project, chats.map((row) => `${row.chat} ${row.turns} ${row.ended}`).join());
  /** Has this conversation of the project on show before the person. */
  const showChat = (chat: string): void => {
    setOpenChat(chat);
    change({ chatFolded: false, tryoutOpen: false });
  };
  /** The same of one that may be another project's. */
  const toConversation = (chat: string): void => {
    const row = app.chats.find((one) => one.chat === chat);
    if (row === undefined || row.project === null) return;
    // What they are to see is in the chat, also when it is of the project they are arranging.
    arranger.leave();
    setTurned(false);
    setHelp(null);
    change({ project: row.project, chatFolded: false, tryoutOpen: false });
    setOpenChat(chat, row.project);
    // Its terminal can lie over it, which goes on.
    void terminals.back({ chat, project: row.project }, () => undefined);
  };
  /** The conversation a picture is made for on Gemini's page is before the person, and not its terminal. */
  const pictureHere = forChat.job !== null && openChat === forChat.job.chat && inWindow.get(forChat.job.chat)?.shown !== true && !prefs.chatFolded && !turned && !arranged && !playing;
  // Gone with its conversation, there is nowhere to put it.
  const jobGone = forChat.job !== null && !app.chats.some(({ chat }) => chat === forChat.job!.chat);
  useEffect(() => {
    if (jobGone) pagePictures.stop();
  }, [jobGone]);
  /** Where the four could be called together just now. */
  const meetsIn = shown.project === null ? 'none' : playing ? 'tryout' : 'project';
  /** Calls them together in the project on show. */
  const meet = async ({ text, who, about, mutual, led }: Question) => {
    const why = await chatRoom.meet(shown.project!, text, who, showChat, about, mutual, led);
    if (why === null) keepHost(led.host);
    return why;
  };
  /** The person has seen the result this one shows in the project on show: that one, whatever comes after it. */
  const seenAt = (vendor: Vendor, result = news?.desks[vendor]?.result ?? null) => {
    if (shown.project !== null && result !== null) void ask({ type: 'desk-seen', project: shown.project, vendor, result });
  };
  useSeen(doneHere(news, openChat), !demo && !prefs.chatFolded && !turned && !arranged && !tellsNews, ({ vendor, result }) => seenAt(vendor, result));
  const settings = useEffectEvent(() => app.settings);
  const goTo = useEffectEvent((key: string, who: Vendor, chat: string | null) => {
    // What they are to see is in the chat, also when it is of the project they are arranging.
    arranger.leave();
    setTurned(false);
    // Taken away meanwhile, it is not there to be opened.
    const isThere = app.chats.some((one) => one.chat === chat);
    change({ project: key, tryoutOpen: false, ...(isThere && { chatFolded: false }) });
    if (isThere) setOpenChat(chat!, key);
    setVendor(who);
    leadTo(who);
  });
  useEffect(
    () =>
      appLink.hear((news) => {
        if (news.type === 'ring') ringFor(news.ring, settings());
        else if (news.type === 'show') goTo(news.project, news.vendor, news.chat);
      }),
    [],
  );
  useEffect(() => music.want(app.settings), [app.settings]);
  const musicPiece = useSyncExternalStore(music.watch, () => music.now().piece);
  useEffect(() => hearFilms(document), []);
  useEffect(() => leaveMusicBehind(window), []);
  // The window's own buttons take the colour of the bar they are drawn over.
  useWindowColour(prefs.theme, shown.style);
  const vendor = prefs.who;
  const setVendor = (who: Vendor): void => change({ who });
  const [last, setLast] = useState<Partial<Record<Vendor, Told>>>({});
  const [demoQuotas, setQuotas] = useState(DEMO_QUOTAS);
  // What was told last as it is this moment, also between two presses that no drawing came between.
  const lastNow = useRef(last);
  const tellings = useRef(0);
  const keep = (next: Partial<Record<Vendor, Told>>) => {
    lastNow.current = next;
    setLast(next);
  };
  // A click on one of the four in the room picks it.
  useEffect(() => roomDay.picked(setVendor), []);
  /** Tells `who` something, and keeps it as what it was told last. */
  const tell = (who: Vendor, name: string, id: string | null, to: Telling) => {
    keep({ ...lastNow.current, [who]: { name, id, ask: ++tellings.current, to } });
    roomDay.change((room, day, now) => to(room, day, who, now));
  };
  /**
   * The person answers what `who` waits for, on the card of the asking `ask`. An answer for an asking that is over
   * (answered already, played again, begun again) or that no longer fits what the desk shows now does nothing.
   */
  const answer = (who: Vendor, id: string, ask: string) => {
    const [now, told] = [roomDay.seen(), lastNow.current[who]];
    if (now === null || told === undefined || String(told.ask) !== ask) return;
    const fits = answersFor(now.views[who].call, told.id).find((one) => one.id === id);
    if (fits !== undefined) tell(who, fits.name, id, (room, day, one, at) => played(room, day, one, fits.steps, at));
  };
  // A click on a bubble picks the one it is over. One whose allowance ran out goes on at once, as by its card's one
  // answer; the others lead the person to the chat, which opens if it is folded away: what waits there flashes.
  const [led, setLed] = useState<Led | null>(null);
  /** The person goes to the chat to say something: on the way there, or there. */
  const [toSay, setToSay] = useState<'coming' | 'here' | null>(null);
  const [meetingCalls, setMeetingCalls] = useState(0);
  const leadings = useRef(0);
  const leadTo = (who: Vendor) => {
    foldAfter.current = false;
    // The card they are led to is in the chat.
    change({ chatFolded: false });
    const time = ++leadings.current;
    setLed((before) => ({ vendor: who, time, again: before !== null }));
  };
  useEffect(() =>
    roomDay.tapped((who) => {
      if (!demo) {
        const call = seen?.views[who].call ?? null;
        return () => {
          // Answered meanwhile: what the bubble said when it was pressed is over.
          if (call === null || roomDay.seen()?.views[who].call !== call) return;
          setVendor(who);
          const desk = news?.desks[who];
          if (desk !== undefined && desk.chat !== null) setOpenChat(desk.chat);
          // One whose allowance ran out has nothing to be decided, and what is done is seen by going there.
          if (desk?.shown.allowanceGone === true || call === 'done') seenAt(who);
          leadTo(who);
        };
      }
      const ask = lastNow.current[who]?.ask;
      return () => {
        const [desk, told] = [roomDay.seen()?.views[who], lastNow.current[who]];
        // What the bubble said when it was pressed is over: it was answered meanwhile, or asks anew.
        if (desk === undefined || desk.call === null || told?.ask !== ask) return;
        setVendor(who);
        const at = answerByBubble(desk, told?.id ?? null);
        if (at !== null) return answer(who, at.id, String(ask));
        leadTo(who);
      };
    }),
  );
  const lastRuns = Object.fromEntries(Object.entries(last).map(([who, told]) => [who, told.id]));
  const asks = Object.fromEntries(Object.entries(last).map(([who, told]) => [who, String(told.ask)]));
  /** Something real of this project is to be decided: what is only done, and to be looked at, is not. */
  const needed = chatCards.length > 0 || Object.values(news?.desks ?? {}).some((desk) => desk.shown.call === 'need');
  const cards = seen === null ? [] : demo ? pendingOf(seen.views, lastRuns, name, asks) : outsideCards(news, name, openChat);
  // The chat folded away or the card gone while it flashed: it does not go on flashing when either is there again.
  const ledNowhere = led !== null && ![...cards, ...chatCards].some((card) => card.vendor === led.vendor);
  useEffect(() => {
    if (led === null || !(prefs.chatFolded || ledNowhere)) return;
    // The conversation the person was led to may only now be opening: its card comes a moment later.
    const timer = setTimeout(() => setLed(null), prefs.chatFolded || demo ? 0 : OPENING_MS);
    return () => clearTimeout(timer);
  }, [led, ledNowhere, prefs.chatFolded, demo]);
  /** The piece the person picked, while the room is arranged. */
  const pickedPiece = here.room.pieces.find(({ id }) => id === arranging?.picked) ?? null;
  const heads = seen === null ? [] : headsOf(seen.cast, seen.views);
  const steps = seen?.day.tryout.plays[vendor]?.steps;
  const at = seen === null ? null : whereIs(seen.day.tryout, vendor);
  const told = last[vendor];
  // The one who leads the conversation on show is the first of the list of allowances, the others after it in their own order.
  const lead = demo ? (seen?.day.lead ?? VENDORS[0]!) : leadsHere({ open: openChat, chats, board: app.board, vendors: app.vendors, allowances: app.allowances });
  // Made-up numbers belong to the try-out, open or behind the chat folded away: with no project yet and the try-out closed too, they would pass for real ones.
  const madeUpLeft = demo && prefs.tryoutOpen;
  const quotaRows = leadFirst(
    VENDORS.map((who): QuotaRow => {
      const row = { vendor: who, name: NAMES[who], lead: who === lead };
      if (madeUpLeft) return { ...row, left: demoQuotas[who] };
      const allowance = app.allowances.find((one) => one.vendor === who);
      if (allowance === undefined) return { ...row, left: null };
      const { short, whole } = allowanceWords(allowance, Date.now());
      // An old number is not shown as if it were today's: it is in the sentence alone.
      return allowance.state === 'known' ? { ...row, ...shownOf(allowance, Date.now()), said: whole } : { ...row, left: null, short, said: whole };
    }),
    lead,
  );
  // One who says in the room that its allowance ran out has none left on its bar from that moment, until the panel
  // gives it some again. Only the moment it begins to say so counts: the slider is the person's after that.
  const out = seen === null || !demo ? [] : VENDORS.filter((who) => seen.views[who].call !== null && seen.views[who].text === LIMIT_TEXT);
  const outNow = out.join(' ');
  const wasOut = useRef('');
  useEffect(() => {
    const fresh = outNow.split(' ').filter((who) => who !== '' && !wasOut.current.split(' ').includes(who));
    wasOut.current = outNow;
    if (fresh.length > 0) setQuotas((now) => ({ ...now, ...Object.fromEntries(fresh.map((who) => [who, 0])) }));
  }, [outNow]);
  /** Has the person say where the folder of a project is now. */
  const moves = async (key: string): Promise<MoveEnd> => moveEnd(await ask({ type: 'project-move', key }));
  /** A project that was added is shown at once, with its real work. */
  const added = (reply: { ok: true; value: { key: string } | null } | { ok: false; why: string }) => {
    if (!reply.ok || reply.value === null) return;
    setTurned(false);
    setHelp(null);
    change({ project: reply.value.key, tryoutOpen: false });
  };
  /** The chat for which no folder has to be chosen. */
  const talksFree = async (): Promise<boolean> => {
    const reply = await ask({ type: 'project-free' });
    if (!reply.ok) return false;
    added(reply);
    foldAfter.current = false;
    change({ chatFolded: false });
    return true;
  };
  // The drawer came or went and took the keyboard's focus with it (「收起」 and 「打開試玩」 go away when pressed): the
  // focus goes into the drawer that opened, also from the bar's 「試玩」 that opened it, or to that button, which
  // opens it again. A focus that is somewhere else is left where it is.
  const drawer = prefs.tryoutOpen && !prefs.chatFolded;
  const drawerWas = useRef(drawer);
  useEffect(() => {
    if (drawerWas.current === drawer) return;
    drawerWas.current = drawer;
    const at = document.activeElement;
    const opener = drawer && at instanceof HTMLElement && at.matches('.frame-bar button[aria-pressed]');
    if (!opener && at !== null && at !== document.body && at.isConnected && at.closest('[inert]') === null) return;
    document.querySelector<HTMLElement>(drawer ? tr`aside[aria-label="試玩"] button` : '.frame-bar button[aria-pressed]')?.focus();
  }, [drawer]);
  return (
    <DressedAs value={dressed}>
    <OfficeFrame
      theme={prefs.theme}
      over={
        tellsNews && (
          <NewsCard
            about={ABOUT_THIS}
            onClose={() => {
              setTellsNews(false);
              change({ newsSeen: ABOUT_THIS.version });
            }}
          />
        )
      }
      style={shown.style}
      effects={effects}
      changing={changing}
      turned={turned}
      onFront={() => setToSay((was) => (was === 'coming' ? 'here' : was))}
      onCovered={setCovered}
      backName={help !== null ? tr`說明` : BACK_NAMES[back.page]}
      back={
        help !== null ? (
          // What teaches shows the four as they came, whatever they wear.
          <DressedAs value={AS_THEY_CAME}>
          <HelpPage
            tab={help.tab}
            onTab={(tab) => setHelp({ ...help, tab })}
            theme={prefs.theme}
            project={project === undefined ? null : { key: project.key, label: project.label }}
            ask={ask}
            openLink={openLink}
            update={app.update}
            busy={endsWithApp(app, inWindow, makes)}
            backTo={help.alone ? tr`回到辦公室` : tr`回到${BACK_NAMES[back.page]}`}
            onClose={() => (help.alone ? setTurned(false) : setHelp(null))}
          />
          </DressedAs>
        ) : back.page === 'setup' ? (
          <SetupHere
            theme={prefs.theme}
            first={back.first}
            from={back.from}
            vendors={app.vendors}
            setups={app.setups}
            hooks={app.hooks}
            onHook={async (vendor, on) => (await ask({ type: 'hook-set', vendor, on })).ok}
            openLink={openLink}
            acts={setupActs}
            languages={languages}
            looking={looking.goesOn}
            moves={effects}
            onLook={() => looking.look(true)}
            onBoard={() => turnTo('board', back.from)}
            onLearn={() => setHelp({ tab: 'first', alone: false })}
            onClose={() => {
              if (back.first) change({ welcomed: true });
              setTurned(false);
            }}
          />
        ) : back.page === 'looks' ? (
          <Suspense fallback={<div className="board setup dress" />}>
            <DressPage
              looks={app.looks}
              worn={app.worn}
              who={vendor}
              room={here.room}
              effects={effects}
              onWho={setVendor}
              half={halfMade.current}
              drawing={drawing}
              drawings={app.drawings}
              posing={posing}
              asking={asking}
              elsewhere={arranges.doing !== null ? tr`正在排房間，等排好再開始` : made.doing !== null ? tr`正在畫家具，等它畫完再開始` : null}
              vendors={app.vendors}
              allowances={app.allowances}
              trip={pageTrip}
              onSetup={() => turnTo('setup')}
              waits={needed}
              onClose={() => setTurned(false)}
              onWear={async (who, id) => (await ask({ type: 'look-wear', vendor: who, id })).ok}
              onMake={async (called, slot, picture, who, of) => {
                const made = await ask({ type: 'look-make', name: called, slot, picture, vendor: who, ...(of !== null && { from: of }) });
                return putIn(made) && made.ok ? made.value.id : null;
              }}
              onSave={async ({ id, ...look }) => {
                // A new one is worn at once; one that was changed is on whoever has it on.
                const kept = await ask({ type: 'look-save', id, ...look, vendor: id === null ? vendor : null });
                if (!putIn(kept) || !kept.ok) return null;
                redrawn.tell(kept.value.id);
                return kept.value.id;
              }}
              onPut={async (id, slot, picture) => putIn(await ask({ type: 'look-put', id, pictures: { [slot]: picture } }))}
              onFit={async (id, slot, fit) => (await ask({ type: 'look-fit', id, slot, fit })).ok}
              onTakeOut={async (id, slot) => (await ask({ type: 'look-take-out', id, slot })).ok}
              onRename={async (id, called) => (await ask({ type: 'look-rename', id, name: called })).ok}
              onNature={async (id, nature) => (await ask({ type: 'look-nature', id, nature })).ok}
              onRemove={async (id) => {
                const { ok } = await ask({ type: 'look-remove', id });
                // Nothing more is drawn for one that is gone: it would only cost the person allowance.
                if (ok && posing.state().run?.look === id) posing.stop();
                return ok;
              }}
              onGive={async (id) => {
                const gave = await ask({ type: 'look-give', id });
                return gave.ok ? gave.value : 'failed';
              }}
              onTakeIn={async () => {
                const took = await ask({ type: 'look-take' });
                putIn({ ok: took.ok && typeof took.value === 'object' });
                return took.ok ? took.value : 'failed';
              }}
              onRemoveDrawing={async (id) => (await ask({ type: 'drawing-remove', id })).ok}
            />
          </Suspense>
        ) : (
        <BoardPage
          theme={prefs.theme}
          moves={effects}
          boards={app.boards}
          atWork={(shown.project !== null && !playing && app.atWork[shown.project]) || NOBODY_AT_WORK}
          locked={locked}
          elsewhere={busyOther}
          outside={demo ? undefined : news?.outside}
          vendors={app.vendors}
          allowances={app.allowances}
          setups={app.setups}
          newModels={app.newModels}
          looking={looking}
          acts={setupActs}
          seat={back.from?.seat ?? null}
          shown={back.shown ?? null}
          place={meetsIn}
          meets={!demo && talk?.meeting === true && talk.state !== 'done'}
          onMeet={async (question) => {
            const why = await meet(question);
            if (why === null) setTurned(false);
            return why;
          }}
          onChat={(chat) => {
            setTurned(false);
            setToSay('coming');
            showChat(chat);
          }}
          onSave={async (boards) => {
            const first = !app.boards.confirmed && boards.confirmed;
            const { ok } = await ask({ type: 'boards-save', boards });
            // 「儲存，開始聊天」: the chat is what the person comes back to.
            if (ok && first) change({ chatFolded: false, tryoutOpen: app.projects.length > 0 ? false : prefs.tryoutOpen });
            return ok;
          }}
          onClose={() => setTurned(false)}
          onSetup={(from) => turnTo('setup', from)}
        />
        )
      }
      corner={
        <>
        {project !== undefined && !playing && (
          <ArrangeButton on={arranged} can={started && changing === null && wanted.project === shown.project} waits={needed} onPress={onArrange} />
        )}
        {!arranged && (
        <>
        <MeetingButton
          project={shown.project}
          calls={meetingCalls}
          place={meetsIn}
          board={app.board}
          vendors={app.vendors}
          allowances={app.allowances}
          underWay={!demo && talk?.meeting === true && talk.state !== 'done' ? talk.chat : null}
          onShow={showChat}
          onBegin={meet}
          onHowMuch={async () => {
            const much = await ask({ type: 'chats-tally' });
            return much.ok ? much.value : null;
          }}
          onBoard={() => turnTo('board')}
        />
        <OfficeMenu
          known={app.board.confirmed}
          onBoard={() => turnTo('board')}
          onSetup={() => turnTo('setup')}
          onHelp={() => {
            setHelp({ tab: 'first', alone: true });
            setTurned(true);
          }}
          onLooks={onDress}
          room={goingTo === undefined ? null : { styles: STYLES, style: goingTo.style, onStyle: (style) => void ask({ type: 'project-style', key: goingTo.key, style }) }}
          version={version}
        />
        </>
        )}
        </>
      }
      sideName={arranged ? tr`家具` : tr`聊天`}
      split={prefs.split}
      folded={prefs.chatFolded}
      pending={cards.length + (demo ? 0 : chatCards.length)}
      summary={seen === null || arranged ? '' : summaryOf(seen.views)}
      dark={here.room.dark}
      chatDark={prefs.chatDark}
      talkSize={prefs.talkSize}
      onSplit={(split) => change({ split })}
      chatLeft={prefs.chatLeft}
      onChatLeft={(chatLeft) => change({ chatLeft })}
      onFolded={(chatFolded) => {
        foldAfter.current = false;
        change({ chatFolded });
      }}
      bar={
        <TopBar
          style={shown.style}
          tabs={{
            projects: app.projects,
            current: wanted.project,
            attention: Object.fromEntries(Object.entries(app.rooms).map(([key, room]) => [key, room.attention])),
            // A project is looked at in its office, also when it was picked from the board.
            onPick: (key) => {
              setTurned(false);
              change({ project: key });
            },
            onRemove: async (key) => (await ask({ type: 'project-remove', key })).ok,
            onMove: moves,
            onBrings:
              brings.own === null || brings.own.state === 'none'
                ? null
                : () => {
                    setTurned(false);
                    setHelp(null);
                    foldAfter.current = false;
                    change({ chatFolded: false, tryoutOpen: false });
                    brings.onOpen(true);
                  },
            recent: async () => {
              const found = await ask({ type: 'project-recent' });
              return found.ok ? found.value : [];
            },
            onAdd: (key) => void ask({ type: 'project-add', key }).then(added),
            onBrowse: () => void ask({ type: 'project-pick' }).then(added),
            onFree: talksFree,
          }}
          // Behind the board it is not seen: the press there is for having it, and not for closing it.
          tryoutOpen={playing && !turned}
          onTryout={onTryout}
          settings={{
            theme: prefs.theme,
            chatDark: prefs.chatDark,
            onChatDark: (chatDark) => change({ chatDark }),
            talkSize: prefs.talkSize,
            onTalkSize: (talkSize) => change({ talkSize }),
            littles: littles.shown,
            onLittles: (shown) => minis.set({ ...littles, shown }),
            onTheme: (theme) => change({ theme }),
            ...languages,
            onHear: hearRing,
          }}
        />
      }
      room={
        <>
          <RoomHost />
          {seen !== null && <QuotaList rows={quotaRows} taught={prefs.quotaTaught} onTaught={() => change({ quotaTaught: true })} />}
          <SetupAway vendors={app.vendors} setups={app.setups} here={!turned} onSetup={() => turnTo('setup')} onForget={(vendor) => void setupActs.setUp(vendor, 'stop')}>
            <UpdateAway update={app.update} busy={endsWithApp(app, inWindow, makes)} ask={ask} put={updatePut} onPut={setUpdatePut}>
              {pictureAsks !== null && !pictureHere ? (
                <DrawnNotice vendor={pictureAsks.vendor} words={pictureAsks.words} onLooks={() => toConversation(forChat.job!.chat)} />
              ) : pageAsks !== null && !dressesHere ? (
                <DrawnNotice
                  vendor={pageAsks.vendor}
                  words={pageAsks.words}
                  onLooks={() => {
                    // Of the poses of a look it is told above every page of the panel.
                    if (drawn.doing !== null && halfMade.current.dots === null) halfMade.current.open = { is: 'new', way: 'draw' };
                    onDress();
                  }}
                />
              ) : pieceAsks !== null && !piecesHere ? (
                <DrawnNotice vendor={pieceAsks.vendor} words={pieceAsks.words} onLooks={() => arrangeAt('pieces')} />
              ) : posesOver !== null ? (
                <DrawnNotice vendor={posesOver.vendor} words={endedWords(posesOver)} onLooks={onDress} onClose={posing.read} />
              ) : drawOver !== null ? (
                <DrawnNotice
                  vendor={drawOver.vendor}
                  words={drawOver.words}
                  onLooks={() => {
                    // To where it lies, but not away from a picture that is half made into something.
                    if (halfMade.current.dots === null) halfMade.current.open = { is: 'new', way: 'draw' };
                    onDress();
                  }}
                  onClose={() => setDrewSeen(drew)}
                />
              ) : wearOver !== null ? (
                <DrawnNotice
                  vendor={wearOver.vendor}
                  words={wearOver.words}
                  onLooks={() => {
                    if (halfMade.current.dots === null) halfMade.current.open = { is: 'new', way: 'ask' };
                    onDress();
                  }}
                  onClose={() => setWoreSeen(wore)}
                />
              ) : roomOver !== null ? (
                <DrawnNotice vendor={roomOver.vendor} words={roomOver.words} onLooks={() => arrangeAt('ask')} onClose={() => setLaidSeen(laid)} />
              ) : madeOver !== null ? (
                <DrawnNotice vendor={madeOver.vendor} words={madeOver.words} onLooks={() => arrangeAt('pieces')} onClose={() => setMadeSeen(madeLast)} />
              ) : (
                <NewerAway vendors={app.vendors} setups={app.setups} put={prefs.newerPut} onPut={(newerPut) => change({ newerPut })} onSetup={() => turnTo('setup')}>
                  <ModelNotice models={app.newModels} onBoard={() => turnTo('board')} onClose={modelsSeen} />
                </NewerAway>
              )}
            </UpdateAway>
          </SetupAway>
          {arranging !== null && <PieceSteps onStep={arranger.pickBeside} />}
          {pickedPiece !== null && <PieceButtons name={nameIn(here.room, pickedPiece.kind)} turns={turns(here.room, pickedPiece.id)} onTurn={arranger.turn} onOut={arranger.takeOut} />}
        </>
      }
      toolbar={
        arranging !== null ? (
          <ArrangeBar
            zoom={{ nearer: view.nearer, farther: view.farther }}
            whole={view.fitted}
            onNearer={roomView.nearer}
            onFarther={roomView.farther}
            onFit={roomView.fit}
            back={arranging.history.before.length > 0}
            again={arranging.history.after.length > 0}
            onBack={arranger.back}
            onAgain={arranger.again}
            picked={arranging.picked !== null}
            said={arranging.said}
          />
        ) : (
        <RoomToolbar
          // Before the room has started there is nothing to look at nearer.
          zoom={{ nearer: seen !== null && view.nearer, farther: view.farther }}
          whole={view.fitted && prefs.chatFolded}
          onNearer={roomView.nearer}
          onFarther={roomView.farther}
          // The whole office: the room fitted, and the chat folded away so that the room has the window.
          onFit={() => {
            roomView.fit();
            change({ chatFolded: true });
          }}
          heads={heads}
          picked={vendor}
          onPick={setVendor}
          music={{ settings: app.settings, piece: musicPiece, onSettings: (settings) => void ask({ type: 'settings-save', settings }), onNext: music.next }}
        />
        )
      }
      chat={
        <>
        <ChatCard
          cards={cards}
          onAnswer={(who, id, asked) => {
            if (demo) return answer(who, id, asked);
            if (id === SEEN) seenAt(who);
            else if (id === OPEN_CHAT) setOpenChat(asked);
          }}
          chat={{
            project: project === undefined ? null : { key: project.key, label: project.label, free: project.free === true },
            onFree: talksFree,
            chats,
            ...(others !== undefined && {
              others: {
                ...others,
                onOpen: ({ chat, project }) => {
                  setOpenChat(chat, project!);
                  // It can be gone on with at once, when the other project is there.
                  setToSay(turned ? 'coming' : 'here');
                  setTurned(false);
                  change({ project });
                  // What was found is in the conversation, and not in the terminal that can lie over it.
                  void terminals.back({ chat, project: project! }, () => undefined);
                },
              },
            }),
            waiting: app.waiting,
            queues: app.queues,
            open: openChat,
            onOpen: setOpenChat,
            onceMade,
            phrases: app.phrases,
            pinned: prefs.pinned,
            onPin: (chat, on) => change({ pinned: pinnedAfter(prefs.pinned, chat, on) }),
            onGone: (chat) => {
              if (prefs.pinned.includes(chat)) change({ pinned: pinnedAfter(prefs.pinned, chat, false) });
              gone(chat);
            },
            readiness: readiness(app.board, app.vendors, app.allowances),
            board: app.board,
            boards: app.boards,
            vendors: app.vendors,
            allowances: app.allowances,
            newModels: app.newModels,
            voiceKnown: prefs.voiceKnown,
            onVoiceKnown: () => change({ voiceKnown: true }),
            // One there is already is shown, as the button does.
            onMeeting: () => (!demo && talk?.meeting === true && talk.state !== 'done' ? showChat(talk.chat) : setMeetingCalls((count) => count + 1)),
            onBoard: () => turnTo('board'),
            onLead: async (board) => (await ask({ type: 'boards-save', boards: keptIn(app.boards, board) })).ok,
            onProposal: (proposed) => turnTo('board', null, proposed),
            onSetup: () => turnTo('setup'),
            onPlace: async () => (project === undefined ? null : moves(project.key)),
            brings,
            taken: (openChat !== null && app.takenOver[openChat]) || null,
            makes: draws ? 'looks' : arranges.doing !== null ? 'room' : made.doing !== null ? 'piece' : null,
          }}
          led={led}
          onLed={() => setLed(null)}
          toSay={toSay === 'here' && wanted.project === shown.project}
          onSay={() => setToSay(null)}
          moves={effectsOn(app.settings)}
          // On the way to another project nothing of the one before can be pressed any more.
          still={wanted.project !== shown.project || arranged}
          realWaits={playing && needed}
          // Folded away and only looked at, it shows what the room shows: the real work.
          tryoutOpen={playing}
          onTryout={onTryout}
          tryout={
            seen !== null && (
              <TryoutPanel
                onOpen={(tryoutOpen) => change({ tryoutOpen })}
                vendor={vendor}
                onVendor={setVendor}
                playing={steps === undefined || at === null || told === undefined ? null : { name: told.name, steps, ...at }}
                onRun={(id) => {
                  const run = RUNS.find((one) => one.id === id)!;
                  tell(vendor, run.name, id, (room, day, who, now) => played(room, day, who, run.steps, now));
                }}
                onMood={(mood) => tell(vendor, MOOD_SHOWS[mood].text, null, (room, day, who, now) => played(room, day, who, moodScript(mood), now))}
                onRest={() => tell(vendor, tr`坐著休息`, null, rested)}
                onNap={() => tell(vendor, tr`打瞌睡`, null, asleep)}
                quota={demoQuotas[vendor]}
                onQuota={(left) => setQuotas((now) => ({ ...now, [vendor]: left }))}
                lead={lead}
                onLead={(who) => roomDay.change((room, day, now) => ledBy(room, day, who, now))}
                onAgain={() => {
                  keep({});
                  setQuotas(DEMO_QUOTAS);
                  roomDay.again();
                }}
                helpers={seen.helpers[vendor]}
                onHelpers={(count) => roomDay.change((room, day, now) => helped(room, day, vendor, count, now))}
                onPause={() => roomDay.change((room, day, now) => paused(room, day, vendor, true, now))}
                onGoOn={() => roomDay.change((room, day, now) => paused(room, day, vendor, false, now))}
                onStepOn={() => roomDay.change((room, day, now) => steppedOn(room, day, vendor, now))}
                onReplay={() => told !== undefined && tell(vendor, told.name, told.id, told.to)}
              />
            )
          }
        />
        {/* Over the chat, which stays as it was under it, with whatever is half written there. */}
        {arranging !== null && project !== undefined && (
          <RoomPanel
            room={here}
            templates={app.templates}
            onAdd={(kind) => arranger.add(kind, roomArrange.middle())}
            onUse={(one) => putInPlace(one.style, arrangementOf(one), () => arranger.use(one))}
            onOriginal={() => putInPlace(here.style, null, arranger.useOriginal)}
            onColour={arranger.colour}
            onSize={arranger.resize}
            onSave={(name, id) => saveRoom(name, id, here)}
            onRename={async (id, name) => (await ask({ type: 'template-rename', id, name })).ok}
            onRemove={async (id) => (await ask({ type: 'template-remove', id })).ok}
            own={{
              making,
              pieces: app.pieces,
              full: app.pieces.length >= OWN_PIECES_MOST,
              inTheWay: inTheWay ?? (forChat.job !== null ? tr`正在畫圖，等它畫完再開始` : arranges.doing !== null ? tr`正在排房間，等排好再開始` : null),
              vendors: app.vendors,
              allowances: app.allowances,
              trip: pageTrip,
              uses: (id) => [...Object.values(app.arranged).flatMap((kept) => Object.values(kept)), ...app.templates].filter(({ pieces }) => pieces.some(({ kind }) => kind === id)).length,
              onRemovePiece: async (id) => {
                const { ok } = await ask({ type: 'piece-remove', id });
                if (!ok) return false;
                arranger.forget(id);
                askedRooms.again();
                // The picture of a template shows it still: that is taken anew.
                for (const one of app.templates) if (one.pieces.some(({ kind }) => kind === id)) await saveRoom(one.name, one.id, roomWith(one.style, one)).catch(() => false);
                return true;
              },
            }}
            tab={roomTab}
            onTab={setRoomTab}
            ask={{
              asking: roomAsking,
              inTheWay: inTheWay ?? (made.doing !== null ? tr`正在畫家具，等它畫完再開始` : null),
              vendors: app.vendors,
              allowances: app.allowances,
              onSetup: () => turnTo('setup'),
              onUse: ({ name, style, own }) => putInPlace(style, own, () => arranger.use({ name, style, ...own })),
              onKeep: ({ name, style, own }) => saveRoom(name, null, roomWith(style, own)),
            }}
          />
        )}
        </>
      }
    />
    </DressedAs>
  );
}

/** Where this place is now, should its project go by another key since. */
function nowAt(app: AppState, place: Place): Place {
  const project = place.project === null ? undefined : app.projects.find(({ was }) => was === place.project);
  return project === undefined ? place : { ...place, project: project.key };
}
/** The place to show: the project chosen last, else the first there is, else none, in the room the try-out has. */
function placeOf(app: AppState, chosen: string | null): Place {
  const project = app.projects.find((one) => one.key === chosen) ?? app.projects.find(({ was }) => was !== undefined && was === chosen) ?? app.projects[0];
  return project === undefined ? { project: null, style: DEFAULT_ROOM } : { project: project.key, style: project.style };
}

/** The office, once the main process has said how things stand: nothing is drawn before, so that no other room flashes first. */
function Opening() {
  const app = useApp();
  const [prefs, change] = usePrefs();
  const [begun, setBegun] = useState(false);
  // The room begins as the one of the project shown, with what goes on in it, before anything of it is drawn.
  useLayoutEffect(() => {
    if (app === null || begun) return;
    const place = placeOf(app, prefs.project);
    roomView.beginAt(prefs.zoom);
    void roomLooks.dress(dressedIn(app.looks, app.worn));
    void roomPlace.show(ownRoom(app, place), isPlaying(prefs) ? null : liveIn(app, place.project));
    setBegun(true);
  }, [app, begun, prefs]);
  if (app === null || !begun) return null;
  return (
    <>
      <Office app={app} prefs={prefs} change={change} />
      <Anew there={roomPlace.there} effects={effectsOn(app.settings)} style={placeOf(app, prefs.project).style} />
    </>
  );
}

export function App() {
  return measuring ? <Measuring /> : bare ? <RoomHost /> : <Opening />;
}
