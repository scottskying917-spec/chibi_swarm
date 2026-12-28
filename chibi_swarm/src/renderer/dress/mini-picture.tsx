import { useEffect, useLayoutEffect, useRef } from 'react';
import { between, draw, partsOf, poseAt, SMILE, type MiniAct, type MiniView, type MiniWear, type PartNow } from '../../minis/engine/mini.js';
import { drawSheet, type MiniSheet } from '../../minis/sheet.ts';
import { dotsToPoint } from './bits.tsx';
import { ground, shadow } from './floor.ts';

/** The subagents as they are seen on the page: small pictures that stand still, and one on a stage that moves. */

/** One is drawn at a time, a frame each: the page does not stand still for a whole grid of them. */
let waiting: (() => void)[] = [];
let isAtIt = false;
function inTurn(work: () => void): () => void {
  waiting.push(work);
  const next = (): void => {
    const one = waiting.shift();
    isAtIt = one !== undefined;
    if (one === undefined) return;
    one();
    requestAnimationFrame(next);
  };
  if (!isAtIt) {
    isAtIt = true;
    requestAnimationFrame(next);
  }
  return () => void (waiting = waiting.filter((other) => other !== work));
}

/** How they stand on their pictures: laughing, as they do when their work is done. */
export const PICTURED = { act: 'stand', view: 'dl', mouth: SMILE } as const;

/** What of it is seen, in its own points (it is 300 high, 0,0 the middle of its feet). */
type Part = 'whole' | 'head' | 'body';
const BOXES: Readonly<Record<Part, readonly [x: number, y: number, w: number, h: number]>> = { whole: [-160, -342, 320, 352], head: [-150, -346, 300, 270], body: [-105, -148, 210, 158] };
/** How many times as much has to be seen, from the bottom up, for a tall hat or hair that stands out to be on the picture: 1 for everything that fits. */
export function roomFor(wear: MiniWear, part: Part): number {
  const [, y, w, h] = BOXES[part];
  if (part === 'body') return 1;
  const its = new Map(partsOf(wear, 'dl').map((one) => [one.part, one]));
  let much = 1;
  for (const { part: which, x, y: down, turn } of poseAt(PICTURED)) {
    const one = its.get(which);
    if (one === undefined) continue;
    for (const right of [-one.px, one.w - one.px])
      for (const under of [-one.py, one.h - one.py]) {
        const [toSide, toTop] = [Math.abs(x + right * Math.cos(turn) - under * Math.sin(turn)), down + right * Math.sin(turn) + under * Math.cos(turn)];
        // The head's own part has clear ground at its sides.
        much = Math.max(much, (y + h - toTop) / h, which === 'head' ? 1 : toSide / (w / 2));
      }
  }
  return much;
}

/** A small picture of one, so many points of the page wide. */
export function MiniPicture({ wear, part = 'whole', px }: { wear: MiniWear; part?: Part; px: number }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [x, y, w, h] = BOXES[part];
  const asked = JSON.stringify(wear);
  useLayoutEffect(
    () =>
      inTurn(() => {
        const on = canvas.current!;
        const k = (px / w) * dotsToPoint();
        [on.width, on.height] = [Math.round(w * k), Math.round(h * k)];
        const pen = on.getContext('2d')!;
        const look = JSON.parse(asked) as MiniWear;
        // With something tall on it is a little smaller, and stands where the others do.
        const its = k / roomFor(look, part);
        pen.setTransform(its, 0, 0, its, (w * k) / 2 - (x + w / 2) * its, h * k - (y + h) * its);
        draw(pen, look, PICTURED);
      }),
    [asked, part, px, x, y, w, h],
  );
  return <canvas ref={canvas} className="dress-little" style={{ width: px, height: Math.round((px * h) / w) }} />;
}

/** How long one act goes over into the next. */
const OVER_MS = 170;
/** How fast its feet go on the stage, where it stays in its place. */
const STRIDES = 11;

/** One on the stage, moving. */
export function MiniStage({ wear, act, view, name, moves }: { wear: MiniWear; act: MiniAct; view: MiniView; name: string; moves: boolean }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const kept = useRef<{ parts: readonly PartNow[]; view: MiniView; act: MiniAct; from: readonly PartNow[] | null; since: number } | null>(null);
  useEffect(() => {
    const on = canvas.current!;
    const pen = on.getContext('2d')!;
    let sheet: (MiniSheet & { readonly dots: number }) | null = null;
    let behind: OffscreenCanvas | null = null;
    let frame = 0;
    const paint = (now: number): void => {
      if (moves) frame = requestAnimationFrame(paint);
      const fine = dotsToPoint();
      const [w, h] = [Math.round(on.clientWidth * fine), Math.round(on.clientHeight * fine)];
      if (w === 0 || h === 0) return;
      if (behind === null || on.width !== w || on.height !== h) {
        [on.width, on.height] = [w, h];
        behind = new OffscreenCanvas(w, h);
        ground(behind.getContext('2d')!, w, h, fine, false);
        sheet?.picture.close();
        const dots = (h * 0.62) / 300;
        sheet = { ...drawSheet(wear, view, dots), dots };
      }
      const last = kept.current;
      if (last === null || last.act !== act || last.view !== view) kept.current = { parts: [], view, act, from: last !== null && last.view === view ? last.parts : null, since: now };
      const its = kept.current!;
      const t = moves ? now - its.since : 1200;
      const pose = poseAt({ act, view, t, stride: act === 'walk' ? (moves ? (t / 1000) * STRIDES : 0.6) : 0 });
      its.parts = its.from === null || t >= OVER_MS ? pose : between(its.from, pose, t / OVER_MS);
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.drawImage(behind, 0, 0);
      const { dots, picture, parts } = sheet!;
      const [x, y] = [w / 2, h * 0.86];
      shadow(pen, x, y, 82 * dots, 22 * dots, 0.34);
      for (const { part, frame: which, x: px, y: py, turn, sx, sy } of its.parts) {
        const on = parts[part];
        const at = on?.at[which];
        if (on === undefined || at === undefined) continue;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        pen.setTransform(c * sx, s * sx, -s * sy, c * sy, x + px * dots, y + py * dots);
        pen.drawImage(picture, at[0], at[1], on.w, on.h, -on.px, -on.py, on.w, on.h);
      }
    };
    frame = requestAnimationFrame(paint);
    // Standing still it is drawn anew when its place on the page is another.
    const watch = new ResizeObserver(() => {
      if (!moves) frame = requestAnimationFrame(paint);
    });
    watch.observe(on);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      sheet?.picture.close();
    };
  }, [wear, act, view, moves]);
  return <canvas ref={canvas} role="img" aria-label={name} />;
}
