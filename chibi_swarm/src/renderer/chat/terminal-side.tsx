import { useEffect, useRef } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { terminalNote, terminalWords } from '../../domain/chat-view.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import type { ChatRoom, Place } from './chat-room.ts';
import { placeKey } from './chat-room.ts';
import { useLink } from './link-card.tsx';
import type { Terminals, TerminalView } from './terminals.ts';
import './terminal.css';
import { tr } from '../../words/tr.ts';

/** The key that takes the keyboard out of a terminal, to the button called `to`: every other one is the program's. */
export const LeaveKey = ({ to }: { to: string }): React.JSX.Element => <span className="terminal-leave">{tr`Ctrl+F6 跳到「${to}」`}</span>;

/** The back of the chat: a vendor's own program in a terminal, with the way back over it, and what became of it when it is over. */
export function TerminalSide({ place, view, lacks, still, hold, room, onBack, onAgain }: { place: Place; view: TerminalView; /** The one in it does not have all that was said in the chat. */ lacks: boolean; /** Nothing of it can be reached. */ still: boolean; hold: Terminals; room: ChatRoom; onBack(): void; onAgain(): void }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [link, onLink] = useLink(room);
  const key = placeKey(place);
  const { vendor, stands } = view;
  // By the place's name: the place itself is another object at every drawing.
  useEffect(() => hold.attach(place, box.current!, onLink, () => back.current?.focus()), [hold, key]);
  const words = terminalWords(stands, view.why, vendor, lacks);
  return (
    <div className="terminal" inert={still}>
      <header className="chat-head chat-head-row terminal-head" data-grip="">
        <TerminalOf vendor={vendor} />
        <button ref={back} type="button" className="head-button" onClick={onBack}>
          {tr`回聊天`}
        </button>
      </header>
      <p className="terminal-note">
        {terminalNote(view.goesOn, view.heard, lacks, vendor)}
        <LeaveKey to={tr`回聊天`} />
      </p>
      <div ref={box} className="terminal-box" onClick={() => hold.focus(place)} />
      {words !== null && (
        <div className="terminal-over" role="status">
          <span>{words}</span>
          {(stands === 'over' || stands === 'failed') && (
            <button type="button" className="btn btn-confirm btn-small" onClick={onAgain}>
              {tr`重新開始`}
            </button>
          )}
        </div>
      )}
      {link}
    </div>
  );
}

const TerminalOf = ({ vendor }: { vendor: Vendor }): React.JSX.Element => (
  <span className={`head-lead vendor-${vendor}`}>
    <HeadPicture vendor={vendor} size="card" />
    {tr`終端機：${NAMES[vendor]}`}
  </span>
);
