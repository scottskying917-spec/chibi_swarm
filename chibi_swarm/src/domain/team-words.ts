import type { Vendor } from '../contracts/activity.ts';
import { accessOf, type Access, type Board, type Pick, type Seat, type SeatKind } from '../contracts/board.ts';
import { isBlock } from './board.ts';
import { nameOf, passed, type PassedOver, VENDOR_NAMES, WHY, type Why } from './who-words.ts';
import { CHANGE } from './asked-words.ts';
import { BETTER } from './better-words.ts';
import { LATER } from './later-words.ts';
import { tr } from '../words/tr.ts';
import { personsLanguage } from './person-language.ts';
import { PROPOSE } from './propose-words.ts';
import { talkTools, toldOfTalks } from './talk-words.ts';
import { ANNOTATIONS, ASK_TOOL, CHANGE_TOOL, LATER_TOOL, TEAM_SERVER, WAIT_TOOL, type ToolWords } from './team-tools.ts';

/**
 * What the models are told of the board, in English: who the leading model can call on and how, what a teammate is
 * there for, and what the leading one hears back. The person sees none of it. What a seat is called and what it is for
 * are the person's own words and go in as they stand.
 */

const isPart = (seat: Seat): boolean => seat.on && seat.kind !== 'controller' && seat.kind !== 'voice' && !isBlock(seat);
/** The seats the leading model can call on: switched on, with a model to fill them. The one who leads is none of them, and a group is no seat. */
export const seatsToCall = (board: Board): readonly Seat[] => board.seats.filter((seat) => isPart(seat) && seat.picks.length > 0);
/** The parts of the work that name no model: the leading one does them itself. */
const ownParts = (board: Board): readonly Seat[] => board.seats.filter((seat) => isPart(seat) && seat.picks.length === 0);

const MAY: Readonly<Record<Access, string>> = {
  write: 'can change files and run commands in the project; the person is asked to allow each one',
  read: 'can read the project, and cannot change files or run commands',
  search: 'looks things up on the net, and does not see the project: put everything it needs in the task',
};

/** One seat on one line: its id, what it is for, who fills it, whose helper it is, what it may do. */
function seatLine(board: Board, seat: Seat): string {
  const above = board.seats.find((other) => other.id === seat.under);
  const helps = above !== undefined && isPart(above) ? ` Helper of the seat "${above.id}".` : '';
  return `- "${seat.id}" (${seat.name}), for: ${seat.does}; filled by ${nameOf(seat.picks[0]!)}.${helps} It ${MAY[accessOf(seat.kind)]}.${seat.asks === true ? ' The person is asked each time before it begins.' : ''}`;
}

/** The tools as the board now has it. With nobody to call on there is still another time. `meets`: the person called some of the four together in this conversation. */
export function teamTools(board: Board, meets: boolean = false, betters: boolean = false): readonly ToolWords[] {
  const seats = seatsToCall(board);
  const talks = talkTools(board, meets);
  if (seats.length === 0 && talks.length === 0) return [LATER];
  const [ask, wait]: readonly [ToolWords, ToolWords] = [
    {
      name: ASK_TOOL,
      description: `Give a teammate a piece of work and get their answer. The seats:\n${seats.map((seat) => seatLine(board, seat)).join('\n')}\nA teammate knows nothing of this conversation: put all they need to know in the task. If the work takes long, you get a ticket: call ${WAIT_TOOL} with it. Several teammates can be asked at once.`,
      inputSchema: {
        type: 'object',
        properties: { seat: { type: 'string', enum: seats.map((seat) => seat.id), description: 'The seat to call on.' }, task: { type: 'string', description: 'What to do, with everything they need to know.' } },
        required: ['seat', 'task'],
        additionalProperties: false,
      },
      annotations: ANNOTATIONS,
    },
    {
      name: WAIT_TOOL,
      description: `Wait on for what was not finished when a tool of this server gave you a ticket. It starts no new work.`,
      inputSchema: { type: 'object', properties: { ticket: { type: 'string', description: 'The ticket you were given.' } }, required: ['ticket'], additionalProperties: false },
      annotations: ANNOTATIONS,
    },
  ];
  return [...(seats.length === 0 ? [] : [ask]), wait, ...talks, PROPOSE, CHANGE, ...(betters ? [BETTER] : []), LATER];
}

