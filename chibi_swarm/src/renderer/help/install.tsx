import { useEffect, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { Paper } from '../../contracts/app-api.ts';
import type { OwnState } from '../../contracts/own-settings.ts';
import { plainLine } from '../../contracts/plain-text.ts';
import { SKILL_DOES_MOST, SKILL_FOR, SKILL_READERS, type SkillCheck, type SkillFor, type SkillLook, type SkillPut, type SkillSeen, type SkillWrong } from '../../contracts/skill.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { hand } from '../app-link.ts';
import { useDrop } from '../chat/attached.tsx';
import { useLink } from '../chat/link-card.tsx';
import { ModelWords } from '../chat/words.tsx';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import type { Ask } from './papers.tsx';
import { CheckFirst } from './skill-check.tsx';
import { tr } from '../../words/tr.ts';

/**
 * Putting in a skill the person has: it is chosen, looked at, and put where the four read theirs once they say so.
 * All is said for somebody who has never heard of a skill, and what of it could do harm before the button.
 */

/** What stands at the top of a skill for the program alone, apart from what is to be read. */
export const HEAD = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

const WRONG: Readonly<Record<SkillWrong, string>> = {
  none: tr`這裡面找不到技能的說明書。如果選的是資料夾，改選它外面那一個，或點進去選裡面的。`,
  many: tr`這裡面有好幾個技能，一次裝一個：選其中一個的資料夾。`,
  much: tr`它太大了，沒辦法裝。可能選到外面的大資料夾了，點進去選技能自己的那一個。`,
  packed: tr`這是壓縮檔。先解壓縮，再選解開後的資料夾。`,
  other: tr`AI 讀不了這種檔案。先把內容另存成純文字檔，再選一次。`,
  unread: tr`打不開它，可能已經搬走，或正被別的程式用著。`,
};
const NOT_PUT: Readonly<Record<Exclude<SkillPut, 'done' | 'kept' | 'there'>, string>> = {
  half: tr`只裝好一部分：有一份舊的放不回原位，還留在放技能的資料夾裡（名字開頭是一個點）。先關掉正在用它的程式，再裝一次。`,
  linked: tr`已經有同名的技能，是別的工具裝的，所以這次沒有裝。想換的話，先在那個工具裡移除它。`,
  outside: tr`這個專案放技能的位置被接到別的地方去了，為了安全沒有裝。可以改選「我的每個專案」。`,
  gone: tr`要裝的那一份已經不在手上了，請重新選一次。`,
  failed: tr`沒有裝成功，原本的都沒有動。可能有別的程式正在用那個資料夾，等一下再試。`,
};
const FOR: Readonly<Record<SkillFor, string>> = { all: tr`大家‖技能`, claude: NAMES.claude, others: tr`GPT 和 Gemini` };
const namesOf = (vendors: readonly Vendor[]): string => vendors.map((vendor) => NAMES[vendor]).join(tr`、`);

type Step = { readonly at: 'choose'; readonly says: string | null } | { readonly at: 'looking' } | { readonly at: 'seen'; readonly seen: SkillSeen } | { readonly at: 'done'; readonly says: readonly string[] };
type Project = { readonly key: string; readonly label: string } | null;

export type InstallProps = { readonly project: Project; readonly papers: readonly Paper[]; ask: Ask; openLink(url: string): Promise<boolean>; onBack(): void };

export function Install({ project, papers, ask, openLink, onBack }: InstallProps): React.JSX.Element {
  const [step, setStep] = useState<Step>({ at: 'choose', says: null });
  /** It is being put there: until that is over nothing else begins, and what came of it is waited for. */
  const [isPutting, setIsPutting] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);

  const looked = (look: SkillLook | null): void => setStep(look === null ? { at: 'choose', says: null } : 'wrong' in look ? { at: 'choose', says: WRONG[look.wrong] } : { at: 'seen', seen: look.seen });
  const pick = async (what: 'folder' | 'file'): Promise<void> => {
    setStep({ at: 'looking' });
    const reply = await ask({ type: 'skill-pick', what });
    looked(reply.ok ? reply.value : { wrong: 'unread' });
  };
  const take = async (files: readonly File[]): Promise<void> => {
    if (files.length !== 1) return setStep({ at: 'choose', says: tr`一次裝一個：只拖一個資料夾或檔案進來。` });
    setStep({ at: 'looking' });
    const place = await hand(files[0]!);
    const reply = place === null ? null : await ask({ type: 'skill-look', file: place.id });
    looked(reply?.ok ? reply.value : { wrong: 'unread' });
  };
  const [isOver, drop] = useDrop(!isPutting && (step.at === 'choose' || step.at === 'seen') ? (files) => void take(files) : null);

  return (
    <div className="install" {...drop} data-over={isOver ? '' : undefined}>
      <div className="paper-bar">
        <button ref={back} type="button" className="btn btn-plain btn-small" disabled={isPutting} onClick={onBack}>
          {tr`回清單`}
        </button>
        <strong>{tr`安裝技能`}</strong>
      </div>
      {(step.at === 'choose' || step.at === 'looking') && (
        <div className="install-choose">
          <p>
            {tr`選一份你有的說明書，讓 AI 學會它。`}
            <br />
            {tr`別人給你的通常是一個資料夾；自己寫的，一份文字檔就行。`}
          </p>
          <div className="install-row">
            <button type="button" className="btn btn-confirm" disabled={step.at === 'looking'} onClick={() => void pick('folder')}>
              {tr`選資料夾`}
            </button>
            <button type="button" className="btn btn-plain" disabled={step.at === 'looking'} onClick={() => void pick('file')}>
              {tr`選檔案`}
            </button>
          </div>
          <p className="paper-none">{step.at === 'looking' ? tr`正在打開…` : tr`也可以直接把它拖進來。選了還不會裝，會先讓你看內容；裝了也隨時可以移除。`}</p>
          {step.at === 'choose' && step.says !== null && <p role="alert">{step.says}</p>}
        </div>
      )}
      {step.at === 'seen' && <Seen key={step.seen.id} seen={step.seen} project={project} papers={papers} ask={ask} openLink={openLink} isPutting={isPutting} onPutting={setIsPutting} onOther={() => setStep({ at: 'choose', says: null })} onDone={(says) => setStep({ at: 'done', says })} />}
      {step.at === 'done' && (
        <div className="install-choose" role="status">
          {step.says.map((line, at) => (at === 0 ? <h2 key={line}>{line}</h2> : <p key={line}>{line}</p>))}
          <button type="button" className="btn btn-confirm" autoFocus onClick={onBack}>
            {tr`好`}
          </button>
        </div>
      )}
    </div>
  );
}

