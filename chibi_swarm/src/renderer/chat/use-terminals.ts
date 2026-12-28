import { useSyncExternalStore } from 'react';
import { appLink, ask } from '../app-link.ts';
import { createTerminals, type Terminals, type TerminalView } from './terminals.ts';

/** The one hold on the terminals the page has. What draws them is fetched with the first. */
export const terminals: Terminals = createTerminals({
  ask,
  hear: (told) => void appLink.hear(told),
  later: (ms, work) => void setTimeout(work, ms),
  screen: async (told) => (await import('./terminal-screen.ts')).makeScreen(told),
});

export const useTerminals = (hold: Terminals = terminals): ReadonlyMap<string, TerminalView> => useSyncExternalStore(hold.watch, hold.state, hold.state);
