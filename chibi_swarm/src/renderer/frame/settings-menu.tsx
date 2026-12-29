import { useRef, useState } from 'react';
import { effectsOn, SOUND_SETS, type Settings, type SoundSet } from '../../contracts/app-api.ts';
import { LANGUAGES } from '../../contracts/language.ts';
import { TALK_SIZE_NAMES, TALK_SIZES, THEME_NAMES, type TalkSize, type Theme } from '../../domain/prefs.ts';
import { Popover } from './popover.tsx';
import './settings-menu.css';
import { LANGUAGE_NAMES, tr } from '../../words/tr.ts';

/**
 * The gear at the bar's far end and the small card of settings it opens: the language, which of the two looks, the chat in the dark and the size of its words, the effects and the
 * memory-saving mode, the sounds, Windows' own notifications, and what the app asks for by itself. Everything in it holds
 * from the moment it is pressed; for another language the page opens anew.
 */
export type SettingsMenuProps = {
  theme: Theme;
  onTheme(theme: Theme): void;
  /** The chat's side in the dark; the rest of the window is as the look has it. */
  chatDark: boolean;
  onChatDark(dark: boolean): void;
  /** How large the words of the chat are. */
  talkSize: TalkSize;
  onTalkSize(size: TalkSize): void;
  /** Whether the subagents are seen in the room. */
  littles: boolean;
  onLittles(shown: boolean): void;
  settings: Settings;
  /** What would end if the page were opened anew just now, as it is for another language: the picture it waits for, or what goes on in a terminal. */
  waits?: 'picture' | 'room' | 'terminal' | null;
  onSettings(settings: Settings): void;
  /** Plays what the person would hear, as loud as they would hear it. */
  onHear(ring: 'need' | 'done', settings: Settings): void;
};

export const SOUND_NAMES: Readonly<Record<SoundSet, string>> = { bell: tr`叮咚小鈴`, bubble: tr`啵啵泡泡`, wood: tr`森林木琴` };
export type LanguagesProps = Pick<SettingsMenuProps, 'settings' | 'waits' | 'onSettings'>;
const WAITS: Readonly<Record<NonNullable<SettingsMenuProps['waits']>, string>> = { picture: tr`正在畫圖，畫完才能換語言`, room: tr`正在幫你排房間，排好才能換語言`, terminal: tr`終端機還開著，在那裡輸入 /exit 結束後才能換語言` };
const THEMES = Object.keys(THEME_NAMES) as readonly Theme[];

/** What belongs together: its name, and under it the lines on one ground, or `alone` the one thing there is. */
function Group({ name, alone = false, children }: { name: string; alone?: boolean; children: React.ReactNode }) {
  return (
    <section className="setting-group">
      <h3>{name}</h3>
      {alone ? children : <div className="setting-lines">{children}</div>}
    </section>
  );
}

/** One of a few, side by side in one frame. `first`: the one chosen takes the keyboard when the card opens. */
function Choice<T extends string>({ label, of, names, now, first = false, waits = false, onChoose }: { label: string; of: readonly T[]; names: Readonly<Record<T, string>>; now: T; first?: boolean; waits?: boolean; onChoose(one: T): void }) {
  return (
    <div className="setting-choices" role="radiogroup" aria-label={label}>
      {of.map((one) => (
        <button key={one} type="button" className="setting-choice" role="radio" aria-checked={one === now} data-first={first && one === now ? '' : undefined} disabled={waits && one !== now} onClick={() => onChoose(one)}>
          {names[one]}
        </button>
      ))}
    </div>
  );
}

/** One line with a switch at its end. */
function Switch({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange(on: boolean): void }) {
  return (
    <button type="button" className="setting" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="setting-words">
        {label}
        {hint !== undefined && <small>{hint}</small>}
      </span>
      <span className="setting-switch" aria-hidden="true" />
    </button>
  );
}

/** How loud: a slider. `onLet`: it was let go of. */
export function Volume({ label, now, onChange, onLet }: { label: string; now: number; onChange(volume: number): void; onLet?(): void }) {
  return (
    <label className="setting-volume">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5z" />
        <path d="M15.2 9a4.2 4.2 0 0 1 0 6M17.8 6.4a8 8 0 0 1 0 11.2" />
      </svg>
      <input type="range" min={5} max={100} step={5} value={Math.round(now * 100)} aria-label={label} onChange={(event) => onChange(Number(event.target.value) / 100)} onPointerUp={onLet} />
    </label>
  );
}

