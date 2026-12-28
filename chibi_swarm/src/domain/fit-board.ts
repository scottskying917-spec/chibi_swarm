import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Pick, Seat, SeatKind } from '../contracts/board.ts';
import type { VendorState } from '../contracts/vendor-state.ts';
import { ASTRA, canFill, each, GROK, NEON, offeredPick, OPUS, SONNET, usualEffort } from './board.ts';

/**
 * The app's own boards made out for whoever is there (the person's word, 2026-12-28): a seat goes to one of those the
 * person has connected, with a model their account really has. Where all four are there with every model the boards name,
 * nothing about them changes.
 */

/** Whether someone was signed in to it on this computer: one whose sign-in ran out keeps its place, and is said to have to sign in again. */
const isConnected = (state: VendorState | undefined): boolean => state !== undefined && state.installed && (state.signedIn !== 'no' || state.lapsed === true);
/** Those that are connected; null while one of the four was not looked at yet, or nobody is. */
export function connectedOf(vendors: readonly VendorState[]): readonly Vendor[] | null {
  const stateOf = (vendor: Vendor): VendorState | undefined => vendors.find((one) => one.vendor === vendor);
  if (VENDORS.some((vendor) => (stateOf(vendor)?.checkedAt ?? null) === null)) return null;
  const there = VENDORS.filter((vendor) => isConnected(stateOf(vendor)));
  return there.length === 0 ? null : there;
}

const WRITES: ReadonlySet<SeatKind> = new Set<SeatKind>(['controller', 'design', 'build', 'helper']);
/** What one of the four does such work with, on the app's own boards. */
function usualPick(kind: SeatKind, vendor: Vendor): Pick {
  const pick = vendor === 'claude' ? (WRITES.has(kind) ? OPUS : SONNET) : { gpt: ASTRA, gemini: NEON, grok: GROK }[vendor];
  return pick.effort === null ? pick : { ...pick, effort: usualEffort(kind) };
}

/** One of the app's own boards for those who are there. A seat that none of them has a tool for is switched off. */
export function fitted(seats: readonly Seat[], vendors: readonly VendorState[]): readonly Seat[] {
  const there = connectedOf(vendors);
  if (there === null) return seats;
  const had = (picks: readonly Pick[]): Pick[] => each(picks.filter(({ vendor }) => there.includes(vendor)).map((pick) => offeredPick(pick, vendors)));
  const usual = (kind: SeatKind, of: readonly Vendor[]): Pick[] => of.map((vendor) => offeredPick(usualPick(kind, vendor), vendors));

  const first = seats.find(({ kind }) => kind === 'controller')!;
  const may = had(first.picks);
  // Somebody has to take over when the allowance of the one who leads runs out.
  const leads = may.length > 1 ? may : [...may, ...usual('controller', there.filter((vendor) => !may.some((one) => one.vendor === vendor)))].slice(0, 2);
  const lead = leads[0]!.vendor;
  const isOther = lead !== first.picks[0]!.vendor;
  const others = there.filter((vendor) => vendor !== lead);
  const spoken = new Set<Vendor>();

  return seats.map((seat): Seat => {
    const { kind } = seat;
    if (kind === 'controller') return { ...seat, picks: leads };
    if (seat.picks.length === 0) return seat;
    const can = had(seat.picks);
    if (kind === 'voice') {
      // Two who speak are to be two different ones, as far as there are two.
      const fresh = can.filter(({ vendor }) => !spoken.has(vendor));
      const picks = fresh.length > 0 ? [...fresh, ...can.filter((one) => !fresh.includes(one))] : [...usual(kind, [...others, lead].filter((vendor) => !spoken.has(vendor))).slice(0, 1), ...can];
      const said = picks.length > 0 ? picks : usual(kind, [lead]);
      spoken.add(said[0]!.vendor);
      return { ...seat, picks: said };
    }
    if (can.length === 0) {
      // A helper is of the one who sends it, as far as that goes.
      const picks = usual(kind, (kind === 'helper' ? [lead, ...others] : [...others, lead]).filter((vendor) => canFill(kind, vendor)));
      return picks.length === 0 ? { ...seat, on: false } : { ...seat, picks: picks.slice(0, 1) };
    }
    // Somebody else looks at it than the one who leads, where those who would have are not there.
    const other = can.length < each(seat.picks).length && can.every((one) => one.vendor === lead && one.model === leads[0]!.model) ? usual(kind, others.filter((vendor) => canFill(kind, vendor)))[0] : undefined;
    if (kind !== 'helper' && other !== undefined) return { ...seat, picks: [other, ...can] };
    // Where another one leads than the boards were made for, that one does not look over its own work first.
    return { ...seat, picks: isOther && kind !== 'helper' ? [...can.filter(({ vendor }) => vendor !== lead), ...can.filter(({ vendor }) => vendor === lead)] : can };
  });
}

/** What of a board says who does what: as long as that is as the app made it, the app may make it anew. */
export const madeOf = (seats: readonly Seat[]): string => JSON.stringify(seats.map(({ id, picks, on }) => [id, picks, on]));
