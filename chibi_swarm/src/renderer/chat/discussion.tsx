import { useEffect, useId, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import { PUT_MOST, PUTS_MOST, TURNS_EACH } from '../../contracts/chat.ts';
import { absentWords, speakersOf, type Part, type Speaker, type Voice } from '../../domain/chat-view.ts';
import { AGREED, choiceWords, chosenIn, clockWords, DIFFERS, firstSentence, wayName } from '../../domain/meeting.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { readMarkdown, wordsOf } from '../../domain/markdown.ts';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { TalkSign } from '../frame/talk-sign.tsx';
import './discussion.css';
import { sendsBy } from './talk-input.tsx';
import type { TurnActs } from './turn.tsx';
import { ModelWords } from './words.tsx';
import { tr } from '../../words/tr.ts';

/** A question talked over by several: how far they are while it goes on, and afterwards what it came to and what each of them said. */

export type TalkPart = Extract<Part, { is: 'talk' }>;
export type DiscussionProps = {
  talk: TalkPart;
  acts: TurnActs;
  /** The person can choose now: this was said last, and nothing is on its way. */
  chooses: boolean;
  /** What the person said next; null while they have said nothing. */
  next: string | null;
};

const spoke = ({ state }: Voice): boolean => state === 'done';
const thinks = ({ state }: Voice): boolean => state === 'waiting' || state === 'working';
/** The first line of what one said, in words alone. */
const firstLine = (answer: string | null): string => wordsOf(readMarkdown(answer ?? '')).split('\n').find((line) => line.trim() !== '') ?? '';

/** How long one has been at it, moving on by itself. */
function Clock({ since }: { since: string }): React.JSX.Element {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="talker-end">{clockWords(now - Date.parse(since))}</span>;
}

/** Whose line it is; what it is there for is said where the board has it there. */
const Who = ({ one, meeting }: { one: Pick<Voice, 'vendor' | 'seatName'>; meeting: boolean }): React.JSX.Element => (
  <>
    <HeadPicture vendor={one.vendor} size="card" />
    <b>{NAMES[one.vendor]}</b>
    {!meeting && <span className="talker-seat">{one.seatName}</span>}
  </>
);
const NOT_SAID = tr`還沒說完`;
const Absent = ({ voice, meeting }: { voice: Voice; meeting: boolean }): React.JSX.Element => (
  <div className={`talker vendor-${voice.vendor}`} data-absent="">
    <Who one={voice} meeting={meeting} />
    <span className="talker-says">{tr`缺席：${absentWords(voice)}`}</span>
  </div>
);

/** How far one of them is. `replies`: it is its turn to answer the others. */
const Row = ({ voice, meeting, replies = false }: { voice: Voice; meeting: boolean; replies?: boolean }): React.JSX.Element =>
  voice.state === 'failed' ? (
    <Absent voice={voice} meeting={meeting} />
  ) : (
    <div className={`talker vendor-${voice.vendor}`}>
      <Who one={voice} meeting={meeting} />
      <span className="talker-says">{spoke(voice) ? firstLine(voice.answer) : voice.state === 'working' ? (replies ? tr`正在想怎麼回…` : tr`正在想…`) : voice.state === 'waiting' ? tr`排隊中…` : NOT_SAID}</span>
      {spoke(voice) ? <span className="talker-end">{tr`想好了`}</span> : voice.state === 'working' && <Clock since={voice.at} />}
    </div>
  );

/** The steps of it, and which of them it is at: `at` 1 while each thinks by itself, 2 while they answer one another, 3 while it is put together: at a meeting by one of those who came, else by the one who leads. */
function Steps({ first, at, mutual, meeting }: { first: readonly Voice[]; at: 1 | 2 | 3; mutual: boolean; meeting: boolean }): React.JSX.Element {
  const there = first.filter(({ state }) => state !== 'failed');
  const step = (is: 1 | 2 | 3, words: string): React.JSX.Element => (
    <li data-step={is < at ? 'done' : is === at ? 'now' : 'next'} aria-current={is === at ? 'step' : undefined}>
      {is < at ? tr`✓ ${words}` : words}
    </li>
  );
  return (
    <ol className="talk-steps">
      <li data-step="done">{tr`✓ 出題`}</li>
      {step(1, tr`各自回答 ${there.filter(spoke).length} / ${there.length}`)}
      {mutual && step(2, tr`互相討論`)}
      {step(3, meeting ? tr`整理結論` : tr`主控整理`)}
    </ol>
  );
}

type Put = TalkPart['puts'][number];
/** What was said while they answered one another, in its order: by one of them, or by the person, who put it in. */
type Line = { readonly key: string; readonly voice: Voice } | { readonly key: string; readonly put: string };
function linesOf({ voices, puts }: Pick<TalkPart, 'voices' | 'puts'>): readonly Line[] {
  const after = (is: (put: Put) => boolean): Line[] => puts.flatMap((put, at) => (is(put) ? [{ key: `put:${at}`, put: put.text }] : []));
  const answers = voices.filter(({ round }) => round > 1);
  return [...after((put) => !answers.some(({ key }) => key === put.after)), ...answers.flatMap((voice): Line[] => [{ key: voice.key, voice }, ...after((put) => put.after === voice.key)])];
}
const PutIn = ({ text }: { text: string }): React.JSX.Element => (
  <div className="talker talker-person">
    <b>{tr`你`}</b>
    <p>{text}</p>
  </div>
);

/** All they say to one another, as it comes. */
const Exchange = ({ lines, meeting, acts }: { lines: readonly Line[]; meeting: boolean; acts: TurnActs }): React.JSX.Element => (
  <div className="talk-exchange" role="log" aria-label={tr`大家的討論`}>
    {lines.map((line) =>
      'put' in line ? (
        <PutIn key={line.key} text={line.put} />
      ) : spoke(line.voice) ? (
        <div key={line.key} className={`talker talker-spoke vendor-${line.voice.vendor}`}>
          <div className="talker-who">
            <Who one={line.voice} meeting={meeting} />
          </div>
          <ModelWords text={line.voice.answer ?? ''} onLink={acts.onLink} />
        </div>
      ) : (
        <Row key={line.key} voice={line.voice} meeting={meeting} replies />
      ),
    )}
  </div>
);

/** Where the person puts in a word while they talk. */
function PutField({ onPutIn }: Pick<TurnActs, 'onPutIn'>): React.JSX.Element {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const puts = !busy && text.trim() !== '';
  const put = async (): Promise<void> => {
    setBusy(true);
    if (await onPutIn(text.trim())) setText('');
    setBusy(false);
    field.current?.focus();
  };
  return (
    <div className="talk-put">
      <input
        ref={field}
        type="text"
        maxLength={PUT_MOST}
        value={text}
        placeholder={tr`想插一句話？下一位會先聽到`}
        aria-label={tr`插一句話`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          const { key, shiftKey, keyCode } = event;
          if (!sendsBy({ key, shiftKey, keyCode, isComposing: event.nativeEvent.isComposing })) return;
          event.preventDefault();
          if (puts && !event.repeat) void put();
        }}
      />
      <button type="button" className="btn btn-plain" disabled={!puts} aria-busy={busy} onClick={() => void put()}>
        {tr`插話`}
      </button>
    </div>
  );
}

