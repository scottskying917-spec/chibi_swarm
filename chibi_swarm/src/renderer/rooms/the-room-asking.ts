import { ask } from '../app-link.ts';
import { createAsking } from '../dress/asking.ts';
import { took } from '../looks/took.ts';

/** The room that came: what it is kept by among those that were asked for, and what it is called. */
export type RoomCame = { readonly of: string; readonly name: string };

/** The one room that is being arranged for the person, if one is. */
export const roomAsking = createAsking<RoomCame>({
  kind: 'room',
  took: (vendor, ms) => took.tell('room', vendor, ms),
  ask,
  now: Date.now,
  address: (file) => URL.createObjectURL(file),
  release: (address) => URL.revokeObjectURL(address),
  maker: () => import('./ask-room.ts'),
});
