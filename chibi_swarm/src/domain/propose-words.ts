import { VENDORS } from '../contracts/activity.ts';
import type { Seat } from '../contracts/board.ts';
import { canFill, isBlock, usable } from './board.ts';
import { DOES_MOST, NAME_MOST } from './board-edit.ts';
import { isOlder } from './model-order.ts';
import { personsLanguage, shortName } from './person-language.ts';
import { IN_PART_MOST, PARTS_MOST, PROPOSED_KINDS, type Around } from './proposal.ts';
import { ANNOTATIONS, CONCLUDE_TOOL, PROPOSE_TOOL, type ToolWords } from './team-tools.ts';
import { nameOf } from './who-words.ts';
import { tr } from '../words/tr.ts';

/**
 * What the models are told of proposing another division of the work (「請大家幫我排」), in English like all the app tells
 * them. The long part goes out only when a board is really to be proposed: the tool stands in every conversation.
 */

const string = { type: 'string' };
export const PROPOSE: ToolWords = {
  name: PROPOSE_TOOL,
  description: `Show the person another board (「分工板」): who of the AI models does which part of the work. Use it only when they ask how the work should be divided, or ask for a board or for changes to the one you proposed. Call it with nothing first: you are told what a board is made of, which models there are, and what the person has now. Then call it with the whole board. They look at it and keep it, or not: nothing is changed by the call.`,
  inputSchema: {
    type: 'object',
    properties: {
      name: string,
      for: string,
      parts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: string,
            does: string,
            seats: {
              type: 'array',
              items: {
                type: 'object',
                properties: { name: string, does: string, kind: { type: 'string', enum: PROPOSED_KINDS }, who: { type: 'array', items: { type: 'object', properties: { vendor: string, model: string, effort: string }, required: ['vendor'] } }, why: string },
                required: ['name', 'does', 'kind', 'who', 'why'],
              },
            },
          },
          required: ['name', 'does', 'seats'],
        },
      },
    },
  },
  annotations: ANNOTATIONS,
};

const KIND_WORDS: Readonly<Record<(typeof PROPOSED_KINDS)[number], string>> = {
  analysis: 'thinks a thing through, plans, sorts out; reads the project',
  design: 'works out how it is to be built or to look; reads the project',
  build: 'does the work itself, writes and changes files; with nobody in "who" the lead does it',
  test: 'tries it out and runs the checks; with nobody in "who" the lead does it',
  review: 'looks over what was made; reads the project',
  'review-high': 'the same for what matters most',
  'second-review': 'another pair of eyes after the first',
  debug: 'finds out why something does not work',
  google: 'looks things up on the net; does not see the project',
  x: 'looks up what people say on X; only grok sees X itself, the others search the net',
  read: 'reads many files or long ones and sums them up',
  picture: 'makes or changes pictures',
  video: 'makes short films out of pictures',
};

const seatNow = (one: Seat): string => `  - ${one.name} (${one.kind}): ${one.does}; ${one.picks.length === 0 ? 'the lead itself' : one.picks.map(nameOf).join(', then ')}${one.asks === true ? '; the person is asked before it begins' : ''}`;
/** The board the person has now, a line for each part and each seat. */
function boardNow(seats: readonly Seat[]): string {
  const under = (id: string): readonly Seat[] => seats.filter((one) => one.under === id);
  return seats
    .filter((one) => one.on && isBlock(one))
    .flatMap((part) => [`- ${part.name}: ${part.does}`, ...under(part.id).filter((one) => one.on).map(seatNow)])
    .join('\n');
}

/** The models of the four that can be used here now, without those a newer one has taken the place of. */
export const modelsNow = ({ vendors }: Pick<Around, 'vendors'>): string =>
  VENDORS.map((vendor) => {
    const state = vendors.find((one) => one.vendor === vendor);
    if (!usable(state)) return `- ${vendor}: cannot be used on this computer now, leave it out`;
    const models = state!.models.filter((one) => !isOlder(one.id, state!.models));
    return `- ${vendor}: ${models.length === 0 ? 'its usual model (name none)' : models.map((one) => (one.efforts.length === 0 ? one.id : `${one.id} (${one.efforts.join(', ')})`)).join('; ')}`;
  }).join('\n');

