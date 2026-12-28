import { Container, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { poseAt, type MiniPart, type MiniView, type MiniWear, type PartNow } from '../minis/engine/mini.js';
import type { SheetAsked, SheetSaid } from '../minis/mini.worker.ts';
import { MINI_HANGS, MINI_SIZE } from '../domain/minis.ts';
import { DOTS, type MiniSheet } from '../minis/sheet.ts';
import { keepOpen, type Closable } from './kept-open.ts';

/** The subagents on the stage: their parts drawn by a helper, one picture for each look and each way it is seen, and put together for every frame. */

/** The parts of one look seen one way, as the stage can draw them. */
export type MiniArt = Closable & {
  of(part: MiniPart, frame: number): { readonly texture: Texture; readonly px: number; readonly py: number } | undefined;
  /** Whether there is anything of a part at a point of it, in dots from its corner. */
  shows(part: MiniPart, frame: number, x: number, y: number): boolean;
};
/** What a part shows is looked at on a copy so many times smaller. */
const COARSE = 4;

function artOf({ picture, parts }: MiniSheet): MiniArt {
  const source = new ImageSource({ resource: picture, alphaMode: 'premultiply-alpha-on-upload', autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' });
  const textures = new Map(Object.entries(parts).map(([part, { at, w, h }]) => [part, at.map(([x, y]) => new Texture({ source, frame: new Rectangle(x, y, w, h), label: `mini:${part}` }))]));
  let copy: { readonly w: number; readonly h: number; readonly dots: Uint8ClampedArray } | null = null;
  const looked = (): NonNullable<typeof copy> => {
    if (copy !== null) return copy;
    const [w, h] = [Math.ceil(picture.width / COARSE), Math.ceil(picture.height / COARSE)];
    const context = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    context.drawImage(picture, 0, 0, picture.width / COARSE, picture.height / COARSE);
    return (copy = { w, h, dots: context.getImageData(0, 0, w, h).data });
  };
  return {
    shows(part, frame, x, y) {
      const [its, corner] = [parts[part], parts[part]?.at[frame]];
      if (its === undefined || corner === undefined || x < 0 || y < 0 || x >= its.w || y >= its.h) return false;
      const { w, dots } = looked();
      return dots[4 * (Math.floor((corner[1] + y) / COARSE) * w + Math.floor((corner[0] + x) / COARSE)) + 3]! > 40;
    },
    of(part, frame) {
      const [its, texture] = [parts[part], textures.get(part)?.[frame]];
      return its === undefined || texture === undefined ? undefined : { texture, px: its.px, py: its.py };
    },
    close() {
      for (const texture of [...textures.values()].flat()) texture.destroy(false);
      source.destroy();
      picture.close();
    },
  };
}

export type MiniFigure = {
  readonly root: Container;
  /** Puts it together as these say, `size` points high. */
  put(art: MiniArt, parts: readonly PartNow[], size: number): void;
  /** Puts it, `MINI_SIZE` high, with its feet at a point of the room: hanging aslant from the top of its head by `turn`, or for a moment lower by `flat`, a part of its height, and so much wider. */
  stand(feet: readonly [number, number], turn?: number, flat?: number): void;
  /** Whether anything of it, as it was put together last, is seen at a point of the room. What flies off it is not of it. */
  isAt(x: number, y: number): boolean;
  /** How far it goes up over the point it hangs from, with what it has on its head, in points of the room. */
  over(): number;
  /**
   * What it is to be made of from now on, once that is drawn. Until then it stays as it was seen last, and what it is made of
   * is asked for all that while, or it would be closed under it. `isSeen`: there is something to be seen of it.
   */
  wears(arts: Pick<MiniArts, 'of'>, look: MiniWear, view: MiniView, now: number): { readonly art: MiniArt | null; readonly isSeen: boolean };
};
/** How far over the ground the head is put on, of a figure 300 high. */
const HEAD_AT = -poseAt({ act: 'stand', view: 'dl', t: 0 }).find(({ part }) => part === 'head')!.y;
/** A way of so much to the right and down, seen by one turned by `turn`. */
const backTurned = (x: number, y: number, turn: number): readonly [number, number] => [x * Math.cos(turn) + y * Math.sin(turn), y * Math.cos(turn) - x * Math.sin(turn)];

export function miniFigure(): MiniFigure {
  const root = new Container();
  const sprites: Sprite[] = [];
  let worn: { readonly look: MiniWear; readonly view: MiniView } | null = null;
  let made: { readonly art: MiniArt; readonly parts: readonly PartNow[] } | null = null;
  const empty = (these: readonly Sprite[]): void => {
    for (const sprite of these) {
      sprite.visible = false;
      sprite.texture = Texture.EMPTY;
    }
  };
  return {
    root,
    wears(arts, look, view, now) {
      const art = arts.of(look, view, now);
      if (art !== null) worn = { look, view };
      else if (worn !== null && arts.of(worn.look, worn.view, now) === null) {
        empty(sprites);
        [worn, made] = [null, null];
      }
      return { art, isSeen: worn !== null };
    },
    stand([x, y], turn = 0, flat = 0) {
      const size = MINI_SIZE / 300;
      root.scale.set(size * (1 + flat / 2), size * (1 - flat));
      root.pivot.set(0, -MINI_HANGS / size);
      root.position.set(x, y - MINI_HANGS * (1 - flat));
      root.rotation = turn;
    },
    isAt(x, y) {
      if (worn === null || made === null) return false;
      const { art, parts } = made;
      const [ox, oy] = backTurned(x - root.position.x, y - root.position.y, root.rotation);
      const [fx, fy] = [ox / root.scale.x + root.pivot.x, oy / root.scale.y + root.pivot.y];
      return parts.some((one) => {
        const its = one.part === 'drop' ? undefined : art.of(one.part, one.frame);
        if (its === undefined || one.sx === 0 || one.sy === 0) return false;
        const [px, py] = backTurned(fx - one.x, fy - one.y, one.turn);
        return art.shows(one.part, one.frame, (px / one.sx) * DOTS + its.px, (py / one.sy) * DOTS + its.py);
      });
    },
    over() {
      const head = made?.art.of('head', 0);
      return head === undefined ? 0 : ((HEAD_AT + head.py / DOTS) * MINI_SIZE) / 300 - MINI_HANGS;
    },
    put(art, parts, size) {
      made = { art, parts };
      root.scale.set(size / 300);
      let used = 0;
      for (const { part, frame, x, y, turn, sx, sy } of parts) {
        const its = art.of(part, frame);
        if (its === undefined) continue;
        const sprite = (sprites[used] ??= root.addChild(new Sprite()));
        used++;
        sprite.visible = true;
        sprite.texture = its.texture;
        sprite.pivot.set(its.px, its.py);
        sprite.position.set(x, y);
        sprite.rotation = turn;
        sprite.scale.set(sx / DOTS, sy / DOTS);
      }
      empty(sprites.slice(used));
    },
  };
}

/** The helper that draws them, as far as it is used here. */
export type MiniHelper = Pick<Worker, 'terminate' | 'onmessage' | 'onerror'> & { postMessage(asked: SheetAsked): void };
const start = (): MiniHelper => new Worker(new URL('../minis/mini.worker.ts', import.meta.url), { type: 'module' });

export type MiniArts = {
  /** The parts of this look seen this way, once they are there: from the first time it is asked for they are on their way. */
  of(look: MiniWear, view: MiniView, now: number): MiniArt | null;
  /** Whoever has not been asked for in a while goes, and the helper with the last of them. */
  rest(now: number): void;
  end(): void;
};
export function miniArts(newHelper: () => MiniHelper = start): MiniArts {
  const arts = keepOpen<MiniArt>();
  let helper: MiniHelper | null = null;
  let asked = 0;
  const waiting = new Map<number, (sheet: MiniSheet | null) => void>();
  const names = new Map<string, number>();
  /** Those that could not be drawn, and when they were asked for. */
  const failed = new Map<string, number>();
  const stop = (): void => {
    helper?.terminate();
    helper = null;
    for (const tell of [...waiting.values()]) tell(null);
    waiting.clear();
  };
  const draw = async (look: MiniWear, view: MiniView): Promise<MiniArt> => {
    if (helper === null) {
      helper = newHelper();
      helper.onmessage = ({ data }: MessageEvent<SheetSaid>) => {
        const tell = waiting.get(data.n);
        waiting.delete(data.n);
        if (tell === undefined) data.sheet?.picture.close();
        else tell(data.sheet);
      };
      helper.onerror = stop;
    }
    const n = ++asked;
    const sheet = await new Promise<MiniSheet | null>((resolve) => {
      waiting.set(n, resolve);
      helper!.postMessage({ n, look, view });
    });
    if (sheet === null) throw new Error('not drawn');
    return artOf(sheet);
  };
  return {
    of(look, view, now) {
      const name = `${view} ${JSON.stringify(look)}`;
      names.set(name, now);
      return arts.of(name, now, () =>
        draw(look, view).catch((why: unknown) => {
          failed.set(name, now);
          throw why;
        }),
      );
    },
    rest(now) {
      arts.rest(now);
      for (const [name, used] of names)
        if (now - used > REST_MS) {
          arts.drop(name);
          names.delete(name);
          failed.delete(name);
        }
      // One that could not be drawn is tried again after a while, as long as it is wanted.
      for (const [name, asked] of failed)
        if (now - asked > REST_MS) {
          arts.drop(name);
          failed.delete(name);
        }
      if (names.size === 0 && waiting.size === 0) stop();
    },
    end() {
      for (const name of names.keys()) arts.drop(name);
      names.clear();
      stop();
    },
  };
}
/** Nobody has been drawn for so long: the helper is not kept either. As long until one that could not be drawn is tried again. */
const REST_MS = 30_000;
