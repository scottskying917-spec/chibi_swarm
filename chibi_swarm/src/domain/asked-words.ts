import { ADDED_MOST, ASKED_KINDS, ASKED_MOST } from '../contracts/better.ts';
import { SEATS_MOST, type Board, type Seat } from '../contracts/board.ts';
import { DOES_MOST, isOwn, NAME_MOST } from './board-edit.ts';
import { isBlock } from './board.ts';
import { personsLanguage } from './person-language.ts';
import { PROPOSED_KINDS, type Around } from './proposal.ts';
import { KINDS, modelsNow } from './propose-words.ts';
import { ANNOTATIONS, CHANGE_TOOL, JOBS_MOST, PROPOSE_TOOL, type ToolWords } from './team-tools.ts';
import { nameOf } from './who-words.ts';

/**
 * What the leading model is told of changing the board the person has, when they ask for it in the chat (「加三個測試的」),
 * in English like all the app tells it. The long part goes out only when something is to be changed: the tool stands in
 * every conversation.
 */

const string = { type: 'string' };
export const CHANGE: ToolWords = {
  name: CHANGE_TOOL,
  description: `Change the board the person has (「分工板」) the way they ask for: more seats (several testers at once, say) or one less, another model or another effort for a seat, who takes over, what a seat is called on for, whether they are asked before it begins, on or off. Use it only when they want their board changed, never of your own accord. Call it with nothing first: you are told what is on the board and what can be changed. They see a card and press a button: nothing is changed by the call. It changes the board and nothing else.`,
  inputSchema: {
    type: 'object',
    properties: {
      changes: {
        type: 'array',
        maxItems: ASKED_MOST,
        items: {
          type: 'object',
          properties: {
            seat: string,
            is: { type: 'string', enum: ASKED_KINDS },
            kind: { type: 'string', enum: PROPOSED_KINDS },
            count: { type: 'integer', minimum: 1, maximum: ADDED_MOST },
            name: string,
            does: string,
            who: { type: 'array', items: { type: 'object', properties: { vendor: string, model: string, effort: string }, required: ['vendor'] } },
            why: string,
          },
          required: ['seat', 'is'],
        },
      },
    },
  },
  annotations: ANNOTATIONS,
};

function seatLine(seat: Seat): string {
  const marks = [seat.on ? '' : 'switched off', seat.asks === true ? 'the person is asked before it begins' : '', isOwn(seat) ? 'their own' : ''].filter((mark) => mark !== '');
  const who = isBlock(seat) ? '' : `; ${seat.picks.length === 0 ? 'the lead itself' : seat.picks.map(nameOf).join(', then ')}`;
  return `"${seat.id}" (${seat.name}), ${seat.kind === 'group' ? 'a part' : seat.kind}: ${seat.does}${who}${marks.length === 0 ? '' : ` [${marks.join('; ')}]`}`;
}
/** The whole board as it hangs together, a line for each, with what each is called by here. */
function treeOf({ seats }: Board, under: string | null = null, deep: number = 0): readonly string[] {
  return seats.filter((seat) => seat.under === under).flatMap((seat) => [`${'  '.repeat(deep)}- ${seatLine(seat)}`, ...treeOf({ seats } as Board, seat.id, deep + 1)]);
}

const WHAT = [
  `- add: new seats. "seat" is the part they go to, with a "kind"; or a seat they are to be like, which needs none: like the one that builds or tests they become helpers of it, like one who talks a question over they join that. "name", "does", and "count" (1 to ${ADDED_MOST}) where several do the same: they are numbered. "who" can be left out: they are filled like those beside them.`,
  '- who: who fills it, the whole row in order ("who": the first does it, the others take over). Also for another model or another effort. An empty list has the lead do it itself, which only building and testing can be;',
  `- does: what it is called on for ("does");`,
  '- ask, no-ask: the person is asked each time before it begins, or not any more;',
  '- on, off: a seat, or a part with all in it;',
  '- name, remove: called something else ("name"), or taken off. Only for those marked "their own"; any other is switched off.',
].join('\n');

/** What there is on the board, what can be changed of it, and how. */
export const askedGuide = ({ board, vendors }: Around): string =>
  [
    `The board the person has now. Each line: its id, its name, its kind, what it is called on for, and who fills it, then who takes over.\n${treeOf(board).join('\n')}`,
    `The kinds of seats:\n${KINDS}`,
    `The models that can be used here:\n${modelsNow({ vendors })}`,
    `What can be changed, each with "seat" and "is", at most ${ASKED_MOST} at once:\n${WHAT}`,
    [
      `Call ${CHANGE_TOOL} with all the changes they asked for, and none that they did not ask for.`,
      `- "name": at most ${NAME_MOST} characters. "does": one line, at most ${DOES_MOST} characters, that tells you when to call on it. "why": one short sentence for the person, only where there is something they would not think of themselves.`,
      `- At most ${JOBS_MOST} teammates are at work at once, the others wait. Those that test can be at it together, and so can those that only read or look things up; of those that build or make something one is at work at a time. A board has room for ${SEATS_MOST} seats, and has ${board.seats.length}. A seat costs nothing until it is called on.`,
      `- Who leads, how questions are talked over, and where things lie are the person's to change on the board itself: tell them so. For a whole new board use ${PROPOSE_TOOL}.`,
      `- All words in ${personsLanguage()}, for somebody who does not write code; names of models as they are.`,
    ].join('\n'),
  ].join('\n\n');

export const askedShownWords = 'The person sees a card with the changes now. Nothing is changed until they press the button, and then it counts from their next message on. Say so in one short sentence, do not write the changes out in words, and do not call on seats that are not there yet. If something is missing on it, call the tool again with all the changes: the new card takes the place of this one.';
export const askedFaultyWords = (faults: readonly string[]): string => `The person has not seen it: some things have to be put right first.\n${faults.map((one) => `- ${one}`).join('\n')}\nCall ${CHANGE_TOOL} again with all the changes. Where one cannot be made at all, leave it out and tell the person why.`;
