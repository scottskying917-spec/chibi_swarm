import { dirname, join } from 'node:path';
import * as z from 'zod';
import { Board, BoardSet } from '../contracts/board.ts';
import { setOf, upToDate } from '../domain/board-set.ts';
import { FIRST_BOARD } from '../domain/board.ts';
import { keptFile } from '../storage/kept-file.ts';
import { isUnread } from '../storage/safe-file.ts';

/**
 * The person's boards as they are kept. What the app noted by itself of what it did to them is in a file beside them:
 * an earlier version of the app holds the boards to their form, and would take them for broken with a word more in them.
 */
export type Boards = {
  load(): Promise<BoardSet>;
  /** Null once they are saved. Where what is kept could not be read before, nothing is saved: these were made without it. Then it gives what is kept, or throws while that still cannot be read. */
  save(boards: BoardSet): Promise<BoardSet | null>;
};

/** Beside the boards, by this name. */
export const NOTED = 'boards-noted.json';
const Noted = z.object({ v: z.literal(1), eased: z.literal(true).optional(), untold: z.literal(true).optional(), made: z.string().max(20_000).optional().catch(undefined) });

/** `old`: where the one board was kept before there were several. */
export function createBoards({ file, old }: { file: string; old: string }): Boards {
  const noted = join(dirname(file), NOTED);
  // One that 0.33.0 wrote has the notes in it.
  const boardsFile = keptFile<BoardSet | null>(file, BoardSet.nullable(), null);
  const notedFile = keptFile<z.infer<typeof Noted>>(noted, Noted, { v: 1 });
  const oldFile = keptFile(old, Board, FIRST_BOARD);
  /** Something of it is there and could not be read: what was made of it is not what is kept. */
  let isShut = false;

  async function load(): Promise<BoardSet> {
    const [kept, { eased, untold, made }] = await Promise.all([boardsFile.read(), notedFile.read()]);
    isShut = isUnread(file) || isUnread(noted);
    if (kept !== null) return upToDate({ ...kept, ...((eased === true || isUnread(noted)) && { eased: true }), ...(untold === true && { untold }), ...(made !== undefined && { made }) });
    const first = await oldFile.read();
    isShut ||= isUnread(old);
    return setOf(first);
  }

  return {
    load,
    async save({ eased, untold, made, ...boards }) {
      if (isShut) {
        const found = await load();
        if (isShut) throw new Error('the boards that are kept cannot be read just now');
        return found;
      }
      // The notes first: should the app go down between the two, nothing the person has set is taken for what the app had set.
      await notedFile.write({ v: 1, ...(eased === true && { eased }), ...(untold === true && { untold }), ...(made !== undefined && { made }) });
      await boardsFile.write(boards);
      return null;
    },
  };
}
