import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { RANK, type Drawing, type Painter, type View, type Whole } from '../../maker/painter.ts';
import { isWide, poseOf, type Made, type Situation } from '../../maker/wearing.ts';
import type { BuiltIn } from '../built-in.ts';
import { read, type Read } from '../looks/check-stage.tsx';
import { exampleOf } from '../looks/example.ts';
import type { InSquare } from '../looks/pose-square.tsx';
import { cushion, desk, ground, OVER_DESK, shadow, sofa, type Pen } from './floor.ts';
import { beginningOf, filmOf, inOrder, momentOf, playable, playOf, seenAt, tooMany, WALK, type Film, type Moment, type Play } from './play.ts';

/**
 * The stage at the left of the page: a floor, a light, and one figure on it that breathes, blinks, walks, or does what
 * it does at a desk and on the sofa. It is played from pictures: those a look has, as the room has them, or, for one
 * that is being put together, pictures drawn for the stage at the very size they are shown in.
 */

/** One put together in the maker as it is now, or one by its pictures (`at` gives them; `key`: which look that is). */
export type Shown = { readonly is: 'made'; readonly look: Made } | { readonly is: 'pictures'; readonly key: string; at(slot: string): InSquare | null };
export type Want = {
  readonly shown: Shown;
  /** It is written under it where the others stand beside it. */
  readonly name: string;
  readonly act: Situation;
  readonly view: View;
  /** The head and the shoulders alone. */
  readonly near: boolean;
  /** The four, as they came, beside it. */
  readonly row: boolean;
};
export type Stage = {
  show(want: Want): void;
  /** Whether anything moves. */
  move(moves: boolean): void;
  end(): void;
};

// ---------- what is played, and when ----------

const SITS: ReadonlySet<Situation> = new Set(['type0', 'raise', 'think', 'yay', 'oops', 'game', 'search']);
const ON_SOFA: ReadonlySet<Situation> = new Set(['sofa', 'sleep']);
/** From near: from the top of what is worn down to the breast, in the picture's own points. */
const NEAR_TO = 330;
/** How it is with one that has a few pictures only: it is moved as a whole, and so it moves in every frame all the same. */
const full = (t: number, long: number): number => (t / long) * Math.PI * 2;
const keptMoment = (act: Situation, t: number): Moment =>
  act === 'walk'
    ? { strip: 'walk', at: t / WALK, lift: 2.6 * (1 - Math.cos(full(t, WALK / 2))), turn: 0.9 * Math.sin(full(t, WALK)) }
    : { strip: 'breath', at: 0, tall: 1 + 0.007 * (1 - Math.cos(full(t, 3400))) };

// ---------- the pictures ----------

/** The pictures of one situation of a figure, as they come. `lay` draws one of them, `by` dots to a point, from the corner of the figure's own picture. */
type Reel = {
  readonly key: string;
  readonly shown: Shown['is'];
  readonly act: Situation;
  readonly view: View;
  readonly film: Film;
  readonly there: Set<string>;
  /** What it is first seen with: at the desk the arms that lie over it too, for without them there is no desk. */
  readonly firsts: readonly string[];
  /** Which figure it is, whatever it does. */
  readonly who: string;
  /** Enough is there for it to move. */
  isReady: boolean;
  isWhole: boolean;
  bytes: number;
  lay(on: Pen | OffscreenCanvasRenderingContext2D, picture: string, by: number): void;
  close(): void;
};
/** So much is kept, in bytes: to go back to what was just seen costs nothing. What is seen now is kept however much it is. */
const KEPT_MOST = 256 * 1024 * 1024;
const bytesOf = ({ width, height }: ImageBitmap): number => width * height * 4;
/** Before it is drawn finely it is drawn small, which takes a third of the time: what it does is seen at once that way, a little soft. So many dots to a point, near and from further away. */
const DRAFT = 1;
const DRAFT_NEAR = 2;
/** What always moves is drawn no larger than this: so many pictures would be too much for the memory, and nobody sees it while it moves. */
const MOVING_MOST = 2.6;
/** The figure lifts its hand and lowers it again: so long both are seen, the one going and the other coming, in milliseconds. */
const PASSES = 140;
/** So long it waves. */
const WAVING = 2600;
/** Until it can be played it breathes as a whole: how much it is stretched. */
const breathes = (t: number): number => 0.006 * (1 - Math.cos(full(t, 3400)));
/** Beside its own picture a figure has so much room, in points: one that came as pictures can reach over it. */
const MARGIN = 40;
type Seen = NonNullable<ReturnType<typeof seenAt>>;
/** From the square the poses are drawn in to a figure's own picture. */
const inOwn = ({ ox, oy }: { readonly ox: number; readonly oy: number }): readonly [number, number] => [ox - 20, oy + 25];

