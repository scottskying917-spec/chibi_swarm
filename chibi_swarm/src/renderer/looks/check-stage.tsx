import { useEffect, useRef } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { Look } from '../../contracts/looks.ts';
import type { RoomTemplate } from '../../contracts/office-data.ts';
import { stanceOf } from '../../domain/cast.ts';
import { figureView } from '../../domain/figure-view.ts';
import { castFor, SEEN_FOR, seenOf, signsAt, stageFor, WINDOW, windowAt, type Take } from '../../domain/look-check.ts';
import { fileIn, lookPicture, wardrobeOf } from '../../domain/looks.ts';
import { roomPicture, roomPictures, type Layer } from '../../domain/room-picture.ts';
import { skyOf } from '../../domain/room-shell.ts';
import { tr } from '../../words/tr.ts';
import type { BuiltIn } from '../built-in.ts';
import { paint, type OnCanvas } from '../rooms/room-photo.ts';

/** So many dots a point of the room: as fine as a screen with twice the dots shows it. */
const FINE = 2;
/** The moment seen of one that is not to move. */
const HELD_AT = 0.6;

/** Who is who: the one that does it, and the one that only stands there to be compared with. */
const SIGNS = [tr`演給你看`, tr`對照用`] as const;
/** A word on a dark ground, its middle at this place. */
function sign(on: CanvasRenderingContext2D, words: string, [x, y]: readonly [number, number]): void {
  on.save();
  on.font = `700 13px ${getComputedStyle(on.canvas).fontFamily}`;
  const wide = on.measureText(words).width + 22;
  on.fillStyle = 'rgba(23, 19, 31, 0.72)';
  on.beginPath();
  on.roundRect(x - wide / 2, y - 12, wide, 24, 12);
  on.fill();
  on.fillStyle = '#FFFFFF';
  on.textAlign = 'center';
  on.textBaseline = 'middle';
  on.fillText(words, x, y + 0.5);
  on.restore();
}

/** The pictures that were read for the page, by their address; null: that one cannot be. */
export type Read = Map<string, Promise<HTMLImageElement | null>>;
export function read(all: Read, src: string): Promise<HTMLImageElement | null> {
  let its = all.get(src);
  if (its === undefined) {
    const picture = new Image();
    picture.src = src;
    its = picture.decode().then(
      () => picture,
      () => null,
    );
    all.set(src, its);
  }
  return its;
}

/** The same one as before for as long as it says the same: the app tells of all there is anew whenever anything of it changes, and nobody is to begin again for that. */
function useSame<T>(value: T): T {
  const kept = useRef(value);
  if (kept.current !== value && JSON.stringify(kept.current) !== JSON.stringify(value)) kept.current = value;
  return kept.current;
}

/**
 * The corner of the room where a look does one thing over and over, with itself standing beside it. It is drawn as the
 * room itself is, from the same places and movements, on a small canvas of its own: the room goes on beside it.
 * `onSeen` is called each time all of the take has been seen; `moves` false: a single moment of it is.
 */
