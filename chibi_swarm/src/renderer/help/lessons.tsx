import { useEffect, useState } from 'react';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import { LESSONS, type Lesson } from '../../domain/help-words.ts';
import { NAMES } from '../../domain/name-tags.ts';
import type { PendingCard } from '../../domain/pending.ts';
import { TalkInput } from '../chat/talk-input.tsx';
import { PendingItem } from '../frame/pending-list.tsx';
import { QuotaCard, type QuotaRow } from '../frame/quota-list.tsx';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { TalkSign } from '../frame/talk-sign.tsx';
import { tr } from '../../words/tr.ts';

/**
 * The first steps, a page each: two lines, and over them a little stage on which the four stand each in its own way
 * beside the very parts of the app the lines are about. Nothing on the stage can be pressed, and who hears the page
 * hears the lines alone.
 */

const nothing = (): void => undefined;
/** One of the four on the stage. `says`: over its head. */
const Stands = ({ vendor, pose, says }: { vendor: Vendor; pose: string; says?: string }): React.JSX.Element => (
  <span className={`lesson-one vendor-${vendor}`}>
    {says !== undefined && <b>{says}</b>}
    <img src={`./characters/${vendor}/${pose}.dl.webp`} alt="" draggable={false} />
  </span>
);

const Waking = ({ vendor, pose, chip, button }: { vendor: Vendor; pose: string; chip: string; button?: string }): React.JSX.Element => (
  <div className={`lesson-wake vendor-${vendor}`}>
    <img src={`./characters/${vendor}/${pose}.dl.webp`} alt="" draggable={false} />
    <strong>{NAMES[vendor]}</strong>
    <span className="lesson-chip" data-ready={button === undefined ? '' : undefined}>
      {chip}
    </span>
    {button !== undefined && <span className="btn btn-confirm">{button}</span>}
  </div>
);
const Seat = ({ vendor, name }: { vendor: Vendor; name: string }): React.JSX.Element => (
  <span className={`lesson-seat vendor-${vendor}`}>
    <HeadPicture vendor={vendor} size="card" />
    {name}
  </span>
);
const Tab = ({ name, on = false }: { name: string; on?: boolean }): React.JSX.Element => (
  <span className="lesson-tab" data-on={on ? '' : undefined}>
    {name}
  </span>
);

const ASKS: PendingCard = {
  vendor: 'claude',
  name: 'Claude',
  room: tr`旅行照片`,
  reason: tr`想改檔案「清單.txt」，可以嗎？`,
  ask: 'lesson',
  tryout: false,
  answers: [
    { id: 'allow', name: tr`這次同意`, tone: 'confirm', does: tr`讓它做這一次` },
    { id: 'deny', name: tr`拒絕`, tone: 'reject', does: tr`不讓它做這件事` },
  ],
};
const LEFT: readonly QuotaRow[] = [
  { vendor: 'claude', name: 'Claude', left: 82, lead: true },
  { vendor: 'gpt', name: 'GPT', left: 64, lead: false },
  { vendor: 'gemini', name: 'Gemini', left: 0, lead: false, aside: tr`14:30 補滿` },
  { vendor: 'grok', name: 'Grok', left: 100, lead: false },
];

/** What is said, one after the other, and by whom; the last is what all of them came to. */
const SAID: readonly (readonly [string, readonly Vendor[]])[] = [
  [tr`藍色，比較特別`, ['grok']],
  [tr`夜景裡藍色看不清楚`, ['gemini']],
  [tr`紅色，加一圈亮邊`, VENDORS],
];

