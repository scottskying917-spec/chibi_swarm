import { useEffect, useRef, useState } from 'react';
import { MODES, PUT_IN_MOST, type Mode } from '../../contracts/chat.ts';
import { HOLDS_ALL, type Held } from '../../contracts/queue.ts';
import { commandIn } from '../../domain/commands.ts';
import { besideTerminal } from '../../domain/chat-view.ts';
import { menuKeys } from '../frame/popover.tsx';
import { ClipButton, filesPasted, Waiting } from './attached.tsx';
import type { Attachment } from './chat-room.ts';
import { useDismiss } from './dismiss.ts';
import { SLASH_ID, SlashMenu, slashRowId, type Slash } from './slash-menu.tsx';
import type { TerminalView } from './terminals.ts';
import './talk.css';
import { tr } from '../../words/tr.ts';

/** Where the person writes: the words, how much is left to the models, and the buttons that send, put by for later, and stop. */

/** Whether a key sends what is written. Enter that ends a choice of the input method does not, nor does it with Shift, which begins a new line. */
export const sendsBy = (event: { readonly key: string; readonly shiftKey: boolean; readonly isComposing: boolean; readonly keyCode: number }): boolean => event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229;

/** The modes as the person chooses them. In `auto` nobody asks: what then stops something dangerous is the vendor's own check, and not every one has it. */
const MODE_WORDS: Readonly<Record<Mode, { readonly name: string; readonly hint: string }>> = {
  ask: { name: tr`每次先問`, hint: tr`改檔案、執行指令前都先問你` },
  edits: { name: tr`自動改檔`, hint: tr`專案裡的檔案直接改，指令還是會問你` },
  plan: { name: tr`先規劃`, hint: tr`只看不改，先把計畫寫給你看` },
  auto: { name: tr`自動`, hint: tr`改檔案、執行指令都不問你。Claude 和 GPT 會自己擋下危險的動作；Gemini 和 Grok 沒有這種檢查，會全部直接做` },
};

/** What each mode is told by beside its name, on the button and in the menu: a question, a pencil, a list and a flash. */
const MODE_SIGNS: Readonly<Record<Mode, string>> = {
  ask: 'M5.6 6.1a2.4 2.4 0 1 1 3.5 2.1c-.8.4-1.1.8-1.1 1.6M8 12.4v.01',
  edits: 'M3.6 12.4l.7-2.8 6.2-6.2 2.1 2.1-6.2 6.2z',
  plan: 'M3.6 4.4v.01M6.6 4.4h5.8M3.6 8v.01M6.6 8h5.8M3.6 11.6v.01M6.6 11.6h3.6',
  auto: 'M9 2.6L4.2 9h3.4L7 13.4 11.8 7H8.4z',
};
const ModeSign = ({ mode }: { mode: Mode }): React.JSX.Element => (
  <span className="mode-sign" data-mode={mode} aria-hidden="true">
    <svg viewBox="0 0 16 16" width="14" height="14">
      <path d={MODE_SIGNS[mode]} />
    </svg>
  </span>
);