/** The languages, each by its own name, and why another cannot be taken just now. */
export function Languages({ settings, waits = null, onSettings }: LanguagesProps): React.JSX.Element {
  return (
    <>
      <Choice label={tr`語言`} of={LANGUAGES} names={LANGUAGE_NAMES} now={settings.language} first waits={waits !== null} onChoose={(language) => language !== settings.language && onSettings({ ...settings, language })} />
      {waits !== null && <p className="setting-wait">{WAITS[waits]}</p>}
    </>
  );
}

/** What is in the card. */
export function SettingsList({ theme, onTheme, chatDark, onChatDark, talkSize, onTalkSize, littles, onLittles, settings, waits = null, onSettings, onHear }: SettingsMenuProps): React.JSX.Element {
  const change = (part: Partial<Settings>) => onSettings({ ...settings, ...part });
  return (
    <>
      <Group name={tr`語言`} alone>
        <Languages settings={settings} waits={waits} onSettings={onSettings} />
      </Group>
      <Group name={tr`外觀`}>
        <Choice label={tr`外觀`} of={THEMES} names={THEME_NAMES} now={theme} onChoose={onTheme} />
        <Switch label={tr`聊天室深色模式`} on={chatDark} onChange={onChatDark} />
        <div className="setting-size">
          <span aria-hidden="true">{tr`聊天室字體大小`}</span>
          <Choice label={tr`聊天室字體大小`} of={TALK_SIZES} names={TALK_SIZE_NAMES} now={talkSize} onChoose={onTalkSize} />
        </div>
        <Switch label={tr`顯示子代理`} hint={tr`AI 找幫手時，幫手會走進房間`} on={littles} onChange={onLittles} />
        <Switch label={tr`動畫效果`} on={effectsOn(settings)} onChange={(effects) => change({ effects })} />
        <Switch label={tr`省記憶體模式`} hint={tr`電腦變慢時打開，動畫會先關掉`} on={settings.saver} onChange={(saver) => change({ saver, effects: null })} />
      </Group>
      <Group name={tr`聲音和通知`}>
        <Switch label={tr`提示音`} hint={tr`要你決定、整個專案做完時響`} on={settings.sound} onChange={(sound) => change({ sound })} />
        {settings.sound && (
          <div className="setting-sound">
            <Choice
              label={tr`提示音的樣子`}
              of={SOUND_SETS}
              names={SOUND_NAMES}
              now={settings.soundSet}
              onChoose={(soundSet) => {
                change({ soundSet });
                onHear('done', { ...settings, soundSet });
              }}
            />
            <Volume label={tr`音量`} now={settings.volume} onChange={(volume) => change({ volume })} onLet={() => onHear('done', settings)} />
            <div className="setting-hear">
              <span>{tr`試聽`}</span>
              <button type="button" onClick={() => onHear('need', settings)}>
                {tr`▶ 要你決定`}
              </button>
              <button type="button" onClick={() => onHear('done', settings)}>
                {tr`▶ 做完了`}
              </button>
            </div>
          </div>
        )}
        <Switch label={tr`Windows 通知`} hint={tr`沒在看這個視窗時，從右下角叫你`} on={settings.toast} onChange={(toast) => change({ toast })} />
      </Group>
      <Group name={tr`你不在的時候`}>
        <Switch label={tr`額度補滿後自己接著做`} hint={tr`沒有別的主控能接手時，等補滿再繼續`} on={settings.resume} onChange={(resume) => change({ resume })} />
        <Switch label={tr`工作時不讓電腦睡著`} hint={tr`12 小時內排好要做的也算；螢幕照常會關掉`} on={settings.awake} onChange={(awake) => change({ awake })} />
      </Group>
      <Group name={tr`自動檢查`}>
        <Switch label={tr`自動更新剩下的額度`} hint={tr`問一下不花額度`} on={settings.quota} onChange={(quota) => change({ quota })} />
        <Switch label={tr`自動看有沒有新版`} hint={tr`只告訴你，要不要更新由你決定`} on={settings.updates} onChange={(updates) => change({ updates })} />
      </Group>
    </>
  );
}

export function SettingsMenu(props: SettingsMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const gear = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={gear} type="button" className="bar-chip bar-gear" aria-label={tr`設定`} title={tr`設定`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <circle cx="12" cy="12" r="6" />
          <circle cx="12" cy="12" r="2.2" />
          <path d="M12 2.5v3.2M12 18.3v3.2M2.5 12h3.2M18.3 12h3.2M5.3 5.3l2.3 2.3M16.4 16.4l2.3 2.3M5.3 18.7l2.3-2.3M16.4 7.6l2.3-2.3" />
        </svg>
      </button>
      {open && (
        <Popover at={gear} edge="right" label={tr`設定`} role="dialog" className="settings" onClose={() => setOpen(false)}>
          <SettingsList {...props} />
        </Popover>
      )}
    </>
  );
}
