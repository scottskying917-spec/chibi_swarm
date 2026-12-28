import type { Vendor } from '../contracts/activity.ts';
import type { Board, Pick, Seat, TalkWays } from '../contracts/board.ts';
import type { Conclusion } from '../contracts/chat.ts';
import type { VendorState } from '../contracts/vendor-state.ts';
import { atMeeting, offeredPick, talkOf, voicesOf } from './board.ts';
import { personsLanguage } from './person-language.ts';
import { ANNOTATIONS, CONCLUDE_TOOL, TALK_TOOL, WAIT_TOOL, type ToolWords } from './team-tools.ts';
import { nameOf, passed, type PassedOver } from './who-words.ts';
import { inAll, tr } from '../words/tr.ts';

/**
 * What the models are told of talking a question over (「一起討論」), in English like all the app tells them: when the
 * leading one is to have it done, what those who speak are asked, and what the leading one is to make of what they said.
 */

/** So much of what one of them said goes to the others, or to the one who puts it together, in characters. */
export const OPINION_MOST = 12_000;
const language = (): string => `Write it in ${personsLanguage()}, unless the question is in another language: the person who will read it does not write code.`;

/** Which questions the leading one is to have talked over by itself. */
const WHEN: Readonly<Record<TalkWays['when'], () => string>> = {
  choices: () => 'Call it when there are two or more sensible ways to do something and the choice matters: it is hard to undo, takes long, or shows in what the person gets. Call it too when the person asks what the others think.',
  big: () => 'Call it before each big piece of work: a new feature, a change to many parts, or anything that is hard to undo. Call it too when the person asks what the others think.',
  asked: () => `Call it only when the person asks for it: they say 「${tr`討論`}」 or want to know what the others think. Never by yourself.`,
};

const speaker = (seat: Seat): string => `${nameOf(seat.picks[0]!)} as "${seat.name}" (${seat.does})`;

/** What the leading one is told of discussions; nothing on a board where nobody speaks in one. */
export function toldOfTalks(board: Board): readonly string[] {
  const voices = voicesOf(board);
  if (voices.length === 0) return [];
  return [
    `A question can be talked over: the tool ${TALK_TOOL} puts it to ${voices.map(speaker).join(' and ')} at once, and each answers without seeing what the others say. ${WHEN[talkOf(board)!.talk!.when]()} Small questions you decide yourself, and never have the same one talked over twice. When you have what they said, weigh it and call ${CONCLUDE_TOOL} once.`,
  ];
}

const words = (description: string): object => ({ type: 'string', description });
const list = (description: string, items: object = { type: 'string' }): object => ({ type: 'array', description, items });
const conclude = (): ToolWords => ({
  name: CONCLUDE_TOOL,
  description: `Put together what came of a discussion, once, after the others have said what they think. The person is shown it as a card, so do not write the same again in your answer. Short, and in plain words for somebody who does not write code; in ${personsLanguage()} unless the question is in another language.`,
  inputSchema: {
    type: 'object',
    properties: {
      advice: words('What you advise, having weighed it all: the first sentence says what to do, so that it can be acted on as it stands, and nothing after it takes that back; at most two more say why. Your own judgment, not a count of votes.'),
      agreed: list('What all of them say, one short sentence each; empty when there is nothing.'),
      differ: list('What they do not agree on and the person has to choose; empty when nothing is left to choose. Leave out what does not matter to the person.', {
        type: 'object',
        properties: {
          about: words('What is to be chosen, as a short question.'),
          ways: list('The two or three ways there are.', {
            type: 'object',
            properties: {
              name: words('What this way is called, in a few words: it is what a button says.'),
              who: list('Who is for it: claude, gpt, gemini or grok.'),
              good: list('What speaks for it, one short sentence each, at most three.'),
              bad: list('What it costs, or what speaks against it, one short sentence each, at most three.'),
              advised: { type: 'boolean', description: 'You would take this one: at most one of the ways.' },
            },
            required: ['name', 'who', 'good', 'bad', 'advised'],
          }),
        },
        required: ['about', 'ways'],
      }),
    },
    required: ['advice', 'agreed', 'differ'],
  },
  annotations: ANNOTATIONS,
});