const language = (): string => `The person you talk to does not write code. Answer in ${personsLanguage()}, unless they write in another language.`;

/** The person sees pictures and films in the chat only where the words show them (`picturesOf` in `markdown.ts`), and nothing is fetched from the net for it. */
const SHOWS =
  'The person reads your words in a chat that shows pictures and plays films. To show one, write ![what it shows](its place) on a line of its own, where its place is the whole path of a png, jpeg, webp, gif, mp4 or webm file on this computer. Whenever the person wants to see a picture or a film, whether it was found or made, and by whom, show it this way; do not only say where it is, and do not say that the chat cannot show it. One from the net is not loaded from its address: first save it on this computer, in the folder "pictures" of the project unless the person says where.';

/** The person wants an answer, and not a team at work for it. */
const SMALL = 'A small question, or just talk, you answer yourself, at once and in few words: call on nobody, start no helper of your own, and look nothing up that you know.';

/** The rules a person has for their terminals are read here too, and many ask for a line on which model did what: in the chat that is on the screen already. */
const UNSIGNED =
  'The chat itself shows the person who leads, and which teammate did what with which model. So do not write who did the work or which model answered, and end with no line of that kind (such as 「這次全部由…完成，沒有用到其他模型」), also where a rule of theirs in CLAUDE.md, AGENTS.md or a skill asks for one: here the app does that for you. Name a teammate only where it matters to what you say, as when two of them do not agree.';

/** Without it a model takes 「加三個測試的 agent」 for work on the project, or sends for helpers of its own. */
const CHANGES = `When the person wants the team itself to be otherwise (more testers, say, or another model for a part), that is their board: call ${CHANGE_TOOL}. It is no file, and nothing you can change in another way.`;

/** Whatever a model has of its own for that is over with its program, and nobody is told. */
const LATERS = `When the person wants something done at another time, or again and again (「每天早上九點」, 「一小時後提醒我」), or wants to know, change or take away what is arranged like that, call ${LATER_TOOL} (server "${TEAM_SERVER}"). Nothing else you have does that here: a timer or a schedule of your own ends with your program, and so does a command that waits.`;

/** Seen on 2026-12-27: asked to look at two files, one put them on the screen with one command line, and the person was asked to allow it. */
const LOOKS =
  "Where you have tools of your own for reading and searching files, look at the project with those, and not with a command line: the person is asked to allow each command, and need not be asked for what only looks.";

/** Said besides to one that is started without what the project brings along (`own` of `AdapterStart`): its notes for the models are left out with the rest, and those are only words. */
export const OWN_SHUT =
  'This project brings settings of its own that act by themselves, and the person has not let them be used. So its settings, hooks, tool servers, skills and commands are not loaded, and neither is its CLAUDE.md: before you work on the project, read CLAUDE.md yourself if there is one. Do not try to get around this, and leave those settings as they are unless the person asks you to change them.';

/** Told besides where only one of the four can be used: the person may still speak of the others, whom they see in the room. */
const byItself = (alone: Vendor): string =>
  `Of the four AIs that can work here only ${VENDOR_NAMES[alone]} is set up on this computer, so nobody of another vendor can be called on: the work is yours, with the seats named above, if any. When the person asks for one of the others, or for something that takes several or that you have no tool for, say in a few words that it takes another AI, which they can set up on the page 「${tr`串接 AI`}」 of the menu. Do not bring it up by yourself.`;

