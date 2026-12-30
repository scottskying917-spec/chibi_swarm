import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { Applied, Better } from '../../contracts/better.ts';
import type { Laters } from '../../contracts/later.ts';
import type { Proposal } from '../../contracts/board.ts';
import { isFilm, type Conclusion } from '../../contracts/chat.ts';
import { changeWords } from '../../domain/better.ts';
import { answerText, askWords, endWords, mateWords, passedWords, stepWords, troubleWords, turnView, wasInTerminal, type Help, type Part, type Step, type TurnLog, type TurnView, type Why } from '../../domain/chat-view.ts';
import { COMPACT } from '../../domain/commands.ts';
import { notTakenOver, tookOver } from '../../domain/handover.ts';
import { MOOD_SHOWS } from '../../domain/character.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { SaidWith, Thumb } from './attached.tsx';
import type { Made } from './better-acts.ts';
import { ChangeButton, ChangeField, type Change } from './change-said.tsx';
import { BetterCard } from './better-card.tsx';
import { LaterCard, type Arranged } from './later-card.tsx';
import { BranchButton } from './branch-button.tsx';
import { ChangedCard, CHANGES, type FilesActs } from './changed-card.tsx';
import { Discussion, type DiscussionProps } from './discussion.tsx';
import { ShownOne, type ReadFilm } from './film.tsx';
import { ProposalCard } from './proposal-card.tsx';
import { SaidWords } from './quote.tsx';
import './talk.css';
import { FilePath } from './wants.tsx';
import { CopyButton, ModelWords } from './words.tsx';
import { tr } from '../../words/tr.ts';

/** One turn of a conversation: what the person said, and what came of it. */

/** What can be asked for from inside a turn. */
export type TurnActs = FilesActs & {
  /** An address was pressed: it is shown whole before anything is opened. */
  onLink(url: string): void;
  /** To where one signs in to the four. */
  onSignIn(): void;
  /** Has the person say where the project's folder is now. */
  onPlace(): void;
  onNew(): void;
  /** Says this last message once more, to a new conversation of that vendor's own that is told all that was said. */
  onAnew(message: string, vendor: Vendor): void;
  /** To another conversation, and what that is called. */
  onChat(chat: string): void;
  titleOf(chat: string): string;
  /** What is in a picture of this conversation; null when it is not there any more. */
  picture(id: string): Promise<Uint8Array<ArrayBuffer> | null>;
  /** The same of a film its words tell of and nothing was kept of. */
  readonly film: ReadFilm;
  /** Opens the folder in the person's documents with what was made for this project; whether that worked. */
  onWorks(): Promise<boolean>;
  /** Those who still think in the discussion under way are waited for no longer; whether that was taken. */
  onEnough(): Promise<boolean>;
  /** The person puts in a word while they talk it over; whether anybody will still hear it. */
  onPutIn(text: string): Promise<boolean>;
  /** Ends what is under way. */
  onStop(): void;
  /** Says this as the person's own words. */
  onChoose(words: string): void;
  /** To where a proposed board is looked at. `differ`: what the four do not agree on; null: they were not asked. */
  onProposal(proposal: Proposal, differ: Conclusion['differ'] | null): void;
  /** Makes those of the changes this turn came to that are at these places; and takes back what was made. */
  onMake(turn: number, better: Better, ticked: readonly number[]): Promise<Made>;
  onBack(applied: Applied): Promise<Made>;
  /** Has these said at their time, and those not any more. */
  onLater(laters: Laters): Promise<Arranged>;
  /** Opens another conversation that has all that was said up to the end of this turn; why, where that could not be done. */
  onBranch(turn: number): Promise<Why | null>;
};

/** Three dots that hop while something is under way. */
const Dots = (): React.JSX.Element => (
  <span className="dots" aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);
const MARKS = { done: 'M3 8.5l3.2 3.2L13 4.8', failed: 'M4 4l8 8M12 4l-8 8', cancelled: 'M4 8h8' } as const;
/** The sign before a step: dots while it runs, then a tick, a cross, or a dash when it was cut off. */
const Mark = ({ status }: { status: Step['status'] }): React.JSX.Element =>
  status === 'running' ? (
    <Dots />
  ) : (
    <svg className={`mark mark-${status}`} viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path d={MARKS[status]} />
    </svg>
  );

