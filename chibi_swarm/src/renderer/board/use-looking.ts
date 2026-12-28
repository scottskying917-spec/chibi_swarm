import { useRef, useState } from 'react';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import type { VendorState } from '../../contracts/vendor-state.ts';
import { ask } from '../app-link.ts';

/** How long it is shown at the least that the four are being asked, so that it can be read; and at the most: the board does not wait for one who says nothing. */
const LEAST_MS = 1300;
const MOST_MS = 9000;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** The four being asked: since when, and how far that is. `least` and `most`: that long has gone by. `answered`: all of them have. */
export type Asked = { readonly since: number; readonly least: boolean; readonly most: boolean; readonly answered: boolean };
export type Looking = {
  /** When it began, while the board waits for it; else null. */
  readonly since: number | null;
  /** Somebody is still being asked. */
  readonly goesOn: boolean;
  /** Those whose newest models have not come yet though the board shows already, with the ones known from before. */
  readonly late: readonly Vendor[];
};

/** There is something to show of it: its models, or that it is not there or nobody is signed in. */
const isKnown = (state: VendorState | undefined): boolean => state !== undefined && state.checkedAt !== null && (state.models.length > 0 || !state.installed || state.signedIn === 'no');

/** What `asked` comes to. The board waits only for those of whom nothing is known: agy, for one, asks its service three times over before it says which models it has, which takes seconds. */
export function lookingOf(asked: Asked | null, vendors: readonly VendorState[]): Looking {
  if (asked === null) return { since: null, goesOn: false, late: [] };
  const stateOf = (vendor: Vendor): VendorState | undefined => vendors.find((one) => one.vendor === vendor);
  const open = asked.answered ? [] : VENDORS.filter((vendor) => !(Date.parse(stateOf(vendor)?.checkedAt ?? '') >= asked.since));
  const enough = asked.most || open.every((vendor) => isKnown(stateOf(vendor)));
  const waits = !(asked.least && enough);
  return { since: waits ? asked.since : null, goesOn: !asked.answered && !asked.most, late: waits || asked.most ? [] : open };
}

/** Asking the four what they are and which models they have. */
export function useLooking(vendors: readonly VendorState[]): Looking & { /** `byHand`: the person asked for it, and not only for the page it goes with. */ look(byHand?: boolean): void } {
  const [asked, setAsked] = useState<Asked | null>(null);
  const times = useRef(0);
  const look = (byHand = false) => {
    const time = ++times.current;
    const is = (part: Partial<Asked>) => () => {
      if (times.current === time) setAsked((now) => now && { ...now, ...part });
    };
    setAsked({ since: Date.now(), least: false, most: false, answered: false });
    void ask({ type: 'vendor-check', byHand }).then(is({ answered: true }));
    void wait(LEAST_MS).then(is({ least: true }));
    void wait(MOST_MS).then(is({ most: true }));
  };
  return { ...lookingOf(asked, vendors), look };
}