/** What the leading model is told: its team, when it has one, and whom it talks to. `alone`: the only vendor that can be used. */
export function toldLead(board: Board, alone: Vendor | null = null): string {
  const seats = seatsToCall(board);
  const talks = toldOfTalks(board);
  const only = alone === null ? [] : [byItself(alone)];
  if (seats.length === 0) return [...only, SMALL, LOOKS, ...talks, ...(talks.length === 0 ? [] : [CHANGES]), LATERS, UNSIGNED, SHOWS, language()].join('\n');
  const own = ownParts(board);
  return [
    `You lead a small team. The person set up who does which part of the work. Call on a teammate with the tool ${ASK_TOOL} (server "${TEAM_SERVER}") when a piece of work belongs to their part:`,
    ...seats.map((seat) => seatLine(board, seat)),
    ...(own.length === 0 ? [] : [`These parts name no model and are yours to do yourself: ${own.map((seat) => `${seat.name} (${seat.does})`).join('; ')}.`]),
    ...only,
    SMALL,
    LOOKS,
    `Ask several teammates at once when their parts do not depend on each other; several that test can be at it together, each with a part of the tests of its own. When you get a ticket in place of an answer, call ${WAIT_TOOL} with it until the answer comes; do not ask again, and do not end your turn while a teammate is at work: their work would be stopped.`,
    'A teammate can be wrong: judge what they say.',
    ...talks,
    CHANGES,
    LATERS,
    UNSIGNED,
    SHOWS,
    language(),
  ].join('\n');
}

const TEAMMATE_MAY: Readonly<Record<Access, string>> = {
  write: 'You may change files in the project and run commands; the person may be asked to allow it.',
  read: 'Only read: do not change, create or delete any file, and run no commands: they are refused. Use your tools for reading and searching files.',
  search: 'Look it up on the net. You have no project files: do not look for any, and do not write any.',
};

/**
 * What those who make pictures and films are told besides: their tools keep what they make in a folder of their own, which
 * the person does not know of (seen with Gemini and Grok on 2026-12-24).
 */
const MAKES: Readonly<Partial<Record<SeatKind, string>>> = {
  picture: 'Make the picture with your own tool for making pictures, not with code. The tool keeps it in a folder of its own: copy it into the project, where the task says or else into the folder "pictures", under a name that says what it shows, and give its place in your answer. Look at it once yourself before you say that it is done. If the tool is missing or refuses, say exactly what it answered, and make nothing else in its place.',
  video: 'Make the film with your own tool for making films, not with code, as short as the task allows. The tool keeps it in a folder of its own: copy it into the project, where the task says or else into the folder "films", under a name that says what it shows, and give its place in your answer. If the tool is missing or refuses, say exactly what it answered, and make nothing else in its place.',
};

/** Several of those who test can be at work in the same project. */
const BESIDE =
  'Others may be testing in the same project at this moment. Change no file of the project itself unless the task says so: say what is wrong and where. Have what your tests write go where it is in nobody\'s way, such as a temporary folder, and stop only programs that you started yourself.';

/** Codex has no tool for reading but its commands: told to run none, by the app or by the task (2026-12-27), it read nothing at all. */
const CODEX_READS = 'Only read: do not change, create or delete any file. Run no commands, except ones that only read or search files: those you need, and may run also where the task says to run no commands.';

/** What a teammate of `vendor` is told: what its seat is for, whom it works for, and what it may do. */
export const toldTeammate = (seat: Seat, vendor: Vendor, access: Access = accessOf(seat.kind), tests: boolean = false): string =>
  [
    `You are a teammate in a small team, in the seat "${seat.name}": ${seat.does}`,
    'You work for another AI model that leads the team and gave you this task. Your last message goes back to it as your whole answer, so put everything it needs in that one message. You cannot ask questions: where something is not clear, choose, and say what you took for granted.',
    vendor === 'gpt' && access === 'read' ? CODEX_READS : TEAMMATE_MAY[access],
    ...(MAKES[seat.kind] === undefined ? [] : [MAKES[seat.kind]!]),
    ...(tests && access === 'write' ? [BESIDE] : []),
    // The person reads the words of some of them too, with their name on it (a meeting).
    'Do not write which model you are or who did the work, also where a rule in CLAUDE.md, AGENTS.md or a skill asks for a line on it: that is known.',
    'Answer in the language the task is written in.',
  ].join('\n');