/** The tools for discussions as the board now has them. `meets`: the person called some together themselves, which needs nobody on the board. */
export function talkTools(board: Board, meets: boolean): readonly ToolWords[] {
  const voices = voicesOf(board);
  const talk: ToolWords = {
    name: TALK_TOOL,
    description: `Have one question talked over by several at once: ${voices.map(speaker).join('; ')}. Each answers once, by itself, and changes nothing. You get what each of them said. They know nothing of this conversation. If it takes long, you get a ticket: call ${WAIT_TOOL} with it.`,
    inputSchema: {
      type: 'object',
      properties: { topic: words('The question in one or two sentences, in the language of the person, who reads it too.'), background: words('All they need to know to answer it: what is there now, what is wanted, what must not change, the ways you see, the files to look at.') },
      required: ['topic', 'background'],
      additionalProperties: false,
    },
    annotations: ANNOTATIONS,
  };
  return voices.length === 0 && !meets ? [] : [...(voices.length === 0 ? [] : [talk]), conclude()];
}

/** The seats of those the person called together: each with what it is for in a discussion on this board, where it has a place there, and with nobody to take over for it. Its account may not have the model the board names: then it comes with the one its program takes. */
export function meetingSeats(board: Board, vendors: readonly Vendor[], states: readonly VendorState[]): Seat[] {
  return vendors.map((vendor) => {
    const own = voicesOf(board).find((seat) => seat.picks[0]!.vendor === vendor);
    const { id, name, does } = own ?? { id: `meet-${vendor}`, name: tr`參加的人‖一位`, does: tr`從自己的角度看這個問題，看到什麼就說什麼` };
    const pick = offeredPick(atMeeting(board, vendor), states);
    return { id, kind: 'voice', name, does, under: 'talk', picks: pick.model === null ? [pick] : [pick, { vendor, model: null, effort: null }], at: null, on: true };
  });
}

const form = (): string =>
  [
    'Answer once, in at most 150 words, in this form:',
    '- the first line: what you think, in one sentence;',
    '- up to three reasons, one short line each;',
    `- the last line: the biggest risk of it, beginning with 「${tr`最大的風險：`}」.`,
    `Take a side: "it depends" helps nobody. ${language()}`,
  ].join('\n');
const HOW = 'You may read the files of the project and look things up on the net first, where that makes your answer better. Change nothing.';

/** What each is asked first. `how`: how they are to answer, where that is another way than usual. */
export const firstTask = (topic: string, background: string, how: string = `${HOW}\n\n${form()}`): string =>
  [
    'A question is being talked over by several AI models. Each answers by itself and does not see what the others say, so say what you really think, also where you expect the others to see it differently. The one who leads puts it together afterwards.',
    `The question:\n${topic}`,
    ...(background === '' ? [] : [`What you should know:\n${background}`]),
    how,
  ].join('\n\n');

/** What one of them said, or that it said nothing. `text` null: it could not, or was not waited for. */
export type Opinion = { readonly seatName: string; readonly by: Pick; readonly over: readonly PassedOver[]; readonly text: string | null; readonly waited: boolean };
const cut = (text: string): string => (text.length <= OPINION_MOST ? text : `${text.slice(0, OPINION_MOST)}\n[It was longer and is cut here.]`);
const said = ({ seatName, by, over, text, waited }: Opinion): string =>
  text === null ? `${nameOf(by)} ("${seatName}") did not answer.${waited ? passed(over) : ' The person did not want to wait any longer.'}` : `${nameOf(by)} ("${seatName}") says:\n${cut(text.trim() === '' ? '[nothing]' : text)}`;

/** One thing said while they talk it over: by one of them, or by the person, who put it in. */
export type Word = { readonly is: 'said'; readonly opinion: Opinion } | { readonly is: 'put'; readonly text: string };
const wordsOf = (word: Word): string => (word.is === 'put' ? `The person who asked puts in:\n${cut(word.text)}` : said(word.opinion));