/** The switch for how much is left to the models, and its menu, which opens upward: the input is at the window's foot. */
export function ModeSwitch({ mode, onMode, begins = false }: { mode: Mode; onMode(mode: Mode): void; begins?: boolean }): React.JSX.Element {
  const [open, setOpen] = useState(begins);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="modes">
      <button ref={button} type="button" className="btn modes-button" aria-label={tr`權限：${MODE_WORDS[mode].name}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ModeSign mode={mode} />
        <span className="modes-of">{tr`權限`}</span>
        {MODE_WORDS[mode].name}
        <svg className="modes-mark" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
          <path d="M2 3.5l3 3 3-3" />
        </svg>
      </button>
      {open && (
        <ModeMenu
          mode={mode}
          button={button}
          onClose={() => setOpen(false)}
          onMode={(next) => {
            onMode(next);
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </div>
  );
}
function ModeMenu({ mode, button, onMode, onClose }: { mode: Mode; button: React.RefObject<HTMLButtonElement | null>; onMode(mode: Mode): void; onClose(): void }): React.JSX.Element {
  const menu = useRef<HTMLDivElement>(null);
  useDismiss(menu, button, onClose);
  useEffect(() => menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(), []);
  return (
    <div
      ref={menu}
      className="modes-menu"
      role="menu"
      aria-label={tr`權限`}
      onKeyDown={menuKeys}
      onBlur={(event) => {
        if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== button.current) onClose();
      }}
    >
      {MODES.map((one) => (
        <button key={one} type="button" role="menuitemradio" aria-checked={one === mode} className="popover-item" onClick={() => onMode(one)}>
          <ModeSign mode={one} />
          <span>
            {MODE_WORDS[one].name}
            <small>{MODE_WORDS[one].hint}</small>
          </span>
          {one === mode && (
            <span className="popover-check" aria-hidden="true">
              ✓
            </span>
          )}
        </button>
      ))}
      <p className="modes-foot">{tr`只管這個對話，叫來的隊友也照這樣`}</p>
    </div>
  );
}

export type TalkInputProps = {
  field: React.RefObject<HTMLTextAreaElement | null>;
  draft: string;
  onDraft(text: string): void;
  /** What is to go with it. */
  attached: readonly Attachment[];
  /** Something more is being made ready to go with it. */
  taking: boolean;
  onFiles(files: readonly File[]): void;
  onDetach(id: string): void;
  /** What stands at the end of the input itself. */
  within?: React.ReactNode;
  /** What else there is beside the paper clip. */
  beside?: React.ReactNode;
  /** What else is chosen for what is sent, beside how much is left to the models. */
  chosen?: React.ReactNode;
  /** `reading`: what was said here before is being read. `sending`: on its way, nothing has begun yet. `running`: the answer is under way. */
  doing: 'nothing' | 'reading' | 'sending' | 'running' | 'stopping';
  /** Why nothing can be sent here; null when it can. */
  closed: string | null;
  /** Why the last thing asked for was not done. */
  note: string | null;
  mode: Mode;
  onMode(mode: Mode): void;
  /** Less is left to the models now, and a GPT at work still goes by what it began under. */
  late?: boolean;
  /** A plan has just been written and nothing else is under way: takes it as it is and has it done. Null: there is none. */
  onPlanned: (() => void) | null;
  /** A terminal goes on with this conversation. */
  inTerminal: Pick<TerminalView, 'taking' | 'more'> | null;
  /** A meeting is under way: it is called off on its card, and nothing can be sent before it is over. */
  meets?: boolean;
  /** The note is of something that went well. */
  glad?: boolean;
  /** What stands in the empty field, where it is not what always does. */
  invites?: string;
  /** What the person may say next: it stands faintly in the empty field, and Tab puts it in. */
  next?: string | null;
  /** What a slash at the beginning brings up; null while it brings up nothing. */
  slash?: Slash | null;
  /** Nobody who may lead has allowance left: what is sent here goes out once somebody has. */
  refill?: boolean;
  /** Has what is written go to those at work, or after what is under way, or wait for allowance. Without it nothing can wait. */
  onLater?(): void;
  /** Why those that wait there are held until the person lets them go. */
  held?: Held | null;
  /** One of those that wait there goes out only when they are done, and what is said now comes after it. */
  behind?: boolean;
  /** Goes through what was said before: -1 to what is older, 1 to what is newer. Whether the key has done its work by that. */
  onStep?(by: -1 | 1, field: HTMLTextAreaElement): boolean;
  onSend(): void;
  onStop(): void;
};

export function TalkInput({ field, draft, onDraft, attached, taking, onFiles, onDetach, within, beside, chosen, doing, closed, note, glad = false, mode, onMode, late = false, onPlanned, inTerminal, meets = false, invites = tr`想請他們做什麼？打「/」有常用指令`, next = null, slash = null, refill = false, onLater, held = null, behind = false, onStep, onSend, onStop }: TalkInputProps): React.JSX.Element {
  const isWhole = closed === null && !taking && inTerminal?.taking !== true && (draft.trim() !== '' || attached.length > 0);
  const waits = onLater !== undefined && (doing === 'running' || (refill && doing === 'nothing'));
  const sends = isWhole && doing === 'nothing' && !waits;
  /** They have it while they are at work, without being stopped. What has something attached, and what is said while several speak at a meeting, waits for the end of that. */
  const isHeard = !meets && !behind && (held === null || !HOLDS_ALL.has(held)) && attached.length === 0 && draft.trim().length <= PUT_IN_MOST && commandIn(draft.trim()) === null;
  return (
    <div className="talk-input">
      {note !== null && (
        <p className={glad ? 'talk-note talk-note-glad' : 'talk-note'} role="alert">
          {note}
        </p>
      )}
      {closed !== null && <p className="talk-closed">{closed}</p>}
      {inTerminal !== null && closed === null && <p className="talk-closed">{besideTerminal(inTerminal)}</p>}
      {onPlanned !== null && (
        <p className="talk-planned">
          {tr`計畫看過了嗎？想改的地方直接寫在下面。`}
          <button type="button" className="btn btn-confirm" onClick={onPlanned}>
            {tr`照計畫做`}
          </button>
        </p>
      )}
      {(attached.length > 0 || taking) && (
        <div role="status">
          {attached.length > 0 && <Waiting attached={attached} onDetach={onDetach} />}
          {taking && <p className="talk-closed">{tr`正在準備附上的東西…`}</p>}
        </div>
      )}
      <div className="talk-field-room">
        {slash !== null && <SlashMenu {...slash} field={field} />}
        <textarea
          ref={field}
          className="talk-field"
          rows={1}
          value={draft}
          disabled={closed !== null}
          placeholder={closed === null ? (next ?? invites) : ''}
          aria-label={tr`訊息`}
          {...(slash !== null && { 'aria-controls': SLASH_ID, 'aria-activedescendant': slashRowId(slash.at), 'aria-autocomplete': 'list' as const })}
          maxLength={400_000}
          onChange={(event) => onDraft(event.target.value)}
          onPaste={(event) => {
            const files = filesPasted(event.clipboardData);
            if (files.length === 0) return;
            event.preventDefault();
            onFiles(files);
          }}
          onKeyDown={(event) => {
            const { key, shiftKey, keyCode } = event;
            const isPlain = !shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && !event.nativeEvent.isComposing && keyCode !== 229;
            if (slash !== null && isPlain) {
              const row = slash.rows[slash.at]!;
              if (key === 'ArrowUp' || key === 'ArrowDown') {
                event.preventDefault();
                return slash.onAt((slash.at + (key === 'ArrowDown' ? 1 : slash.rows.length - 1)) % slash.rows.length);
              }
              // Written out to the last letter, one of the leading one's own goes out as it stands.
              if (key === 'Tab' || (key === 'Enter' && !(row.group === 'own' && row.code === draft))) {
                event.preventDefault();
                return event.repeat ? undefined : slash.onPick(row);
              }
            }
            if ((key === 'ArrowUp' || key === 'ArrowDown') && isPlain && onStep?.(key === 'ArrowUp' ? -1 : 1, event.currentTarget) === true) event.preventDefault();
            if (key === 'Tab' && isPlain && next !== null && draft === '') {
              event.preventDefault();
              return onDraft(next);
            }
            if (!sendsBy({ key, shiftKey, keyCode, isComposing: event.nativeEvent.isComposing })) return;
            event.preventDefault();
            // Held down, the key comes again and again: only the press itself sends.
            if (event.repeat) return;
            if (sends) onSend();
            else if (waits && isWhole) onLater();
          }}
        />
        {within}
      </div>
      {late && doing === 'running' && (
        <p className="talk-closed" role="status">
          {tr`GPT 這次還是照原本的權限做，改過的權限從下一句話開始算。要馬上生效，請先按「停止」。`}
        </p>
      )}
      <div className="talk-input-row">
        <ClipButton disabled={closed !== null} onFiles={onFiles} />
        {beside}
        <ModeSwitch mode={mode} onMode={onMode} />
        {chosen}
        <div className="talk-input-end">
          {doing === 'running' && onLater !== undefined && (isWhole || meets) && (
            <button type="button" className="btn-answer btn-answer-yes talk-after" disabled={!isWhole} title={isHeard ? tr`不用停下來，他們做完手上這一步就會看到。按 Enter 也可以` : held !== null ? tr`先排著，按上面的「接著送」才會送出去` : tr`做完手上的事就自己送出去，按 Enter 也可以`} onClick={onLater}>
              {isHeard ? tr`送出` : tr`排在後面`}
            </button>
          )}
          {doing === 'running' && meets && onLater !== undefined ? null : (doing === 'running' && !meets) || doing === 'stopping' ? (
            <button type="button" className="btn-answer btn-answer-no talk-send" disabled={doing === 'stopping'} onClick={onStop}>
              {doing === 'stopping' ? tr`正在停止…` : tr`停止`}
            </button>
          ) : waits ? (
            <button type="button" className="btn-answer btn-answer-yes talk-send" disabled={!isWhole} onClick={onLater}>
              {tr`補滿後送出`}
            </button>
          ) : (
            <button type="button" className="btn-answer btn-answer-yes talk-send" disabled={!sends} aria-busy={doing === 'sending'} onClick={onSend}>
              {doing === 'sending' ? tr`送出中…` : tr`送出`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