/** What of it the person has to know before they say yes; nothing where it only tells how something is done. */
function Beware({ seen }: { seen: SkillSeen }): React.JSX.Element | null {
  const { programs, acts, left, beside } = seen;
  const risky = programs.length + acts.length > 0;
  if (!risky && left === 0 && beside.length === 0) return null;
  return (
    <div className="install-beware" data-risky={risky ? '' : undefined}>
      {programs.length > 0 && (
        <>
          <p>{tr`它附了 ${programs.length} 個小程式，AI 可能會自己啟動它們：`}</p>
          <pre>{programs.slice(0, 20).join('\n') + (programs.length > 20 ? '\n…' : '')}</pre>
        </>
      )}
      {acts.map(({ kind, words }) => (
        <div key={kind}>
          <p>{kind === 'runs' ? tr`Claude 用到它的時候，會自動在你的電腦上做這些事：` : tr`Claude 用到它的時候，做這些事不會先問你：`}</p>
          <pre>{words.join('\n')}</pre>
        </div>
      ))}
      {risky && <p>{tr`不知道是誰寫的，或看不懂在做什麼，就先不要裝。`}</p>}
      {left > 0 && <p>{tr`裡面有 ${left} 個藏起來的檔案或捷徑，為了安全不會一起裝。`}</p>}
      {beside.length > 0 && <p>{tr`這份說明書還會用到旁邊的「${beside.join(tr`、`)}」，但你只選了這一份檔案。改選整個資料夾才會裝齊。`}</p>}
    </div>
  );
}

