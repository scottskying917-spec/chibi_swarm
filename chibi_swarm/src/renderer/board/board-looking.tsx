import { VENDORS } from '../../contracts/activity.ts';
import type { VendorState } from '../../contracts/vendor-state.ts';
import { PosePicture } from '../looks/dressed.tsx';
import '../setup/setup.css';
import { tr } from '../../words/tr.ts';

/** While the four are asked which models they have: they look for them, each until its own have come. `since`: when that began. */
export function BoardLooking({ vendors, since }: { vendors: readonly VendorState[]; since: number }): React.JSX.Element {
  const isDone = (at: string | null | undefined): boolean => at !== null && at !== undefined && Date.parse(at) >= since;
  return (
    <div className="board-looking" role="status">
      <div className="board-looking-four" aria-hidden="true">
        {VENDORS.map((vendor) => {
          const done = isDone(vendors.find((one) => one.vendor === vendor)?.checkedAt);
          return (
            <span key={vendor} className={`vendor-${vendor}`} data-done={done ? '' : undefined}>
              <PosePicture vendor={vendor} pose={done ? 'stand' : 'search'} />
            </span>
          );
        })}
      </div>
      <p data-blinks="">{tr`正在找大家最新的模型…`}</p>
    </div>
  );
}
