import { readFile, rm } from 'node:fs/promises';
import * as z from 'zod';
import { VENDORS, type Vendor } from '../contracts/activity.ts';
import { ChatId, MODES, type Mode } from '../contracts/chat.ts';
import { isMore } from '../domain/mode.ts';
import { keptFile } from './kept-file.ts';
import { patiently } from './safe-file.ts';

/**
 * How much the person left to the models in each conversation, kept so that the app begins as it was closed. Only what
 * is not `ask` is in it: a conversation nothing is known of asks first.
 */

/** So many conversations are remembered: the one said longest ago is let go of, and asks first again. */
const KEPT_MOST = 1000;
/** `by`: who led when it was left to the models to check themselves; nothing else hangs on who leads. One from before that was kept has none, and holds for whoever leads. */
const KeptModes = z.strictObject({ v: z.literal(1), modes: z.array(z.strictObject({ chat: ChatId, mode: z.enum(MODES).exclude(['ask']), by: z.enum(VENDORS).optional() })).max(KEPT_MOST) });
type Left = { readonly mode: Mode; readonly by: Vendor | null };
const ASKS: Left = { mode: 'ask', by: null };

export type KeptModesStore = {
  of(chat: string): Promise<Mode>;
  /** Whom `auto` was left to; null: that is not known. */
  by(chat: string): Promise<Vendor | null>;
  /** Resolves once it is on the disk, also where it could not be written: it holds as long as the app runs all the same, and after that every conversation asks first. */
  keep(chat: string, mode: Mode, by?: Vendor | null): Promise<void>;
  /** Resolves once all that was to be kept is on the disk, or could not be put there: what could not before is tried again. False: what the disk has leaves more to the models somewhere than the person said last, and the next life of this would go by it. */
  written(): Promise<boolean>;
};

export function createKeptModes(path: () => string): KeptModesStore {
  let known: Promise<Map<string, Left>> | null = null;
  /** What the disk has is not what was said last: it could not be written. */
  let behind = false;
  /** What the disk leaves to them. */
  let there: ReadonlyMap<string, Left> = new Map();
  // Not from the copy of what was there before: that may still leave to the models what the person has taken back since.
  const all = (): Promise<Map<string, Left>> =>
    (known ??= readFile(path(), 'utf8')
      .then((text) => KeptModes.parse(JSON.parse(text)))
      .catch(() => ({ modes: [] }))
      .then(({ modes }) => {
        const left = modes.map(({ chat, mode, by = null }): [string, Left] => [chat, { mode, by }]);
        there = new Map(left);
        return new Map(left);
      }));
  let work: Promise<void> = Promise.resolve();
  async function put(modes: ReadonlyMap<string, Left>): Promise<void> {
    behind = true;
    try {
      await keptFile<z.infer<typeof KeptModes>>(path(), KeptModes, { v: 1, modes: [] }).write({ v: 1, modes: [...modes].flatMap(([chat, { mode, by }]) => (mode === 'ask' ? [] : [{ chat, mode, ...(by !== null && { by }) }])) });
    } catch (error) {
      // What is still there would leave to the models after the next start what the person may have taken back since: with no file each conversation asks first.
      await patiently(() => rm(path(), { force: true }));
      there = new Map();
      throw error;
    }
    [behind, there] = [false, new Map(modes)];
  }
  return {
    of: async (chat) => ((await all()).get(chat) ?? ASKS).mode,
    by: async (chat) => ((await all()).get(chat) ?? ASKS).by,
    keep(chat, mode, by = null) {
      return (work = work
        .then(async () => {
          const modes = await all();
          const [had, now] = [modes.get(chat) ?? ASKS, { mode, by: mode === 'auto' ? by : null }];
          if (had.mode === now.mode && had.by === now.by && !behind) return;
          modes.delete(chat);
          if (mode !== 'ask') modes.set(chat, now);
          for (const oldest of [...modes.keys()].slice(0, Math.max(0, modes.size - KEPT_MOST))) modes.delete(oldest);
          await put(modes);
        })
        .catch(() => undefined));
    },
    async written() {
      work = work.then(async () => (behind ? put(await all()) : undefined)).catch(() => undefined);
      await work;
      const modes = await all();
      return ![...there].some(([chat, { mode }]) => isMore(mode, (modes.get(chat) ?? ASKS).mode));
    },
  };
}
