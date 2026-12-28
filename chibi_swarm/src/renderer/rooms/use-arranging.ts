import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { ask } from '../app-link.ts';
import { layers } from '../frame/layers.ts';
import { askedByKey, createArranger, type Arranging } from './arranging.ts';
import { roomArrange } from './room-arrange.ts';

/** The one there is: only the room on show is arranged. */
export const arranger = createArranger({
  keep: async (project, { style, kept }) => (await ask({ type: 'room-keep', project, style, own: kept })).ok,
  now: () => performance.now(),
});

export const useArranging = (): Arranging | null => useSyncExternalStore(arranger.watch, arranger.seen);

/** What of the page has the keyboard, for `askedByKey`: a field, or a menu or a question that is open; choices the arrows go round; or anything else. */
function hasKeyboard(at: EventTarget | null): 'field' | 'choices' | 'elsewhere' {
  if (!(at instanceof Element)) return 'elsewhere';
  if (at.closest('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, [contenteditable="true"], .popover') !== null) return 'field';
  return at.closest('[role="tablist"], [role="radiogroup"], [role="separator"], input') !== null ? 'choices' : 'elsewhere';
}

/** While a room is arranged the stage takes hold of its pieces, and the keys are for the one that is picked. */
export function useArrangingRoom(arranging: Arranging | null): void {
  const on = arranging !== null;
  const picked = arranging?.picked ?? null;
  useEffect(() => {
    if (!on) return;
    roomArrange.begin({ picked: arranger.pick, put: arranger.put, brought: arranger.bring });
    return () => roomArrange.end();
  }, [on]);
  useEffect(() => {
    if (on) roomArrange.pick(picked);
  }, [on, picked]);
  const pressed = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || layers.over()) return;
    const asks = askedByKey({ key: event.key, ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey, alt: event.altKey, on: hasKeyboard(event.target) });
    if (asks === null) return;
    // Nothing is picked: the arrows still move what can be scrolled.
    if (picked === null && ['left', 'right', 'up', 'down', 'turn', 'out'].includes(asks)) return;
    event.preventDefault();
    // In the hand it goes where the hand goes: the keys but Escape are for one that rests.
    if (asks === 'let go') return roomArrange.cancel() ? undefined : arranger.pick(null);
    if (roomArrange.seen().held) return;
    if (asks === 'back') return arranger.back();
    if (asks === 'again') return arranger.again();
    if (asks === 'turn' || asks === 'out') {
      // Held down, they are done once.
      if (!event.repeat) (asks === 'turn' ? arranger.turn : arranger.takeOut)();
      return;
    }
    arranger.nudge(asks);
  });
  useEffect(() => {
    if (!on) return;
    window.addEventListener('keydown', pressed);
    return () => window.removeEventListener('keydown', pressed);
  }, [on]);
}
