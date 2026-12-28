import type { AppReply, LeftRow } from '../contracts/app-api.ts';
import { sentences, tr } from '../words/tr.ts';

/** What is said where a project's folder was given another name or put somewhere else. */

/** What came of looking for it; `some`: moved, but not all of its conversations. Null: the person chose no folder. */
export type MoveEnd = 'moved' | 'some' | 'busy' | 'taken' | 'both' | 'failed' | null;
export const moveEnd = (reply: AppReply<'project-move'>): MoveEnd => (!reply.ok ? 'failed' : reply.value === null || typeof reply.value === 'string' ? reply.value : reply.value.left ? 'some' : 'moved');

/** In the menu of its tab: before a folder is chosen, while everything goes along, and when nothing came of it. */
export const MOVE_WORDS = {
  asks: tr`資料夾改名或搬走以後，在這裡選它現在的位置。對話、房間佈置和「回到改之前」都會跟過去；權限會回到「每次先問」，專案自己帶的設定也會重新問你一次。`,
  going: tr`選好以後，對話和房間會一起搬過去…`,
  busy: tr`這裡還有人在工作，或終端機還開著，所以先不搬。等做完、把終端機關掉，再選一次。`,
  some: tr`搬好了，但有幾個對話這次沒跟上。打開對話清單，在最下面可以再接一次。`,
  taken: tr`那個資料夾已經有自己的分頁。要把兩邊的對話放在一起，就到那個分頁打開對話清單，在最下面按「接到這裡」。`,
  both: tr`那個資料夾已經有自己的分頁，原本的資料夾也還在，所以沒有搬。`,
  failed: tr`沒有搬成。看看那個資料夾還在不在，再選一次。`,
} as const;
/** The same over the input of the chat, where it was asked for from a message that could not go out. */
export const MOVE_NOTES: Readonly<Record<`move-${NonNullable<MoveEnd>}`, string>> = {
  'move-moved': tr`找到了，對話和房間都跟過來了。把剛才的話再說一次就好`,
  'move-busy': tr`這裡還有人在工作，或終端機還開著，所以先不搬。等一下再選一次`,
  'move-some': tr`搬好了，但有幾個對話這次沒跟上。打開對話清單，在最下面可以再接一次`,
  'move-taken': tr`那個資料夾已經有自己的分頁。到那個分頁打開對話清單，在最下面按「接到這裡」，就能把這裡的對話放過去`,
  'move-both': tr`那個資料夾已經有自己的分頁，原本的資料夾也還在，所以沒有搬`,
  'move-failed': tr`沒有搬成。看看那個資料夾還在不在，再選一次`,
};

/** Under the list of conversations: those of projects whose folders are not there any more. */
export const LEFT_WORDS = {
  part: tr`資料夾不在了的專案`,
  note: tr`專案改名或搬走以後，之前的對話會留在舊名字下面。如果就是這個專案，可以接過來。`,
  failed: tr`沒有全部接成。看看那邊是不是還在工作，再按一次。`,
} as const;
export const leftCount = ({ chats }: Pick<LeftRow, 'chats'>): string => tr`${chats} 個對話`;
export const leftSure = ({ label, chats, tab }: Pick<LeftRow, 'label' | 'chats' | 'tab'>, project: string): string =>
  sentences(tr`要把「${label}」的 ${chats} 個對話接到「${project}」嗎？`, tab ? tr`接過來以後就分不開了，「${label}」的分頁也會收掉。` : tr`接過來以後就分不開了。`);
