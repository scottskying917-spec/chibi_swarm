import { pathKey } from '../storage/safe-file.ts';

/**
 * Which conversations have looked at which files of a project since the app was opened. When one of them changes a file,
 * what the others know of it is out of date: each of these is told once, until it has looked at the file again.
 */
export type Touched = {
  /** This conversation has the file as it is now. */
  looked(chat: string, folder: string, file: string): void;
  /** It has changed the file: the others who knew it as it was before. `chat` empty: the person has put it back or forth, and what those knew may come true again. */
  changed(chat: string, folder: string, file: string): readonly string[];
  /** Whether another conversation has changed it since `from`. */
  byAnother(chat: string, folder: string, file: string, from: number): boolean;
  forget(chat: string): void;
};

export function createTouched(now: () => number): Touched {
  /** By the file, the conversations that have it as it is now. */
  const known = new Map<string, Set<string>>();
  /** By the file, when each conversation changed it last. */
  const changes = new Map<string, Map<string, number>>();
  const looked = (chat: string, folder: string, file: string): void => {
    const key = pathKey(`${folder}/${file}`);
    known.set(key, (known.get(key) ?? new Set()).add(chat));
  };
  return {
    looked,
    changed(chat, folder, file) {
      const key = pathKey(`${folder}/${file}`);
      const others = [...(known.get(key) ?? [])].filter((other) => other !== chat);
      if (chat !== '') known.set(key, new Set([chat]));
      changes.set(key, (changes.get(key) ?? new Map()).set(chat, now()));
      return others;
    },
    byAnother(chat, folder, file, from) {
      return [...(changes.get(pathKey(`${folder}/${file}`)) ?? [])].some(([other, at]) => other !== chat && at >= from);
    },
    forget(chat) {
      for (const [key, chats] of known) if (chats.delete(chat) && chats.size === 0) known.delete(key);
    },
  };
}