/** One line that opens to more of itself. */
function Fold({ line, className, children }: { line: React.ReactNode; className: string; children: React.ReactNode }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <div className={`fold ${className}`}>
      <button type="button" className="fold-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        {line}
        <svg className="fold-arrow" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
          <path d="M3 6l5 5 5-5" />
        </svg>
      </button>
      {open && <div className="fold-more">{children}</div>}
    </div>
  );
}

/** The steps of one run, each on its line: what it is about, and the command where it is known. */
export const StepLines = ({ steps }: { steps: readonly Step[] }): React.JSX.Element => (
  <ul className="step-lines">
    {steps.map((step) => (
      <li key={step.call} className={`step-line step-${step.status}`}>
        <Mark status={step.status} />
        <span>{stepWords(step)}</span>
        {step.files.map((file) => (
          <FilePath key={file.path} file={file} />
        ))}
        {step.command !== null && (
          <pre className="step-command" tabIndex={0} aria-label={tr`指令`}>
            {step.command}
          </pre>
        )}
      </li>
    ))}
  </ul>
);

const Steps = ({ steps }: { steps: readonly Step[] }): React.JSX.Element => {
  const last = steps.at(-1)!;
  return (
    <Fold
      className={`steps step-${last.status}`}
      line={
        <>
          <Mark status={last.status} />
          <span className="fold-words">{stepWords(last)}</span>
          {steps.length > 1 && <span className="fold-count">{tr`做了 ${steps.length} 件事`}</span>}
        </>
      }
    >
      <StepLines steps={steps} />
    </Fold>
  );
};

type Of<T extends Part['is']> = Extract<Part, { is: T }>;

/** What was asked of a teammate, what it did on the way (what the person allowed it among that), and what came back. */
export const MateMore = ({ mate, acts }: { mate: Of<'mate'>; acts: TurnActs }): React.JSX.Element => (
  <>
    <Passed mate={mate} />
    <p className="mate-title">{tr`請它做的事`}</p>
    <ModelWords text={mate.task} onLink={acts.onLink} />
    {mate.parts.length > 0 && (
      <>
        <p className="mate-title">{tr`過程`}</p>
        <Parts parts={mate.parts} acts={acts} />
      </>
    )}
    <p className="mate-title">{tr`它的回報`}</p>
    {mate.answer === null || mate.answer.trim() === '' ? <p className="talk-quiet">{tr`沒有留下回報`}</p> : <ModelWords text={mate.answer} onLink={acts.onLink} />}
  </>
);
const Passed = ({ mate }: { mate: Of<'mate'> }): React.ReactNode =>
  passedWords(mate).map((words, at) => (
    <p key={at} className="mate-passed">
      {words}
    </p>
  ));

/** A teammate's piece of the work: a block while it is at it, then one line that opens to what was asked and what came back. */
function MateBlock({ mate, acts }: { mate: Of<'mate'>; acts: TurnActs }): React.JSX.Element {
  if (mate.state === 'waiting' || mate.state === 'working') {
    return (
      <div className={`mate vendor-${mate.vendor}`}>
        <p className="mate-line">
          <HeadPicture vendor={mate.vendor} size="card" />
          <span>{mateWords(mate)}</span>
          <Dots />
        </p>
        <Passed mate={mate} />
        <Parts parts={mate.parts} acts={acts} />
      </div>
    );
  }
  return (
    <Fold
      className={`mate mate-over vendor-${mate.vendor}`}
      line={
        <>
          <Mark status={mate.state === 'stopped' ? 'cancelled' : mate.state} />
          <span className="fold-words">{mateWords(mate)}</span>
        </>
      }
    >
      <MateMore mate={mate} acts={acts} />
    </Fold>
  );
}

