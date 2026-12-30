import { framePace } from '../domain/frame-pace.ts';

/*
 * What moves without end only to look nice (the stars of the bar, the clouds behind the board, the dots of a tab at
 * work) goes by one clock. Left to itself each of them has the whole window put together anew at every picture the
 * screen shows, 144 times a second on a fast one, however small it is and however little it moves.
 */

/**
 * The person has gone to another window, and this one is still to be seen beside it. What moves goes at half the pace
 * then; what is told to the person goes by no picture of the screen, so nothing of that comes later.
 */
export const isAway = (): boolean => globalThis.document?.hasFocus() === false;

const [here, elsewhere] = [framePace(60), framePace(30)];
/** Whether this picture of the screen, begun at `now`, is one to draw at: the room and what is around it are drawn at the same ones. */
export const drawsAt = (now: number): boolean => (isAway() ? elsewhere : here)(now);

/** So slow that nobody sees the difference between 60 and 30 steps a second. */
export const SLOW: ReadonlySet<string> = new Set([
  'scene-star', 'scene-crossing', 'scene-gliding', 'scene-rising', 'scene-falling',
  'scene-floats', 'scene-crosses', 'scene-turns', 'scene-twinkles', 'setup-doze',
]);
/** Left to go by themselves: they say that one has to wait, and must go on turning while the page is busy. */
export const WAITING: ReadonlySet<string> = new Set(['dress-ask-round', 'dress-waits', 'look-draw-busy']);

/** `at`: how far along it was when the clock took it; `from`: the first picture after that. */
type Going = { readonly slow: boolean; readonly at: number; from: number | null };
const all = new Map<Animation, Going>();
let asked = false;
let odd = false;

function step(now: number): void {
  asked = false;
  if (drawsAt(now)) {
    odd = !odd;
    // Asked of all before any is moved on: to answer, the page works out its styles anew after each change.
    for (const moving of [...all.keys()]) if (moving.playState === 'idle') all.delete(moving); // Its element is gone, or is not to move any more.
    for (const [moving, going] of all) {
      going.from ??= now;
      if (!going.slow || odd) moving.currentTime = going.at + now - going.from;
    }
  }
  next();
}
function next(): void {
  if (asked || all.size === 0) return;
  asked = true;
  requestAnimationFrame(step);
}

/** From here on `moving` goes by the clock, on from where it is. */
export function byClock(moving: Animation, slow = false): void {
  const at = Number(moving.currentTime ?? 0);
  moving.pause();
  all.set(moving, { slow, at, from: null });
  next();
}

/** Every endless movement of the style sheets goes by the clock from the moment it begins. */
export function keepDecor(): void {
  document.addEventListener('animationstart', ({ target, animationName, pseudoElement }) => {
    if (WAITING.has(animationName) || !(target instanceof Element)) return;
    for (const moving of target.getAnimations({ subtree: pseudoElement !== '' })) {
      if (!(moving instanceof CSSAnimation) || moving.animationName !== animationName || all.has(moving)) continue;
      const effect = moving.effect as KeyframeEffect | null;
      if (effect?.target === target && effect.getTiming().iterations === Infinity) byClock(moving, SLOW.has(animationName));
    }
  });
}
