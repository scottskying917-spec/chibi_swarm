/** What the page needs to be whole, in its own pixels: it has a place for everything from here on. */
export const LEAST = { width: 1280, height: 800 } as const;
type Size = { readonly width: number; readonly height: number };

/**
 * How the window fits on a screen with `room` left beside its taskbar, in Windows' own points: how much smaller than
 * life the page is drawn, and the least the window can be made. A screen that has less than the page needs, as that of
 * a laptop with everything on it drawn half as large again, shows the whole page smaller, and never a part of it.
 */
export function fitOn(room: Size): { readonly zoom: number; readonly least: Size } {
  const zoom = Math.min(1, room.width / LEAST.width, room.height / LEAST.height);
  return { zoom, least: { width: Math.floor(LEAST.width * zoom), height: Math.floor(LEAST.height * zoom) } };
}

type Place = Size & { readonly x: number; readonly y: number };
/**
 * Where a window goes that is larger than `room`, or smaller than the `least` there, as one is that comes from a smaller
 * screen: to be seen whole, with a place for everything. Null: it stays where it is.
 */
export function within(window: Place, room: Place, least: Size): Place | null {
  const width = Math.min(room.width, Math.max(window.width, least.width));
  const height = Math.min(room.height, Math.max(window.height, least.height));
  if (width === window.width && height === window.height) return null;
  const at = (from: number, size: number, start: number, all: number): number => Math.max(start, Math.min(from, start + all - size));
  return { x: at(window.x, width, room.x, room.width), y: at(window.y, height, room.y, room.height), width, height };
}
