import type { Vendor } from '../../contracts/activity.ts';

/**
 * Whom the person was led to the chat for, by a click on the bubble over its head, and which time that was: the
 * 待處理 part of the chat and the card of that one flash together (led.css), from the start for each time;
 * a little later when the flashes of the time before were not over yet (`again`).
 */
export type Led = { readonly vendor: Vendor; readonly time: number; readonly again?: boolean };
