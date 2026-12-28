import { useSyncExternalStore } from 'react';
import { appLink, ask } from '../app-link.ts';
import { createSetupScreens, type SetupScreens, type SetupSide } from './setup-screens.ts';

/** The one hold on these screens the page has. What draws them is fetched with the first. */
export const setupScreens: SetupScreens = createSetupScreens({
  ask,
  hear: (told) => void appLink.hear(told),
  screen: async (told) => (await import('../chat/terminal-screen.ts')).makeScreen(told),
  rows: () => appLink.state()?.setups ?? [],
  watch: (told) => void appLink.watch(told),
  later(run, ms) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
  now: Date.now,
});

export const useSetupScreens = (): ReadonlyMap<string, SetupSide> => useSyncExternalStore(setupScreens.watch, setupScreens.state, setupScreens.state);