function Underway({ talk: { meeting, topic, state, voices, mutual, puts }, acts }: Pick<DiscussionProps, 'talk' | 'acts'>): React.JSX.Element {
  const answers = voices.some((voice) => voice.round > 1);
  const first = voices.filter((voice) => voice.round === 1);
  const summing = state === 'summing';
  /** The person said that they wait no longer. */
  const [enough, setEnough] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const canHurry = state === 'talking' && voices.some(spoke) && voices.some(thinks);
  const hurry = async (): Promise<void> => {
    setEnough(true);
    if (!(await acts.onEnough())) setEnough(false);
  };
  return (
    <section className="talk-card" aria-label={meeting ? tr`開會中` : tr`正在一起討論`}>
      <h3>
        <TalkSign />
        {meeting ? tr`開會中` : tr`正在一起討論`}
      </h3>
      {!meeting && <p className="talk-topic">{topic}</p>}
      <Steps first={first} at={summing ? 3 : answers ? 2 : 1} mutual={mutual} meeting={meeting} />
      {!summing && <p className="talk-aside">{answers ? tr`一位一位說，聽過大家的話再回應。大家都同意同一個答案，或每一位都回應過 ${TURNS_EACH} 次，就整理成結論` : mutual ? tr`先各自想一次，等一下再互相討論，免得一開始就互相附和` : tr`他們現在看不到彼此的答案，免得互相附和`}</p>}
      {!mutual || !answers ? first.map((voice) => <Row key={voice.key} voice={voice} meeting={meeting} />) : <Firsts first={first} meeting={meeting} acts={acts} />}
      {mutual && <Exchange lines={linesOf({ voices, puts })} meeting={meeting} acts={acts} />}
      {mutual && state === 'talking' && !enough && !cancelled && puts.length < PUTS_MOST && <PutField onPutIn={acts.onPutIn} />}
      {(canHurry || meeting) && (
        <div className="talk-acts">
          {canHurry && (
            <button type="button" className="btn btn-plain" disabled={enough || cancelled} onClick={() => void hurry()}>
              {tr`不等了，直接整理`}
            </button>
          )}
          {meeting && (
            <button
              type="button"
              className="btn btn-plain"
              disabled={cancelled}
              onClick={() => {
                setCancelled(true);
                acts.onStop();
              }}
            >
              {tr`取消會議`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

type Conclusion = NonNullable<TalkPart['conclusion']>;
type Way = Conclusion['differ'][number]['ways'][number];
const WayMore = ({ way }: { way: Way }): React.JSX.Element => (
  <>
    <b>{wayName(way)}</b>
    {way.who.length > 0 && (
      <span className="way-who" role="img" aria-label={way.who.map((vendor: Vendor) => NAMES[vendor]).join(tr`、`)}>
        {way.who.map((vendor: Vendor) => (
          <HeadPicture key={vendor} vendor={vendor} size="card" />
        ))}
      </span>
    )}
    {way.good.map((line, at) => (
      <span key={`good:${at}`} className="way-line">{tr`＋ ${line}`}</span>
    ))}
    {way.bad.map((line, at) => (
      <span key={`bad:${at}`} className="way-line">{tr`－ ${line}`}</span>
    ))}
  </>
);

/** What they do not agree on, for the person to choose: with one thing a button on each way, with more a choice in each and one button for all. */
function Differ({ differ, acts, chooses, next }: { differ: Conclusion['differ'] } & Omit<DiscussionProps, 'talk'>): React.JSX.Element {
  const [picked, setPicked] = useState<readonly (number | null)[]>(() => differ.map(() => null));
  const group = useId();
  const one = differ.length === 1;
  const chosen = next === null ? differ.map(() => null) : chosenIn(differ, next);
  const all = differ.flatMap(({ about, ways }, at) => (picked[at] === null ? [] : [choiceWords(about, ways[picked[at]!]!.name)]));
  return (
    <>
      <h4>{DIFFERS}</h4>
      {differ.map(({ about, ways }, at) => (
        <div key={at} className="differ" role={one ? 'group' : 'radiogroup'} aria-label={about}>
          <p>{about}</p>
          <div className="ways">
            {ways.map((way, to) =>
              one || !chooses ? (
                <div key={way.name} className="way" data-best={way.advised ? '' : undefined} data-chosen={chosen[at] === to ? '' : undefined}>
                  <WayMore way={way} />
                  {chosen[at] === to && <span className="way-chosen">{tr`✓ 你選了`}</span>}
                  {chooses && (
                    <button type="button" className={`btn ${way.advised ? 'btn-confirm' : 'btn-plain'}`} onClick={() => acts.onChoose(choiceWords(about, way.name))}>
                      {tr`用${way.name}，交給主控做`}
                    </button>
                  )}
                </div>
              ) : (
                <label key={way.name} className="way" data-best={way.advised ? '' : undefined}>
                  <input type="radio" name={`${group}${at}`} checked={picked[at] === to} onChange={() => setPicked(picked.map((was, i) => (i === at ? to : was)))} />
                  <WayMore way={way} />
                </label>
              ),
            )}
          </div>
        </div>
      ))}
      {!one && chooses && (
        <button type="button" className="btn btn-confirm talk-chosen" disabled={all.length < differ.length} onClick={() => acts.onChoose(all.join('\n'))}>
          {tr`照我選的，交給主控做`}
        </button>
      )}
    </>
  );
}

function CameTo({ conclusion, meeting, ...choice }: { conclusion: Conclusion; meeting: boolean } & Omit<DiscussionProps, 'talk'>): React.JSX.Element {
  const [first, more] = firstSentence(conclusion.advice);
  const name = meeting ? tr`會議結論` : tr`討論結論`;
  return (
    <section className="talk-card" aria-label={name} data-stay="">
      <h3>
        <TalkSign />
        {name}
      </h3>
      <p className="talk-advice">
        <b>{first}</b>
        {more}
      </p>
      {conclusion.agreed.length > 0 && (
        <>
          <h4>{AGREED}</h4>
          <ul>
            {conclusion.agreed.map((line, at) => (
              <li key={at}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {conclusion.differ.length > 0 && <Differ differ={conclusion.differ} {...choice} />}
    </section>
  );
}

const roundWords = (round: number): string => (round === 1 ? tr`第一輪` : tr`第二輪`);
/** One who spoke: the first line of what it said last, which opens to all of it. */
function SaidRow({ speaker, meeting, acts }: { speaker: Speaker; meeting: boolean; acts: TurnActs }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const said = speaker.rounds.filter(spoke);
  const last = said.at(-1);
  if (last === undefined) return <Row voice={speaker.rounds[0]!} meeting={meeting} />;
  return (
    <div className={`talker talker-opens vendor-${speaker.vendor}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Who one={speaker} meeting={meeting} />
        <span className="talker-says">{open ? '' : firstLine(last.answer)}</span>
        <svg className="fold-arrow" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
          <path d="M3 6l5 5 5-5" />
        </svg>
      </button>
      {open && (
        <div className="talker-more">
          {said.map((voice) => (
            <div key={voice.key}>
              {speaker.rounds.length > 1 && <p className="talker-round">{roundWords(voice.round)}</p>}
              <ModelWords text={voice.answer ?? ''} onLink={acts.onLink} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** What each said by itself at first: a line each, which opens. */
const Firsts = ({ first, meeting, acts }: { first: readonly Voice[]; meeting: boolean; acts: TurnActs }): React.JSX.Element => (
  <>
    <h4>
      {tr`一開始各自的想法`}
      <span className="talk-tag">{tr`點一下看全文`}</span>
    </h4>
    {first.map((voice) => (
      <SaidRow key={voice.key} speaker={{ ...voice, rounds: [voice] }} meeting={meeting} acts={acts} />
    ))}
    <h4>{tr`互相討論`}</h4>
  </>
);
/** The whole talk of those who answered one another, in its order: a line each, which opens. */
const Talked = ({ talk, acts }: { talk: TalkPart; acts: TurnActs }): React.JSX.Element => (
  <section className="talk-card" aria-label={tr`討論的經過`}>
    <Firsts first={talk.voices.filter(({ round }) => round === 1)} meeting={talk.meeting} acts={acts} />
    {linesOf(talk).map((line) => ('put' in line ? <PutIn key={line.key} text={line.put} /> : <SaidRow key={line.key} speaker={{ ...line.voice, rounds: [line.voice] }} meeting={talk.meeting} acts={acts} />))}
  </section>
);

const EachSaid = ({ speakers, puts, meeting, acts }: { speakers: readonly Speaker[]; puts: readonly Put[]; meeting: boolean; acts: TurnActs }): React.JSX.Element => (
  <section className="talk-card" aria-label={tr`每個人說了什麼`}>
    <h4>
      {tr`每個人說了什麼`}
      <span className="talk-tag">{tr`點一下看全文`}</span>
    </h4>
    {speakers.map((speaker) => (
      <SaidRow key={speaker.key} speaker={speaker} meeting={meeting} acts={acts} />
    ))}
    {puts.map(({ text }, at) => (
      <PutIn key={`put:${at}`} text={text} />
    ))}
  </section>
);

export function Discussion({ talk, ...choice }: DiscussionProps): React.JSX.Element {
  const { meeting, state, voices, calledOff, mutual, puts, conclusion } = talk;
  const { acts } = choice;
  if (state === 'talking' || state === 'summing') return <Underway talk={talk} acts={acts} />;
  const speakers = speakersOf(voices);
  if (state === 'nobody') {
    return (
      <section className="talk-card" aria-label={meeting ? tr`開會` : tr`一起討論`}>
        <h3>
          <TalkSign />
          {meeting ? tr`沒有人能來，會議沒有開成` : tr`沒有人能來，討論沒有開成`}
        </h3>
        {voices.map((voice) => (
          <Row key={voice.key} voice={voice} meeting={meeting} />
        ))}
      </section>
    );
  }
  const heard = state === 'stopped' ? speakers.filter(({ rounds }) => rounds.some(spoke)) : speakers;
  return (
    <>
      {state === 'stopped' && (
        <p className="talk-stopped">
          <TalkSign />
          {!meeting ? tr`討論停下來了` : calledOff ? tr`會議取消了` : tr`會議中斷了`}
        </p>
      )}
      {conclusion !== null && <CameTo conclusion={conclusion} meeting={meeting} {...choice} />}
      {mutual && voices.some((voice) => voice.round > 1) ? <Talked talk={talk} acts={acts} /> : (heard.length > 0 || puts.length > 0) && <EachSaid speakers={heard} puts={puts} meeting={meeting} acts={acts} />}
    </>
  );
}
