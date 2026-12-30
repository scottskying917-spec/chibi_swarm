import { useSyncExternalStore } from 'react';
import type { AppAsk, AppReply } from '../../contracts/app-api.ts';
import { DRAW_BYTES_MOST, DRAW_CHANGE_MOST, DRAW_WISH_MOST, DRAW_WORDS_MOST, HANDS, painterIn, type DrawnCharacter, type GivenPicture, type Hand, type KeptDrawing, type NoneDrawn, type PageDrawing, type Painter } from '../../contracts/drawing.ts';
import type { Dots } from '../../domain/cut-out.ts';
import { changeWords, DRAW_PROMPT, drawWords, notDrawnWords } from '../../domain/draw-words.ts';
import { drawnPicture } from '../../domain/looks.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { BuiltIn } from '../built-in.ts';
import { tr } from '../../words/tr.ts';

/**
 * A character being drawn anew in the four's own way: the picture the person gave, who draws, the words for it, and
 * what came of it. It is held by the page and not by the panel, which goes and comes: a picture that is being drawn
 * takes a minute or two, and the person looks at other things meanwhile. What came of it can be changed in what the
 * person says, as often as they like: each time what is changed is the one that is here.
 */
export type DrawingState = {
  /** The character, with an address it can be shown by. */
  readonly character: { readonly given: GivenPicture; readonly src: string } | null;
  /** Null: the first who can. */
  readonly vendor: Hand | null;
  /** What the person adds for the next one. It is said once: it goes with the one it was drawn for, and stays only where that came to nothing. */
  readonly wish: string;
  readonly prompt: string;
  /** What is to be another way in the one that came. */
  readonly change: string;
  /** Who is at it, and since when; `changes`: it is the one that came that is being changed, and it stays here meanwhile. */
  readonly doing: { readonly vendor: Painter; readonly since: number; readonly changes: boolean; /** On Gemini's page: the way there says itself how it goes. */ readonly onPage: boolean } | null;
  /** `id`: what it is kept as; null where that could not be done. `changed`: it was just made of another one, and `before` is what that one is kept as. */
  readonly came: { readonly src: string; readonly file: Blob; readonly vendor: Painter; readonly id: string | null; readonly changed: boolean; readonly before: string | null } | null;
  readonly not: (NoneDrawn & { readonly vendor: Painter; readonly changes: boolean }) | null;
};
export type Drawing = {
  state(): DrawingState;
  watch(told: () => void): () => void;
  /** Null: none any more. What was drawn of the one before goes with it. */
  take(given: GivenPicture | null): void;
  choose(vendor: Hand): void;
  wish(words: string): void;
  ask(prompt: string): void;
  begin(hand: Hand, style: () => Promise<GivenPicture | null>): Promise<void>;
  say(change: string): void;
  /** Has the one that came drawn with that another way. Where it comes to nothing, the one that came is still here. */
  alter(hand: Hand): Promise<void>;
  stop(): void;
  /** What came of it goes from here: it is still among those that are kept. */
  drop(): void;
  /** One that is kept is here again, with the picture it was drawn of. 'overtaken': the person went on to something else before it was read, and it stays away. */
  open(kept: KeptDrawing): Promise<'here' | 'unreadable' | 'overtaken'>;
};

/** What of it stays from one start of the app to the next: how the person likes to have it done. */
type Kept = Pick<DrawingState, 'vendor' | 'prompt'>;
export type DrawingParts = {
  ask<A extends AppAsk>(what: A): Promise<AppReply<A['type']>>;
  now(): number;
  /** How long it took them, when a picture came of it. */
  took?(vendor: Painter, changes: boolean, ms: number): void;
  address(file: Blob): string;
  release(address: string): void;
  /** What there is at an address of the app's own. */
  read(address: string): Promise<Blob>;
  /** The dots of a picture as they go to a picture maker. */
  give(file: Blob): Promise<GivenPicture | null>;
  /** Has one made on Gemini's page on the web; null: given up. And gives that up. `isTaken`: somebody else has one made there just now. */
  readonly page: { go(goes: Pick<PageDrawing, 'words' | 'pictures'>): Promise<Blob | null>; stop(): void; isTaken(): boolean };
  readonly kept: { read(): string | null; write(text: string): void };
};

