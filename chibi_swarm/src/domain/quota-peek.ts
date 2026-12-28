/**
 * Whether the list of allowances over the room is open from one moment to the next. Nothing in it is to be pressed, so
 * it opens by itself: a mouse resting on its folded faces opens it until the mouse has left, and the first time ever it
 * opens once by itself to show that it can, unless the person opened it first. Without a mouse a tap opens it and
 * another tap folds it. Nothing here keeps time: each state says how long it lasts, and the caller sends `time` when
 * that has gone by. Nothing here draws.
 */

/**
 * - `waiting`: folded, the first time ever, before it opens by itself to show that it can.
 * - `showing`: open by itself, that first time, for a while.
 * - `folded`: the faces alone. `resting`: the faces, a mouse resting on them, not yet long enough.
 * - `held`: the faces, a mouse on them with a button down (the floor dragged across it, a character carried over it, a
 *   press on it): it opens for nothing until the button is let go or the mouse has left.
 * - `open`: open, the mouse on it. `leaving`: open, the mouse gone, not yet long enough.
 * - `tapped`: open by a tap, until the next tap on it or anywhere else.
 */
export type QuotaShow = 'waiting' | 'showing' | 'folded' | 'held' | 'resting' | 'open' | 'leaving' | 'tapped';

/**
 * What can happen to the list.
 * - `over`: the pointer is on it; `mouse` false for a finger or a pen, `buttons` the buttons held down (someone
 *   dragging the floor or carrying a character across it holds one).
 * - `leave`: the pointer has gone from it.
 * - `press`: it was pressed; `mouse` as for `over`. `outside`: something else was pressed.
 * - `time`: the state's wait (`waitOf`) has gone by.
 */
export type QuotaEvent = { kind: 'over'; mouse: boolean; buttons: number } | { kind: 'press'; mouse: boolean } | { kind: 'leave' | 'outside' | 'time' };

/** How long a mouse rests on the faces before the list opens. */
export const REST_WAIT = 120;
/** How long the mouse may be away before the list folds. */
export const LEAVE_WAIT = 250;
/** The first time ever: how long after the list first appears it opens by itself, and how long it stays open. */
export const TEACH_WAIT = 800;
export const TEACH_SHOW = 2500;

/** How long each state lasts before `time` moves it on; null for a state that lasts until something happens. */
const WAITS: Readonly<Record<QuotaShow, number | null>> = {
  waiting: TEACH_WAIT,
  showing: TEACH_SHOW,
  folded: null,
  held: null,
  resting: REST_WAIT,
  open: null,
  leaving: LEAVE_WAIT,
  tapped: null,
};

/** How long `show` lasts before the caller sends `time`; null when it lasts until something else happens. */
export function waitOf(show: QuotaShow): number | null {
  return WAITS[show];
}

/**
 * The state the list starts in when it first appears, and goes back to when a mouse that was on it has gone without
 * opening it: the faces, and until it has once been open (`taught`) the wait for its first showing, begun again.
 */
export function quotaShowAt(taught: boolean): QuotaShow {
  return taught ? 'folded' : 'waiting';
}

/** Whether the list is drawn open (or on its way open), not folded to the faces. */
export function quotaOpen(show: QuotaShow): boolean {
  return show === 'showing' || show === 'open' || show === 'leaving' || show === 'tapped';
}

/** What it shows when the person turns reduced motion on: a first showing under way or awaited is over. */
export function quotaStilled(show: QuotaShow): QuotaShow {
  return show === 'waiting' || show === 'showing' ? 'folded' : show;
}

/** What the pointer coming over it, or moving on it, or letting a button go on it, brings. */
function overIt(show: QuotaShow, mouse: boolean, buttons: number, taught: boolean): QuotaShow {
  switch (show) {
    case 'waiting':
    case 'folded':
    case 'held':
    case 'resting':
      if (mouse) return buttons === 0 ? 'resting' : 'held';
      return show === 'resting' ? quotaShowAt(taught) : show;
    case 'showing':
      return mouse ? 'open' : show;
    case 'leaving':
      return 'open';
    default:
      return show;
  }
}

/** What a press on it brings: a mouse's holds it shut while it is folded; a finger's opens it, or folds it again. */
function pressed(show: QuotaShow, mouse: boolean): QuotaShow {
  if (!mouse) return show === 'tapped' ? 'folded' : 'tapped';
  return show === 'waiting' || show === 'folded' || show === 'resting' ? 'held' : show;
}

/** What the wait's end brings. */
function timeUp(show: QuotaShow, still: boolean): QuotaShow {
  switch (show) {
    case 'waiting':
      return still ? 'folded' : 'showing';
    case 'resting':
      return 'open';
    case 'showing':
    case 'leaving':
      return 'folded';
    default:
      return show;
  }
}

/**
 * What the list shows after `event`, from `show`. `still`: the person asked for reduced motion, so it never opens by
 * itself to show that it can. `taught`: it has been open once, by itself or by the person, so it never will again.
 */
export function quotaAfter(show: QuotaShow, event: QuotaEvent, still: boolean, taught: boolean): QuotaShow {
  switch (event.kind) {
    case 'over':
      return overIt(show, event.mouse, event.buttons, taught);
    case 'leave':
      return show === 'resting' || show === 'held' ? quotaShowAt(taught) : show === 'open' ? 'leaving' : show;
    case 'press':
      return pressed(show, event.mouse);
    case 'outside':
      return show === 'tapped' ? 'folded' : show;
    case 'time':
      return timeUp(show, still);
  }
}
