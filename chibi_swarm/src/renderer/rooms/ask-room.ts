import type { Vendor } from '../../contracts/activity.ts';
import { DRESS_WISH_MOST } from '../../contracts/dressing.ts';
import { saidLine } from '../../domain/model-answer.ts';
import { readRoom, roomWords } from '../../domain/room-wish.ts';
import { askedRooms } from './asked-rooms.ts';
import type { RoomCame } from './the-room-asking.ts';

/** What 「AI 幫我排」 needs of the furniture (`dress/asking.ts`): it is large, so it is a part of its own. */
export const words = roomWords;
export function keep(answer: string, vendor: Vendor, wish: string): RoomCame | null {
  const room = readRoom(answer);
  if (room === null) return null;
  const { id, name } = askedRooms.add({ ...room, vendor, wish: saidLine(wish, DRESS_WISH_MOST) });
  return { of: id, name };
}
