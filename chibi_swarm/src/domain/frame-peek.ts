/**
 * What the chat side shows from one moment to the next, beyond folded or not: its glide open and shut, and the peek,
 * where a mouse resting on the folded strip makes the chat spring out over the room until the pointer leaves, or until
 * a press or the keyboard makes it stay. Nothing here keeps time: each state says how long it lasts, and the caller
 * sends `time` when that has gone by. Nothing here draws.
 */

/**
 * - `folded`: the strip alone. `resting`: the strip, a mouse resting on it, not yet long enough.
 * - `peek`: the chat over the room, the pointer on it. `leaving`: the same, the pointer gone, not yet long enough.
 * - `away`: the chat over the room sliding back out, the pointer gone. `sent`: the same, sent away by Escape with the
 *   pointer still there. `dismissed`: the strip alone after `sent`: the pointer must leave it before it peeks again.
 * - `pinned`: the chat over the room, asked to stay, not yet unfolded. Where that does not follow, it goes on as a look.
 * - `settling`: unfolded from a peek: the chat stays where it is over the room while the room side glides under it.
 * - `opening` / `closing`: the side gliding to its unfolded / folded width, the chat inside it at its unfolded width.
 * - `open`: the chat side unfolded and still.
 */
export type ChatShow = 'folded' | 'resting' | 'peek' | 'leaving' | 'away' | 'sent' | 'dismissed' | 'pinned' | 'settling' | 'opening' | 'closing' | 'open';

/**
 * What can happen to the chat side.
 * - `over`: the pointer is on the strip or on the chat over the room; `mouse` false for a finger or a pen, `buttons`
 *   the buttons held down (someone carrying a character across the room's edge holds one).
 * - `leave`: the pointer has gone from both.
 * - `pin`: a press on the chat over the room, the keyboard's focus coming into it, or the strip clicked or pressed with
 *   Enter or Space: the chat is to stay.
 * - `escape`: Escape pressed. `fold` / `unfold`: the chat side was folded or unfolded, by whatever asked.
 * - `divider`: the divider is taken, by the pointer or the keys. `time`: the state's wait (`waitOf`) has gone by.
 */
export type ChatEvent =
  | { kind: 'over'; mouse: boolean; buttons: number }
  | { kind: 'leave' | 'pin' | 'escape' | 'fold' | 'unfold' | 'divider' | 'time' };

/** How long a mouse rests on the strip before the chat springs out. */
export const REST_WAIT = 120;
/** How long the pointer may be away before the chat slides back. */
export const LEAVE_WAIT = 250;
/** How long a chat that was asked to stay may wait for the side to be unfolded. */
export const PIN_WAIT = 400;
/** How long the chat takes to spring out over the room, and to slide back. */
export const PEEK_IN = 200;
export const PEEK_OUT = 160;
/** How long the chat side takes to glide open (with a little overshoot, a pop) and shut. */
export const GLIDE_OPEN = 240;
export const GLIDE_CLOSE = 180;

/** How long each state lasts before `time` moves it on; null for a state that lasts until something happens. */
const WAITS: Readonly<Record<ChatShow, number | null>> = {
  folded: null,
  resting: REST_WAIT,
  peek: null,
  leaving: LEAVE_WAIT,
  away: PEEK_OUT,
  sent: PEEK_OUT,
  dismissed: null,
  pinned: PIN_WAIT,
  settling: GLIDE_OPEN,
  opening: GLIDE_OPEN,
  closing: GLIDE_CLOSE,
  open: null,
};

/** How long `show` lasts before the caller sends `time`; null when it lasts until something else happens. */
export function waitOf(show: ChatShow): number | null {
  return WAITS[show];
}

/** The state the chat side starts in, at the first paint: no glide and no peek. */
export function chatShowAt(folded: boolean): ChatShow {
  return folded ? 'folded' : 'open';
}

/** The chat drawn over the room, at the right edge, as wide as it is unfolded: `in` where it is, `out` sliding back. */
export function overRoom(show: ChatShow): 'in' | 'out' | null {
  if (show === 'away' || show === 'sent') return 'out';
  return show === 'peek' || show === 'leaving' || show === 'pinned' || show === 'settling' ? 'in' : null;
}

/** The folded strip drawn (under the chat over the room, while that is drawn too and the side is still folded). */
export function stripShown(show: ChatShow): boolean {
  return show !== 'settling' && show !== 'opening' && show !== 'closing' && show !== 'open';
}

/** The chat's content drawn: everywhere but on the strip alone. */
export function chatShown(show: ChatShow): boolean {
  return show !== 'folded' && show !== 'resting' && show !== 'dismissed';
}

/**
 * The chat's content on its way out of sight (the side closing, or the chat sliding back from over the room): still
 * drawn, but nothing in it is to be pressed or to take the keyboard's focus, which would be lost when it goes.
 */
export function chatLeaving(show: ChatShow): boolean {
  return show === 'closing' || show === 'away' || show === 'sent';
}

/** How the side's width glides now, if it does: `pop` opening, `shut` closing, `settle` under the chat that stays. */
export function glideOf(show: ChatShow): 'pop' | 'shut' | 'settle' | null {
  return show === 'opening' ? 'pop' : show === 'closing' ? 'shut' : show === 'settling' ? 'settle' : null;
}

/** Unfolded already, or on the way. */
const unfolded = (show: ChatShow) => show === 'open' || show === 'opening' || show === 'settling';

/** Folded or unfolded by whatever asked: the glide, unless `still`; from the chat over the room, it stays where it is. */
function folding(show: ChatShow, fold: boolean, still: boolean): ChatShow {
  if (fold && show === 'pinned') return 'leaving';
  if (fold) return unfolded(show) ? (still ? 'folded' : 'closing') : show;
  if (unfolded(show)) return show;
  if (still) return 'open';
  return show === 'peek' || show === 'leaving' || show === 'pinned' ? 'settling' : 'opening';
}

/** What the wait's end brings. */
function timeUp(show: ChatShow, still: boolean): ChatShow {
  switch (show) {
    case 'resting':
      return 'peek';
    case 'pinned':
      return 'leaving';
    case 'leaving':
      return still ? 'folded' : 'away';
    case 'away':
    case 'closing':
      return 'folded';
    case 'sent':
      return 'dismissed';
    case 'opening':
    case 'settling':
      return 'open';
    default:
      return show;
  }
}

/**
 * What the chat side shows after `event`, from `show`. `still`: the person asked for reduced motion, so nothing glides
 * or slides: a glide or a slide back ends at once.
 */
export function chatAfter(show: ChatShow, event: ChatEvent, still: boolean): ChatShow {
  switch (event.kind) {
    case 'fold':
    case 'unfold':
      return folding(show, event.kind === 'fold', still);
    case 'over': {
      const ready = event.mouse && event.buttons === 0;
      if (show === 'folded') return ready ? 'resting' : show;
      if (show === 'resting') return ready ? show : 'folded';
      return show === 'leaving' ? 'peek' : show;
    }
    case 'leave':
      switch (show) {
        case 'resting':
        case 'dismissed':
          return 'folded';
        case 'peek':
          return 'leaving';
        case 'sent':
          return 'away';
        default:
          return show;
      }
    case 'pin':
      return show === 'peek' || show === 'leaving' ? 'pinned' : show;
    case 'escape':
      if (show === 'resting') return 'dismissed';
      if (show === 'peek') return still ? 'dismissed' : 'sent';
      if (show === 'leaving') return still ? 'folded' : 'away';
      return show;
    case 'divider':
      return show === 'opening' || show === 'settling' ? 'open' : show;
    case 'time':
      return timeUp(show, still);
  }
}