/** With what one ends its turn: it would sign the answer that is on the table, or there is still something to talk about. */
const AGREES = '✓ 同意這個答案';
const FOR_IT = inAll(AGREES);
/** Whether one agrees by what it said: the last line that says anything is that it does. Whatever else stands there leaves it open. */
export function agrees(text: string): boolean {
  const last = text.split('\n').findLast((line) => /[\p{L}\p{N}]/u.test(line)) ?? '';
  const bare = (line: string): string => line.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
  return FOR_IT.some((words) => bare(words) === bare(last));
}

/**
 * What one is asked when it is its turn to answer the others. `first`: what each said by itself; `talk`: all that was
 * said since, in its order; `own`: who it is, by its seat and its model. `tests`: all others agree by now, and nobody has looked yet
 * for what speaks against the answer they agree on.
 */
export function turnTask({ topic, background, first, talk, own, tests }: { readonly topic: string; readonly background: string; readonly first: readonly Opinion[]; readonly talk: readonly Word[]; readonly own: { readonly seatName: string; readonly by: Pick }; readonly tests: boolean }): string {
  return [
    `Several AI models sit at a table and talk one question over until they have found the best answer to it. Each has said by itself what it thinks; now they answer one another, one at a time. It is your turn: you are ${nameOf(own.by)} ("${own.seatName}").`,
    `The question:\n${topic}`,
    ...(background === '' ? [] : [`What you should know:\n${background}`]),
    ['What each said first, without seeing what the others say:', ...first.filter(({ text }) => text !== null).map(said)].join('\n\n'),
    ...(talk.length === 0 ? [] : [['What was said since, in this order:', ...talk.map(wordsOf)].join('\n\n')]),
    [
      'Now speak to the others:',
      '- Take up what matters most in what they said: the strongest reason against what you think, or a gap that nobody has seen. Name who said it, and say whether it holds, and why. Where a fact decides it, look it up first.',
      '- Change your mind where another has the better reason, and say which reason it was. Stay with yours where it holds. Do not give in for the sake of peace, and do not say again what was said already.',
      '- Say in one sentence which answer you now think is the best one for the person who asked: one answer, put together from what is best in all of yours.',
      ...(talk.some(({ is }) => is === 'put') ? ['- What the person put in counts more than what any of you thinks they want: answer it if nobody has.'] : []),
      ...(tests ? ['- All the others agree by now. Before you agree as well, look for the case in which that answer goes wrong, and check it: agree only if it holds.'] : []),
    ].join('\n'),
    HOW,
    [
      `At most 120 words, the way one speaks at a table: no headings, no lists. ${language()}`,
      `Then one last line, by itself, which is exactly one of these two:`,
      `${tr`✓ 同意這個答案`}`,
      `${tr`還要談：`}<what is still open, in a few words>`,
      'The first one only if you would sign the answer that is on the table as it stands.',
    ].join('\n'),
  ].join('\n\n');
}

const JUDGE = `Weigh it yourself: they can be wrong, and where a fact decides it, check the fact first. Then call ${CONCLUDE_TOOL} once with what came of it. What they do not agree on and the person has to choose goes under "differ".`;
/**
 * The same at a meeting on a question of the person's own (`whole`), who wants an answer to it and not a conclusion alone:
 * the others say little, and what the one who leads does not work out itself nobody has.
 */
const WORK = `They answer in few words and leave much out, and they can be wrong. So work on the question yourself as well, as thoroughly as if nobody had been asked: look at all it is about, and check what they say where a fact decides it. Then call ${CONCLUDE_TOOL} once, with the gist of what came of it. What they do not agree on and the person has to choose goes under "differ".`;
const UNDER = 'write your whole answer to the question under the card, which only holds the gist';
const WHOLE = 'every part of what the person asked for, one after the other; where they asked for a list (mistakes, ideas, steps), all that holds of what the others and you found, each thing once and the gravest first. The card stands right above it: go on from there, and do not say again what it says, unless the person asked for a list and it belongs in there. Advice is no longer than it would be had nobody else been asked: of what the others said, only what changes something. Plain words and short sentences; not who said what.';