/** Where each of the four stands beside the figure: how far aside, and how far behind. */
const BESIDE: Readonly<Record<Vendor, readonly [aside: number, behind: number]>> = { gpt: [-160, 282], gemini: [160, 282], claude: [-284, 0], grok: [284, 0] };
const SOLES = 466;
/** Where the figure is and how large: `by` dots to a point of its own, from (x, y). */
type Camera = { readonly by: number; readonly x: number; readonly y: number };
type Box = readonly [left: number, top: number, right: number];

export function createStage(canvas: HTMLCanvasElement, { painter, images, loaded }: { /** Null where nothing is being put together. */ readonly painter: Painter | null; readonly images: BuiltIn; readonly loaded: Read }): Stage {
  const on = canvas.getContext('2d')!;
  const letters = getComputedStyle(canvas).fontFamily;
  let [w, h, fine] = [0, 0, 1];
  let want: Want | null = null;
  let moves = true;
  let hasEnded = false;
  const reels = new Map<string, Reel>();
  /**
   * What is seen, and what is to be seen as soon as its first picture is there, or, where `holds` is, as soon as it can be
   * played: `flows` where the same figure goes over from the one to the other. `waves`: it lifts its hand now and then.
   */
  let now: Reel | null = null;
  let next: Reel | null = null;
  let holds = false;
  let flows = false;
  let waves: Reel | null = null;
  let calledAt = 0;
  /** The situation as it goes on, and when it was looked at last. */
  let play: Play | null = null;
  let playedAt = 0;
  /** How long one that has a few pictures only has been moving. */
  let kept = 0;
  /** How much it was stretched when it began to move: that goes back by and by. */
  let stretch = 0;
  let waving: { readonly play: Play; readonly round: number } | null = null;
  let drawn = '';
  let back: { readonly near: boolean; readonly picture: OffscreenCanvas } | null = null;
  let box: Box | null = null;
  let glides: { readonly to: string; readonly camera: Camera; readonly at: number; readonly near: boolean } | null = null;
  let isGliding = false;
  let frame = 0;
  let later: ReturnType<typeof setTimeout> | undefined;
  const others = new Map<string, HTMLImageElement>();
  /** The figure as it is in this frame, put together from two pictures, and as it was before it lifted its hand. */
  const [sheet, before] = [new OffscreenCanvas(1, 1), new OffscreenCanvas(1, 1)].map((one) => one.getContext('2d')!) as [OffscreenCanvasRenderingContext2D, OffscreenCanvasRenderingContext2D];
  let passes: { readonly from: number } | null = null;

  const nearest = (): number => Math.min(w / 268, h / NEAR_TO);
  const isBroad = (shown: Shown): boolean => (shown.is === 'made' ? isWide(shown.look) : true);
  function cameraFor(act: Situation, { shown, view, near, row }: Want): Camera {
    const floor = h * 0.885;
    if (row) {
      const by = Math.min(w / 940, (h * 0.86) / 760);
      return { by, x: w / 2 - 220 * by, y: Math.min(h * 0.9, h * 0.58 + 320 * by) - SOLES * by };
    }
    if (ON_SOFA.has(act)) {
      const by = Math.min(w / 540, (h * 0.9) / 580);
      return { by, x: w * 0.5 - (view === 'dr' ? 145 : 295) * by, y: h * 0.95 - 573 * by };
    }
    const broad = isBroad(shown);
    const by = Math.min(w / (act === 'type0' ? (broad ? 436 : 384) : broad ? 424 : 372), (floor - h * 0.025) / 462);
    if (near) {
      // As large as what is worn there lets it be: a wide hat and long ears are seen whole.
      const [left, top, right] = box ?? [85, 40, 345];
      const close = Math.max(by, Math.min(nearest(), (w * 0.95) / (right - left), (h * 0.95) / (NEAR_TO - top)));
      return { by: close, x: w / 2 - ((left + right) / 2) * close, y: Math.max(close * 470 < h * 0.97 ? floor - SOLES * close : h * 0.56 - 205 * close, h * 0.035 - top * close) };
    }
    const middle = act === 'type0' && !broad ? (view === 'dr' ? 250 : 190) : 220;
    return { by, x: w / 2 - middle * by, y: floor - SOLES * by };
  }

  const letGo = (reel: Reel | null): void => {
    if (reel !== null && reel !== now && reel !== next && reel !== waves && reels.get(reel.key) !== reel) reel.close();
  };
  function forget(key: string): void {
    const reel = reels.get(key);
    reels.delete(key);
    letGo(reel ?? null);
  }

  /** Those of one being put together, drawn as large as they are shown. */
  function drawnReel(look: Made, act: Situation, view: View, by: number, key: string, who: string, isLater: boolean): Reel {
    type Its = Whole & { /** So many dots to a point it was drawn. */ readonly size: number };
    /** The quick ones are seen until all that is needed is there finely: all of it changes at once then, so that no two steps differ in how sharp they are. */
    const [drafts, pictures] = [new Map<string, Its>(), new Map<string, Its>()];
    let isFine = false;
    let isShut = false;
    const film = filmOf(act);
    const size = act === 'walk' ? Math.min(by, MOVING_MOST) : by;
    /** Those whose hands are laid over the desk are drawn a second time, the arms alone. */
    const all = inOrder(film).flatMap((name): [string, Drawing][] => {
      const as = film.pictures.get(name)!;
      return act === 'type0' && as.blink === undefined ? [[name, as], [`a${name}`, { ...as, only: 'arms' }]] : [[name, as]];
    });
    const needed = Object.values(film.strips).flatMap((strip) => beginningOf(strip).flatMap((one) => (act === 'type0' ? [one, `a${one}`] : [one])));
    const firsts = act === 'type0' ? [film.first, `a${film.first}`] : [film.first];
    const reel: Reel = {
      key,
      who,
      firsts,
      shown: 'made',
      act,
      view,
      film,
      there: new Set(),
      isReady: false,
      isWhole: false,
      bytes: 0,
      lay(pen, name, at) {
        const its = isFine ? pictures.get(name) : (drafts.get(name) ?? pictures.get(name));
        if (its === undefined) return;
        const { picture, x, y } = its;
        const k = at / its.size;
        pen.drawImage(picture, x * k, y * k, picture.width * k, picture.height * k);
      },
      close() {
        isShut = true;
        for (const all of [drafts, pictures]) {
          for (const its of all.values()) its.picture.close();
          all.clear();
        }
      },
    };
    const came = (name: string, its: Its, isDraft: boolean): void => {
      if (isShut || (isDraft && isFine)) return its.picture.close();
      (isDraft ? drafts : pictures).set(name, its);
      reel.bytes += bytesOf(its.picture);
      if (!isDraft && !isFine && needed.every((one) => pictures.has(one))) {
        isFine = true;
        for (const { picture } of drafts.values()) {
          reel.bytes -= bytesOf(picture);
          picture.close();
        }
        drafts.clear();
        for (const one of pictures.keys()) reel.there.add(one);
      }
      // What is there finely before the rest is waits for it.
      if (isDraft || isFine || firsts.includes(name)) reel.there.add(name);
      reel.isReady ||= isFine || needed.every((one) => drafts.has(one));
      if (reel === next && (!holds || reel.isReady)) turnTo(reel);
      if (reel === now) drawn = '';
    };
    // Twice as large, and made small by half once.
    const fineness = (2 * Math.max(1.2, size)) / Math.ceil(size);
    const group = isLater ? 'stage-later' : 'stage';
    let left = all.length;
    const drafted = new Set([...firsts, ...needed]);
    const small = by > DRAFT_NEAR ? DRAFT_NEAR : DRAFT;
    all.forEach(([name, more], i) => {
      const as: Drawing = { pose: poseOf(act), view, size, quality: fineness, gesture: look.acts[poseOf(act)]?.gesture, ...more };
      if (!isLater && drafted.has(name))
        void painter!.figure(look, { ...as, size: small, quality: 1, tidy: false }, { rank: firsts.includes(name) ? RANK.now : RANK.draft, group }).then((got) => {
          if (typeof got === 'object') came(name, { ...got, size: small }, true);
        });
      void painter!.figure(look, as, { rank: isLater ? RANK.later : i === 0 ? RANK.first : RANK.moving, group }).then((got) => {
        // It will never be whole: it is shown as it is, and what was done before is not gone on with for ever.
        if (got === 'failed' && !isShut && !hasEnded && reel === next) turnTo(reel);
        if (typeof got !== 'object') return;
        came(name, { ...got, size }, false);
        if (--left === 0) reel.isWhole = true;
        leaveSome();
      });
    });
    return reel;
  }

  /** Those a look has. One without pictures of its walking has none here either: it is not asked for. */
  function keptReel(shown: Extract<Shown, { is: 'pictures' }>, act: Situation, view: View, key: string): Reel {
    const all = act === 'walk' ? [0, 1, 2, 3].map((i) => [`w${i}`, `walk${i}@${view}`] as const) : [['b0', `stand@${view}`] as const];
    const strip = { names: all.map(([name]) => name), isRound: true, isApart: true } as const;
    const pictures = new Map<string, { readonly picture: HTMLImageElement; readonly art: InSquare['art'] }>();
    const reel: Reel = {
      key,
      who: shown.key,
      firsts: [all[0]![0]],
      shown: 'pictures',
      act,
      view,
      film: { first: all[0]![0], pictures: new Map(), strips: { walk: strip, breath: strip } },
      there: new Set(),
      isReady: false,
      isWhole: false,
      bytes: 0,
      lay(pen, name, at) {
        const its = pictures.get(name);
        if (its === undefined) return;
        const [x, y] = inOwn(its.art);
        pen.drawImage(its.picture, x * at, y * at, its.art.w * at, its.art.h * at);
      },
      close: () => undefined,
    };
    void Promise.all(
      all.map(async ([name, slot]) => {
        const its = shown.at(slot);
        const picture = its === null ? null : await read(loaded, its.src);
        if (picture !== null) pictures.set(name, { picture, art: its!.art });
      }),
    ).then(() => {
      for (const name of pictures.keys()) reel.there.add(name);
      reel.isWhole = reel.isReady = pictures.size === all.length;
      if (!hasEnded && reel === next) turnTo(reel);
    });
    return reel;
  }

  /** What was not asked for the longest goes when there is too much; never what is seen or about to be, nor the one that was asked for just now. */
  function leaveSome(asked: Reel | null = null): void {
    for (const { key } of tooMany([...reels.values()], KEPT_MOST, (reel) => [now, next, waves, asked].includes(reel))) forget(key);
  }

  function reelFor(shown: Shown, act: Situation, view: View, by: number, isLater = false): Reel {
    const { acts, name: _, ...worn } = shown.is === 'made' ? shown.look : ({} as Made);
    const who = JSON.stringify(worn);
    const key = JSON.stringify(shown.is === 'made' ? [who, acts[poseOf(act)] ?? null, act, view, by] : [shown.key, act, view]);
    const there = reels.get(key);
    if (there !== undefined) {
      reels.delete(key);
      reels.set(key, there);
      return there;
    }
    if (!isLater) {
      // Nobody waits any more for the rest of what was shown before. What is not whole is begun anew when it is wanted again.
      painter?.drop('stage');
      painter?.drop('stage-later');
      for (const [other, reel] of reels) if (!reel.isWhole) forget(other);
    }
    const reel = shown.is === 'made' ? drawnReel(shown.look, act, view, by, key, who, isLater) : keptReel(shown, act, view, key);
    reels.set(key, reel);
    leaveSome(reel);
    return reel;
  }

  /** Where there is something over the breast in the picture that is seen. */
  function boxOf(reel: Reel): Box | null {
    const half = 0.5;
    const small = new OffscreenCanvas(220, NEAR_TO * half);
    const pen = small.getContext('2d', { willReadFrequently: true })!;
    reel.lay(pen, reel.film.first, half);
    const { data, width, height } = pen.getImageData(0, 0, small.width, small.height);
    let [left, right, top] = [width, 0, height];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (data[(y * width + x) * 4 + 3]! > 60) [left, right, top] = [Math.min(left, x), Math.max(right, x), Math.min(top, y)];
    return right === 0 ? null : [left / half, top / half, (right + 1) / half];
  }

  function turnTo(reel: Reel): void {
    if (!reel.firsts.every((one) => reel.there.has(one))) return;
    const was = now;
    // It goes over into what it does next where both stand in the same place.
    const goesOver = flows && was !== null && ![was.act, reel.act].some((act) => ON_SOFA.has(act) || act === 'type0' || act === 'held');
    now = reel;
    next = null;
    holds = flows = false;
    if (was !== reel) letGo(was);
    if (want?.near === true) box = boxOf(reel) ?? box;
    // Another face or another shirt in the middle of a step: the step goes on.
    const goesOn = play !== null && was !== null && was.act === reel.act && was.isReady && reel.isReady && reel.shown === 'made';
    if (!goesOn) play = reel.shown === 'made' ? playOf(reel.act) : null;
    playedAt = performance.now();
    waving = passes = null;
    kept = stretch = 0;
    if (goesOver) pass(playedAt);
    drawn = '';
    tick(playedAt);
  }

  function show(to: Want): void {
    want = to;
    if (w === 0 || hasEnded) return;
    if (to.near && now !== null) box ??= boxOf(now);
    // Drawn as large as it is ever shown from near, so that nothing is drawn anew when it comes nearer still.
    const by = Math.round((to.near ? nearest() : cameraFor(to.act, to).by) * 100) / 100;
    const reel = reelFor(to.shown, to.act, to.view, by);
    drawn = '';
    if (reel !== now) {
      const was = next;
      next = reel;
      if (was !== reel) letGo(was);
      flows = moves && now !== null && now.isReady && !reel.isReady && now.who === reel.who && (now.act !== reel.act || now.view === reel.view || reel.act === 'walk');
      // It goes on with what it does until it can walk: one foot in the air would hang there. Anything else begins with its first picture, breathing.
      holds = flows && reel.act === 'walk';
      if (!holds) turnTo(reel);
    } else {
      next = null;
      holds = flows = false;
    }
    calledAt = performance.now();
    const waved = waves;
    waves = null;
    letGo(waved);
    clearTimeout(later);
    if (to.shown.is === 'made' && to.act === 'stand' && !to.near && !to.row && to.view[0] === 'd') later = setTimeout(() => (waves = reelFor(to.shown, 'wavepose', to.view, by, true)), 4200);
  }

  /** What is seen now goes, and what comes next comes, both seen for a moment. */
  function pass(t: number): void {
    const { canvas: its } = sheet;
    [before.canvas.width, before.canvas.height] = [its.width, its.height];
    before.drawImage(its, 0, 0);
    passes = { from: t };
  }
  function tick(t: number): void {
    const reel = now;
    if (reel === null || want === null || w === 0) return;
    // A window that was away does not make up for it.
    const passed = Math.max(0, Math.min(250, t - playedAt));
    playedAt = t;
    if (!moves) return paint(reel, null, t);
    if (!reel.isReady) {
      stretch = breathes((kept += passed));
      return paint(reel, { ...momentOf(reel.act, 0), tall: 1 + stretch }, t);
    }
    if (play === null) return paint(reel, keptMoment(reel.act, (kept += passed)), t);
    // Now and then it lifts its hand to whoever is looking.
    if (waves?.isReady === true && want.act === 'stand') {
      const since = t - calledAt - 9000;
      const round = Math.floor(since / 16_000);
      if (since >= 0 && since % 16_000 < WAVING) {
        if (waving?.round !== round) {
          waving = { play: playOf('wavepose', () => 1), round };
          pass(t);
        }
        return paint(waves, waving.play.next(passed), t);
      }
    }
    if (waving !== null) {
      waving = null;
      pass(t);
    }
    const moment = play.next(passed);
    stretch = stretch < 0.0002 ? 0 : stretch * Math.exp(-passed / 160);
    paint(reel, stretch === 0 ? moment : { ...moment, tall: (moment.tall ?? 1) + stretch }, t);
  }

  /** Coming nearer and going back again is a short glide, and so is making room for a wide hat. */
  function glide(to: Camera, act: Situation, { near, row }: Want): Camera {
    const kind = [act, row, w, h].join();
    const at = performance.now();
    const was = glides;
    isGliding = false;
    if (was === null || !moves || was.to !== kind || (!near && !was.near)) {
      glides = { to: kind, camera: to, at, near };
      return to;
    }
    const share = 1 - Math.exp(-(at - was.at) / 55);
    const towards = (from: number, end: number): number => from + (end - from) * share;
    const its: Camera = { by: towards(was.camera.by, to.by), x: towards(was.camera.x, to.x), y: towards(was.camera.y, to.y) };
    isGliding = Math.abs(its.by - to.by) >= 0.004 || Math.abs(its.x - to.x) + Math.abs(its.y - to.y) >= 1;
    glides = { to: kind, camera: isGliding ? its : to, at, near: isGliding || near };
    return isGliding ? its : to;
  }

  /** Puts the figure of this moment together, beside everything else: one picture, or two by their shares. */
  function mix(reel: Reel, [name, other, share]: Seen, by: number): void {
    const [wide, high] = [Math.ceil((440 + 2 * MARGIN) * by), Math.ceil((482 + 2 * MARGIN) * by)];
    if (sheet.canvas.width !== wide || sheet.canvas.height !== high) [sheet.canvas.width, sheet.canvas.height] = [wide, high];
    sheet.setTransform(1, 0, 0, 1, 0, 0);
    sheet.clearRect(0, 0, wide, high);
    sheet.translate(Math.round(MARGIN * by), Math.round(MARGIN * by));
    sheet.imageSmoothingQuality = 'high';
    sheet.globalAlpha = other === null ? 1 : 1 - share;
    reel.lay(sheet, name, by);
    if (other !== null) {
      // Added up, not laid over: what both of them cover stays as solid as it is.
      sheet.globalCompositeOperation = 'lighter';
      sheet.globalAlpha = share;
      reel.lay(sheet, other, by);
      sheet.globalCompositeOperation = 'source-over';
    }
    sheet.globalAlpha = 1;
  }
  /** What was seen before is still there, the less the longer ago it was. */
  function fade(by: number): void {
    sheet.setTransform(1, 0, 0, 1, 0, 0);
    sheet.globalCompositeOperation = 'destination-in';
    sheet.globalAlpha = by;
    sheet.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
    sheet.globalCompositeOperation = 'lighter';
    sheet.globalAlpha = 1 - by;
    sheet.drawImage(before.canvas, 0, 0);
    sheet.globalCompositeOperation = 'source-over';
    sheet.globalAlpha = 1;
  }

  /** `moment`: null where nothing moves. */
  function paint(reel: Reel, moment: Moment | null, t: number): void {
    const to = want!;
    const { lift = 0, turn = 0, tall = 1 } = moment ?? {};
    const strip = moment === null ? undefined : reel.film.strips[moment.strip];
    const seen: Seen = (strip === undefined ? null : seenAt(strip, moment!.at, playable(strip, reel.there))) ?? [reel.film.first, null, 0];
    // By what is seen, which may still be what was done before, the other way round.
    const camera = glide(cameraFor(reel.act, { ...to, view: reel.view }), reel.act, to);
    const coming = passes === null ? 1 : (t - passes.from) / PASSES;
    if (coming >= 1) passes = null;
    const state = [reel.key, seen[0], seen[1], seen[2].toFixed(3), turn.toFixed(3), lift.toFixed(2), tall.toFixed(5), Math.min(1, coming).toFixed(2)].join();
    if (state === drawn && !isGliding) return;
    drawn = state;
    canvas.dataset['shows'] = `${reel.act}@${reel.view}`;
    canvas.dataset['whole'] = String(reel.isWhole);
    const { by, x, y } = camera;
    /** What stands on the floor is written for one that looks to the left. */
    const isTurned = reel.view === 'dr';
    const onFloor = (draws: () => void): void => {
      on.save();
      on.setTransform(by, 0, 0, by, x, y);
      if (isTurned) {
        on.translate(440, 0);
        on.scale(-1, 1);
      }
      draws();
      on.restore();
    };
    const asFigure = (draws: () => void): void => {
      on.save();
      // What stands still stands on whole dots.
      on.setTransform(1, 0, 0, 1, Math.round(x), lift === 0 ? Math.round(y) : y - lift * by);
      const [px, py] = [220 * by, (reel.act === 'held' ? 60 : SOLES) * by];
      if (turn !== 0 || tall !== 1) {
        on.translate(px, py);
        on.rotate((turn * Math.PI) / 180);
        on.scale(1, tall);
        on.translate(-px, -py);
      }
      draws();
      on.restore();
    };
    on.setTransform(1, 0, 0, 1, 0, 0);
    on.imageSmoothingQuality = 'high';
    on.drawImage(floorFor(to.near), 0, 0);
    if (to.row) four(to, camera);
    onFloor(() => {
      if (ON_SOFA.has(reel.act)) sofa(on, others.get('sofa'));
      else if (SITS.has(reel.act)) cushion(on);
      else shadow(on, 218, SOLES, lift > 0 ? 70 : 104, lift > 0 ? 12 : 19, lift > 0 ? 0.26 : 0.42);
    });
    const edge = -Math.round(MARGIN * by);
    mix(reel, seen, by);
    if (passes !== null) fade(coming);
    asFigure(() => on.drawImage(sheet.canvas, edge, edge));
    if (reel.act === 'type0' && reel.there.has(`a${reel.film.first}`)) {
      onFloor(() => desk(on));
      // While its eyes are shut its hands rest.
      const arms = (name: string): string => (reel.there.has(`a${name}`) ? `a${name}` : `a${reel.film.first}`);
      mix(reel, [arms(seen[0]), seen[1] === null ? null : arms(seen[1]), seen[2]], by);
      asFigure(() => {
        const over = new Path2D();
        const placed = new DOMMatrix([by, 0, 0, by, 0, 0]);
        over.addPath(new Path2D(OVER_DESK), isTurned ? placed.translate(440, 0).scale(-1, 1) : placed);
        on.clip(over);
        on.drawImage(sheet.canvas, edge, edge);
      });
    }
  }

  function floorFor(near: boolean): OffscreenCanvas {
    if (back === null || back.near !== near || back.picture.width !== w || back.picture.height !== h) {
      const picture = new OffscreenCanvas(w, h);
      ground(picture.getContext('2d')!, w, h, fine, near);
      back = { near, picture };
    }
    return back.picture;
  }

  /** The four as they came, as large as they are beside the figure in the room, and everybody's name. */
  function four({ view, name }: Want, { by, y }: Camera): void {
    const floor = y + SOLES * by;
    const write = (text: string, x: number, at: number, colour: string): void => {
      on.font = `700 ${14 * fine}px ${letters}`;
      on.textAlign = 'center';
      on.lineJoin = 'round';
      on.lineWidth = 4 * fine;
      on.strokeStyle = '#2b2350';
      on.strokeText(text, x, at);
      on.fillStyle = colour;
      on.fillText(text, x, at);
    };
    // Those behind first.
    for (const vendor of [...VENDORS].sort((a, b) => BESIDE[b][1] - BESIDE[a][1])) {
      const its = exampleOf(images, vendor, `stand@${view}`);
      const picture = its === null ? undefined : others.get(its.src);
      if (its === null || picture === undefined) continue;
      const [aside, behind] = BESIDE[vendor];
      const [x, feet] = [w / 2 + aside * by, floor - behind * by];
      on.save();
      on.setTransform(by, 0, 0, by, x, feet);
      shadow(on, 0, 0, 96, 17, 0.4);
      on.restore();
      const [left, top] = inOwn(its.art);
      on.drawImage(picture, x + (left - 220) * by, feet + (top - SOLES) * by, its.art.w * by, its.art.h * by);
      write(NAMES[vendor], x, behind > 0 ? feet - 424 * by : feet + 26 * fine, '#e6e8f8');
    }
    write(name, w / 2, floor + 26 * fine, '#ffd98a');
  }

  function measure(): void {
    // As it is laid out: while the page turns over it looks narrower than it is, and nobody says when that is past.
    const { clientWidth: width, clientHeight: height } = canvas.parentElement!;
    const dots = Math.min(2, window.devicePixelRatio || 1);
    const [wide, high] = [Math.round(width * dots), Math.round(height * dots)];
    if (width < 10 || height < 10 || (wide === w && high === h)) return;
    [w, h, fine] = [wide, high, dots];
    [canvas.width, canvas.height] = [wide, high];
    drawn = '';
    if (want !== null) show(want);
  }
  const watch = new ResizeObserver(measure);
  watch.observe(canvas.parentElement!);
  measure();

  for (const vendor of VENDORS)
    for (const view of ['dl', 'dr', 'ul', 'ur'] as const) {
      const its = exampleOf(images, vendor, `stand@${view}`);
      if (its !== null) void read(loaded, its.src).then((picture) => picture !== null && others.set(its.src, picture) && (drawn = ''));
    }
  const seat = images['g:sofa'];
  if (seat !== undefined) void read(loaded, `./${seat.file}`).then((picture) => picture !== null && others.set('sofa', picture) && (drawn = ''));

  const run = (t: number): void => {
    if (hasEnded) return;
    tick(t);
    frame = requestAnimationFrame(run);
  };
  frame = requestAnimationFrame(run);

  return {
    show,
    move(to) {
      moves = to;
      drawn = '';
      // Where nothing moves nothing is waited for.
      if (!to && holds && next !== null) turnTo(next);
    },
    end() {
      hasEnded = true;
      cancelAnimationFrame(frame);
      clearTimeout(later);
      watch.disconnect();
      painter?.drop('stage');
      painter?.drop('stage-later');
      const all = new Set([...reels.values(), ...[now, next, waves].filter((reel) => reel !== null)]);
      reels.clear();
      now = next = waves = null;
      for (const reel of all) reel.close();
    },
  };
}
