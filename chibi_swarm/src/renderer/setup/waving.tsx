import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { poseArtIn, type Affine } from '../../domain/figure-view.ts';
import { waveRound } from '../../domain/waving.ts';
import { useBuiltIn, type BuiltIn } from '../built-in.ts';
import { byClock } from '../decor-clock.ts';
import { DressedAs, PosePicture } from '../looks/dressed.tsx';

const placed = (to: Affine): string => `matrix(${to.map((number) => number.toFixed(5)).join(', ')})`;

/**
 * One of the four, waving from where it stands: `tall` pixels high, its feet at the bottom of whatever holds it.
 * `moves`: false, it holds its hand up and is still. `wait`: how long after the others it begins, in milliseconds.
 * Its body and its arm are pictures of their own: none is shown before all are there. Where they cannot be had it
 * stands there as it does in the room. In a look of the person's own it is one picture, which rocks a little.
 */
export function Waving(props: { vendor: Vendor; tall: number; moves: boolean; wait: number }): React.JSX.Element {
  const inLook = useContext(DressedAs)[props.vendor] !== undefined;
  return inLook ? <PosePicture className={props.moves ? 'waving-look' : 'waving-stand'} vendor={props.vendor} pose="wavepose" /> : <OwnWaving {...props} />;
}

function OwnWaving({ vendor, tall, moves, wait }: { vendor: Vendor; tall: number; moves: boolean; wait: number }): React.JSX.Element {
  const own = useRef<HTMLDivElement>(null);
  const known = useBuiltIn();
  const [broken, setBroken] = useState(false);
  const images = broken ? 'none' : known;
  const [ready, setReady] = useState(false);
  const round = images === null || images === 'none' ? null : waveRound(vendor, poseArtIn(images), tall);
  const failed = images === 'none' || (images !== null && round === null);
  const shown = round !== null;
  useEffect(() => {
    if (!shown) return;
    let here = true;
    void Promise.all([...own.current!.querySelectorAll('img')].map((image) => image.decode())).then(() => here && setReady(true), () => here && setBroken(true));
    return () => void (here = false);
  }, [shown]);
  useLayoutEffect(() => {
    if (!ready || !moves || round === null) return;
    // One clock for all its pictures: they are begun in one go.
    const at = document.timeline.currentTime;
    const goes = [...own.current!.querySelectorAll('img')].map((image, i) => {
      const moving = image.animate(round.parts[i]!.places.map((to) => ({ transform: placed(to) })), { duration: round.ms, iterations: Infinity, delay: wait });
      moving.startTime = at;
      byClock(moving);
      return moving;
    });
    return () => goes.forEach((moving) => moving.cancel());
    // `round` is made anew with every drawing and is the same as long as these are.
  }, [ready, moves, vendor, tall, wait]);
  if (failed) return <img className="waving-stand" src={`./characters/${vendor}/stand.dl.webp`} alt="" draggable={false} />;
  return (
    <div ref={own} className="waving" data-ready={ready ? '' : undefined} data-moves={moves ? '' : undefined}>
      {round?.parts.map((part) => (
        <img key={part.picture} src={`./${(images as BuiltIn)[part.picture]!.file}`} alt="" draggable={false} width={part.width} height={part.height} style={{ transform: placed(part.places[0]!) }} />
      ))}
    </div>
  );
}