const FIRST = 'Each answered by itself, without seeing what the others say:';
/** What the leading one gets when all have spoken. */
export const opinionsWords = (opinions: readonly Opinion[], whole = false): string => [FIRST, ...opinions.map(said), whole ? WORK : JUDGE].join('\n\n');

/** The same where they have answered one another: there is one answer to come of it, which the leading one stands for. */
const ONE = `They looked for the best answer together, and one answer is what the person wants: put it into "advice". Go by the reasons and not by who spoke last, or how many say so: those who talk with one another swing round to each other, and all of them can be wrong. So check yourself what the answer rests on, first of all what was changed or agreed to late in the talk. What a reason or a fact settles, you settle. Under "differ" goes only what nobody but the person can decide, for it is their own taste, their money, or what they want it for; most often that is nothing.`;
export const talkedWords = (first: readonly Opinion[], talk: readonly Word[], whole = false): string =>
  [
    FIRST,
    ...first.map(said),
    'What was said after that, by those who answered one another and by the person, in this order:',
    ...talk.map(wordsOf),
    whole ? `They speak in few words and leave much out. So work on the question yourself as well, as thoroughly as if nobody had been asked. ${ONE} Call ${CONCLUDE_TOOL} once with it.` : `${ONE} Call ${CONCLUDE_TOOL} once with it.`,
  ].join('\n\n');
/** They were to answer one another, and nobody could: what they said first is what there is. */
export const noSecondWords = `Nobody could answer the others. Go by what they said first, and call ${CONCLUDE_TOOL} with it once more.`;

const ending = (more: string): string => `After ${CONCLUDE_TOOL}, ${more === '' ? `${UNDER}: ${WHOLE}` : 'end your turn with one short sentence at most.'}`;
const byItself = (more: string): string => (more === '' ? 'Answer it yourself, every part of it that was asked for, and say what the biggest risk is.' : 'Say yourself what you think of it, in a few plain sentences, and what the biggest risk is.');

/** `own`: whoever leads is one of those who spoke. */
const asked = (own: boolean): string =>
  own ? 'Everybody who came was asked already, you too: what stands under your own name you said yourself. You put it together now, and what you said has no more weight than what the others said. Do not ask them again.' : 'The others were asked already; you lead the meeting and have no vote of your own. Do not ask them again.';
/** What goes to the leading one of a meeting with the person's question behind it. `more`: what else it is to do with what they said; '': the question is the person's own. */
export const meetingWords = (opinions: string, own: boolean, more: string = ''): string =>
  `[A note from the app, not the person's words: the person called a meeting on the question at the end of this message. ${asked(own)}\n\n${opinions}\n\n${more === '' ? '' : `${more}\n\n`}${ending(more)} Change no files in this turn: the person decides first. What the person asks after this you answer yourself; call on others again only for work that belongs to their part, or when the person asks for it.]`;

/** The same where whoever leads is the only one the person called by now: one of the others came to lead since. */
export const meetingAloneWords = (more: string = ''): string =>
  `[A note from the app, not the person's words: the person called a meeting on the question at the end of this message, and you are the only one of those they called who is there: you lead it now. Nobody else can be asked. ${byItself(more)}${more === '' ? ' ' : `\n\n${more}\n\n`}Change no files in this turn: the person decides first.]`;

/**
 * The same for one who leads it from here on, because the allowance of `from` ran out in it. `opinions` null: nobody was
 * heard, and nobody is left to be. `own`: one of those who spoke is the one who leads now.
 */
