import type { ActivityEvent, Outcome, ToolKind, Vendor } from '../contracts/activity.ts';
import type { ChatEvent, ChatEventOf } from '../contracts/chat.ts';
import { plainId, taskLine } from '../contracts/plain-text.ts';
import { CALL_TEXTS, LIMIT_TEXT, MOOD_SHOWS } from './character.ts';
import { sendsHelper } from './tool-kind.ts';
import { tr } from '../words/tr.ts';

/**
 * What happens in a conversation of the app's chat as events of format 3, for the room. The one who leads is at its
 * own desk; a teammate it calls on works at the desk of the teammate's vendor, or beside the leading one when they are
 * of one vendor, as the helpers do that a model sends out by itself. Only what kind of thing is being done goes over to the room: the
 * sentences are the few written here, and nothing of what a model wrote, of a file or of a command is in them, but for
 * the few words by which it calls what a helper is to do (`does`).
 */

/** `allows`: the answers that let it go on. */
type Asked = { readonly by: string | null; readonly ask: NonNullable<ActivityEvent['ask']>; readonly allows: readonly string[] };
/** `tries`: how many models gave way before the one that does it now. */
type Mate = Pick<ChatEventOf<'teammate'>, 'ask' | 'vendor' | 'model' | 'seat'> & { readonly tries: number };

/** What has to be remembered of a conversation from one event to the next. */
export type Telling = {
  readonly chat: string;
  readonly vendor: Vendor;
  readonly project: { readonly key: string; readonly label: string } | null;
  readonly model: string | null;
  readonly vendorSession: string | null;
  /** The tool calls under way, with their tools' names. */
  readonly calls: ReadonlyMap<string, string | null>;
  /** What the person was asked and has not been closed, by its request. */
  readonly asks: ReadonlyMap<string, Asked>;
  /** The teammates at work, by the call that brought them. */
  readonly mates: ReadonlyMap<string, Mate>;
  /** The helpers a model sent out by itself, by whose call did it and which: two programs may count their calls alike. */
  readonly helpers: ReadonlyMap<string, Sent>;
  /** When the room last heard that the one who leads is still at it. */
  readonly aliveAt: number;
};

export const beginTelling = (of: Pick<Telling, 'chat' | 'vendor' | 'project' | 'model' | 'vendorSession'>): Telling => ({ ...of, calls: new Map(), asks: new Map(), mates: new Map(), helpers: new Map(), aliveAt: 0 });

/** Words of an answer come many times a second: the room hears of them no oftener than this. */
const ALIVE_EVERY = 5000;

const DOING: Readonly<Record<ToolKind, string>> = {
  read: MOOD_SHOWS.read.text,
  search: MOOD_SHOWS.find.text,
  web: MOOD_SHOWS.search.text,
  edit: MOOD_SHOWS.type.text,
  shell: MOOD_SHOWS.run.text,
  verify: MOOD_SHOWS.check.text,
  agent: MOOD_SHOWS.think.text,
  ask: MOOD_SHOWS.think.text,
  other: MOOD_SHOWS.think.text,
};

const TOOL_OUTCOME = { done: 'ok', failed: 'failed', cancelled: 'cancelled' } as const satisfies Record<string, Outcome>;
const MATE_OUTCOME = { done: 'ok', failed: 'failed', stopped: 'cancelled' } as const satisfies Record<string, Outcome>;

/** How a turn ended, and what is said of it. What the person stopped or refused is no failure; an answer that was cut short or not given is one, and so is a turn whose program went away in the middle of it: nobody knows how far it got. */
function turnOutcome(e: ChatEventOf<'turn-ended'>): { outcome: Outcome; summary: string } {
  switch (e.reason) {
    case 'completed':
      return { outcome: 'ok', summary: CALL_TEXTS.done };
    case 'stopped':
    case 'declined':
      return { outcome: 'cancelled', summary: tr`已經停下來了` };
    case 'interrupted':
      return { outcome: 'unknown', summary: tr`連線中斷了` };
    default:
      return e.trouble === 'no-quota' ? { outcome: 'rate-limited', summary: LIMIT_TEXT } : { outcome: 'failed', summary: MOOD_SHOWS.oops.text };
  }
}

/** The map with one more, or one less. */
const having = <K, V>(map: ReadonlyMap<K, V>, key: K, value: V): ReadonlyMap<K, V> => new Map(map).set(key, value);
const lacking = <K, V>(map: ReadonlyMap<K, V>, key: K): ReadonlyMap<K, V> => new Map([...map].filter(([other]) => other !== key));

/** A helper, and what it is to do, where that was said. */
type Sent = { readonly who: Who; readonly does: string | null };
/** What an event says of the one doing it. */
type Who = Pick<ActivityEvent, 'vendor' | 'owner' | 'model' | 'actor' | 'parent' | 'role' | 'seat' | 'job' | 'vendorSession' | 'turn'>;