/** What a seat can be for, a line each, and who can do what not all of the four can. */
export const KINDS: string = PROPOSED_KINDS.map((kind) => `- ${kind}: ${KIND_WORDS[kind]}${VENDORS.every((vendor) => canFill(kind, vendor)) ? '' : `; only ${VENDORS.filter((vendor) => canFill(kind, vendor)).join(', ')} can`}`).join('\n');
/** What there is to know before one can say how the work should be divided: for those who are asked what they think of it. */
export const boardFacts = (around: Around): string =>
  [
    `The work of the AI models here goes by a board: under the one who leads there are parts, and in each part seats. A seat has a name, a kind, what it is called on for, and who fills it: first one model, then those that take over when it cannot. The lead talks to the person and calls on the seats; each call costs the allowance of whoever fills the seat, so a seat that is not needed is a waste. The lead and the block for discussions stay as they are.`,
    `The kinds of seats:\n${KINDS}`,
    `The models that can be used here:\n${modelsNow(around)}`,
    `The board the person has now:\n${boardNow(around.board.seats)}`,
  ].join('\n\n');

/** How the tool wants a board. */
const how = (): string =>
  [
    `Call ${PROPOSE_TOOL} with the whole board:`,
    `- "name": what the board is called, at most ${NAME_MOST} characters. "for": code, art, motion, ui, writing or research, where it is one of these; otherwise leave it out.`,
    `- "parts": two to four are enough, at most ${PARTS_MOST}. Each has a "name", what it "does" in a few words, and its "seats", at most ${IN_PART_MOST}.`,
    `- a seat: "name" (${shortName()}), "does" (what it is called on for, one line, at most ${DOES_MOST} characters), "kind", "who" (one who fills it, then one or two that take over, each {"vendor", "model", "effort"}; no model means its usual one, and "high" is for writing code, planning something large, looking for mistakes: anything else is as good at "medium", sooner done and cheaper), and "why" (one short sentence for the person: why this seat, and why this one fills it).`,
    '- Where something is made, let another than the one who made it look it over.',
    `- All words in ${personsLanguage()}, for somebody who does not write code; names of models as they are.`,
  ].join('\n');
export const proposeGuide = (around: Around): string => `${boardFacts(around)}\n\n${how()}`;

/** What each is asked at a meeting about the board, in place of the usual form. */
export const boardForm = (): string =>
  [
    'Answer once, in at most 200 words, in this form:',
    '- the first line: what matters most in dividing this work, in one sentence;',
    '- then each part with its seats, one short line for a seat: its name, what it is for, who fills it and why that one, who takes over;',
    '- then what of the present board is not needed for this work;',
    `- the last line: the biggest risk of it, beginning with 「${tr`最大的風險：`}」.`,
    `Say honestly where you yourself are the wrong one for a seat. Write it in ${personsLanguage()}: the person who will read it does not write code.`,
  ].join('\n');

/** What the leading one of such a meeting is told to do with what they said. */
export const boardMeetingWords = (around: Around): string =>
  `The person wants a board to come of this meeting. Before you call ${CONCLUDE_TOOL}, make one board of what they said and call ${PROPOSE_TOOL} with it. Then call ${CONCLUDE_TOOL}: "advice" says in one or two sentences what the board is good at, and "differ" has only what they really see differently, at most two things; the board goes the way you advise. The person sees both, so do not write the board out in words.\n\n${proposeGuide(around)}`;

export const proposedWords = (meeting: boolean): string =>
  `The person sees a card for it now and can look at the board, keep it, or ask for changes. Nothing is changed yet. ${meeting ? `Now call ${CONCLUDE_TOOL}.` : 'Say in one or two sentences what is different about it, and do not write the board out in words. When they want something changed, call this tool again with the whole board.'}`;
export const faultyWords = (faults: readonly string[]): string => `The person has not seen it: some things have to be put right first.\n${faults.map((one) => `- ${one}`).join('\n')}\nCall ${PROPOSE_TOOL} again with the whole board.`;
export const proposeFirstWords = `The person wants a board to come of this: call ${PROPOSE_TOOL} with it first, and then ${CONCLUDE_TOOL}.`;
