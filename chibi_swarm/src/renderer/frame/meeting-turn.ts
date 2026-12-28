import { VENDORS, type Vendor } from '../../contracts/activity.ts';

/** Who put together the last meeting: the next one is another's turn, after the app was closed as well. */

const KEY = 'chibi.meeting.host';

/** Null: there was none yet, or it cannot be read. */
export function lastHost(): Vendor | null {
  try {
    const kept = localStorage.getItem(KEY);
    return VENDORS.find((vendor) => vendor === kept) ?? null;
  } catch {
    return null;
  }
}
export function keepHost(vendor: Vendor): void {
  try {
    localStorage.setItem(KEY, vendor);
  } catch {
    // It is the same one's turn again then.
  }
}
