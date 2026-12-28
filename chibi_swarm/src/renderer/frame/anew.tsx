import { useEffect, useState } from 'react';
import { SWEEP_MS, Sweep } from './sweep.tsx';

/**
 * The page opened anew for another language. What the window showed before lies over it, put there with the page itself
 * (`main/page-anew.ts`): so nobody sees it being built. Once the room is there, the light of a change of project goes over the window,
 * and under it the one becomes the other.
 */

/** Whatever goes wrong with the room: the person is not kept from the page any longer. */
const MOST_MS = 4000;
/** The light has come this far when what was there before goes, and it takes so long. */
const FROM_MS = 120;
const GOES_MS = 260;

const lies = (): HTMLElement | null => document.getElementById('was');
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** Two frames on: what was just put on the page has been drawn. */
const drawn = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

/** `there`: resolves once the room is. `effects`: with the light; else what was there before is simply gone. */
export function Anew({ there, effects, style }: { there: Promise<unknown>; effects: boolean; style: string }): React.JSX.Element | null {
  const [light, setLight] = useState(false);
  useEffect(() => {
    const was = lies();
    if (was === null) return;
    let gone = false;
    void (async () => {
      await Promise.race([there, wait(MOST_MS)]);
      // A window nobody can see draws no frames.
      await Promise.race([drawn(), wait(200)]);
      if (gone) return;
      if (effects) {
        setLight(true);
        await was.animate([{ opacity: 1 }, { opacity: 0 }], { delay: FROM_MS, duration: GOES_MS, easing: 'ease-in-out', fill: 'both' }).finished.catch(() => undefined);
      }
      was.remove();
      if (!effects) return;
      await wait(SWEEP_MS - FROM_MS - GOES_MS);
      if (!gone) setLight(false);
    })();
    return () => void (gone = true);
  }, []);
  return light ? <Sweep style={style} /> : null;
}
