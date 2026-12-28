import type { Seat } from '../contracts/board.ts';
import { plainBlock, PUT_MOST, PUTS_MOST, TOPIC_MOST, TURNS_EACH, type Conclusion } from '../contracts/chat.ts';
import { talkOf, voicesOf } from '../domain/board.ts';
import { conclusionFrom } from '../domain/conclusion.ts';
import type { Spoke } from '../domain/left-meeting.ts';
import { agrees, concludedWords, firstTask, nobodyCameWords, nobodyToAskWords, noSecondWords, noTopicWords, notYetWords, nothingToConcludeWords, oneTalkWords, opinionsWords, talkedEnoughWords, talkedWords, talkingWords, turnTask, type Opinion, type Word } from '../domain/talk-words.ts';
import { noTurnWords, stoppedWords } from '../domain/team-words.ts';
import type { Later, Told } from './bridge.ts';
import { field, type Chair, type Job, type Lead, type TalkNews, type Team } from './team.ts';
import { wake, waitFor, type Awaited } from './waiting.ts';

/**
 * The table at which a question is talked over (「一起討論」), one for each turn. Those who speak are jobs of the team, all
 * begun at once, and none is told what the others say; when the last of them is ready, or is waited for no longer, what
 * they said goes to the leading model, which puts it together. Either the leading model begins it with a tool, or the
 * person has called them together, and then its answer to them begins only when all have spoken.
 *
 * They may also talk it over with one another (`converse`): in a meeting where the person wants that, and in one the
 * leading model began where the board has it so and they do not agree. Then they speak one at a time, each having heard
 * all that was said, until all would sign the same answer, or each has had its turns. The person can put in a word.
 */

/** So many questions are talked over in one turn at the most: each costs the allowances of several. */
export const TALKS_MOST = 3;
const BACKGROUND_MOST = 20_000;

export type About = { readonly background: string; readonly how: string };
/** What there is of one who has spoken: also of one heard under another who led. */
type Heard = Pick<Job, 'now' | 'passedOver' | 'state' | 'answer' | 'told' | 'tried'>;
type Voice = { readonly ask: string; readonly round: number; readonly seat: Seat; job: Job | null; /** Where it sits, for as long as it may be asked to speak again. */ readonly chair?: Chair; /** How much of what the person put in it was told. */ readonly puts: number; /** It spoke before another one came to lead the meeting. */ readonly before?: Heard };
/** One who talks it over with the others. `there`: it still can. `more`: so many times it is still asked to speak. */
type Sitter = { readonly seat: Seat; readonly chair: Chair; there: boolean; more: number };
/** Their talk with one another: whose turn it was last, and who agrees since somebody last left something open. */
type Talking = { readonly sitters: readonly Sitter[]; at: number; readonly agreed: Set<Sitter> };
type Put = NonNullable<TalkNews['puts']>[number];
/** What was said in a meeting that another one led till then, and the seat it is told by now. */
export type SpokeAs = Spoke & { readonly seat: Seat };
type Talk = Awaited & {
  readonly meeting: boolean;
  readonly topic: string;
  readonly background: string;
  /** They answer one another: `at-once` when each has spoken by itself, `differ` only where they do not agree and the board has it so, `on` once they do. */
  mutual: 'no' | 'differ' | 'at-once' | 'on';
  talking: Talking | null;
  puts: Put[];
  /** The person waits for them no longer. */
  hurried: boolean;
  /** The person called it on a question of their own: an answer to it follows the conclusion. */
  readonly whole: boolean;
  state: TalkNews['state'];
  readonly voices: Voice[];
};
const heardOf = ({ job, before }: Voice): Heard | null => before ?? job;

export type TableParts = {
  readonly team: Pick<Team, 'begin' | 'stop' | 'leave'>;
  readonly lead: Lead;
  newId(): string;
  readonly later: Later;
  tell(news: TalkNews): void;
  /** Programs of this turn that were ended and may still be running for a moment. */
  leaving(gone: Promise<void>): void;
};

