import type { Applied, Better } from '../../contracts/better.ts';
import type { BoardSet } from '../../contracts/board.ts';
import { seatFor, withChanges, withoutChanges } from '../../domain/better.ts';
import { seatOf } from '../../domain/board-edit.ts';
import { boardIn, keptIn } from '../../domain/board-set.ts';
import type { ask } from '../app-link.ts';

/**
 * Makes the changes the person ticked to the board in use, or takes them back. The board is kept first and the
 * conversation's record told of it after: where that cannot be written the board is put back as it was, for the card would
 * say that nothing was done; and where that fails as well, it is said that the board has changed. It is put back only
 * where it is still as this change wrote it, and changed only where it is still as this change found it: another change made
 * meanwhile is not to be lost with it. The person presses once more then, and it is made to the board there is by then.
 */

/**
 * `some`: a part of them was so already, or is about seats that the board in use has not. `same`: all of them were so
 * already. `elsewhere`: it has none of the seats. `full`: there is no room for the seats that were to be put on. `touched`: a seat was changed by hand since. `gone`: its board is. `other`: they were asked for
 * while another of the person's boards was in use. `untold`: the board has changed, and the card does not know of it.
 * `overtaken`: the same, and it was not put back since something else on it was changed meanwhile.
 */
export type Made = 'done' | 'some' | 'same' | 'elsewhere' | 'other' | 'full' | 'touched' | 'gone' | 'untold' | 'overtaken' | 'failed';
export type BetterParts = { readonly boards: BoardSet; readonly ask: typeof ask };

const told = async (say: typeof ask, chat: string, applied: Applied): Promise<boolean> => (await say({ type: 'chat-command', command: { type: 'changes-applied', chat, applied } })).ok;

/** The boards as they were before, where the conversation could not be told of the change. `wrote`: what this change made of them. */
async function wayBack(say: typeof ask, boards: BoardSet, wrote: BoardSet): Promise<Made> {
  const back = await say({ type: 'boards-save', boards, instead: wrote });
  return back.ok ? 'failed' : back.why === 'gone' ? 'overtaken' : 'untold';
}

/** `ticked`: their places among the changes; none: the person will have none of them for now. */
export async function makeChanges({ boards, ask: say }: BetterParts, { chat, turn, better, ticked }: { readonly chat: string; readonly turn: number; readonly better: Better; readonly ticked: readonly number[] }): Promise<Made> {
  if (ticked.length > 0 && better.of !== undefined && better.of !== boards.used) return 'other';
  const { board, which, seats } = withChanges(boardIn(boards), better.changes, ticked);
  if (which.length === 0 && ticked.length > 0) {
    const there = ticked.map((at) => better.changes[at]!).filter((one) => seatFor(board, one) !== undefined);
    return there.length === 0 ? 'elsewhere' : there.some((one) => one.is === 'add' && one.seats.every(({ id }) => seatOf(board, id) === undefined)) ? 'full' : 'same';
  }
  const next = which.length === 0 ? boards : keptIn(boards, board);
  // It would be no proper board: as good as not saved.
  if (which.length > 0 && next === boards) return 'failed';
  if (next !== boards && !(await say({ type: 'boards-save', boards: next, instead: boards })).ok) return 'failed';
  if (await told(say, chat, { turn, board: boards.used, which, seats })) return which.length === ticked.length ? 'done' : 'some';
  return next === boards ? 'failed' : wayBack(say, boards, next);
}

export async function takeBack({ boards, ask: say }: BetterParts, { chat, applied: { turn, board: id, seats } }: { readonly chat: string; readonly applied: Applied }): Promise<Made> {
  // They were made to the board that was in use then, which need not be the one that is now.
  if (!boards.boards.some((one) => one.id === id)) return 'gone';
  const there = { ...boards, used: id };
  const before = withoutChanges(boardIn(there), seats);
  if (before === null) return 'touched';
  const kept = keptIn(there, before);
  if (kept === there) return 'failed';
  const next = { ...kept, used: boards.used };
  if (!(await say({ type: 'boards-save', boards: next, instead: boards })).ok) return 'failed';
  if (await told(say, chat, { turn, board: id, which: [], seats: [] })) return 'done';
  return wayBack(say, boards, next);
}
