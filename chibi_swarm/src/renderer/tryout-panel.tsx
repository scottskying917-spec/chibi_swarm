/// <reference types="vite/client" />
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { MOOD_SHOWS, MOODS, type Mood } from '../domain/character.ts';
import { ALONE, TOGETHER } from '../domain/leisure-things.ts';
import { mayHaveTelevision } from '../domain/screens.ts';
import { labelFor } from '../domain/leisure-words.ts';
import { NAMES } from '../domain/name-tags.ts';
import { HELPERS_MOST, RUNS } from '../domain/tryout.ts';
import { leisureLink } from './leisure-link.ts';
import './tryout-panel.css';
import { tr } from '../words/tr.ts';

/**
 * The 「試玩」 panel: the content of the drawer over the chat, where the person picks a character and plays made-up
 * pieces of work on it. Answers are given on the 待處理 cards, not here. It only shows what it is given and says what
 * was pressed; the clock and the playing are the controller's.
 */
export type TryoutPanelProps = {
  /** Asks for the drawer to be closed (「收起」); it is opened from the top bar. */
  onOpen(open: boolean): void;
  vendor: Vendor;
  onVendor(vendor: Vendor): void;
  /** The picked character's play, or null when it has none. `done`: the number of the last step done, -1 before the first. */
  playing: { name: string; steps: readonly { label: string }[]; done: number; paused: boolean; over: boolean } | null;
  onRun(id: string): void;
  /** What is left of the picked character's allowance, in percent; and what to do when the person sets another number. */
  quota: number;
  onQuota(left: number): void;
  /** Who leads the four, and what to do when the person makes another the leader. */
  lead: Vendor;
  onLead(vendor: Vendor): void;
  onMood(mood: Mood): void;
  onRest(): void;
  onNap(): void;
  /** Everything from the beginning: all four at rest, nothing playing, no helpers. */
  onAgain(): void;
  /** How many helpers the picked character has around it, and what to do when the person asks for another number of them. */
  helpers: number;
  onHelpers(count: number): void;
  onPause(): void;
  onGoOn(): void;
  onStepOn(): void;
  onReplay(): void;
};

/** Which part of the panel a button sits in. */
export type ActionGroup = 'panel' | 'vendor' | 'run' | 'quota' | 'lead' | 'helper' | 'mood' | 'rest' | 'leisure' | 'play';

/**
 * One button of the panel: what it says, whether it can be pressed, whether it is the picked one (null: it is not a
 * choice), and what pressing it does. `said` is its name where the words on it are those of another button of the
 * panel too: the name begins with those words.
 */
export type Action = {
  readonly key: string;
  readonly group: ActionGroup;
  readonly label: string;
  readonly said?: string;
  readonly disabled: boolean;
  readonly pressed: boolean | null;
  readonly press: () => void;
};

/** The numbers the allowance can be set to with one press. */
const QUOTA_QUICK = [100, 80, 30, 0] as const;

const button = (key: string, group: ActionGroup, label: string, press: () => void, disabled = false, pressed: boolean | null = null): Action => ({ key, group, label, disabled, pressed, press });

/** A button for each thing the picked character can do in its free time, alone and then with another, as the room calls it. None before the room is there. */
function leisureActions(vendor: Vendor): readonly Action[] {
  const seen = leisureLink.seen();
  if (seen === null) return [];
  return [...ALONE, ...TOGETHER].filter((thing) => thing !== 'watch' || mayHaveTelevision(seen.room)).map((thing) => button(`leisure:${thing}`, 'leisure', labelFor(thing, seen.room), () => leisureLink.ask(vendor, thing)));
}

/** Every button of the panel as it is now, in the order they are shown: the one place that says what each button does. */
export function actionsOf(props: TryoutPanelProps): readonly Action[] {
  const { playing } = props;
  const play: Action[] = [];
  if (playing !== null) {
    if (!playing.over) {
      play.push(playing.paused ? button('go-on', 'play', tr`繼續`, props.onGoOn) : button('pause', 'play', tr`暫停`, props.onPause));
      play.push(button('step-on', 'play', tr`下一步`, props.onStepOn));
    }
    play.push(button('replay', 'play', tr`重播`, props.onReplay));
  }
  return [
    button('fold', 'panel', tr`收起`, () => props.onOpen(false)),
    ...VENDORS.map((vendor) => button(`vendor:${vendor}`, 'vendor', NAMES[vendor], () => props.onVendor(vendor), false, vendor === props.vendor)),
    ...RUNS.map((run) => button(`run:${run.id}`, 'run', run.name, () => props.onRun(run.id))),
    ...QUOTA_QUICK.map((left) => button(`quota:${left}`, 'quota', `${left}%`, () => props.onQuota(left))),
    // The same four names as 「選角色」 above: read out, each of these says what it is for.
    ...VENDORS.map((vendor) => ({ ...button(`lead:${vendor}`, 'lead', NAMES[vendor], () => props.onLead(vendor), false, vendor === props.lead), said: tr`${NAMES[vendor]} 當主控` })),
    button('helpers:more', 'helper', tr`多一個`, () => props.onHelpers(props.helpers + 1), props.helpers >= HELPERS_MOST),
    button('helpers:fewer', 'helper', tr`少一個`, () => props.onHelpers(props.helpers - 1), props.helpers <= 0),
    button('helpers:swarm', 'helper', tr`一群（${HELPERS_MOST} 個）`, () => props.onHelpers(HELPERS_MOST), props.helpers >= HELPERS_MOST),
    button('helpers:none', 'helper', tr`都收工`, () => props.onHelpers(0), props.helpers <= 0),
    ...MOODS.map((mood) => button(`mood:${mood}`, 'mood', MOOD_SHOWS[mood].text, () => props.onMood(mood))),
    button('rest', 'rest', tr`坐著休息`, props.onRest),
    button('nap', 'rest', tr`打瞌睡`, props.onNap),
    button('again', 'rest', tr`全部重來`, props.onAgain),
    ...leisureActions(props.vendor),
    ...play,
  ];
}

