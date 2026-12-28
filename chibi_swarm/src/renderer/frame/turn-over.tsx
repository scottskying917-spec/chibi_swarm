import { useEffect, useRef, useState } from 'react';
import { layers } from './layers.ts';
import './turn-over.css';

/**
 * A card with a back. The office is one: the room and the chat on its front, and on its back the board of who does what or
 * the page that gets the four ready; and the chat is one in it, with a terminal on its back. It turns over from one to the other, or changes at once where nothing is to move.
 * The front is never taken off the page: turned away it is only hidden, and what is on it goes on as it was.
 */

/** Which side shows, and the two turns between them. */
export type Side = 'front' | 'to-back' | 'back' | 'to-front';
export const TURN_MS = 520;

/** The side that shows, for a card that is to be `turned`. `moves`: by the app's own setting, and nothing else. */
export function useTurn(turned: boolean, moves: boolean): Side {
  const [side, setSide] = useState<Side>(turned ? 'back' : 'front');
  const was = useRef(turned);
  if (was.current !== turned) {
    was.current = turned;
    const at = moves ? (turned ? 'to-back' : 'to-front') : turned ? 'back' : 'front';
    setSide(at);
  }
  useEffect(() => {
    if (side !== 'to-back' && side !== 'to-front') return;
    // By the clock, not by the end of the movement: a window put away meanwhile hears of no end.
    const timer = setTimeout(() => setSide(side === 'to-back' ? 'back' : 'front'), TURN_MS);
    return () => clearTimeout(timer);
  }, [side]);
  return side;
}

export function TurnOver({ side, back, backName, within = false, children }: { side: Side; back: React.ReactNode; backName: string; /** It fills a card that has an edge of its own. */ within?: boolean; children: React.ReactNode }): React.JSX.Element {
  const away = side !== 'front';
  useEffect(() => (away ? layers.came() : undefined), [away]);
  return (
    <div className={within ? 'turn turn-within' : 'turn'} data-side={side}>
      <div className="turn-front" inert={away}>
        {children}
      </div>
      {away && (
        <section className="turn-back" aria-label={backName} inert={side !== 'back'}>
          {back}
        </section>
      )}
    </div>
  );
}