type SeenProps = { readonly seen: SkillSeen; readonly project: Project; readonly papers: readonly Paper[]; ask: Ask; openLink(url: string): Promise<boolean>; readonly isPutting: boolean; onPutting(is: boolean): void; onOther(): void; onDone(says: readonly string[]): void };
function Seen({ seen, project, papers, ask, openLink, isPutting, onPutting, onOther, onDone }: SeenProps): React.JSX.Element {
  const [link, onLink] = useLink({ link: openLink });
  const [everywhere, setEverywhere] = useState(project === null);
  const [whom, setWhom] = useState<SkillFor>('all');
  const [does, setDoes] = useState('');
  const [check, setCheck] = useState<SkillCheck | null>(null);
  const [state, setState] = useState<'ready' | 'there' | { readonly says: string }>('ready');
  const [title, go] = [useRef<HTMLHeadingElement>(null), useRef<HTMLButtonElement>(null)];
  // The button that was pressed for it is gone with its page.
  useEffect(() => title.current?.focus(), []);
  const said = plainLine(does).trim();
  const isMissing = seen.does === null && said === '';
  const risky = seen.programs.length + seen.acts.length > 0;
  const isDanger = check !== null && 'verdict' in check && check.verdict === 'danger';
  const readers = SKILL_READERS[whom];
  const alike = papers.filter((paper) => paper.kind === 'skill' && paper.name === seen.name);
  const twin = alike.some((paper) => paper.everywhere !== everywhere);
  /** Those who have one of that name in the same place, and keep it when this one is put there for others. */
  const keep = whom === 'all' ? [] : SKILL_READERS.all.filter((vendor) => !readers.includes(vendor) && alike.some((paper) => paper.everywhere === everywhere && paper.readBy.includes(vendor)));
  const chosen = (change: () => void) => (): void => {
    change();
    // What was said was of another place, or of others.
    setState('ready');
  };
  const put = async (instead: boolean): Promise<void> => {
    setState('ready');
    onPutting(true);
    const to = everywhere ? null : project!.key;
    const reply = await ask({ type: 'skill-put', id: seen.id, project: to, for: whom, does: said, instead });
    onPutting(false);
    const came = reply.ok ? reply.value : 'failed';
    if (came === 'there') return setState('there');
    if (came !== 'done' && came !== 'kept') return setState({ says: NOT_PUT[came] });
    const own: OwnState | null = to !== null && readers.includes('claude') ? await ask({ type: 'own-settings', project: to }).then((settings) => (settings.ok ? settings.value.state : null)) : null;
    // Those who may not see it here are not named with those who will.
    const shut = own === 'asks' || own === 'changed' || own === 'left';
    const sure = to === null ? readers : readers.filter((vendor) => vendor !== 'grok' && !(vendor === 'claude' && shut));
    onDone([
      tr`裝好了！`,
      ...(sure.length === 0 ? [] : [tr`開一個新對話，${namesOf(sure)} 就會用它。`, tr`直接說你要做的事就好；想指定用它，就說「用 ${seen.name}」。`]),
      ...(shut ? [tr`你還沒同意用這個專案帶來的設定，所以 Claude 在這裡看不到它。想讓 Claude 也用，再裝一次，選「我的每個專案」。`] : []),
      ...(came === 'kept' ? [tr`有一份舊的放不進資源回收筒，還留在放技能的資料夾裡（名字開頭是一個點），可以自己刪掉。`] : []),
      ...(to === null ? [] : [tr`Grok 只看它信任的資料夾，這裡可能還不是。想讓 Grok 也用，再裝一次，選「我的每個專案」。`]),
    ]);
  };
  const isBusy = isPutting;
  const head = seen.acts.length === 0 ? null : HEAD.exec(seen.text.text);
  // Enter on one of the choices is no yes to the whole.
  const noEnter = (event: React.KeyboardEvent): void => {
    if (event.key === 'Enter') event.preventDefault();
  };
  return (
    <form
      className="install-seen"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isMissing && !isBusy) void put(false);
      }}
    >
      <section className="install-what">
        <h2 ref={title} tabIndex={-1}>
          {seen.name}
        </h2>
        {seen.does !== null && <p>{seen.does}</p>}
        {seen.does === null && (
          <label className="install-does">
            <b>{tr`什麼時候要用它？`}</b>
            <input type="text" value={does} maxLength={SKILL_DOES_MOST} placeholder={tr`例如：要把網站放上去之前`} disabled={isBusy} onChange={(event) => setDoes(event.target.value)} />
            <small>{tr`它自己沒有寫。AI 靠這句話決定什麼時候拿出來看。`}</small>
          </label>
        )}
        <CheckFirst key={seen.id} id={seen.id} ask={ask} onFound={setCheck} />
        <details>
          <summary>{tr`看完整內容`}</summary>
          <div className="paper-text" tabIndex={0} aria-label={seen.name}>
            {head !== null && <pre>{head[1]}</pre>}
            <ModelWords text={seen.text.text.replace(HEAD, '')} onLink={onLink} />
            {seen.text.cut && <p className="paper-none">{tr`後面還有，太長了沒有全部顯示。`}</p>}
          </div>
        </details>
        {seen.files > 0 && seen.programs.length === 0 && <p className="paper-none">{tr`另外還有 ${seen.files} 個檔案，會一起裝。`}</p>}
        <Beware seen={seen} />
        {link}
      </section>
      <section className="install-how">
        <fieldset disabled={isBusy} onKeyDown={noEnter}>
          <legend>{tr`在哪裡用`}</legend>
          {project !== null && (
            <label>
              <input type="radio" name="install-where" checked={!everywhere} onChange={chosen(() => setEverywhere(false))} />
              <span>
                {tr`只有「${project.label}」`}
                <small>{tr`跟著專案的資料夾走，一起用的人也會拿到`}</small>
              </span>
            </label>
          )}
          <label>
            <input type="radio" name="install-where" checked={everywhere} onChange={chosen(() => setEverywhere(true))} />
            <span>
              {tr`我的每個專案`}
              <small>{tr`只在這台電腦上`}</small>
            </span>
          </label>
        </fieldset>
        <fieldset disabled={isBusy} onKeyDown={noEnter}>
          <legend>{tr`教給誰`}</legend>
          {SKILL_FOR.map((one) => (
            <label key={one}>
              <input type="radio" name="install-whom" checked={one === whom} onChange={chosen(() => setWhom(one))} />
              <span>{FOR[one]}</span>
              <span className="paper-readers" aria-hidden="true">
                {SKILL_READERS[one].map((vendor) => (
                  <HeadPicture key={vendor} vendor={vendor} size="card" />
                ))}
              </span>
            </label>
          ))}
          <small>{tr`Grok 一定看得到，沒辦法單獨關掉。`}</small>
        </fieldset>
        {twin && <p className="paper-none">{everywhere ? tr`這個專案裡已經有一個同名的，在這裡 AI 可能還是用原本那一個。` : tr`「每個專案都用的技能」裡已經有一個同名的，AI 可能還是用原本那一個。`}</p>}
        {keep.length > 0 && <p className="paper-none">{tr`${namesOf(keep)} 已經有一個同名的，會繼續用原本那一個。想一起換，就選「大家」。`}</p>}
        {state === 'there' ? (
          <div className="install-there" role="alertdialog" aria-label={tr`已經有同名的技能`}>
            <p>{tr`已經有一個叫「${seen.name}」的技能了。要換成新的嗎？舊的會放到資源回收筒。`}</p>
            <div className="install-row">
              <button type="button" className="btn btn-confirm btn-small" onClick={() => void put(true)}>
                {tr`換成新的`}
              </button>
              <button type="button" className="btn btn-plain btn-small" autoFocus
                onClick={() => {
                  setState('ready');
                  requestAnimationFrame(() => go.current?.focus());
                }}
              >
                {tr`不換`}
              </button>
            </div>
          </div>
        ) : (
          <>
            {typeof state === 'object' && <p role="alert">{state.says}</p>}
            <div className="install-row">
              <button ref={go} type="submit" className={`btn ${isDanger ? 'btn-plain' : 'btn-confirm'}`} disabled={isMissing || isBusy}>
                {isBusy ? tr`正在裝…` : risky || isDanger ? tr`我看過了，裝起來` : tr`裝起來`}
              </button>
              <button type="button" className="btn btn-plain" disabled={isBusy} onClick={onOther}>
                {tr`選別的`}
              </button>
            </div>
          </>
        )}
      </section>
    </form>
  );
}
