import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StyledRoom } from '../domain/own-room.ts';
import type { LiveDesks } from '../domain/room-day.ts';
import { CHANGE_MS } from './frame/sweep.tsx';
import { roomPlace } from './room-stage.ts';

/** What the office shows: a project (null: none, the try-out alone), in a room of this style. */
export type Place = { readonly project: string | null; readonly style: string };
/** A change under way: `out` while the old one is still there, `in` from the moment the new one is. */
export type Changing = { readonly time: number; readonly to: string; readonly phase: 'out' | 'in' };

/** The new office is not shown before the light has come this far over it. */
const COVERED_MS = 250;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const same = (a: Place, b: Place): boolean => a.project === b.project && a.style === b.style;

/**
 * The office on its way from one project to another. `shown` is what all of the page shows this moment; it becomes
 * `wanted` in one and the same frame as the room does, with every picture of the new room read before. With `effects`
 * a light sweeps over the change; else there is only the change. A project asked for on the way to another is gone to
 * in its place. `liveOf` says what the four do in a project, `roomOf` how its room is arranged, `nowOf` what a place is
 * now, should its project go by another key since: from the one to the other there is no way to go.
 */
export function useRoomChange(wanted: Place, effects: boolean, liveOf: (project: string | null) => LiveDesks | null, roomOf: (place: Place) => StyledRoom, nowOf: (place: Place) => Place): { shown: Place; changing: Changing | null } {
  const [shown, setShown] = useState(wanted);
  const [changing, setChanging] = useState<Changing | null>(null);
  const times = useRef(0);
  const go = useEffectEvent(async (to: Place) => {
    const time = ++times.current;
    const late = (): boolean => times.current !== time;
    if (effects) setChanging({ time, to: to.style, phase: 'out' });
    await Promise.all([roomPlace.prepare(roomOf(to), liveOf(to.project)), effects ? wait(COVERED_MS) : null]);
    if (late()) return;
    await roomPlace.show(roomOf(to), liveOf(to.project));
    if (late()) return;
    flushSync(() => {
      setShown(to);
      setChanging(effects ? { time, to: to.style, phase: 'in' } : null);
    });
    if (!effects) return;
    await wait(CHANGE_MS - COVERED_MS);
    if (!late()) setChanging(null);
  });
  const { project, style } = wanted;
  const at = useRef(shown);
  const isThere = useEffectEvent((to: Place, from: Place) => same(to, nowOf(from)));
  useEffect(() => {
    const to = { project, style };
    const from = at.current;
    at.current = to;
    if (!isThere(to, from)) return void go(to);
    if (!same(to, from)) setShown((now) => (same(now, from) ? to : now));
  }, [project, style]);
  return { shown: nowOf(shown), changing };
}
