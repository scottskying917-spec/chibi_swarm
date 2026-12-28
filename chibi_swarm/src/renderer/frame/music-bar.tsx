import { useRef, useState } from 'react';
import { MUSIC, MUSIC_CHOICES, type MusicChoice, type MusicPiece, type Settings } from '../../contracts/app-api.ts';
import { Popover } from './popover.tsx';
import { Volume } from './settings-menu.tsx';
import './music-bar.css';
import { tr } from '../../words/tr.ts';

/**
 * The background music at the end of the row under the room: silent or heard, which piece, and the next one. Whoever
 * chooses a piece or goes to the next wants to hear it: that puts the music on.
 */
export type MusicBarProps = {
  settings: Settings;
  /** The piece that goes on, or waits to go on; null before there was any. */
  piece: MusicPiece | null;
  onSettings(settings: Settings): void;
  /** One after the other: on to the next one now. */
  onNext(): void;
};

export const MUSIC_NAMES: Readonly<Record<MusicChoice, string>> = {
  all: tr`全部輪流播`, 'little-steps': tr`小步散步`, 'pocket-game': tr`口袋遊戲機`, 'cat-nap': tr`貓咪打盹`, 'milk-tea': tr`午後奶茶`, 'after-class': tr`放學窗邊`, 'night-light': tr`小雨夜燈`,
};

/** What is to be heard after 「下一首」: where one piece goes over and over it is the one after it, and where they take turns they go on doing so. */
export function nextWish({ musicPiece }: Pick<Settings, 'musicPiece'>): Pick<Settings, 'music' | 'musicPiece'> {
  return { music: true, musicPiece: musicPiece === 'all' ? 'all' : MUSIC[(MUSIC.indexOf(musicPiece) + 1) % MUSIC.length]! };
}

/** The pieces, all of them in turn or one over and over, and how loud. */
export function MusicList({ settings, piece, onSettings }: Omit<MusicBarProps, 'onNext'>): React.JSX.Element {
  const { music, musicPiece, musicVolume } = settings;
  const chosen = music ? musicPiece : null;
  return (
    <>
      <div className="setting-tunes" role="radiogroup" aria-label={tr`播哪一首`}>
        {MUSIC_CHOICES.map((one) => (
          <button
            key={one}
            type="button"
            className="setting-choice"
            role="radio"
            aria-checked={one === chosen}
            data-first={one === musicPiece ? '' : undefined}
            data-kind={one === 'all' ? 'all' : MUSIC.indexOf(one) < 3 ? 'bright' : 'quiet'}
            // Where they take turns it is seen which one it is at.
            data-on={chosen === 'all' && one === piece ? '' : undefined}
            onClick={() => onSettings({ ...settings, music: true, musicPiece: one })}
          >
            {MUSIC_NAMES[one]}
          </button>
        ))}
      </div>
      <Volume label={tr`背景音樂的音量`} now={musicVolume} onChange={(volume) => onSettings({ ...settings, musicVolume: volume })} />
      <p className="music-says">{tr`提示音響的時候，音樂會先停一下`}</p>
    </>
  );
}

export function MusicBar(props: MusicBarProps): React.JSX.Element {
  const { settings, piece, onSettings, onNext } = props;
  const [open, setOpen] = useState(false);
  const at = useRef<HTMLButtonElement>(null);
  const on = settings.music;
  const name = MUSIC_NAMES[settings.musicPiece === 'all' ? (piece ?? 'all') : settings.musicPiece];
  const speaker = on ? tr`音樂靜音` : tr`播放音樂`;
  return (
    <div className="music-bar" role="group" aria-label={tr`背景音樂`} data-on={on ? '' : undefined}>
      <button type="button" className="music-btn" aria-label={speaker} title={speaker} onClick={() => onSettings({ ...settings, music: !on })}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path className="music-cone" d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5z" />
          {on ? <path d="M15.2 9a4.2 4.2 0 0 1 0 6M17.8 6.4a8 8 0 0 1 0 11.2" /> : <path d="M15.6 9.4l5.2 5.2M20.8 9.4l-5.2 5.2" />}
        </svg>
      </button>
      <button ref={at} type="button" className="music-name" aria-haspopup="dialog" aria-expanded={open} aria-label={on ? tr`選音樂，現在是${name}` : tr`選音樂`} title={on ? tr`選音樂，現在是${name}` : tr`選音樂`} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path d="M9.4 17.4V6.2l9-1.9v11" />
          <ellipse className="music-cone" cx="6.9" cy="17.4" rx="2.6" ry="2.1" />
          <ellipse className="music-cone" cx="15.9" cy="15.4" rx="2.6" ry="2.1" />
        </svg>
        <span className="music-words">{on ? name : tr`背景音樂`}</span>
      </button>
      <button
        type="button"
        className="music-btn music-next"
        aria-label={tr`下一首`}
        title={tr`下一首`}
        onClick={() => {
          if (settings.musicPiece === 'all') onNext();
          if (settings.musicPiece !== 'all' || !on) onSettings({ ...settings, ...nextWish(settings) });
        }}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path className="music-cone" d="M6 6.4v11.2l9-5.6z" />
          <path d="M18 6.4v11.2" />
        </svg>
      </button>
      {open && (
        <Popover at={at} edge="right" label={tr`選音樂`} role="dialog" className="music-card" onClose={() => setOpen(false)}>
          <MusicList settings={settings} piece={piece} onSettings={onSettings} />
        </Popover>
      )}
    </div>
  );
}