export const meetingGoesOnWords = ({ from, topic, opinions, own, more = '' }: { readonly from: Vendor; readonly topic: string; readonly opinions: string | null; readonly own: boolean; readonly more?: string }): string =>
  `[A note from the app, not the person's words: the person called a meeting, and the allowance of ${nameOf({ vendor: from, model: null, effort: null })}, who led it, ran out before it came to its end. You lead that meeting from here on. All that is to be done in this turn is to bring it to its conclusion.\n\nThe question they called it on:\n${cut(topic)}\n\n${
    opinions === null
      ? `Nobody else can be asked any more. ${byItself(more)}${more === '' ? '' : `\n\n${more}`}`
      : `The others were asked already; you lead the meeting and have no vote of your own. Do not ask them again.${own ? ' What stands under your own name you said before you came to lead it.' : ''}\n\n${opinions}\n\n${more === '' ? '' : `${more}\n\n`}${ending(more)}`
  } Change no files in this turn: the person decides first.]`;
/** For one who takes it over when the person has its conclusion already. `whole`: an answer was to come under it. */
export const meetingWasOverWords = (from: Vendor, whole = false): string =>
  `[A note from the app, not the person's words: the person called a meeting, and the allowance of ${nameOf({ vendor: from, model: null, effort: null })}, who led it, ran out right after it had come to its conclusion. The person sees that as a card and decides next. Do not call ${CONCLUDE_TOOL}, and change no files. ${whole ? `What is still missing is the answer: ${UNDER}: ${WHOLE}` : 'Nothing is left to do: end your turn now with one short sentence.'}]`;
/** In place of how a board or changes to one are shown, where that was done before the other one took over. */
export const shownAlreadyWords = 'What this meeting was to come to is before the person as a card already: do not show it again. Only its conclusion is missing.';

/** What the leading one hears once it has put it together. `whole`: at a meeting on a question of the person's own, which its answer follows. */
export function concludedWords(meeting: boolean, { differ }: Conclusion, whole = false): string {
  const chooses = differ.length > 0;
  const waits = 'do nothing of it before they have chosen, and do not ask them again in your own words.';
  const then = whole
    ? `Now ${UNDER}: ${WHOLE} ${chooses ? `Where it is theirs to choose, answer by the way you would take, and say in a sentence what would be otherwise with another; ${waits}` : 'Then end your turn.'}`
    : `Do not write it again. ${chooses ? `It is theirs to choose: end your turn now with one short sentence, ${waits}` : meeting ? 'End your turn now with one short sentence at most.' : 'Nothing is left to choose: go on with your work by what you advised.'}`;
  return `The person sees it now as a card. ${then}`;
}

export const nobodyCameWords = (opinions: readonly Opinion[]): string => `Nobody could take part. ${opinions.map(said).join(' ')} Decide it yourself, or ask the person where it is theirs to decide.`;
export const talkingWords = (ticket: string): string => `They are still thinking. Call ${WAIT_TOOL} with ticket "${ticket}" to wait on. Do not ask again.`;
export const noTopicWords = 'The question is empty: say what is to be talked over.';
export const nobodyToAskWords = 'Nobody on the board takes part in discussions. Decide it yourself, or ask the person.';
export const oneTalkWords = (ticket: string): string => `Another question is being talked over just now. Call ${WAIT_TOOL} with ticket "${ticket}" first, and then ${CONCLUDE_TOOL}.`;
/** The person called the meeting, and chose who comes to it. */
export const noTalkAtMeetingWords = `A meeting is on, and the person chose who speaks in it: nothing else is talked over in this turn. Go by what they said, and call ${CONCLUDE_TOOL}.`;
/** The same of a teammate: it would hear of the question, and speak on it, though the person did not call it. */
export const noMateAtMeetingWords = 'A meeting is on, and only those the person called to it are heard: no teammate is called on in this turn. Go by what was said. What there is to do afterwards begins with what the person says next.';
export const talkedEnoughWords = 'Enough was talked over in this turn. Decide the rest yourself, or ask the person.';
export const nothingToConcludeWords = `There is no discussion to put together just now. ${TALK_TOOL} begins one, if the board has somebody for it; otherwise say what you think in your answer.`;
export const notYetWords = (ticket: string): string => `They are still thinking: call ${WAIT_TOOL} with ticket "${ticket}" first.`;
