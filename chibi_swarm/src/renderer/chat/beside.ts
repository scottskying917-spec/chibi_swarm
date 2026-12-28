import { createContext } from 'react';

/** What opens over the chat from what stands in it. Null: it cannot be opened from there. */

/** Opens a file of the project by its place as it stands there. */
export const OpenFile = createContext<((place: string) => void) | null>(null);

/** A picture as the page has it. */
export type PictureHere = { readonly url: string; readonly name: string };
/** Lets the person draw circles on a picture. `full`: as much goes with the next message already as can. */
export const DrawOn = createContext<{ readonly full: boolean; begin(picture: PictureHere): void } | null>(null);
