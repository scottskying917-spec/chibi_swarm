/**
 * What the model is told besides the person's words, in English like all the app tells the models itself: that these
 * take the place of what they said last, what files
 * came with them, which of the pictures are from before, which files another conversation has changed since, and what
 * picture they had made elsewhere.
 */

import { COMPACT, commandIn, goesAs } from './commands.ts';

/** So many of the files that changed are named. */
const NAMED_MOST = 40;
/** So much of a message that was changed is told, to know it by. */
const QUOTED_MOST = 200;

const note = (words: string): string => `[A note from the app, not the person's words: ${words}]`;
const named = (names: readonly string[]): string => [...names.slice(0, NAMED_MOST).map((name) => JSON.stringify(name)), ...(names.length > NAMED_MOST ? [`${names.length - NAMED_MOST} more`] : [])].join(', ');

export type WithWords = {
  /** The person's words; none when only something went with them. */
  readonly text: string;
  /** What the program of the one who leads can be told to do by name, as far as it has said. */
  readonly able?: ReadonlySet<string>;
  /** That takes no more words with being told to put in short what was said. */
  readonly bare?: boolean;
  /** What the others said to it already, where the person called a meeting; null: nobody was asked before. */
  readonly said?: string | null;
  /** What the message said that this one takes the place of, for one who has it; null: it takes the place of none. */
  readonly instead?: string | null;
  /** What the person put in during the turn before, which came to nothing before this one had it. */
  readonly unheard?: readonly string[];
  /** What was said before, for one who leads from here on; null: nothing. */
  readonly before: string | null;
  /** What the person handed over: from the project's folder, or a whole path. */
  readonly files: readonly string[];
  /** The whole paths of what they handed over earlier from outside the project, for one who was not there: the record names these without their folders. */
  readonly filesBefore: readonly string[];
  /** The names of the pictures from before that go along once more; and how many came with these words. */
  readonly picturesBefore: readonly string[];
  readonly pictures: number;
  /** The pictures go to teammates as well: there is somebody to call on. */
  readonly hasTeam: boolean;
  /** Files changed by another conversation since they were looked at here: from this one's folder, or a whole path. */
  readonly outdated: readonly string[];
  /** Files the person has put back to how they were before a turn, and those they brought back to how that turn left them. */
  readonly putBack: readonly string[];
  readonly putForth: readonly string[];
  /** The pictures the person had made on Gemini's page on the web since, by where they were put in the project; null: that could not be done with this one. */
  readonly fromPage: readonly (string | null)[];
};

/** What the person says while the model is at work, as it goes to it in the middle of that. */
export const wordsPutIn = (text: string): string =>
  [
    note('the person said what follows while you are at work. Answer them first, in a sentence or two, before your next step: what they ask, or that you have seen it and what you will do about it. Then go on; do not drop what you have in hand for it, and take it into account from here on. Where it is a further piece of work, do that after the present one, before you end your answer. Only where it says to stop, or to do something else instead, do that at once.'),
    text,
  ].join('\n\n');

/** All of it with the person's words at the end, as it goes out. */
export function withWords({ text, able = new Set(), bare = false, said = null, instead = null, unheard = [], before, files, filesBefore, picturesBefore, pictures, hasTeam, outdated, putBack, putForth, fromPage }: WithWords): string {
  const [there, nowhere] = [fromPage.filter((file) => file !== null), fromPage.includes(null)];
  const notes = [
    ...(instead === null ? [] : [note(`the person has changed their last message${instead === '' ? '' : `, ${JSON.stringify([...instead].slice(0, QUOTED_MOST).join(''))}${[...instead].length > QUOTED_MOST ? ' (it went on)' : ''}`}. What they say below takes the place of it: do not go by your answer to the earlier one. Files that were changed for it are still changed, unless another note says that they were put back. What was attached to it still counts.`)]),
    ...(unheard.length === 0 ? [] : [note(`while you were at work on the message before, the person also said this, which never reached you before it ended: ${unheard.map((one) => JSON.stringify(one)).join(', ')}. Take it up with what they say below.`)]),
    ...(putBack.length === 0 ? [] : [note(`the person did not want what was changed in these files and has put them back to how they were before: ${named(putBack)}. What you know of them is out of date: read them again, and do not make the same changes once more unless they ask for them.`)]),
    ...(putForth.length === 0 ? [] : [note(`the person had put these files back to how they were before, and has now brought the changes back after all: ${named(putForth)}. Read them again before you go by them or change them.`)]),
    ...(outdated.length === 0 ? [] : [note(`another conversation about this project has changed these files since you looked at them: ${named(outdated)}. Read them again before you go by them or change them.`)]),
    ...(there.length === 0 ? [] : [note(`no picture could be made here, so the person had ${there.length === 1 ? 'it' : 'them'} made on Gemini's web page by themselves. ${there.length === 1 ? 'It lies' : 'They lie'} in the project: ${named(there)}. When they speak of the picture now they mean ${there.length === 1 ? 'this one' : 'the last of these, unless they say another'}: look at the file if you need to see it, and do not make it anew unless they ask for that.`)]),
    ...(!nowhere ? [] : [note(`no picture could be made here, so the person had one made on Gemini's web page by themselves. They see it in the conversation, but it could not be put into the project's folder: you do not have it. If you need it, ask them to attach it.`)]),
    ...(files.length === 0 ? [] : [note(`the person handed over ${files.length === 1 ? 'this file or folder' : 'these files or folders'} with their message: ${named(files)}. Only the place is told here: read what you need of it yourself.`)]),
    ...(filesBefore.length === 0 ? [] : [note(`earlier in this conversation the person handed over ${filesBefore.length === 1 ? 'this' : 'these'} from outside the project: ${named(filesBefore)}. You may read ${filesBefore.length === 1 ? 'it' : 'them'}.`)]),
    ...(picturesBefore.length === 0 ? [] : [note(`the first ${picturesBefore.length} of the pictures here came earlier in the conversation: ${named(picturesBefore)}.`)]),
    ...(pictures === 0 || !hasTeam ? [] : [note(`the ${pictures === 1 ? 'picture' : 'pictures'} that came with this message ${pictures === 1 ? 'goes' : 'go'} along by ${pictures === 1 ? 'itself' : 'themselves'} to every teammate you call on in this turn, except to one that only looks things up on the net.`)]),
  ];
  const words = text === '' ? note('the person wrote nothing this time and only sent what came with the message.') : text;
  const more = [...notes, ...(before === null ? [] : [before]), ...(said === null ? [] : [said])];
  const as = said === null ? goesAs(text, { more: more.length > 0, offered: able, bare }) : 'words';
  if (as === 'command') return [text.trimStart(), ...more].join('\n\n');
  const name = `/${commandIn(text)?.name}`;
  const about = {
    held: [note(`the person's message begins with ${name}. If that is meant as a command of a program, it is none that can be used in this app: nothing was done, and you are not to act on it. Tell them so in one sentence, and that the app has its own buttons, and a list that opens when they type a slash. If it is only part of what they say, like a path, take it as that.`)],
    late: [note(`the person wrote the command ${name}, which has to go by itself, and something else had to be told with it: nothing was done. Do not act on it. Tell them so in one sentence, and to send ${name === `/${COMPACT}` ? 'it' : name} alone once more.`)],
    words: [],
  }[as];
  return [...more, ...about, words].join('\n\n');
}