export type Table = {
  discuss(args: unknown, slice: number, signal: AbortSignal): Promise<Told>;
  conclude(args: unknown, slice: number, signal: AbortSignal): Promise<Told>;
  /** Waits on with a ticket of this table; null: it is none. */
  wait(ticket: string, slice: number, signal: AbortSignal): Promise<Told> | null;
  /**
   * The person's own call: what those in `seats` said, for the leading one; null when none of them could say anything, or
   * it was stopped. `about`: what they are told of the matter, and how they are to answer. `mutual`: they answer one
   * another. `left`: another one led it till now, and this is what was said in it: only `seats` are still asked what they think.
   */
  meet(topic: string, seats: readonly Seat[], more?: { readonly about?: About | undefined; readonly mutual?: boolean; readonly left?: { readonly spoke: readonly SpokeAs[]; readonly mutual: boolean; readonly over: boolean; readonly puts: readonly Put[] } }): Promise<string | null>;
  /** The person puts in a word while they talk it over; whether anybody will still hear it. */
  putIn(text: string): boolean;
  /** Those who still think are waited for no longer, once somebody is ready. */
  enough(): void;
  /** The turn is over; `whole`: it ended by itself. To be called before its jobs are stopped. */
  close(whole: boolean): void;
};

const failed = (text: string): Told => ({ text, failed: true });