/** The most of a teammate's answer the leading model is given, in characters. */
export const ANSWER_MOST = 60_000;
const cut = (text: string): string => (text.length <= ANSWER_MOST ? text : `${text.slice(0, ANSWER_MOST)}\n[The answer was longer and is cut here.]`);

/**
 * Whether two names are of one model, as far as they can tell: a vendor may write the day it was made behind a name, or
 * how hard it is to think, or call its newest of a kind by one word (`opus`). Only a clear difference counts.
 */
export function isSameModel(one: string, other: string): boolean {
  const bare = (name: string): string => name.toLowerCase().replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, '').replace(/-(?:low|medium|high)$/, '');
  const [a, b] = [bare(one), bare(other)];
  const isKindOf = (word: string, name: string): boolean => /^[a-z]+$/.test(word) && name.split('-').includes(word);
  return a === b || isKindOf(a, b) || isKindOf(b, a);
}

/** A teammate's finished work: who did it on the first line, then their words. `named`: the model the board has there, when another one did it or none was named. */
export const answerWords = (by: Pick, over: readonly PassedOver[], text: string, named: string | null = null): string =>
  `Done by ${nameOf(by)}.${named === null ? '' : ` The board names ${named} for this seat${by.model === null ? '; which model did it was not said' : ', but that is not the model that did it'}.`}${passed(over)}\n\n${text === '' ? '[They ended without saying anything.]' : cut(text)}`;

/** Work that came to no end: who had it and why, whether files may have been changed, and what they had said by then. `declined`: it stopped at the person's no. */
export const failedWords = (by: Pick, over: readonly PassedOver[], why: Why, touched: boolean, text: string, declined: boolean = false): string =>
  `Not finished by ${nameOf(by)}: ${declined ? 'the person did not allow what it asked for, so it stopped there. Do not have the same asked again: do without it, or ask the person' : WHY[why]}.${passed(over)}${touched ? ' Files may have been changed or commands run before that: look at the state of the project before going on. It was given to nobody else for that reason.' : ''}${text === '' ? '' : `\n\nWhat they had said by then:\n${cut(text)}`}`;

export const nobodyWords = (over: readonly PassedOver[]): string => `Nobody can fill this seat now.${passed(over)} Do this part yourself or tell the person.`;
export const stoppedWords = 'The work was stopped.';
/** The person was asked whether the seat may begin, and said no. */
export const notBegunWords = (seat: { readonly name: string }): string => `The person does not want the seat "${seat.name}" to begin with this now. Nothing was done. Do not ask for it again by yourself, and do not do its part yourself either: say in your answer where things stand and what this seat was to do, and leave it to them.`;
/** Not finished yet; `asking`: not begun either, for the person was asked and has not said. */
export const waitWords = (ticket: string, asking: boolean = false): string =>
  `${asking ? 'Not begun yet: the person was asked whether this seat may begin and has not answered. Nobody is at work on it, so do not say that somebody is.' : 'Still at work, not finished yet.'} Call ${WAIT_TOOL} with ticket "${ticket}" to wait on. Do not ask again.`;
export const noSeatWords = (board: Board): string => `There is no such seat to call on. The seats: ${seatsToCall(board).map((seat) => seat.id).join(', ')}.`;
export const noTicketWords = 'There is no such ticket in this turn.';
export const noTaskWords = 'The task is empty: say what is to be done.';
/** The person is to say yes to all of a task, so they have to be able to read it. */
export const longTaskWords = (most: number): string => `Nobody was asked: the person is shown the whole task before this seat begins, and this one is longer than the ${most} characters that can be shown. Make it shorter, or put the long part into a file in the project and name that file in the task.`;
export const noTurnWords = 'Teammates can only be called on while the person waits for your answer.';
