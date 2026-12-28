/**
 * What lies over the page for a moment: a menu, a small card, the board on the office's back. A press outside a menu
 * closes it and does nothing else. While anything of the kind is there, and for a moment after it went away, what waits
 * for the person takes no answer (`pending-list.tsx`).
 */
const watchers = new Set<() => void>();
let there = 0;
const count = (by: 1 | -1): void => {
  there += by;
  for (const told of watchers) told();
};
export const layers = {
  /** To be called when one has come. What it gives is to be called once, when that one has gone. */
  came(): () => void {
    count(1);
    return () => count(-1);
  },
  /** Whether anything lies over the page now. */
  over: (): boolean => there > 0,
  /** Told of every one that comes or goes, until the function it gives is called. */
  watch(told: () => void): () => void {
    watchers.add(told);
    return () => void watchers.delete(told);
  },
};

const OF_A_PRESS = ['mousedown', 'pointerup', 'mouseup', 'click', 'auxclick', 'contextmenu'] as const;
/** What comes after the pointer is up comes at once; this much later nothing of the press is left. */
const AFTERWARDS = 60;

/** Keeps the press that has just begun, whole, from everything else on the page: also the click it ends in. */
export function swallow(event: PointerEvent): void {
  const eat = (one: Event): void => {
    one.preventDefault();
    one.stopPropagation();
  };
  const over = (): void => {
    for (const kind of OF_A_PRESS) window.removeEventListener(kind, eat, true);
    window.removeEventListener('pointerup', soon, true);
    window.removeEventListener('pointercancel', over, true);
    window.removeEventListener('pointerdown', next, true);
  };
  const soon = (): void => void setTimeout(over, AFTERWARDS);
  const next = (other: PointerEvent): void => {
    if (other !== event) over();
  };
  eat(event);
  for (const kind of OF_A_PRESS) window.addEventListener(kind, eat, true);
  window.addEventListener('pointerup', soon, true);
  window.addEventListener('pointercancel', over, true);
  window.addEventListener('pointerdown', next, true);
}
