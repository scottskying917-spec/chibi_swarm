import { useLayoutEffect } from 'react';
import type { Theme } from '../../domain/prefs.ts';
import './window-bar.css';

/**
 * The page tells the window what colour its top bar is, so that the signs of the window's own buttons, drawn over the
 * bar's right end, can be read on it. It says it as the page's theme colour (`<meta name="theme-color">`), which the window
 * hears without the page being given any way to talk to it.
 */

/** The colour the bar's scenery has under the window's buttons, which is what the room's style says of it. */
function shownColour(page: Document, bar: Element | null): string | null {
  const said = bar === null ? '' : page.defaultView!.getComputedStyle(bar).getPropertyValue('--bar-sky').trim();
  return /^#[0-9a-f]{6}$/i.test(said) ? said.toLowerCase() : null;
}

/** Writes the colour the top bar shows now into the page's theme colour, making the tag if the page has none. */
export function sayWindowColour(page: Document): void {
  const colour = shownColour(page, page.querySelector('.frame-bar'));
  if (colour === null) return;
  let tag = page.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!tag) {
    tag = page.createElement('meta');
    tag.name = 'theme-color';
    page.head.append(tag);
  }
  tag.content = colour;
}

/** Tells the window the top bar's colour each time the frame has been drawn in a look or a room's colours. */
export function useWindowColour(theme: Theme, style: string): void {
  useLayoutEffect(() => sayWindowColour(document), [theme, style]);
}
