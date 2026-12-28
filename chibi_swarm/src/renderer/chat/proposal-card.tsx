import type { Vendor } from '../../contracts/activity.ts';
import type { Proposal, Seat } from '../../contracts/board.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import './discussion.css';
import './proposal-card.css';
import { tr } from '../../words/tr.ts';

/** A board the leading model worked out (「提議」), in the conversation: its parts at a glance, and the way to where it is looked at. */

/** The one who leads does it where nobody is named. */
const Filler = ({ seat, lead }: { seat: Seat; lead: Vendor }): React.JSX.Element => {
  const who = seat.picks[0]?.vendor ?? lead;
  return (
    <li className={`vendor-${who}`}>
      <HeadPicture vendor={who} size="card" />
      <span>{seat.name}</span>
      <small>{seat.picks.length === 0 ? tr`主控親自做` : NAMES[who]}</small>
    </li>
  );
};

export function ProposalCard({ proposal: { name, seats }, onLook }: { proposal: Proposal; onLook(): void }): React.JSX.Element {
  const lead = seats.find((one) => one.kind === 'controller')!.picks[0]!.vendor;
  return (
    <section className="talk-card proposal" aria-label={tr`提議的分工板：${name}`}>
      <h3>{tr`提議的分工板：${name}`}</h3>
      <p className="proposal-not">{tr`這是提議，存成新範本才會用`}</p>
      {seats
        .filter((one) => one.kind === 'group')
        .map((part) => (
          <div key={part.id} className="proposal-part">
            <b>{part.name}</b>
            <ul>
              {seats
                .filter((one) => one.under === part.id)
                .map((one) => (
                  <Filler key={one.id} seat={one} lead={lead} />
                ))}
            </ul>
          </div>
        ))}
      <button type="button" className="btn btn-confirm" onClick={onLook}>
        {tr`看看提議的分工板`}
      </button>
    </section>
  );
}
