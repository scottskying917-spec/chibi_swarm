import { useEffect, useState } from 'react';
import { between, type View } from '../../domain/board-tree.ts';
import { GLIDE_MS } from '../../domain/room-shell.ts';

/**
 * The view as it is drawn on its way to `aim`, and what sets it off: `glide(from)` has it glide from there, as the
 * room does, and `glide(null)` has it there at once.
 */
export function useGlide(aim: View): readonly [View, (from: View | null) => void] {
  const [way, setWay] = useState<{ readonly from: View; readonly part: number } | null>(null);
  const from = way?.from ?? null;
  useEffect(() => {
    if (from === null) return;
    const began = performance.now();
    let frame = requestAnimationFrame(function step() {
      const part = (performance.now() - began) / GLIDE_MS;
      setWay((now) => (now?.from !== from ? now : part >= 1 ? null : { from, part }));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [from]);
  return [way === null ? aim : between(way.from, aim, way.part), (view) => setWay(view === null ? null : { from: view, part: 0 })];
}