const PLAN_MARKS = { pending: 'M8 3.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9z', doing: 'M5 3.5l7 4.5-7 4.5z', done: MARKS.done } as const;
const PLAN_WORDS = { pending: tr`還沒做`, doing: tr`正在做`, done: tr`做好了` } as const;
const Plan = ({ steps }: { steps: Of<'plan'>['steps'] }): React.JSX.Element => (
  <div className="plan">
    <p className="plan-title">{tr`打算這樣做`}</p>
    <ol>
      {steps.map((step, at) => (
        <li key={at} className={`plan-step plan-${step.status}`}>
          <svg className="mark" viewBox="0 0 16 16" width="13" height="13" role="img" aria-label={PLAN_WORDS[step.status]}>
            <path d={PLAN_MARKS[step.status]} />
          </svg>
          {step.text}
        </li>
      ))}
    </ol>
  </div>
);

export const FileLines = ({ files }: { files: Of<'files'>['files'] }): React.JSX.Element => (
  <ul className="step-lines">
    {files.map((file) => (
      <li key={file.path} className="step-line">
        <b className={`file-did file-${file.change}`}>{CHANGES[file.change]}</b>
        <FilePath file={file} opens={file.change !== 'deleted'} />
      </li>
    ))}
  </ul>
);

/** So many of the files that changed are named. */
const CLASH_NAMED = 3;
/** Another conversation has changed what was looked at here: said once, with the way there. */
const Clash = ({ clash, acts }: { clash: Of<'clash'>; acts: TurnActs }): React.JSX.Element => (
  <div className="clash">
    <p>{tr`「${acts.titleOf(clash.other)}」剛改了這裡看過的 ${clash.files.length} 個檔案。主控還不知道；你下次說話時，App 會請他先重新看一次。`}</p>
    <ul>
      {clash.files.slice(0, CLASH_NAMED).map((file) => (
        <li key={file.path}>
          <FilePath file={file} />
        </li>
      ))}
      {clash.files.length > CLASH_NAMED && <li>{tr`還有 ${clash.files.length - CLASH_NAMED} 個`}</li>}
    </ul>
    <button type="button" className="btn btn-plain btn-small" onClick={() => acts.onChat(clash.other)}>
      {tr`去看那個對話`}
    </button>
  </div>
);

/** The board a turn came to, or that it came to none though it was to. */
const ProposalPart = ({ proposal, onLook }: { proposal: Proposal | null; onLook(proposal: Proposal): void }): React.JSX.Element =>
  proposal === null ? <p className="ask-line">{tr`這次沒有排出分工板。可以直接說想改哪裡，請主控再排一次。`}</p> : <ProposalCard proposal={proposal} onLook={() => onLook(proposal)} />;

/** The changes a turn came to, or that it came to none though it was to. */
const BetterPart = ({ part: { better, applied }, turn, acts }: { part: Of<'better'>; turn: OfTurn; acts: TurnActs }): React.JSX.Element =>
  better === null ? (
    <p className="ask-line">{tr`這次沒有整理出可以勾的建議。可以直接說想改善什麼，請主控再整理一次。`}</p>
  ) : (
    // Others in the place of the ones before: what was ticked was ticked for those.
    <BetterCard key={better.changes.map(changeWords).join()} better={better} applied={applied} over={turn.over} onMake={(ticked) => acts.onMake(turn.number, better, ticked)} onBack={acts.onBack} />
  );

const madeTitle = (films: number, all: number): string => (films === 0 ? tr`這次做出來的圖` : films === all ? tr`這次做出來的影片` : tr`這次做出來的圖和影片`);
/** What the turn has drawn or filmed, where no words of it showed that. */
const MadePictures = ({ made, acts }: { made: Of<'pictures'>; acts: TurnActs }): React.JSX.Element => (
  <div className="made-pictures">
    <p className="mate-title">{madeTitle(made.pictures.filter(({ type }) => isFilm(type)).length, made.pictures.length)}</p>
    <ul>
      {made.pictures.map((one) => (
        <li key={one.id}>
          <ShownOne one={one} read={acts.picture} />
        </li>
      ))}
    </ul>
    {made.more > 0 && <p className="talk-quiet">{tr`還有 ${made.more} 個，在專案資料夾裡`}</p>}
  </div>
);

