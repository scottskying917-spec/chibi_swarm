/**
 * The window has no title bar of its own: the page's top bar is its title bar, and Windows draws its three window
 * buttons over the bar's right end. These are the colours and the height those buttons are given: the scenery of the
 * bar goes on behind them, and their signs are in the colour that reads on it. The main process uses this file, so it imports nothing.
 */

/** The colour of the buttons' strip and the colour of their signs, as `win.setTitleBarOverlay` takes them. */
export type WindowColours = { readonly color: string; readonly symbolColor: string };

/** The top bar's colour in the look the app opens with (the gaming room's `--bar-sky`), for before the page has said its own. */
export const FIRST_BAR = '#141129';
/** The buttons' strip itself: nothing, so that the bar's scenery goes on behind the signs. */
const SEE_THROUGH = '#00000000';

/** The signs on a dark bar and on a light one: the text colours of the two looks' bars. */
export const LIGHT_SIGNS = '#F5F2EA';
export const DARK_SIGNS = '#362B25';

/**
 * The lightness (relative luminance, 0 to 1) above which dark signs read better than light ones: where black and white
 * text would stand out from the bar equally, (L + 0.05) / 0.05 = 1.05 / (L + 0.05).
 */
const TURN = Math.sqrt(1.05 * 0.05) - 0.05;

/** One of the three channels of `#rrggbb` as the eye's share of light, from 0 to 1. */
function linear(colour: string, at: number): number {
  const v = parseInt(colour.slice(at, at + 2), 16) / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** The colour that reads on a bar of colour `bar` (`#rrggbb`), chosen by how light the bar is. */
export function signsFor(bar: string): string {
  const lightness = 0.2126 * linear(bar, 1) + 0.7152 * linear(bar, 3) + 0.0722 * linear(bar, 5);
  return lightness > TURN ? DARK_SIGNS : LIGHT_SIGNS;
}

/**
 * The window buttons' colours for a bar colour the page announced; null for anything that is not exactly `#rrggbb`
 * (the page may say nothing, or a colour in another form), which leaves the buttons as they are.
 */
export function windowColours(said: unknown): WindowColours | null {
  if (typeof said !== 'string' || !/^#[0-9a-f]{6}$/i.test(said)) return null;
  return { color: SEE_THROUGH, symbolColor: signsFor(said) };
}

/** The top bar's height for a page `width` pixels wide, as frame.css gives it: taller from 1600 pixels on. */
export function barHeight(width: number): number {
  return width >= 1600 ? 56 : 52;
}
