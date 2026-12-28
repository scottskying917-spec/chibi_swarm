import { CHANGE_KINDS, CHANGES_MOST } from '../contracts/better.ts';
import type { Board } from '../contracts/board.ts';
import { DOES_MOST } from './board-edit.ts';
import { canChange, changeWords, isTouched, SURE_ASKED, SURE_CHATS, UNUSED_CHATS, type Counted, type LastTime } from './better.ts';
import { personsLanguage } from './person-language.ts';
import type { Around } from './proposal.ts';
import { boardFacts } from './propose-words.ts';
import { isFew, type SeatTally, type Tally } from './tally.ts';
import { ANNOTATIONS, BETTER_TOOL, CONCLUDE_TOOL, type ToolWords } from './team-tools.ts';
import { WHY, type Why } from './who-words.ts';

/** What the models are told at a meeting over how the work could go better (「怎麼讓大家更有效率」), in English like all the app tells them. */

const string = { type: 'string' };
export const BETTER: ToolWords = {
  name: BETTER_TOOL,
  description: `Show the person a few changes to their board (「分工板」) that would make the work go better, each with a box to tick. Nothing is changed until they press the button. Use it at a meeting on how you could all work better, or when they ask for other changes than the ones you proposed there.`,
  inputSchema: {
    type: 'object',
    properties: {
      changes: {
        type: 'array',
        maxItems: CHANGES_MOST,
        items: {
          type: 'object',
          properties: {
            seat: string,
            is: { type: 'string', enum: CHANGE_KINDS },
            who: { type: 'object', properties: { vendor: string, model: string, effort: string }, required: ['vendor'] },
            does: string,
            why: string,
            against: { type: 'object', properties: { who: string, words: string }, required: ['who', 'words'] },
          },
          required: ['seat', 'is', 'why'],
        },
      },
    },
    required: ['changes'],
  },
  annotations: ANNOTATIONS,
};

const times = (count: number): string => (count === 1 ? 'once' : `${count} times`);
const inChats = (count: number): string => `in ${count} conversation${count === 1 ? '' : 's'}`;
function seatCounts({ seat, name, on, called, chats, done, failed, takenOver, why, stuck, asked, askedIn, agreed, otherwise }: SeatTally): string {
  const head = `- ${name} (${seat}${on ? '' : ', switched off'})`;
  if (called === 0 && asked === 0) return `${head}: never called on${otherwise === 0 ? '' : ` by this name, and ${times(otherwise)} by another: it was renamed, or that was another of their boards`}`;
  const reasons = Object.entries(why) as [Why, number][];
  // Neither done nor failed: the person stopped it or said no when they were asked, or the app ended while it was at work.
  const stopped = called - done - failed;
  return [
    `${head}: called on ${times(called)} ${inChats(chats)}, ${done} done, ${failed} not done`,
    ...(stopped > 0 ? [`stopped ${times(stopped)} before it was finished`] : []),
    ...(takenOver > 0 ? [`another had to take over ${times(takenOver)}`] : []),
    ...(reasons.length > 0 ? [`why somebody could not: ${reasons.map(([reason, count]) => `${WHY[reason]} (${count})`).join(', ')}`] : []),
    ...(stuck > 0 ? [`${times(stuck)} nobody was left because the allowance was used up`] : []),
    ...(asked > 0 ? [`the person was asked before it began ${times(asked)} ${inChats(askedIn)} and said yes ${times(agreed)}`] : []),
  ].join('; ');
}
/** Of the calls on what is not among the seats only the number is said: what those are called is not the models' to see. */
function countsOf(tally: Tally): string {
  const troubles = Object.entries(tally.troubles) as [Why, number][];
  const elsewhere = tally.calls - tally.seats.reduce((sum, { called }) => sum + called, 0);
  return [
    `${inChats(tally.chats).replace(/^i/, 'I')} there ${tally.turns === 1 ? 'was 1 turn' : `were ${tally.turns} turns`}; ${times(tally.talks)} a question was talked over, ${times(tally.meetings)} the person called a meeting.`,
    ...(troubles.length === 0 ? [] : [`The one who leads could not go on ${times(troubles.reduce((sum, [, count]) => sum + count, 0))}: ${troubles.map(([reason, count]) => `${WHY[reason]} (${count})`).join(', ')}.`]),
    ...tally.seats.map(seatCounts),
    ...(elsewhere === 0 ? [] : [`Besides, helpers of these seats or seats that are not on this board were called on ${times(elsewhere)}.`]),
  ].join('\n');
}

