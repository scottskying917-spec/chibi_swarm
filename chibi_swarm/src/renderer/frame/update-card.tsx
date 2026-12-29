import { useState } from 'react';
import type { AppAsk, AppReply, AppState } from '../../contracts/app-api.ts';
import type { UpdateNow } from '../../contracts/update.ts';
import { LOOKED, newsNow, updateShown } from '../../domain/update-words.ts';
import type { TerminalView } from '../chat/terminals.ts';
import './update-card.css';
import { tr } from '../../words/tr.ts';

type Ask = <A extends AppAsk>(ask: A) => Promise<AppReply<A['type']>>;

/** Whether something goes on that ends when the app is closed: a turn of its own chat, one of the four being got ready, a picture being drawn, or a program in a terminal in the window. What the person does in terminals of their own goes on without it. */
export const endsWithApp = ({ atWork, setups }: Pick<AppState, 'atWork' | 'setups'>, terminals: ReadonlyMap<string, Pick<TerminalView, 'stands'>>, draws = false): boolean =>
  draws ||   Object.keys(atWork).length > 0 || setups.some((row) => row.stands === 'going') || [...terminals.values()].some(({ stands }) => stands === 'starting' || stands === 'open');

type AboutUpdate = { readonly update: UpdateNow; readonly busy: boolean; readonly ask: Ask };

/** What there is to say of the newer one, what is new in it, and the one button that takes it a step further. */
function UpdateSteps({ update, busy, ask, open }: AboutUpdate & { /** What is new is shown from the start. */ readonly open: boolean }): React.JSX.Element | null {
  const [asked, setAsked] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const shown = updateShown(update, busy);
  if (shown === null || update.is === 'none') return null;
  const { button } = shown;
  const press = (does: 'take' | 'go' | 'page'): void => {
    setAsked(true);
    setRefused(null);
    void ask({ type: 'update', does }).then((reply) => {
      setRefused(reply.ok ? null : reply.why === 'updating' ? tr`有一家 AI 的程式正在更新，等它好了再按。` : tr`這次沒有成功，再按一次看看。`);
      // Once it closes for the newer one, nothing is to be pressed again.
      if (!reply.ok || does !== 'go') setAsked(false);
    });
  };
  return (
    <div className="update-steps">
      <b>{shown.name}</b>
      {update.is === 'taking' && (
        <span className="update-bar" role="progressbar" aria-label={tr`下載新版`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={update.percent}>
          <span style={{ width: `${update.percent}%` }} />
          <small>{update.percent}%</small>
        </span>
      )}
      <p>{shown.words}</p>
      <details className="update-news" open={open}>
        <summary>{tr`看看改了什麼`}</summary>
        <ul>
          {newsNow(update).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
      {button !== null && (
        <button type="button" className="btn btn-confirm btn-small" disabled={asked} onClick={() => press(button.does)}>
          {asked && button.does === 'go' ? tr`正在關掉…` : button.name}
        </button>
      )}
      {refused !== null && update.is !== 'failed' && <p role="alert">{refused}</p>}
    </div>
  );
}

export const Gift = (): React.JSX.Element => (
  <svg className="update-gift" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
    <path className="gift-box" d="M8 20h28v15a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" />
    <path className="gift-lid" d="M7.5 13h29a2.5 2.5 0 0 1 2.5 2.5v3a2.5 2.5 0 0 1-2.5 2.5h-29A2.5 2.5 0 0 1 5 18.5v-3A2.5 2.5 0 0 1 7.5 13z" />
    <path className="gift-band" d="M22 13v26" />
    <path className="gift-bow" d="M22 13c-3-7-11-8-11-3.5 0 3 6 3.5 11 3.5zm0 0c3-7 11-8 11-3.5 0 3-6 3.5-11 3.5z" />
  </svg>
);

/** A card at the room's bottom left: there is a newer one of the app. Put away, it comes back when there is something new to say of it, or with the next start. */
export function UpdateCard({ onClose, ...about }: AboutUpdate & { onClose(): void }): React.JSX.Element {
  return (
    <section className="update-card" aria-label={tr`新版`}>
      <Gift />
      <UpdateSteps {...about} open={false} />
      <button type="button" className="update-close" aria-label={tr`之後再說`} title={tr`之後再說`} onClick={onClose}>
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </section>
  );
}

/** The card, unless the person put it away as it stands: `put` is what `onPut` said then. `children`: what stands there without it. */
export function UpdateAway({ put, onPut, children, ...about }: AboutUpdate & { readonly put: string | null; onPut(id: string): void; readonly children: React.ReactNode }): React.ReactNode {
  const { update } = about;
  const id = update.is === 'none' ? null : `${update.version} ${update.is}`;
  return id === null || id === put ? children : <UpdateCard {...about} onClose={() => onPut(id)} />;
}

/** On the page that tells what this app is: whether there is a newer one, looked for when the person presses for it. */
export function UpdateHere({ ...about }: AboutUpdate): React.JSX.Element {
  const [said, setSaid] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  if (about.update.is !== 'none') {
    return (
      <div className="update-here">
        <UpdateSteps {...about} open />
      </div>
    );
  }
  const look = (): void => {
    setLooking(true);
    setSaid(null);
    void about.ask({ type: 'update-look' }).then((reply) => {
      setLooking(false);
      const came = reply.ok ? reply.value : 'unknown';
      if (came !== 'newer') setSaid(LOOKED[came]);
    });
  };
  return (
    <p className="update-look">
      <button type="button" className="btn btn-plain" disabled={looking} onClick={look}>
        {looking ? tr`正在看…` : tr`看看有沒有新版`}
      </button>
      <span role="status">{said}</span>
    </p>
  );
}