/** One that was made on Gemini's page on the web after the turn, and where it lies. */
const FromPage = ({ made: { picture, file }, acts }: { made: Of<'page-picture'>; acts: TurnActs }): React.JSX.Element => (
  <div className="made-pictures">
    <p className="mate-title">{tr`用 Gemini 網頁版畫的`}</p>
    <ul>
      <li>
        <Thumb picture={picture} read={acts.picture} />
      </li>
    </ul>
    <p className="talk-quiet">{file !== null ? tr`放在專案的 ${file}` : tr`沒辦法放進專案的 pictures 資料夾，所以只留在這個對話裡。`}</p>
  </div>
);

/** Where what it made is found again. */
function InDocuments({ onWorks }: Pick<TurnActs, 'onWorks'>): React.JSX.Element {
  const [failed, setFailed] = useState(false);
  return (
    <p className="talk-quiet in-documents">
      {tr`也存了一份在「Chibi Swarm › 作品」資料夾`}
      <button type="button" className="words-link" onClick={() => void onWorks().then((opened) => setFailed(!opened))}>
        {tr`打開資料夾`}
      </button>
      {failed && <span role="alert">{tr`打不開那個資料夾。`}</span>}
    </p>
  );
}

const WORD_WORDS: Readonly<Record<Of<'word'>['state'], string>> = {
  waiting: tr`做完手上這一步就會看到`,
  heard: tr`看到了`,
  stopped: tr`停下來了，沒有看到這句`,
  missed: tr`還沒看到這句就結束了，你下次說話時會一起告訴它`,
};
/** What the person said while it was at work, and whether it has seen that. */
const PutWord = ({ word: { text, state } }: { word: Of<'word'> }): React.JSX.Element => (
  <div className={`said put-word put-word-${state}`}>
    <SaidWords text={text} />
    <p className="said-state">{WORD_WORDS[state]}</p>
  </div>
);

/** Which turn it is in, and whether that is over. */
type OfTurn = { readonly number: number; readonly over: boolean };
const NO_TURN: OfTurn = { number: 0, over: false };
type Choice = Pick<DiscussionProps, 'chooses' | 'next'>;
const NO_CHOICE: Choice = { chooses: false, next: null };
/** `differ`: what those who talked it over in this turn do not agree on; null: nothing was talked over in it. */
export const Parts = ({ parts, acts, choice = NO_CHOICE, differ = null, turn = NO_TURN }: { parts: readonly Part[]; acts: TurnActs; choice?: Choice; differ?: Conclusion['differ'] | null; turn?: OfTurn }): React.ReactNode =>
  parts.map((part) => {
    switch (part.is) {
      case 'text':
        return <ModelWords key={part.key} text={part.text} coming={!part.whole} onLink={acts.onLink} pictures={part.pictures} over={turn.over} read={acts.picture} film={acts.film} />;
      case 'pictures':
        return <MadePictures key={part.key} made={part} acts={acts} />;
      case 'page-picture':
        return <FromPage key={part.key} made={part} acts={acts} />;
      case 'works':
        return <InDocuments key={part.key} onWorks={acts.onWorks} />;
      case 'word':
        return <PutWord key={part.key} word={part} />;
      case 'steps':
        return <Steps key={part.key} steps={part.steps} />;
      case 'ask':
        return (
          <p key={part.key} className={`ask-line ask-${part.state}`}>
            {askWords(part.state, part.question)}
          </p>
        );
      case 'mate':
        return <MateBlock key={part.key} mate={part} acts={acts} />;
      case 'talk':
        return <Discussion key={part.key} talk={part} acts={acts} {...choice} />;
      case 'board':
        return <ProposalPart key={part.key} proposal={part.proposal} onLook={(proposal) => acts.onProposal(proposal, differ)} />;
      case 'better':
        return <BetterPart key={part.key} part={part} turn={turn} acts={acts} />;
      case 'later':
        return <LaterCard key={part.key} laters={part.laters} turn={turn} onLater={acts.onLater} />;
      case 'plan':
        return <Plan key={part.key} steps={part.steps} />;
      case 'clash':
        return <Clash key={part.key} clash={part} acts={acts} />;
      case 'changed':
        return <ChangedCard key={part.key} part={part} turn={turn.number} acts={acts} />;
      case 'files':
        return (
          <Fold key={part.key} className="steps" line={<span className="fold-words">{tr`改了 ${part.files.length} 個檔案`}</span>}>
            <FileLines files={part.files} />
          </Fold>
        );
    }
  });

