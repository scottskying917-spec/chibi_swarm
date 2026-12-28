import { useEffect, useEffectEvent, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { ChatRow, ProjectRow, RoomNews } from '../../contracts/app-api.ts';
import { tr } from '../../words/tr.ts';

/** Which conversation is open in each project, and when what its team shows in the room has been seen. */

/** What is open in a project, null for a new conversation, and how many times another was opened there. */
export type Chosen = { readonly chat: string | null; readonly choice: number };
type AllChosen = Readonly<Record<string, Chosen>>;
export const choiceIn = (was: AllChosen, project: string): number => was[project]?.choice ?? 0;
/** The person opened this one: that is one more choice, also when it is the one that was open. */
export const chose = (was: AllChosen, project: string, chat: string | null): AllChosen => ({ ...was, [project]: { chat, choice: choiceIn(was, project) + 1 } });
/** A conversation that was asked for at `choice` is there: it opens unless something else was chosen since. */
export const arrived = (was: AllChosen, project: string, choice: number, chat: string): AllChosen => (choiceIn(was, project) === choice ? chose(was, project, chat) : was);

/** As it was when the app was closed: no choice of this start's. */
export const asLeft = (kept: Readonly<Record<string, string | null>>): AllChosen => Object.fromEntries(Object.entries(kept).map(([project, chat]) => [project, { chat, choice: 0 }]));
/** The project `from` goes by `to` since: what was open in it is open there. */
export function wentTo(was: AllChosen, from: string, to: string): AllChosen {
  const { [from]: it, ...others } = was;
  return it === undefined ? was : { ...others, [to]: it };
}
/** What is to be kept of it for the next start. */
export const toKeep = (all: AllChosen): Readonly<Record<string, string | null>> => Object.fromEntries(Object.entries(all).map(([project, { chat }]) => [project, chat]));
/** What is open where this was chosen: the newest there is where nothing was, or where what was left open is not there any more. */
export function openOf(chosen: Chosen | undefined, chats: readonly Pick<ChatRow, 'chat'>[]): string | null {
  const newest = chats[0]?.chat ?? null;
  if (chosen === undefined) return newest;
  const isGone = chosen.choice === 0 && chosen.chat !== null && newest !== null && !chats.some(({ chat }) => chat === chosen.chat);
  return isGone ? newest : chosen.chat;
}

export type OpenChat = {
  readonly open: string | null;
  choose(chat: string | null, where?: string): void;
  /** Taken at the press that asks for a conversation: what it gives opens that one, once it is there, unless the person has chosen something else since. */
  onceMade(): (chat: string) => void;
  /** This one was removed: where it is open there is a new one. */
  gone(chat: string): void;
};
/**
 * The conversation open in a project, and how another is opened. The first time the project is shown it is the one that
 * was open when the app was closed (`left`), or else the newest there is. From then on it stays that one, whatever else goes on in the
 * others, until the person or the app opens another. Null: a new one. It is kept here and not in the chat's own panel,
 * which goes and comes anew each time the chat is folded away. `keep` is told of all of it whenever it changed.
 * `was`: the key the project had before its folder was found at another place.
 */
export function useOpenChat(project: string | null, chats: readonly ChatRow[], left: Readonly<Record<string, string | null>>, keep: (all: Readonly<Record<string, string | null>>) => void, was?: string): OpenChat {
  const [chosen, set] = useState<AllChosen>(() => asLeft(left));
  const keeps = useEffectEvent(keep);
  useEffect(() => keeps(toKeep(chosen)), [chosen]);
  const newest = chats[0]?.chat ?? null;
  if (project !== null && was !== undefined && chosen[was] !== undefined) set((all) => wentTo(all, was, project));
  else if (project !== null && chosen[project] === undefined && newest !== null) set((was) => (was[project] === undefined ? { ...was, [project]: { chat: newest, choice: 0 } } : was));
  const here = project ?? '';
  return {
    open: project === null ? null : openOf(chosen[project], chats),
    choose: (chat, where = here) => set((was) => chose(was, where, chat)),
    onceMade() {
      const choice = choiceIn(chosen, here);
      return (chat) => set((was) => arrived(was, here, choice, chat));
    },
    gone: (chat) => set((was) => (was[here]?.chat === chat ? chose(was, here, null) : was)),
  };
}

/** A project's conversations, the one last spoken in first. */
export const chatsOf = (chats: readonly ChatRow[], project: string | null): readonly ChatRow[] => chats.filter((row) => row.project === project).sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt));

/** Those of the other projects on a tab, and what the project of one is called; undefined where there is no other project, or none is shown. */
export function othersOf(chats: readonly ChatRow[], projects: readonly ProjectRow[], project: string | null): { readonly chats: readonly ChatRow[]; nameOf(row: Pick<ChatRow, 'project'>): string } | undefined {
  const names = new Map(projects.filter(({ key }) => key !== project).map(({ key, label, parent }) => [key, parent === null ? label : `${label}${tr`，`}${tr`在 ${parent} 裡`}`]));
  if (project === null || names.size === 0) return undefined;
  return { chats: chats.filter((row) => names.has(row.project ?? '')), nameOf: (row) => names.get(row.project ?? '') ?? '' };
}

/** How long 「做完了」 stays over a head while the person has the conversation it is about before them. */
export const SEEN_AFTER = 8000;
/** One of the results that wait to be seen: whose it is, and which. */
export type Result = { readonly vendor: Vendor; readonly result: number };
/** What is done in the conversation that is open. */
export const doneHere = (news: RoomNews | undefined, open: string | null): readonly Result[] =>
  news === undefined || open === null
    ? []
    : (Object.keys(news.desks) as Vendor[]).flatMap((vendor) => {
        const { shown, chat, result } = news.desks[vendor]!;
        return shown.call === 'done' && chat === open && result !== null ? [{ vendor, result }] : [];
      });

/**
 * What is done in the conversation on show has been seen once the person has had it before them for a while: it is
 * then put away. A window the person is not at shows it to nobody, and the time begins when the person is back.
 */
export function useSeen(done: readonly Result[], onShow: boolean, seen: (one: Result) => void): void {
  const said = useEffectEvent(() => done.forEach(seen));
  // Another result of the same one is another thing to be seen, and has its own time.
  const which = done.map(({ vendor, result }) => `${vendor}:${result}`).join(' ');
  useEffect(() => {
    if (!onShow || which === '') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = (): void => {
      clearTimeout(timer);
      if (document.hasFocus()) timer = setTimeout(said, SEEN_AFTER);
    };
    look();
    window.addEventListener('focus', look);
    window.addEventListener('blur', look);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', look);
      window.removeEventListener('blur', look);
    };
  }, [which, onShow]);
}