const STAGES: Readonly<Record<Lesson['id'], () => React.JSX.Element>> = {
  meet: () => (
    <>
      <Stands vendor="claude" pose="tea" />
      <Stands vendor="gpt" pose="raise" says={tr`嗨！`} />
      <Stands vendor="gemini" pose="talk" />
      <Stands vendor="grok" pose="stand" />
    </>
  ),
  wake: () => (
    <>
      <Waking vendor="claude" pose="raise" chip={tr`✓ 可以用`} />
      <Waking vendor="gpt" pose="raise" chip={tr`✓ 可以用`} />
      <Waking vendor="gemini" pose="sleep" chip={tr`只差登入`} button={tr`登入`} />
    </>
  ),
  seats: () => (
    <>
      <Stands vendor="claude" pose="talk" />
      <div className="lesson-board">
        <Seat vendor="claude" name={tr`主控`} />
        <i />
        <div>
          <Seat vendor="gpt" name={tr`檢查`} />
          <Seat vendor="gemini" name={tr`找資料`} />
          <Seat vendor="grok" name={tr`看社群`} />
        </div>
      </div>
      <Stands vendor="grok" pose="think" />
    </>
  ),
  folder: () => (
    <>
      <Stands vendor="gpt" pose="raise" says={tr`這邊這邊！`} />
      <div className="lesson-tabs">
        <Tab name={tr`旅行照片`} on />
        <Tab name={tr`報告`} />
        <Tab name={tr`＋`} />
      </div>
      <Stands vendor="claude" pose="lift1" />
    </>
  ),
  say: () => (
    <>
      <Stands vendor="gemini" pose="wish" />
      <div className="lesson-part lesson-input">
        <TalkInput field={{ current: null }} draft={tr`幫我把這些照片照日期分好資料夾`} onDraft={nothing} attached={[{ is: 'file', id: 'lesson', name: tr`旅行照片`, folder: true }]} taking={false} onFiles={nothing} onDetach={nothing} doing="nothing" closed={null} note={null} mode="ask" onMode={nothing} onPlanned={null} inTerminal={null} onSend={nothing} onStop={nothing} />
      </div>
      <Stands vendor="claude" pose="talk" />
    </>
  ),
  nod: () => (
    <>
      <Stands vendor="claude" pose="raise" says={tr`等你決定`} />
      <ul className="lesson-part lesson-card">
        <PendingItem card={ASKS} onAnswer={nothing} />
      </ul>
    </>
  ),
  meeting: () => (
    <>
      <Stands vendor="gemini" pose="sofasay" says={tr`想到了！`} />
      <div className="lesson-part lesson-agreed">
        <b>
          <TalkSign />
          {tr`主角的披風要什麼顏色？`}
        </b>
        {SAID.map(([words, who]) => (
          <span key={words}>
            {words}
            {who.map((vendor) => (
              <HeadPicture key={vendor} vendor={vendor} size="card" />
            ))}
          </span>
        ))}
      </div>
      <Stands vendor="grok" pose="sofasay" says={tr`藍色啦`} />
    </>
  ),
  energy: () => (
    <>
      <div className="lesson-part lesson-quota frame-room-view" data-dark="false">
        <QuotaCard rows={LEFT} show="open" send={nothing} />
      </div>
      <Stands vendor="gemini" pose="dazed" says={tr`沒力了…`} />
      <Stands vendor="grok" pose="snack" />
    </>
  ),
};

/** Where the arrows mean something else: in a field or a slider, among choices, and in a card that lies over the page. */
const NOT_THERE = 'input, textarea, select, .popover, [role="tablist"], [role="radiogroup"], [role="menu"], [role="dialog"], [role="alertdialog"]';
/** How many pages a key turns, pressed in `target`: none where it is not for them. */
export function turnsBy({ key, defaultPrevented, target }: Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'target'>): number {
  const by = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  // The page itself, with no part of it in hand, is no element and lies within nothing.
  return defaultPrevented || (target as Partial<Element> | null)?.closest?.(NOT_THERE) != null ? 0 : by;
}

export function Lessons({ onDone }: { onDone(): void }): React.JSX.Element {
  const [at, setAt] = useState(0);
  const lesson = LESSONS[at]!;
  const Stage = STAGES[lesson.id];
  const isLast = at === LESSONS.length - 1;
  const step = (by: number): void => setAt((now) => Math.min(LESSONS.length - 1, Math.max(0, now + by)));
  // The arrows turn the pages from anywhere on this side, but for where they mean something else.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const by = turnsBy(event);
      if (by === 0) return;
      event.preventDefault();
      step(by);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="lesson">
      <div key={lesson.id} className="lesson-stage" data-lesson={lesson.id} aria-hidden="true" inert>
        <Stage />
      </div>
      <div className="lesson-words" aria-live="polite">
        <h2>
          <small>{tr`${at + 1}／${LESSONS.length}`}</small>
          {lesson.name}
        </h2>
        {lesson.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <div className="lesson-turn">
        <button type="button" className="btn btn-plain" disabled={at === 0} onClick={() => step(-1)}>
          {tr`上一頁`}
        </button>
        <span className="lesson-dots">
          {LESSONS.map(({ id, name }, i) => (
            <button key={id} type="button" aria-label={tr`第 ${i + 1} 頁：${name}`} aria-current={i === at ? 'step' : undefined} onClick={() => setAt(i)} />
          ))}
        </span>
        <button type="button" className="btn btn-confirm" onClick={isLast ? onDone : () => step(1)}>
          {isLast ? tr`知道了` : tr`下一頁`}
        </button>
      </div>
    </div>
  );
}