export function CheckStage({ who, images, moves, pictures, label, onSeen, ...given }: { look: Look; who: Vendor; room: RoomTemplate; images: BuiltIn; take: Take; moves: boolean; pictures: Read; label: string; onSeen(): void }): React.JSX.Element {
  const [look, room, take] = [useSame(given.look), useSame(given.room), useSame(given.take)];
  const canvas = useRef<HTMLCanvasElement>(null);
  const seen = useRef(onSeen);
  useEffect(() => void (seen.current = onSeen));
  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext('2d')!;
    const clothes = wardrobeOf(look)!;
    const scenes = seenOf(take).map((slot) => ({ slot, stage: stageFor(room, slot), at: windowAt() }));
    const there = new Map<string, HTMLImageElement>();
    const ownSource = (picture: string): string => lookPicture(fileIn(clothes.key(picture))!);
    const place = (on: OnCanvas, [x, y]: readonly [number, number]): void => on.setTransform(FINE, 0, 0, FINE, -x * FINE, -y * FINE);
    /** What does not move is drawn once: the walls, the floor and the shadows. */
    const backs = scenes.map(({ stage, at }) => {
      const back = new OffscreenCanvas(WINDOW.w * FINE, WINDOW.h * FINE);
      const on = back.getContext('2d')!;
      on.fillStyle = skyOf(room);
      on.fillRect(0, 0, back.width, back.height);
      place(on, at);
      paint(on, roomPicture(stage.room, [], images).filter(({ is }) => is === 'shapes'), () => null);
      return back;
    });
    let [frame, began, told] = [0, 0, 0];
    let isOver = false;
    const draw = (now: number): void => {
      const seconds = moves ? Math.max(0, now - began) / 1000 : HELD_AT;
      const turn = Math.floor(seconds / SEEN_FOR);
      const nth = turn % scenes.length;
      const { slot, stage, at } = scenes[nth]!;
      const { cast, shows } = castFor(look, stage, who, slot, seconds % SEEN_FOR);
      const views = new Map(cast.map((member) => [member.vendor, figureView(member.vendor, stanceOf(member, (seconds % SEEN_FOR) * 1000), clothes.art, clothes.shows)]));
      const figure = (layer: Layer): void => {
        context.save();
        if (layer.is === 'oval') {
          context.globalAlpha = layer.key.endsWith(`:${who}`) ? shows : 1;
          context.fillStyle = layer.paint;
          context.beginPath();
          context.ellipse(layer.x, layer.y, layer.rx, layer.ry, 0, 0, 2 * Math.PI);
          context.fill();
        } else if (layer.is === 'figure' || layer.is === 'hands') {
          const view = views.get(layer.who) ?? null;
          context.globalAlpha = layer.who === who ? shows : 1;
          context.translate(...layer.at);
          if (layer.is === 'figure' && view !== null && view.clip !== null) {
            context.beginPath();
            context.rect(view.clip.x, view.clip.y, view.clip.w, view.clip.h);
            context.clip();
          }
          for (const { picture, to } of view === null ? [] : layer.is === 'figure' ? view.sprites : view.hands) {
            const its = there.get(ownSource(picture));
            if (its === undefined) continue;
            context.save();
            context.transform(...to);
            context.drawImage(its, 0, 0, 1, 1);
            context.restore();
          }
        }
        context.restore();
      };
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.drawImage(backs[nth]!, 0, 0);
      place(context, at);
      paint(context, roomPicture(stage.room, cast, images).filter(({ is }) => is !== 'shapes'), (picture) => there.get(`./${images[picture]!.file}`) ?? null, figure);
      signsAt().forEach((place, i) => sign(context, SIGNS[i]!, place));
      element.dataset['shows'] = views.get(who)?.sprites[0]?.picture.replace(/^[a-z]+-/, '') ?? '';
      const times = Math.floor(turn / scenes.length);
      if (times > told) {
        told = times;
        seen.current();
      }
      if (moves) frame = requestAnimationFrame(draw);
    };
    const wanted = [...scenes.flatMap(({ stage }) => roomPictures(stage.room, images).map((picture) => `./${images[picture]!.file}`)), ...Object.values(look.pictures).map(({ file }) => lookPicture(file))];
    // Not before all of it can be drawn: nobody is seen to come together piece by piece.
    void Promise.all([...new Set(wanted)].map(async (src) => [src, await read(pictures, src)] as const)).then((all) => {
      if (isOver) return;
      for (const [src, picture] of all) if (picture !== null) there.set(src, picture);
      began = performance.now();
      draw(began);
    });
    return () => {
      isOver = true;
      cancelAnimationFrame(frame);
    };
  }, [look, who, room, images, take, moves, pictures]);
  return <canvas ref={canvas} className="look-check-stage" role="img" aria-label={label} width={WINDOW.w * FINE} height={WINDOW.h * FINE} />;
}