export function createTable({ team, lead, newId, later, tell, leaving }: TableParts): Table {
  /** The one under way: also while the leading model puts it together. */
  let talk: Talk | null = null;
  let begun = 0;

  const say = (of: Talk, conclusion: Conclusion | null = null): void =>
    tell({ type: 'discussion', talk: of.id, meeting: of.meeting, topic: of.topic, state: of.state, voices: of.voices.map(({ ask, round }) => ({ ask, round })), ...((of.mutual === 'on' || of.mutual === 'at-once') && { mutual: true as const, puts: [...of.puts] }), conclusion });

  const hasSpoken = (voice: Voice): boolean => heardOf(voice)?.state === 'done';
  /** What one said, or that it did not. */
  const opinionOf = (voice: Voice): Opinion | null => {
    const heard = heardOf(voice);
    return heard === null ? null : { seatName: voice.seat.name, by: heard.now, over: heard.passedOver, text: heard.state === 'done' ? (heard.answer ?? '') : null, waited: heard.state !== 'stopped' };
  };
  const opinionsOf = (voices: readonly Voice[]): Opinion[] => voices.flatMap((voice) => opinionOf(voice) ?? []);
  /** What each said by itself; where they did not answer one another, all there is of a meeting that another one goes on with is that. */
  const first = (of: Talk): readonly Voice[] => (of.mutual === 'on' ? of.voices.filter(({ round }) => round === 1) : of.voices);
  /** All that was said since, in its order, with what the person put in. */
  function since(of: Talk): Word[] {
    const own = first(of);
    const words: Word[] = [];
    const putAfter = (after: (ask: string) => boolean): void => void words.push(...of.puts.filter((put) => after(put.after)).map(({ text }): Word => ({ is: 'put', text })));
    // Of one that came after a call nobody told of, it is not known when: it is heard with what was said first.
    putAfter((ask) => own.some((voice) => voice.ask === ask) || !of.voices.some((voice) => voice.ask === ask));
    for (const voice of of.voices) {
      if (own.includes(voice)) continue;
      const opinion = hasSpoken(voice) ? opinionOf(voice) : null;
      if (opinion !== null) words.push({ is: 'said', opinion });
      putAfter((ask) => ask === voice.ask);
    }
    return words;
  }

  /** Nobody is asked to speak again: the programs that waited for that may go. */
  const rise = (of: Talk): void => {
    const chairs = of.voices.flatMap(({ chair }) => chair ?? []);
    if (chairs.length > 0) leaving(team.leave(chairs));
  };

  /** What they said goes to the leading one. */
  function sum(of: Talk): void {
    const said = since(of);
    // Those who do not agree can still be asked to talk it over, where the board has it so.
    if (of.mutual !== 'differ' || of.hurried) rise(of);
    of.state = 'summing';
    // The leading one has what each said first already, where it was the one that had them talk it over.
    of.told = { text: said.length > 0 ? talkedWords(opinionsOf(first(of)), said, of.whole) : of.mutual === 'on' && !of.meeting ? noSecondWords : opinionsWords(opinionsOf(first(of)), of.whole), failed: false };
    say(of);
    wake(of);
  }

  /** All have spoken by themselves, or will not. */
  function gather(of: Talk): void {
    if (of !== talk || of.state !== 'talking' || of.voices.some((voice) => (heardOf(voice)?.told ?? null) === null)) return;
    if (!of.voices.some(hasSpoken)) {
      of.state = 'nobody';
      of.told = failed(nobodyCameWords(opinionsOf(of.voices)));
      talk = null;
      rise(of);
      say(of);
      return wake(of);
    }
    if (of.mutual === 'at-once' && !of.hurried && of.voices.filter(hasSpoken).length > 1) return converse(of);
    // What the person put in is still told.
    if (of.mutual === 'at-once') of.mutual = of.puts.length > 0 ? 'on' : 'no';
    sum(of);
  }

  /** Has one speak. All that is known of the talk is told before anything of the one who speaks in it. */
  function ask(of: Talk, voices: readonly Voice[], taskOf: (voice: Voice) => string, then: () => void): void {
    of.voices.push(...voices);
    of.state = 'talking';
    of.told = null;
    of.heard = false;
    say(of);
    for (const voice of voices) {
      const job = team.begin(lead, voice.seat, taskOf(voice), voice.ask, voice.chair);
      if (job === null) continue;
      voice.job = job;
      if (job.told === null) job.waiters.add(then);
    }
    then();
  }

  /** They answer one another from here on: those who have spoken, each as the very one it was. */
  function converse(of: Talk): void {
    const sitters = of.voices.filter(hasSpoken).map((voice): Sitter => {
      const { seat, job } = voice;
      return { seat: { ...seat, picks: job === null ? [heardOf(voice)!.now] : [job.picks[job.tried - 1]!] }, chair: voice.chair ?? { kept: null, left: false }, there: true, more: TURNS_EACH };
    });
    of.mutual = 'on';
    of.talking = { sitters, at: -1, agreed: new Set() };
    of.puts = of.puts.map(({ text }) => ({ after: of.voices.at(-1)!.ask, text }));
    turn(of, of.talking);
  }

  /** The next one speaks, or it is enough: all would sign the same answer, or nobody is left to answer another. */
  function turn(of: Talk, on: Talking): void {
    const { sitters, agreed } = on;
    const there = sitters.filter((one) => one.there);
    if (of.hurried || there.length < 2 || there.every((one) => agreed.has(one))) return sum(of);
    do on.at = (on.at + 1) % sitters.length;
    while (!sitters[on.at]!.there);
    const now = sitters[on.at]!;
    if (now.more === 0) return sum(of);
    const round = 2 + Math.floor(of.voices.filter((voice) => voice.round > 1).length / sitters.length);
    now.more -= 1;
    const voice: Voice = { ask: newId(), round, seat: now.seat, job: null, chair: now.chair, puts: of.puts.length };
    // Whoever would make it unanimous looks for what speaks against it.
    const tests = there.every((one) => one === now || agreed.has(one));
    let isOver = false;
    const over = (): void => {
      const heard = heardOf(voice);
      if (isOver || of !== talk || of.state !== 'talking' || heard === null || heard.told === null) return;
      isOver = true;
      if (heard.state !== 'done') now.there = false;
      else if (agrees(heard.answer ?? '')) {
        // It has not heard what was put in while it spoke.
        if (voice.puts === of.puts.length) agreed.add(now);
      } else agreed.clear();
      turn(of, on);
    };
    ask(of, [voice], () => turnTask({ topic: of.topic, background: of.background, first: opinionsOf(first(of)), talk: since(of), own: { seatName: now.seat.name, by: now.seat.picks[0]! }, tests }), over);
  }

  function begin(topic: string, background: string, meeting: boolean, seats: readonly Seat[], { about, mutual = false, left }: NonNullable<Parameters<Table['meet']>[2]> = {}): Talk {
    begun += 1;
    const [before, puts] = [left?.spoke ?? [], left?.puts ?? []];
    // A meeting that was at each by itself when another one came to lead it is still to be talked over; one in which they had answered one another, or were waited for no longer, is not begun again.
    const asLeft = left?.over !== true ? 'at-once' : before.some(({ round }) => round > 1) || puts.length > 0 ? 'on' : 'no';
    const wants = !meeting ? (talkOf(lead.board())?.talk?.differ === 'again' ? 'differ' : 'no') : about !== undefined || !(left?.mutual ?? mutual) ? 'no' : asLeft;
    const of: Talk = { id: newId(), meeting, topic: plainBlock(topic).trim().slice(0, TOPIC_MOST), background, mutual: seats.length + before.length > 1 || puts.length > 0 ? wants : 'no', talking: null, puts: [...puts], hurried: false, whole: meeting && about === undefined, state: 'talking', voices: [], told: null, heard: false, waiters: new Set() };
    talk = of;
    if (left !== undefined && left.spoke.length > 0) {
      const told = { text: '', failed: false };
      of.voices.push(...left.spoke.map(({ ask, round, seat, news: { vendor, model, effort, passedOver, answer } }): Voice => ({ ask, round, seat, job: null, puts: 0, before: { now: { vendor, model, effort }, passedOver: [...passedOver], state: 'done', answer, told, tried: 1 } })));
      say(of);
      // Their words are told once more: a turn is shown by what was told in it.
      for (const { ask, news: { seat, seatName, vendor, model, effort, state, passedOver, task, answer } } of left.spoke) lead.tell({ type: 'teammate', ask, seat, seatName, vendor, model, effort, state, passedOver, task, answer });
    }
    const stays = of.mutual === 'differ' || of.mutual === 'at-once';
    ask(of, seats.map((seat): Voice => ({ ask: newId(), round: 1, seat, job: null, puts: 0, ...(stays && { chair: { kept: null, left: false } }) })), () => firstTask(of.topic, of.background, about?.how), () => gather(of));
    return of;
  }

  const waits = (of: Talk, slice: number, signal: AbortSignal): Promise<Told> => waitFor(of, () => talkingWords(of.id), later, slice, signal);

  /** It is over, with what it came to where that is known. */
  function end(of: Talk, state: 'done' | 'stopped', conclusion: Conclusion | null = null): void {
    talk = null;
    of.state = state;
    rise(of);
    say(of, conclusion);
  }

  return {
    discuss: async (args, slice, signal) => {
      if (lead.jobs() === null) return failed(noTurnWords);
      const topic = plainBlock(field(args, 'topic')).trim().slice(0, TOPIC_MOST);
      if (topic === '') return failed(noTopicWords);
      if (talk !== null) {
        // The same asked again is the same discussion: a call can be given up and made again.
        if (talk.topic === topic) return waits(talk, slice, signal);
        if (talk.state === 'talking') return failed(oneTalkWords(talk.id));
        // It went on without putting the last one together: what each said stands there without it.
        end(talk, 'done');
      }
      const seats = voicesOf(lead.board());
      if (seats.length === 0) return failed(nobodyToAskWords);
      if (begun >= TALKS_MOST) return failed(talkedEnoughWords);
      return waits(begin(topic, plainBlock(field(args, 'background')).trim().slice(0, BACKGROUND_MOST), false, seats), slice, signal);
    },
    conclude: async (args, slice, signal) => {
      const of = talk;
      if (lead.jobs() === null) return failed(noTurnWords);
      if (of === null) return failed(nothingToConcludeWords);
      if (of.state === 'talking') return failed(notYetWords(of.id));
      const spoke = of.voices.filter(hasSpoken);
      const read = conclusionFrom(args, spoke.map((voice) => ({ vendor: heardOf(voice)!.now.vendor, seatName: voice.seat.name })));
      if (!read.ok) return failed(read.why);
      const { conclusion } = read;
      if (of.mutual === 'differ' && !of.hurried && conclusion.differ.length > 0 && spoke.length > 1) {
        converse(of);
        return waits(of, slice, signal);
      }
      end(of, 'done', conclusion);
      return { text: concludedWords(of.meeting, conclusion, of.whole), failed: false };
    },
    wait: (ticket, slice, signal) => (talk !== null && talk.id === ticket ? waits(talk, slice, signal) : null),
    meet: async (topic, seats, more = {}) => {
      const of = begin(topic, more.about?.background ?? '', true, seats, more);
      if (of.told === null) await new Promise<void>((resolve) => of.waiters.add(resolve));
      return of.state === 'summing' ? of.told!.text : null;
    },
    enough: () => {
      if (talk === null || talk.state !== 'talking' || !talk.voices.some(hasSpoken)) return;
      talk.hurried = true;
      leaving(team.stop(talk.voices.flatMap(({ job }) => (job === null || job.told !== null ? [] : [job]))));
    },
    putIn: (text) => {
      const words = plainBlock(text).trim().slice(0, PUT_MOST);
      if (words === '' || talk === null || talk.state !== 'talking' || talk.hurried || (talk.mutual !== 'on' && talk.mutual !== 'at-once') || talk.puts.length >= PUTS_MOST) return false;
      talk.puts.push({ after: talk.voices.at(-1)!.ask, text: words });
      const on = talk.talking;
      if (on !== null) {
        // Each is to answer it, whatever they had agreed on before.
        on.agreed.clear();
        for (const one of on.sitters) one.more = Math.max(one.more, 1);
      }
      say(talk);
      return true;
    },
    close: (whole) => {
      if (talk === null) return;
      const of = talk;
      end(of, whole && of.state === 'summing' ? 'done' : 'stopped');
      of.told ??= failed(stoppedWords);
      wake(of);
    },
  };
}