type Asks = Extract<AppAsk, { type: 'look-draw' | 'look-draw-change' }>;
const FIRST: Kept = { vendor: null, prompt: DRAW_PROMPT };
export function readKept(text: string | null): Kept {
  try {
    const { vendor, prompt } = JSON.parse(text ?? '') as Record<string, unknown>;
    return {
      vendor: HANDS.find((one) => one === vendor) ?? null,
      // Not there: as it comes, also when a newer app has a better one.
      prompt: typeof prompt === 'string' && prompt.trim() !== '' ? prompt.slice(0, DRAW_WORDS_MOST) : DRAW_PROMPT,
    };
  } catch {
    return FIRST;
  }
}
const printKept = ({ vendor, prompt }: Kept): string => JSON.stringify({ vendor, ...(prompt.trim() !== '' && prompt !== DRAW_PROMPT && { prompt }) });

export function createDrawing({ ask, now, took, address, release, read, give, page, kept }: DrawingParts): Drawing {
  let state: DrawingState = { ...readKept(kept.read()), wish: '', character: null, change: '', doing: null, came: null, not: null };
  /** Counts what the person puts here or begins: only the last of it counts. */
  let turn = 0;
  const watchers = new Set<() => void>();
  const set = (part: Partial<DrawingState>): void => {
    state = { ...state, ...part };
    if ('vendor' in part || 'prompt' in part) kept.write(printKept(state));
    for (const told of watchers) told();
  };
  const drop = (): void => {
    if (state.came !== null) release(state.came.src);
    set({ came: null, not: null, change: '' });
  };
  const take = (given: GivenPicture | null): void => {
    if (state.doing !== null) return;
    drop();
    if (state.character !== null) release(state.character.src);
    // What was added was for the one that was here; written before there was any, it is for the one that comes.
    set({ ...(state.character !== null && { wish: '' }), character: given === null ? null : { given, src: address(new Blob([new Uint8Array(given.bytes)], { type: `image/${given.type}` })) } });
  };
  async function here(what: Asks): Promise<DrawnCharacter> {
    const reply = await ask(what).catch(() => null);
    return reply === null ? { why: 'unknown' } : reply.ok ? reply.value : { why: reply.why };
  }
  /** On the page on the web: the pictures go in the order the words speak of them. */
  async function there(what: Asks): Promise<DrawnCharacter> {
    const { words, character } = what;
    if (page.isTaken()) return { why: 'busy' };
    const file = await page.go({ words, pictures: what.type === 'look-draw' ? [character, what.style] : [what.drawn, character] });
    if (file === null) return { why: 'stopped' };
    const bytes = new Uint8Array(await file.arrayBuffer());
    // It came from outside the app, and is kept only now that the person has taken it.
    const kept = await ask({ type: 'drawing-keep', drawn: bytes, given: character }).catch(() => null);
    return { bytes, id: kept?.ok === true ? kept.value : null };
  }
  /** Has it drawn. `asks`: what for, once the pictures that go with it are ready; null when they cannot be. */
  async function draw(hand: Hand, changes: boolean, asks: () => Promise<Asks | null>): Promise<void> {
    turn++;
    const vendor = painterIn(hand);
    const mine = { vendor, since: now(), changes, onPage: hand === 'gemini-web' };
    set({ doing: mine, not: null });
    const what = await asks().catch(() => null);
    // Given up while they were still being made ready: nobody was asked anything.
    if (state.doing !== mine) return;
    const drawn = what === null ? { why: 'unknown' as const } : await (mine.onPage ? there(what) : here(what));
    if (state.doing !== mine) return;
    if ('why' in drawn) return set({ doing: null, not: { ...drawn, vendor, changes } });
    if (!mine.onPage) took?.(vendor, changes, now() - mine.since);
    const file = new Blob([new Uint8Array(drawn.bytes)]);
    const before = state.came;
    if (before !== null) release(before.src);
    set({ doing: null, change: '', ...(!changes && { wish: '' }), came: { src: address(file), file, vendor, id: drawn.id, changed: changes, before: before?.id ?? null } });
  }
  return {
    state: () => state,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    take(given) {
      turn++;
      take(given);
    },
    choose: (vendor) => set({ vendor }),
    wish: (words) => set({ wish: words.slice(0, DRAW_WISH_MOST) }),
    ask: (prompt) => set({ prompt: prompt.slice(0, DRAW_WORDS_MOST - DRAW_WISH_MOST - 20) }),
    async begin(hand, style) {
      const { character, doing } = state;
      if (character === null || doing !== null) return;
      drop();
      await draw(hand, false, async () => {
        const how = await style();
        return how && { type: 'look-draw', vendor: painterIn(hand), words: drawWords(state.prompt.trim() === '' ? DRAW_PROMPT : state.prompt, state.wish), character: character.given, style: how };
      });
    },
    say: (change) => set({ change: change.slice(0, DRAW_CHANGE_MOST) }),
    async alter(hand) {
      const { character, came, change, doing } = state;
      if (character === null || came === null || doing !== null || change.trim() === '') return;
      await draw(hand, true, async () => {
        const drawn = await give(came.file);
        return drawn && { type: 'look-draw-change', vendor: painterIn(hand), words: changeWords(change), character: character.given, drawn };
      });
    },
    stop() {
      if (state.doing === null) return;
      const { vendor, changes, onPage } = state.doing;
      set({ doing: null, not: { why: 'stopped', vendor, changes } });
      if (onPage) page.stop();
      else void ask({ type: 'look-draw-stop' });
    },
    drop,
    async open({ id, vendor, drawn, given }) {
      const mine = ++turn;
      const [file, of] = await Promise.all([read(drawnPicture(drawn)), read(drawnPicture(given)).then(give)]).catch(() => [null, null]);
      if (turn !== mine || state.doing !== null) return 'overtaken';
      if (file === null || of === null) return 'unreadable';
      take(of);
      set({ wish: '', came: { src: address(file), file, vendor, id, changed: false, before: null } });
      return 'here';
    },
  };
}
/** What the last one came to, in words, for a person who is somewhere else. */
export const drawnOver = ({ came, not }: Pick<DrawingState, 'came' | 'not'>): string => (not !== null ? notDrawnWords(not, not.vendor, not.changes) : came === null ? '' : came.changed ? tr`${NAMES[came.vendor]} 照你說的改好了！看看喜不喜歡。` : tr`${NAMES[came.vendor]} 畫好你的角色了！看看喜不喜歡。`);
export const useDrawing = (drawing: Drawing): DrawingState => useSyncExternalStore(drawing.watch, drawing.state, drawing.state);

