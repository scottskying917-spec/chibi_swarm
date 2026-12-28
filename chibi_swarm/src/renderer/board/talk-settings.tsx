import type { Board, Seat, TalkWays } from '../../contracts/board.ts';
import { VOICES_MOST } from '../../contracts/board.ts';
import { canJoin, helperRemoved, talkedBy, voiceAdded, voicesUnder } from '../../domain/board-edit.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { OFF_WORDS, pickWords, vendorAside, type Known } from './board-words.ts';
import { RECOMMENDED } from './model-parts.tsx';
import { tr } from '../../words/tr.ts';

/** What is set of the block for discussions: who talks a question over, when the leading model has them do so, and what happens when they do not agree. */

const WHEN: Readonly<Record<TalkWays['when'], string>> = { choices: tr`有兩種以上的做法要選時`, big: tr`每件大事動手前`, asked: tr`我說「討論」或按「開會」時` };
const DIFFER: Readonly<Record<TalkWays['differ'], string>> = { choose: tr`列給我選`, again: tr`先互相討論` };
const inOrder = <K extends string>(words: Readonly<Record<K, string>>): readonly (readonly [K, string])[] => Object.entries(words) as [K, string][];

export type TalkSettingsProps = {
  board: Board;
  seat: Seat;
  ways: TalkWays;
  known: Known;
  /** `words`: it was done in one go, and can be taken back. */
  onEdit(board: Board, words?: string): void;
  onOpen(seat: string): void;
};

export function TalkSettings({ board, seat, ways, known, onEdit, onOpen }: TalkSettingsProps): React.JSX.Element {
  const voices = voicesUnder(board, seat.id);
  return (
    <>
      <p className="drawer-label">
        {tr`參加的人`}<small>{tr`每一位都會說，主控負責主持`}</small>
      </p>
      {voices.length === 0 ? (
        <p className="drawer-quiet">{tr`還沒有人參加`}</p>
      ) : (
        <ul className="backups" aria-label={tr`參加的人`}>
          {voices.map((voice) => {
            const pick = voice.picks[0]!;
            const model = pickWords(pick, known.vendors);
            const aside = vendorAside(pick.vendor, known);
            return (
              <li key={voice.id} className={`backup vendor-${pick.vendor}`} data-off={voice.on ? undefined : ''}>
                <div className="backup-row voice-row">
                  <button type="button" className="backup-who" aria-label={tr`${voice.name}：${model}，${voice.on ? aside.whole : OFF_WORDS}，點一下可以設定`} title={tr`${aside.whole}，點一下可以設定`} onClick={() => onOpen(voice.id)}>
                    <HeadPicture vendor={pick.vendor} size="toolbar" />
                    <span>
                      {voice.name}
                      <small>{tr`${model}，${voice.on ? aside.short : OFF_WORDS}`}</small>
                    </span>
                  </button>
                  <button type="button" className="drawer-icon" aria-label={tr`不請「${voice.name}」參加`} title={tr`拿掉`} onClick={() => onEdit(helperRemoved(board, voice.id), tr`已經移除「${voice.name}」`)}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                      <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="drawer-add" disabled={!canJoin(board, seat.id)} onClick={() => onEdit(voiceAdded(board, seat.id, known.vendors))}>
        {tr`＋ 再加一位（最多 ${VOICES_MOST} 位）`}
      </button>
      <p className="drawer-label">{tr`主控什麼時候找他們討論`}</p>
      <div className="pick-models" role="radiogroup" aria-label={tr`主控什麼時候找他們討論`}>
        {inOrder(WHEN).map(([when, words]) => (
          <button key={when} type="button" className="pick-model" role="radio" aria-checked={when === ways.when} onClick={() => onEdit(talkedBy(board, seat.id, { when }))}>
            <span>
              {words}
              {when === 'choices' && <span className="pick-aside">{RECOMMENDED}</span>}
            </span>
          </button>
        ))}
      </div>
      <p className="drawer-label">{tr`意見不同的時候`}</p>
      <div className="pick-efforts" role="radiogroup" aria-label={tr`意見不同的時候`}>
        {inOrder(DIFFER).map(([differ, words]) => (
          <button key={differ} type="button" className="pick-effort" role="radio" aria-checked={differ === ways.differ} onClick={() => onEdit(talkedBy(board, seat.id, { differ }))}>
            {words}
          </button>
        ))}
      </div>
    </>
  );
}