const leadActor = (telling: Telling): string => `chat:${telling.chat}`;
const leading = (telling: Telling, turn: number | null): Who => ({
  vendor: telling.vendor,
  owner: null,
  model: telling.model,
  actor: leadActor(telling),
  parent: null,
  role: 'controller',
  seat: null,
  job: null,
  vendorSession: plainId(telling.vendorSession),
  turn: turn === null ? null : String(turn),
});
/** A teammate of the leading one's own vendor is a helper beside it; any other has a desk of its own. */
function helping(telling: Telling, mate: Mate): Who {
  const own = mate.vendor === telling.vendor;
  const id = plainId(mate.ask);
  return { vendor: mate.vendor, owner: own ? null : telling.vendor, model: mate.model, actor: `${leadActor(telling)}>${id}`, parent: leadActor(telling), role: own ? 'subagent' : 'delegate', seat: mate.seat, job: own ? null : id, vendorSession: null, turn: null };
}

/** Sent out by one that is beside another itself, it is beside that other too. */
const sentBy = (who: Who, call: string): Who => ({ ...who, model: null, actor: `${who.actor}>${call}`, parent: who.role === 'subagent' ? who.parent : who.actor, role: 'subagent', seat: null, job: null });
const callOf = (by: string | null, call: string | null): string => `${by ?? ''}>${call ?? ''}`;
/** Gemini's call is over as soon as its helper is out, and nothing is said when that comes back. It ends no turn before. */
const OUTLASTS_CALL = 'invoke_subagent';

/**
 * One event of a conversation as what the room hears of it (none, one, or more when somebody comes or goes with it),
 * and what is to be remembered. `seq` is the event's place among all the chat says, whatever the conversation. What a
 * vendor only sent again makes nothing, and so does what comes for a teammate that is not at work.
 */