/** A canvas as a picture that can go along: with every line of it where it is not too heavy. */
export async function given(canvas: OffscreenCanvas): Promise<GivenPicture | null> {
  for (const [type, quality] of [['png', 1], ['jpeg', 0.92], ['jpeg', 0.75]] as const) {
    const blob = await canvas.convertToBlob({ type: `image/${type}`, quality });
    if (blob.type === `image/${type}` && blob.size <= DRAW_BYTES_MOST) return { type, bytes: new Uint8Array(await blob.arrayBuffer()) };
  }
  return null;
}
/** How large a piece of a sheet of poses is, and the figure in it at the most: the space about it is what the sheet is taken apart by. */
const PIECE = 768;
const FIGURE = 610;
/** An empty sheet with so many pieces, on the green that is wanted in return. */
function sheetOf(count: number, columns: number): { readonly canvas: OffscreenCanvas; readonly at: OffscreenCanvasRenderingContext2D } {
  const canvas = new OffscreenCanvas(columns * PIECE, Math.ceil(count / columns) * PIECE);
  const at = canvas.getContext('2d')!;
  at.fillStyle = '#00FF00';
  at.fillRect(0, 0, canvas.width, canvas.height);
  at.imageSmoothingQuality = 'high';
  return { canvas, at };
}
/** The pictures at these addresses in one, each in the middle of a piece of its own, as one is wanted in return. */
export async function inSheet(addresses: readonly string[], columns: number): Promise<GivenPicture | null> {
  const pictures = await Promise.all(addresses.map(pictureAt));
  const { canvas, at } = sheetOf(pictures.length, columns);
  pictures.forEach((picture, i) => {
    const by = Math.min(FIGURE / picture.width, FIGURE / picture.height);
    const [w, h] = [picture.width * by, picture.height * by];
    at.drawImage(picture, (i % columns) * PIECE + (PIECE - w) / 2, Math.floor(i / columns) * PIECE + (PIECE - h) / 2, w, h);
    picture.close();
  });
  return given(canvas);
}
/** A picture that lies in a piece with others, by where it is from the piece's middle. */
export type Laid = { readonly src: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
/** So much larger than in the square of a pose the hands are in their sheet: both fill the piece, with room about them. */
const HAND_BY = 2.75;
/** Several pictures in each piece of a sheet, as they lie to each other. */
export async function laidInSheet(pieces: readonly (readonly Laid[])[], columns: number): Promise<GivenPicture | null> {
  const { canvas, at } = sheetOf(pieces.length, columns);
  const all = pieces.flatMap((laid, i) => laid.map((one) => ({ one, i })));
  const pictures = await Promise.all(all.map(({ one }) => pictureAt(one.src)));
  for (const [n, { one: { x, y, w, h }, i }] of all.entries()) {
    at.drawImage(pictures[n]!, ((i % columns) + 0.5) * PIECE + x * HAND_BY, (Math.floor(i / columns) + 0.5) * PIECE + y * HAND_BY, w * HAND_BY, h * HAND_BY);
    pictures[n]!.close();
  }
  return given(canvas);
}
/** Pictures side by side on white, all `tall` high; `turned`: the whole left for right. */
async function sideBySide(pictures: readonly ImageBitmap[], tall: number, edge: number, turned = false): Promise<GivenPicture | null> {
  const wide = pictures.map(({ width, height }) => Math.round((width * tall) / height));
  const canvas = new OffscreenCanvas(wide.reduce((sum, one) => sum + one + edge, edge), tall + 2 * edge);
  const at = canvas.getContext('2d')!;
  at.fillStyle = '#FFFFFF';
  at.fillRect(0, 0, canvas.width, canvas.height);
  at.imageSmoothingQuality = 'high';
  if (turned) at.setTransform(-1, 0, 0, 1, canvas.width, 0);
  let x = edge;
  pictures.forEach((picture, i) => {
    at.drawImage(picture, x, edge, wide[i]!, tall);
    x += wide[i]! + edge;
    picture.close();
  });
  return given(canvas);
}
export const pictureAt = async (address: string): Promise<ImageBitmap> => createImageBitmap(await (await fetch(address)).blob());
/** The pictures at these addresses side by side, as they go to a picture maker. */
export const together = async (addresses: readonly string[], tall = 900): Promise<GivenPicture | null> => sideBySide(await Promise.all(addresses.map(pictureAt)), tall, 36);
/** One picture turned left for right, as it goes to a picture maker. */
export const turnedOver = async (address: string): Promise<GivenPicture | null> => sideBySide([await pictureAt(address)], 900, 36, true);

/** The picture the person gave, on white where it can be seen through. */
export async function onWhite({ data, width, height }: Dots): Promise<GivenPicture | null> {
  const from = new OffscreenCanvas(width, height);
  from.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  const canvas = new OffscreenCanvas(width, height);
  const at = canvas.getContext('2d')!;
  at.fillStyle = '#FFFFFF';
  at.fillRect(0, 0, width, height);
  at.drawImage(from, 0, 0);
  return given(canvas);
}

/** The four side by side as they stand, all of one height, on a plain ground: how they are drawn. */
export const styleSheet = (images: BuiltIn): Promise<GivenPicture | null> => together((['claude', 'gpt', 'gemini', 'grok'] as const).map((vendor) => `./${images[`${vendor}-stand@dl`]!.file}`), 720);
