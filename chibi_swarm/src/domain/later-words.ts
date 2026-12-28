import { LATER_WORDS_MOST, LATERS_MOST, REPEATS, type Later, type Laters, type Repeat } from '../contracts/later.ts';
import { wallTime } from './asked-later.ts';
import { personsLanguage } from './person-language.ts';
import { ANNOTATIONS, LATER_TOOL, type ToolWords } from './team-tools.ts';

/** What the leading model is told of having something said at another time, when the person asks for it in the chat, in English like all the app tells it. */

const string = { type: 'string' };
export const LATER: ToolWords = {
  name: LATER_TOOL,
  description: `Have something done in this conversation at another time, once or again and again (「每天早上九點整理一次」, 「一小時後提醒我」): the app sends you a message of the person's then. Also to change or take away what is arranged like that, and to see what is. Use it only when they ask for it, never of your own accord. Call it with nothing first: you are told what time it is now and what is arranged already. They see a card and press a button: nothing is arranged by the call.`,
  inputSchema: {
    type: 'object',
    properties: {
      arrange: {
        type: 'array',
        maxItems: LATERS_MOST,
        items: {
          type: 'object',
          properties: { message: string, every: { type: 'string', enum: REPEATS }, day: string, time: string, in_minutes: { type: 'integer', minimum: 1 } },
          required: ['message'],
        },
      },
      take_away: { type: 'array', maxItems: LATERS_MOST, items: string },
    },
  },
  annotations: ANNOTATIONS,
};

const EVERY: Readonly<Record<Repeat, string>> = { once: 'once', day: 'every day', weekdays: 'Monday to Friday', week: 'every week' };
const lineOf = ({ text, at, every }: Later): string => `${EVERY[every]}, ${every === 'once' ? '' : 'next on '}${wallTime(Date.parse(at))}: ${JSON.stringify(text.length > 200 ? `${text.slice(0, 200)}…` : text)}`;

/** What time it is, what is arranged, and how something is. */
export const laterGuide = (now: number, waits: readonly Later[]): string =>
  [
    `By the person's clock it is now ${wallTime(now)}.`,
    waits.length === 0 ? 'Nothing is arranged in this conversation.' : `Arranged in this conversation, each with its id:\n${waits.map((one) => `- "${one.id}": ${lineOf(one)}`).join('\n')}`,
    [
      `Call ${LATER_TOOL} with all they asked for. "arrange", at most ${LATERS_MOST}, each with:`,
      `- "message": what you are to be told then, as the person would write it to you, in ${personsLanguage()}: at most ${LATER_WORDS_MOST} characters, and whole in itself, for you may know nothing of today by then. For a reminder, that you are to remind them now, and of what.`,
      '- When: "in_minutes" from now; or "time" as HH:MM by the 24-hour clock, with "day" as YYYY-MM-DD where it is not simply the next time the clock says so.',
      '- "every": once (as when it is left out), day, weekdays (Monday to Friday), or week (on the day of the week of "day"). There is nothing in between: for twice a day arrange two.',
      '"take_away": the ids of those that are not to go out any more. To change one, take it away and arrange the new one in the same call.',
      'Only the newest card can be pressed: what is on an earlier one, is not arranged and is still wanted goes into this call as well.',
    ].join('\n'),
  ].join('\n\n');

export const laterShownWords = ({ puts, takes }: Laters): string =>
  [
    `The person sees a card now:\n${[...puts.map((one) => `- ${lineOf(one)}`), ...takes.map((one) => `- not any more: ${lineOf(one)}`)].join('\n')}`,
    'Is that the time they meant? If not, call the tool again with all of it: the new card takes the place of this one.',
    'Nothing is arranged until they press the button. Say so in one short sentence, and do not write out again what is on the card. Do nothing of it now.',
  ].join('\n');
export const laterFaultyWords = (now: number, faults: readonly string[]): string => `The person has not seen it: some things have to be put right first.\n${faults.map((one) => `- ${one}`).join('\n')}\nBy the person's clock it is now ${wallTime(now)}. Call ${LATER_TOOL} again with all of it.`;
