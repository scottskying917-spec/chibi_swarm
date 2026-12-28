import type { Later, Told } from './bridge.ts';

/** Something a tool call waits for that can take longer than one call may: `told` once it is there, and whether anybody has heard it. */
export type Awaited = { readonly id: string; told: Told | null; heard: boolean; readonly waiters: Set<() => void> };

/** Tells all who wait that `told` is there. */
export function wake(of: Awaited): void {
  const waiters = [...of.waiters];
  of.waiters.clear();
  for (const one of waiters) one();
}

/** Waits as long as one call may, and says what it came to, or `notYet` with the ticket to ask again with. */
export function waitFor(of: Awaited, notYet: () => string, later: Later, slice: number, signal: AbortSignal): Promise<Told> {
  return new Promise((settle) => {
    const answer = (): void => {
      cancel();
      signal.removeEventListener('abort', leave);
      of.waiters.delete(answer);
      of.heard = true;
      settle(of.told!);
    };
    // The call was given up, or has taken as long as it may: what comes later is still to be given.
    const leave = (): void => {
      cancel();
      of.waiters.delete(answer);
      settle({ text: notYet(), failed: false });
    };
    const cancel = of.told === null ? later(slice, leave) : () => undefined;
    if (signal.aborted) return leave();
    if (of.told !== null) return answer();
    signal.addEventListener('abort', leave, { once: true });
    of.waiters.add(answer);
  });
}