/** Words on how things came to a stand, with the one button that helps, when one does. */
const HELPS: Readonly<Record<Exclude<Help['button'], 'anew' | null>, { readonly words: string; readonly act: 'onSignIn' | 'onNew' | 'onPlace' }>> = {
  'sign-in': { words: tr`去登入`, act: 'onSignIn' },
  new: { words: tr`開新對話`, act: 'onNew' },
  place: { words: tr`選新位置`, act: 'onPlace' },
};
const Trouble = ({ said, acts, last, again = null }: { said: Help; acts: TurnActs; /** Nothing came after it. */ last: boolean; /** The message can be said once more; null: it cannot. */ again?: (() => void) | null }): React.JSX.Element => (
  <div className="trouble">
    <p>{said.words}</p>
    {/* Where the folder is, is of no use any more once something was said since. */}
    {said.button === 'anew' && again !== null && (
      <button type="button" className="btn btn-plain btn-small" onClick={again}>
        {tr`不用關，帶著前面的內容重送這句`}
      </button>
    )}
    {said.button !== null && said.button !== 'anew' && (last || said.button !== 'place') && (
      <button type="button" className="btn btn-plain btn-small" onClick={() => acts[HELPS[said.button as keyof typeof HELPS].act]()}>
        {HELPS[said.button].words}
      </button>
    )}
  </div>
);

const Said = ({ said, vendor, acts, saidBelow, last, change }: { said: NonNullable<TurnView['said']>; vendor: Vendor; acts: TurnActs; saidBelow: boolean; last: boolean; change: Change | null }): React.JSX.Element => {
  const attached = said.attached.length > 0 && <SaidWith attached={said.attached} read={acts.picture} />;
  const words = change?.words ?? null;
  const button = useRef<HTMLButtonElement>(null);
  const wasChanging = useRef(false);
  const pressed = useRef(false);
  const onPress = (): void => {
    pressed.current = true;
    change?.onWords(said.text);
  };
  // Left as it was, the person is back at the button they came from.
  useEffect(() => {
    if (words === null && wasChanging.current) button.current?.focus();
    wasChanging.current = words !== null;
  }, [words]);
  if (change !== null && words !== null) {
    return (
      <ChangeField said={said.text} words={words} pressed={pressed.current} onWords={change.onWords} onSend={change.onSend}>
        {attached}
      </ChangeField>
    );
  }
  return (
    <div className={`said said-${said.state}`}>
      {change !== null && <ChangeButton button={button} onPress={onPress} />}
      {attached}
      {said.text !== '' && <SaidWords text={said.meeting === true ? tr`開會：${said.text}` : said.text === `/${COMPACT}` ? tr`整理對話` : said.text} />}
      {said.state === 'sending' && <p className="said-state">{tr`送出中…`}</p>}
      {said.state === 'unsure' && <p className="said-state">{tr`不確定有沒有送出去。需要的話，再說一次。`}</p>}
      {said.state === 'failed' && <p className="said-state said-lost">{tr`沒有送出去`}</p>}
      {said.state === 'failed' && said.why !== null && !saidBelow && <Trouble said={troubleWords(said.why, vendor)} acts={acts} last={last} />}
      {(said.state === 'failed' || said.state === 'unsure') && said.text !== '' && <CopyButton text={said.text} label={tr`複製這句話`} />}
    </div>
  );
};

