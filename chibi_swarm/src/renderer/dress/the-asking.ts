import { ask } from '../app-link.ts';
import { took } from '../looks/took.ts';
import { createAsking } from './asking.ts';

/** The one character that is being put together for the person, if one is. */
export const asking = createAsking({
  kind: 'look',
  took: (vendor, ms) => took.tell('look', vendor, ms),
  ask,
  now: Date.now,
  address: (file) => URL.createObjectURL(file),
  release: (address) => URL.revokeObjectURL(address),
  maker: () => import('./ask-wardrobe.ts'),
});