export function fromChat(telling: Telling, e: ChatEvent, seq: number): { telling: Telling; events: ActivityEvent[] } {
  const none = { telling, events: [] };
  if (e.replay) return none;

  const event = (n: number, who: Who, more: Partial<ActivityEvent> & Pick<ActivityEvent, 'kind'>): ActivityEvent => ({
    v: 3,
    id: `chat:${e.chat}:${plainId(e.connection)}:${e.seq}#${n}`,
    source: 'chat',
    origin: 'chat',
    at: e.at,
    receivedAt: e.at,
    seq,
    project: telling.project,
    account: null,
    appSession: e.chat,
    tool: null,
    ask: null,
    outcome: null,
    passed: false,
    pending: null,
    summary: null,
    ...who,
    ...more,
  });
  const lead = leading(telling, e.turn);
  const whose = (by: string | null): Who | null => {
    if (by === null) return lead;
    const mate = telling.mates.get(by);
    return mate === undefined ? null : helping(telling, mate);
  };
  const comes = (n: number, { who, does }: Sent) => event(n, who, { kind: 'agent.start', summary: MOOD_SHOWS.think.text, ...(does !== null && { does }) });
  const goes = (n: number, { who }: Pick<Sent, 'who'>, outcome: Outcome) => event(n, who, { kind: 'agent.end', outcome });
  const asking = (request: string, by: string | null, ask: Asked['ask'], allows: readonly string[] = []) => {
    const who = whose(by);
    // Whoever is to be allowed to come is not there yet.
    const helper = telling.helpers.get(callOf(by, ask.call));
    return who === null ? none : { telling: { ...telling, asks: having(telling.asks, request, { by, ask, allows }) }, events: [event(0, who, { kind: 'ask.open', ask, summary: CALL_TEXTS.need }), ...(helper === undefined ? [] : [goes(1, helper, 'cancelled')])] };
  };

  switch (e.type) {
    case 'session':
      return { telling: { ...telling, model: e.model ?? telling.model, vendorSession: e.vendorSession ?? telling.vendorSession }, events: [] };
    case 'turn-started':
      return { telling, events: [event(0, lead, { kind: 'turn.start', summary: MOOD_SHOWS.think.text })] };
    case 'turn-ended':
      return {
        telling: { ...telling, calls: new Map(), asks: new Map(), helpers: new Map() },
        events: [...[...telling.helpers.values()].map((helper, n) => goes(n + 1, helper, e.reason === 'completed' ? 'ok' : 'cancelled')), event(0, lead, { kind: 'turn.end', ...turnOutcome(e), pending: [] })],
      };
    case 'message-started':
    case 'text':
    case 'thinking': {
      const at = Date.parse(e.at);
      return at - telling.aliveAt < ALIVE_EVERY ? none : { telling: { ...telling, aliveAt: at }, events: [event(0, lead, { kind: 'alive' })] };
    }
    case 'tool': {
      const who = whose(e.by);
      if (who === null) return none;
      const tool = { call: plainId(e.call), name: e.name, kind: e.kind, background: null, blocked: false };
      const sender = callOf(e.by, tool.call);
      const helper = telling.helpers.get(sender);
      if (e.status !== 'running') {
        const stays = helper === undefined || (e.status === 'done' && telling.calls.get(e.call) === OUTLASTS_CALL);
        const over = event(0, who, { kind: 'tool.end', tool, outcome: TOOL_OUTCOME[e.status], passed: e.passed, summary: MOOD_SHOWS.sum.text });
        return { telling: { ...telling, calls: lacking(telling.calls, e.call), ...(stays ? {} : { helpers: lacking(telling.helpers, sender) }) }, events: stays ? [over] : [goes(1, helper, TOOL_OUTCOME[e.status]), over] };
      }
      const sent = tool.call !== null && helper === undefined && sendsHelper(e.name) ? { who: sentBy(who, tool.call), does: e.sends ?? null } : null;
      const next = { ...telling, calls: having(telling.calls, e.call, e.name), ...(sent === null ? {} : { helpers: having(telling.helpers, sender, sent) }) };
      // More said of a call the person has still to allow: it has not gone on, and the request stands.
      if ([...telling.asks.values()].some((open) => open.by === e.by && open.ask.kind === 'approval' && open.ask.call !== null && open.ask.call === tool.call)) return { telling: next, events: [event(0, who, { kind: 'alive' })] };
      return { telling: next, events: [event(0, who, { kind: telling.calls.has(e.call) ? 'tool.update' : 'tool.start', tool, summary: DOING[e.kind] }), ...(sent === null ? [] : [comes(1, sent)])] };
    }
    case 'permission':
      return asking(e.request, e.by, { id: `ask:${plainId(e.request)}`, kind: 'approval', call: plainId(e.call), tool: e.call === null ? null : (telling.calls.get(e.call) ?? null), closed: null, notice: false }, e.options.filter((option) => option.kind.startsWith('allow')).map((option) => option.id));
    case 'question':
      return asking(e.request, e.by, { id: `ask:${plainId(e.request)}`, kind: 'question', call: null, tool: null, closed: null, notice: false });
    case 'permission-resolved':
    case 'question-resolved': {
      const open = telling.asks.get(e.request);
      const who = open === undefined ? null : whose(open.by);
      if (open === undefined || who === null) return none;
      const helper = e.type === 'permission-resolved' && e.option !== null && open.allows.includes(e.option) ? telling.helpers.get(callOf(open.by, open.ask.call)) : undefined;
      return { telling: { ...telling, asks: lacking(telling.asks, e.request) }, events: [event(0, who, { kind: 'ask.close', ask: { ...open.ask, closed: e.end === 'answered' ? 'answered' : 'cancelled' } }), ...(helper === undefined ? [] : [comes(1, helper)])] };
    }
    case 'teammate': {
      if (e.state === 'waiting') return none;
      const mate: Mate = { ask: e.ask, vendor: e.vendor, model: e.model, seat: e.seat, tries: e.passedOver.length };
      const before = telling.mates.get(e.ask);
      const asks = new Map([...telling.asks].filter(([, open]) => open.by !== e.ask));
      // With it go the helpers it has sent out itself.
      const own = helping(telling, before ?? mate);
      const left = [...telling.helpers.values()].filter((helper) => helper.who.actor.startsWith(`${own.actor}>`));
      const helpers = new Map([...telling.helpers].filter(([, helper]) => !left.includes(helper)));
      const leave = (outcome: Outcome) => left.map((helper, n) => goes(n + 2, helper, outcome === 'ok' ? 'ok' : 'cancelled'));
      if (e.state !== 'working') return { telling: { ...telling, asks, helpers, mates: lacking(telling.mates, e.ask) }, events: [...leave(MATE_OUTCOME[e.state]), goes(0, { who: own }, MATE_OUTCOME[e.state])] };
      const next = { ...telling, mates: having(telling.mates, e.ask, mate) };
      const who = helping(telling, mate);
      // Beside the leading one it is a helper, there for what its seat is for.
      const came: Sent = { who, does: who.role === 'subagent' ? taskLine(e.seatName) : null };
      if (before?.vendor === mate.vendor) {
        const still = event(0, helping(telling, mate), { kind: 'alive' });
        // Begun anew by another model of the same vendor: whoever the one before had sent out is not out for this one.
        return before.tries === mate.tries ? { telling: next, events: [still] } : { telling: { ...next, helpers }, events: [...leave('failed'), still] };
      }
      return before === undefined ? { telling: next, events: [comes(1, came)] } : { telling: { ...next, asks, helpers }, events: [...leave('failed'), goes(0, { who: own }, 'failed'), comes(1, came)] };
    }
    default:
      return none;
  }
}

/** What the room hears when a conversation is taken off this computer, or from the one who led it: nothing of it is at that desk any more. */
export const chatGone = (telling: Telling, at: string, seq: number): ActivityEvent => ({
  v: 3,
  id: `chat:${telling.chat}:gone#${seq}`,
  source: 'chat',
  origin: 'chat',
  at,
  receivedAt: at,
  seq,
  project: telling.project,
  account: null,
  appSession: telling.chat,
  kind: 'session.end',
  tool: null,
  ask: null,
  outcome: null,
  passed: false,
  pending: null,
  summary: null,
  ...leading(telling, null),
});
