/**
 * The window's page opened anew, as it is for another language, without the window going empty: what it showed last is
 * laid over the page that comes, which takes it off once everything under it is there (`renderer/frame/anew.tsx`).
 */

/** A window that is put away may not be to be had as a picture: the page is then opened without one. */
const LOOK_MOST = 400;

export type AnewParts = {
  /** What the window shows, as a JPEG; empty where it shows nothing. */
  look(): Promise<Uint8Array>;
  open(): void;
  later(ms: number): Promise<null>;
};
export type PageAnew = {
  open(): Promise<void>;
  /** The page as it is to be served. The picture goes with the first one that is asked for after it, and is then held here no more. */
  withLook(page: string): string;
};

const ROOT = '<div id="root"></div>';
const HEAD = '<head>';
/** Nothing of the page is drawn before the picture is on it: read in pieces, as on a busy computer, it would show its bare ground first. */
const WAITS = '<link rel="expect" href="#was" blocking="render" />';

export function createPageAnew({ look, open, later }: AnewParts): PageAnew {
  let last: Uint8Array | null = null;
  /** Counts the times it was asked for: only the last of them opens the page. */
  let time = 0;
  return {
    async open() {
      const mine = ++time;
      const came = await Promise.race([look().catch(() => null), later(LOOK_MOST)]);
      if (mine !== time) return;
      last = came !== null && came.length > 0 ? came : null;
      open();
    },
    withLook(page) {
      if (last === null) return page;
      // Within the page itself and not at an address: so it is there in the very first frame.
      const picture = `<img id="was" alt="" aria-hidden="true" decoding="sync" src="data:image/jpeg;base64,${Buffer.from(last).toString('base64')}" />`;
      last = null;
      return page.replace(HEAD, `${HEAD}${WAITS}`).replace(ROOT, `${ROOT}${picture}`);
    },
  };
}