/** One button from its action, in the app's plain button look. */
function ActionButton({ action }: { action: Action }) {
  return (
    <button type="button" className="btn btn-plain tryout-button" disabled={action.disabled} aria-pressed={action.pressed ?? undefined} aria-label={action.said} onClick={action.press}>
      {action.label}
    </button>
  );
}

/** A titled part of the panel holding the buttons of one group, and above them anything else the part has. */
function Part({ title, actions, children }: { title: string; actions: readonly Action[]; children?: React.ReactNode }) {
  return (
    <section className="tryout-part">
      <h3 className="tryout-part-title">{title}</h3>
      {children}
      <div className="tryout-buttons">
        {actions.map((action) => (
          <ActionButton key={action.key} action={action} />
        ))}
      </div>
    </section>
  );
}

/** What the picked character can do in its free time, and why it could not do what was asked for last. It follows the room by itself: its words are each room's own. */
function Leisure({ vendor }: { vendor: Vendor }) {
  const refused = useSyncExternalStore(leisureLink.watch, leisureLink.seen, leisureLink.seen)?.refused ?? null;
  return (
    <Part title={tr`閒暇`} actions={leisureActions(vendor)}>
      <p className="tryout-refused" role="status">
        {refused?.vendor === vendor ? tr`${NAMES[vendor]}：${refused.why}` : ''}
      </p>
    </Part>
  );
}

/** The play being shown: its steps, the ones done and the one coming next marked, and the buttons that steer it. */
function Playing({ playing, actions }: { playing: TryoutPanelProps['playing']; actions: readonly Action[] }) {
  const list = useRef<HTMLOListElement>(null);
  // The step at hand: the one that comes next, or the last one when the play is over.
  const at = playing === null ? -1 : playing.over ? playing.steps.length - 1 : playing.done + 1;
  // It stays in sight when the list is too long for its place and scrolls in itself.
  useLayoutEffect(() => {
    const ol = list.current;
    const step = ol?.children[at];
    if (!ol || step === undefined) return;
    const [box, row] = [ol.getBoundingClientRect(), step.getBoundingClientRect()];
    if (row.top < box.top) ol.scrollTop += row.top - box.top;
    else if (row.bottom > box.bottom) ol.scrollTop += row.bottom - box.bottom;
  }, [at, playing?.name]);
  if (playing === null) return <p className="tryout-empty">{tr`還沒有播放`}</p>;
  const next = playing.over ? -1 : playing.done + 1;
  return (
    <>
      <p className="tryout-play-name">{playing.name}</p>
      <ol className="tryout-steps" ref={list} aria-label={tr`播放的步驟`}>
        {playing.steps.map((step, index) => {
          const done = index <= playing.done;
          return (
            <li key={index} className={`tryout-step${done ? ' tryout-step-done' : ''}${index === next ? ' tryout-step-next' : ''}`} aria-current={index === next ? 'step' : undefined}>
              <span className="tryout-step-mark" aria-hidden="true">{done ? '✓' : index === next ? '▶' : '・'}</span>
              {done && <span className="tryout-hidden">{tr`做完了：`}</span>}
              {step.label}
            </li>
          );
        })}
      </ol>
      <div className="tryout-buttons">
        {actions.map((action) => (
          <ActionButton key={action.key} action={action} />
        ))}
      </div>
    </>
  );
}

/** The panel, drawn from `actionsOf`, filling the drawer it is put in and scrolling inside it. */
export function TryoutPanel(props: TryoutPanelProps): React.JSX.Element {
  const actions = actionsOf(props);
  const of = (group: ActionGroup) => actions.filter((action) => action.group === group);
  return (
    <aside className="tryout-panel" aria-label={tr`試玩`}>
      <header className="tryout-head">
        <div>
          <h2 className="tryout-title">{tr`試玩`}</h2>
          <p className="tryout-note">{tr`不會真的執行工作或消耗額度`}</p>
        </div>
        {of('panel').map((action) => (
          <ActionButton key={action.key} action={action} />
        ))}
      </header>
      <Part title={tr`選角色`} actions={of('vendor')} />
      <Part title={tr`整段工作`} actions={of('run')} />
      <Part title={tr`額度（示範）`} actions={of('quota')}>
        <div className="tryout-quota">
          <input
            type="range"
            className="tryout-quota-slider"
            min={0}
            max={100}
            step={5}
            value={props.quota}
            aria-label={tr`${NAMES[props.vendor]} 的剩餘額度`}
            onChange={(event) => props.onQuota(Number(event.currentTarget.value))}
          />
          <span className="tryout-quota-left">{`${props.quota}%`}</span>
        </div>
      </Part>
      <Part title={tr`主控（示範）`} actions={of('lead')} />
      <Part title={tr`子代理（現在 ${props.helpers} 個）`} actions={of('helper')} />
      <Part title={tr`單一表情`} actions={of('mood')} />
      <Part title={tr`休息`} actions={of('rest')} />
      <Leisure vendor={props.vendor} />
      <section className="tryout-part tryout-playing">
        <h3 className="tryout-part-title">{tr`正在播放`}</h3>
        <Playing playing={props.playing} actions={of('play')} />
      </section>
    </aside>
  );
}