/** What was changed the last time, and what the counts are since then: whether it helped is to be said first. */
function sinceThen({ at, changes, seats, tally }: LastTime, board: Board): string {
  const touched = seats.filter((one) => isTouched(board, one)).map(({ was, now }) => (was ?? now)!.name);
  return [
    `On ${new Date(at).toISOString().slice(0, 10)} the person made these changes out of such a meeting: ${changes.map(changeWords).join('; ')}.${touched.length === 0 ? '' : ` They have changed ${touched.join(', ')} by hand since then.`} Say first whether it helped, going by the counts since that day:`,
    ...tally.seats.filter(({ seat }) => changes.some((one) => one.seat === seat)).map(seatCounts),
  ].join('\n');
}

const KINDS = [
  '- stand-in: one more takes over when those before it cannot ("who");',
  '- first: another fills the seat, and who did so far takes over ("who");',
  `- does: what the seat is called on for is said otherwise, so that the lead calls on it at the right time ("does", one line, at most ${DOES_MOST} characters);`,
  '- ask: the person is asked each time before it begins;',
  `- no-ask: they are not asked before it any more; only where they were asked at least ${SURE_ASKED} times in at least ${SURE_CHATS} conversations and always said yes;`,
  `- off: the seat is switched off, and can be switched on again; only where it was never called on in at least ${UNUSED_CHATS} conversations.`,
].join('\n');

/** What there is to know: the board, the counts, and what can be changed. */
export const betterFacts = (around: Around, { tally, last }: Counted): string =>
  [
    boardFacts(around),
    `How often things happened on this computer in the last 30 days, counted by the app. Nobody has read a conversation for it, and you do not see any. A count is not a judgement: that work was done does not say that it was good, and the same thing asked again counts twice. A seat that is on several of their boards by the same name is counted together.\n${countsOf(tally)}`,
    ...(isFew(tally) ? [`That is little to go by (${tally.chats} conversations, ${tally.calls} calls). Do not make more of it than it is: to change nothing yet can be the best answer.`] : []),
    ...(last === null ? [] : [sinceThen(last, around.board)]),
    `What can be changed, for these seats only (${around.board.seats.filter(canChange).map(({ id }) => id).join(', ')}):\n${KINDS}\nWho leads, how questions are talked over, and what the person has to allow (changing files, running commands) are theirs alone to change.`,
  ].join('\n\n');

export const betterForm = (): string =>
  [
    'Answer once, in at most 150 words, in this form:',
    '- the first line: what in the counts stands out most, with the number, in one sentence; or that nothing does;',
    `- then at most two of the changes, one line each: the seat, what is changed, and why by the counts;`,
    '- the last line: which change somebody might think of here that you would not make, and why not.',
    `Do not go by who is fast: hard work takes longer. Say honestly where another would be better than you. Write it in ${personsLanguage()}: the person who will read it does not write code.`,
  ].join('\n');

/** What the leading one of such a meeting is told to do with what they said. */
export const betterMeetingWords = (): string =>
  `The person wants changes to come of this meeting that they can tick. Before you call ${CONCLUDE_TOOL}, call ${BETTER_TOOL} with the one to three changes that help most, or with an empty list where nothing should be changed yet. For each: "seat" (its id), "is", "who" or "does" where that kind needs it, "why" (one short sentence for the person, by the counts), and "against" ({"who", "words"}) where one of them, or you, would rather not have it. Then call ${CONCLUDE_TOOL}: "advice" says in one or two sentences what the counts show, and "differ" stays empty, for what they do not agree on stands beside the change. All words in ${personsLanguage()}, for somebody who does not write code. The person sees both, so do not write the changes out in words.`;

export const betterShownWords = (meeting: boolean): string =>
  `The person sees a card with the changes now and can tick them. Nothing is changed yet. ${meeting ? `Now call ${CONCLUDE_TOOL}.` : 'Say in one sentence what is different now, and do not write the changes out in words.'}`;
export const betterFaultyWords = (faults: readonly string[]): string => `The person has not seen it: some things have to be put right first.\n${faults.map((one) => `- ${one}`).join('\n')}\nCall ${BETTER_TOOL} again with all the changes; leave out what cannot be put right.`;
export const betterFirstWords = `The person wants changes to come of this that they can tick: call ${BETTER_TOOL} first, with an empty list where nothing should be changed, and then ${CONCLUDE_TOOL}.`;
