import { useEffect, useEffectEvent, useState } from 'react';
import { MADE_WITH, MAY_USE, NOT_THEIRS, QUESTIONS } from '../../domain/help-words.ts';
import type { Theme } from '../../domain/prefs.ts';
import type { UpdateNow } from '../../contracts/update.ts';
import { BoardScene } from '../board/board-scene.tsx';
import { UpdateHere } from '../frame/update-card.tsx';
import { Lessons } from './lessons.tsx';
import { Papers, type Ask } from './papers.tsx';
import './help.css';
import { tr } from '../../words/tr.ts';

/** Help, on the office's back: the first steps, the questions people have, what the four read, and what this app is. */

export type HelpTab = 'first' | 'questions' | 'papers' | 'about';
const TABS: readonly { readonly id: HelpTab; readonly name: string }[] = [
  { id: 'first', name: tr`新手教學` },
  { id: 'questions', name: tr`使用說明` },
  { id: 'papers', name: tr`AI 規則與技能` },
  { id: 'about', name: tr`關於` },
];

export type HelpPageProps = {
  readonly tab: HelpTab;
  onTab(tab: HelpTab): void;
  readonly theme: Theme;
  /** Whose rules and skills are shown; null while there is no project. */
  readonly project: { readonly key: string; readonly label: string } | null;
  ask: Ask;
  /** False: the page could not be opened. */
  openLink(url: string): Promise<boolean>;
  /** A newer one of the app, and whether something goes on that closing the app for it would end. */
  readonly update: UpdateNow;
  readonly busy: boolean;
  /** Where closing leads, in words. */
  readonly backTo: string;
  onClose(): void;
};

const Questions = (): React.JSX.Element => (
  <ul className="questions">
    {QUESTIONS.map(({ asks, says }) => (
      <li key={asks}>
        <details name="question">
          <summary>{asks}</summary>
          {says.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </details>
      </li>
    ))}
  </ul>
);

function About({ ask, update, busy }: { ask: Ask; update: UpdateNow; busy: boolean }): React.JSX.Element {
  const [version, setVersion] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let isOver = false;
    void ask({ type: 'about' }).then((reply) => {
      if (reply.ok && !isOver) setVersion(reply.value.version);
    });
    return () => void (isOver = true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const show = (folder: 'kept' | 'here' | 'licences') => (): void => void ask({ type: 'folder-show', folder }).then((reply) => setFailed(!reply.ok));
  const works = (): void => void ask({ type: 'works-show', chat: null }).then((reply) => setFailed(!reply.ok));
  return (
    <div className="about">
      <h2>Chibi Swarm</h2>
      <p>{version === null ? '…' : tr`第 ${version} 版`}</p>
      <UpdateHere update={update} busy={busy} ask={ask} />
      <p>{NOT_THEIRS}</p>
      <h3>{tr`你的資料`}</h3>
      <p>{tr`專案清單、分工、對話和貼上的圖片，都存在這台電腦的一個資料夾裡；「回到改之前」用的備份在另一個。`}</p>
      <p>
        <button type="button" className="btn btn-plain" onClick={show('kept')}>
          {tr`打開資料`}
        </button>{' '}
        <button type="button" className="btn btn-plain" onClick={show('here')}>
          {tr`打開備份`}
        </button>
      </p>
      <p>{tr`AI 做的圖片和影片，會再存一份到「文件」裡的「Chibi Swarm › 作品」，照專案分好。專案刪掉了，那一份還在。Windows 不讓 App 放進「文件」時，會改放在你的使用者資料夾裡。`}</p>
      <p>
        <button type="button" className="btn btn-plain" onClick={works}>
          {tr`打開作品`}
        </button>
      </p>
      <h3>{tr`可以拿去用嗎`}</h3>
      <ul className="about-terms">
        {MAY_USE.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <h3>{tr`用到的字型和工具`}</h3>
      <ul>
        {MADE_WITH.map(({ name, terms }) => (
          <li key={name}>
            {name}
            <small>{terms}</small>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-plain" onClick={show('licences')}>
        {tr`看授權文件`}
      </button>
      {failed && <p role="alert">{tr`打不開那個資料夾。`}</p>}
    </div>
  );
}

export function HelpPage({ tab, onTab, theme, project, ask, openLink, update, busy, backTo, onClose }: HelpPageProps): React.JSX.Element {
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.isComposing && !event.defaultPrevented) onClose();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => escape(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const turn = (event: React.KeyboardEvent<HTMLElement>): void => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const next = TABS[TABS.findIndex((one) => one.id === tab) + by];
    if (by === 0 || next === undefined) return;
    event.preventDefault();
    onTab(next.id);
    event.currentTarget.querySelector<HTMLElement>(`#help-tab-${next.id}`)?.focus();
  };
  return (
    <div className="board setup help">
      <header className="board-head">
        <button type="button" className="btn btn-frame btn-icon board-tool" aria-label={backTo} title={backTo} onClick={onClose}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M10 3L5 8l5 5" />
          </svg>
        </button>
        <h1>{tr`說明`}</h1>
        <div className="help-tabs" role="tablist" aria-label={tr`說明`} onKeyDown={turn}>
          {TABS.map(({ id, name }) => (
            <button key={id} id={`help-tab-${id}`} type="button" role="tab" aria-selected={id === tab} aria-controls="help-page" tabIndex={id === tab ? 0 : -1} onClick={() => onTab(id)}>
              {name}
            </button>
          ))}
        </div>
      </header>
      <div className="setup-ground">
        <BoardScene theme={theme} />
        <div className="help-body">
          <div id="help-page" className="help-page" role="tabpanel" aria-labelledby={`help-tab-${tab}`} data-tab={tab}>
            {tab === 'first' ? <Lessons onDone={onClose} /> : tab === 'questions' ? <Questions /> : tab === 'papers' ? <Papers project={project} ask={ask} openLink={openLink} /> : <About ask={ask} update={update} busy={busy} />}
          </div>
        </div>
      </div>
    </div>
  );
}
