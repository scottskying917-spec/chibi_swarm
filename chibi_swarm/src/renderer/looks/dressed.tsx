import { createContext, useContext } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { LookPicture } from '../../contracts/looks.ts';
import { BODY_TALL, faceOf, lookPicture, standsAt, type Dressed } from '../../domain/looks.ts';

/** The looks the four are in, for every picture of them on the page: one that is nowhere told of is in the look it came with. */
export const DressedAs = createContext<Dressed>({});

/** One of the four in this pose, by itself: in a look that has no picture of it so, standing. `className` is for what holds no style of its own. */
export function PosePicture({ vendor, pose, className }: { vendor: Vendor; pose: string; className?: string }): React.JSX.Element {
  const look = useContext(DressedAs)[vendor];
  const its: LookPicture | undefined = look === undefined ? undefined : ((look.pictures as Readonly<Record<string, LookPicture | undefined>>)[`${pose}@dl`] ?? faceOf(look));
  return <img className={className} src={its === undefined ? `./characters/${vendor}/${pose}.dl.webp` : lookPicture(its.file)} alt="" draggable={false} />;
}

/** What the round window of a head shows of the square of the poses: from here down, and so much of the figure's height. */
const [WINDOW_TOP, WINDOW_TALL] = [39 + 0.03 * BODY_TALL, 0.58 * BODY_TALL];
const part = (points: number): string => `calc(var(--head) * ${(points / WINDOW_TALL).toFixed(4)})`;
/** Where in a head's round window the picture of a look is: as the person set it right, so that its face is where the app's own have theirs. */
export function inHead(picture: LookPicture): React.CSSProperties {
  const { w, h, ox, oy } = standsAt(picture);
  return { position: 'absolute', margin: 0, maxWidth: 'none', width: part(w), height: part(h), top: part(oy - WINDOW_TOP), left: `calc(50% + ${part(ox - 240)})` };
}
