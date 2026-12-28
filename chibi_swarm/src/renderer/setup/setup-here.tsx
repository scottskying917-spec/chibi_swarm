import { useEffect, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { SetupRow } from '../../contracts/app-api.ts';
import type { VendorState } from '../../contracts/vendor-state.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { Prefs } from '../../domain/prefs.ts';
import { SetupNotice } from '../frame/model-notice.tsx';
import { SetupPage, type SetupPageProps } from './setup-page.tsx';
import { awayWords, endsSoon, newerOnes, newerWords, updatedWords } from './setup-words.ts';
import { useClock } from './use-clock.ts';
import { useGone } from './use-gone.ts';
import { setupScreens, useSetupScreens } from './use-setup-screens.ts';
import { tr } from '../../words/tr.ts';

/** The two places in which the person sees how the four are got ready. What the programs say comes many times a second: only these are drawn anew by it, and not the whole office. */

export const SetupHere = (props: Omit<SetupPageProps, 'screens' | 'sides'>): React.JSX.Element => <SetupPage {...props} screens={setupScreens} sides={useSetupScreens()} />;

type SetupAwayProps = { readonly vendors: readonly VendorState[]; readonly setups: readonly SetupRow[]; /** Whether the person is in the office. */ readonly here: boolean; onSetup(): void; onForget(vendor: Vendor): void; /** What stands here when nothing goes on. */ readonly children: React.ReactNode };
/** In the office's corner: how one goes on that was begun before the person came here, and that it is done. */
export function SetupAway({ vendors, setups, here, onSetup, onForget, children }: SetupAwayProps): React.ReactNode {
  const sides = useSetupScreens();
  const away = awayWords(vendors, setups, sides, useClock(setups.some((row) => row.stands === 'going')));
  const [done, setDone] = useState<{ readonly vendor: Vendor; readonly words: string } | null>(null);
  // A sign-in that holds no more, or soon will not: said once in a run of the app, unless something changes about it.
  const [put, setPut] = useState<readonly string[]>([]);
  const again = vendors.flatMap((state) => {
    const words = state.lapsed === true ? tr`失效了` : endsSoon(state, Date.now());
    return words === null || setups.some((row) => row.vendor === state.vendor) ? [] : [{ vendor: state.vendor, id: `${state.vendor} ${state.lapsed === true ? 'lapsed' : state.until}`, words: tr`${NAMES[state.vendor]} 的登入${words}` }];
  });
  const lapsing = again.find(({ id }) => !put.includes(id));
  useGone(setups, (gone) => {
    const words = gone.does === 'update' ? updatedWords(gone, vendors) : vendors.some((state) => state.vendor === gone.vendor && state.signedIn === 'yes') ? tr`可以用了` : null;
    if (here && words !== null) setDone({ vendor: gone.vendor, words: tr`${NAMES[gone.vendor]} ${words}‖怎麼了` });
  });
  // On the page itself it is seen.
  useEffect(() => {
    if (!here) setDone(null);
  }, [here]);
  if (away !== null) return <SetupNotice vendor={away.row.vendor} words={away.words} onSetup={onSetup} onClose={away.row.stands === 'going' ? undefined : () => onForget(away.row.vendor)} />;
  if (done !== null) return <SetupNotice {...done} onSetup={onSetup} onClose={() => setDone(null)} />;
  if (lapsing !== undefined) return <SetupNotice vendor={lapsing.vendor} words={lapsing.words} onSetup={onSetup} onClose={() => setPut([...put, lapsing.id])} />;
  return children;
}

type NewerAwayProps = Pick<SetupAwayProps, 'vendors' | 'setups' | 'onSetup' | 'children'> & { /** Up to which version of each the person has been told. */ readonly put: Prefs['newerPut']; onPut(put: Prefs['newerPut']): void };
/** In the same corner: there is a newer one of a vendor's own program. Said once of each version, wherever the person goes from here. */
export function NewerAway({ vendors, setups, put, onPut, onSetup, children }: NewerAwayProps): React.ReactNode {
  const them = newerOnes(vendors, setups, put);
  if (them.length === 0) return children;
  const told = (): void => onPut({ ...put, ...Object.fromEntries(them.map(({ vendor, newer }) => [vendor, newer])) });
  return (
    <SetupNotice
      vendor={them[0]!.vendor}
      words={newerWords(them)}
      onSetup={() => {
        told();
        onSetup();
      }}
      onClose={told}
    />
  );
}