/** `saidBelow`: why it came to a stand is told by a card of its own under the conversation. Drawn anew only when something of this turn is. */
export const TurnBlock = memo(function TurnBlock({ turn, vendor, acts, saidBelow = false, found = null, last = false, next = null, change = null }: { turn: TurnLog; vendor: Vendor; acts: TurnActs; saidBelow?: boolean; /** The person was led here by what they looked for: which time that was. */ found?: number | null; /** Nothing came after it, and nothing is on its way. */ last?: boolean; /** What the person said next; null while they have said nothing. */ next?: string | null; /** The person can change what they said in it; null: they cannot. */ change?: Change | null }): React.JSX.Element {
  const { said, parts, thinking, compact, remembering, end } = useMemo(() => turnView(turn), [turn]);
  /** It was said in a terminal: only the words of both are known. */
  const there = wasInTerminal(turn);
  const words = answerText(parts);
  // Not while they are changing its words: those are to go then.
  const again = change === null || change.words !== null || turn.prompt === null ? null : () => acts.onAnew(turn.prompt!.message, vendor);
  const choice = { chooses: last && end !== null, next };
  const differ = parts.some((part) => part.is === 'talk') ? parts.flatMap((part) => (part.is === 'talk' ? (part.conclusion?.differ ?? []) : [])) : null;
  // The meeting the person called is not an answer of the one who leads: it stands by itself, under what they asked.
  const isMeeting = (part: Part): boolean => part.is === 'talk' && part.meeting;
  const [meeting, rest] = [parts.filter(isMeeting), parts.filter((part) => !isMeeting(part))];
  // That it was stopped, or that there was none for nobody could come, is said there.
  const isSaid = end?.reason === 'stopped' && meeting.some((part) => part.is === 'talk' && (part.state === 'stopped' || part.state === 'nobody'));
  const over = end === null || saidBelow || isSaid ? null : there && end.reason === 'stopped' ? { words: tr`在終端機裡沒有等到回答`, button: null } : endWords(end.reason, end.why, vendor);
  const foot = end !== null && turn.number !== null && (
    <div className="turn-foot">
      <BranchButton turn={turn.number} onBranch={acts.onBranch} />
      {words !== '' && <CopyButton text={words} label={tr`複製這個回答`} />}
    </div>
  );
  const answers = rest.length > 0 || thinking || over !== null || compact === 'done';
  return (
    <article className="turn" data-turn={turn.number}>
      {found !== null && <span key={found} className="turn-found" aria-hidden="true" />}
      {said !== null && (tookOver(turn) ?? notTakenOver(turn)) === null && <Said said={said} vendor={vendor} acts={acts} saidBelow={saidBelow} last={last} change={change} />}
      <Parts parts={meeting} acts={acts} choice={choice} />
      {answers && (
        <div className={`answer vendor-${vendor}`}>
          <p className="answer-who">
            <HeadPicture vendor={vendor} size="card" />
            {NAMES[vendor]}
            {there && <span className="answer-there">{tr`在終端機`}</span>}
          </p>
          <Parts parts={rest} acts={acts} choice={choice} differ={differ} turn={{ number: turn.number ?? 0, over: end !== null }} />
          {thinking && (
            <p className="talk-doing">
              <Dots />
              {remembering ? tr`正在記住檔案現在的樣子，好讓你隨時能換回來…` : compact === 'doing' ? tr`正在把前面的對話整理成重點…` : MOOD_SHOWS.think.text}
            </p>
          )}
          {compact === 'done' && <p className="talk-doing">{tr`整理好了，重點都還記得。直接接著聊就好。`}</p>}
          {over !== null && <Trouble said={over} acts={acts} last={last} again={again} />}
          {foot}
        </div>
      )}
      {!answers && foot}
    </article>
  );
});

/** A turn whose message the person has changed since, or said once more as it was (`same`): one quiet line that opens to all of it. */
export const ChangedTurn = ({ turn, vendor, acts, next, same }: { turn: TurnLog; vendor: Vendor; acts: TurnActs; next: string | null; same: boolean }): React.JSX.Element => (
  <Fold className="turn-changed" line={<span className="fold-words">{same ? tr`這句話後來又說了一次` : tr`這句話後來改過了`}</span>}>
    <TurnBlock turn={turn} vendor={vendor} acts={acts} next={next} />
  </Fold>
);
