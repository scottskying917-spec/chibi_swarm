import { cut } from '../domain/handover.ts';
import { NAMES } from '../domain/name-tags.ts';
import type { Ring } from '../domain/office-view.ts';
import { tr } from '../words/tr.ts';

/** Of the name of a conversation so much is said: a notification has two short lines. */
const TITLE_MOST = 30;

/** What a notification of the system's says: which project, in the one line that is always seen, then who and where. `chat`: the name of the conversation it is about; null for work outside the app, where the person has to go to see or answer it. */
export function noticeOf({ ring, failed, vendor, project, chat }: Omit<Ring, 'actor'> & { project: string; chat: string | null }): { title: string; body: string } {
  const who = NAMES[vendor];
  const title = failed ? tr`${project}：有事沒做完` : ring === 'need' ? tr`${project}：要你決定` : tr`${project}：做完了`;
  if (chat === null) return { title, body: failed ? tr`終端機裡的 ${who} 沒做完就停了，請到終端機看看。` : ring === 'need' ? tr`終端機裡的 ${who} 有事問你，請到終端機回答。` : tr`終端機裡的 ${who} 做完了，請到終端機看結果。` };
  const name = cut(chat, TITLE_MOST);
  return { title, body: failed ? tr`${who} 在「${name}」卡住了，點一下去看看。` : ring === 'need' ? tr`${who} 在「${name}」舉手等你回答，點一下就過去。` : tr`${who} 做完了「${name}」，點一下打開這個對話。` };
}

export type FrontableWindow = { isDestroyed(): boolean; isMinimized(): boolean; restore(): void; show(): void; setAlwaysOnTop(flag: boolean): void; focus(): void; moveTop(): void };

/** Brings a window before all others. From a program behind the others `focus` alone only lets the taskbar blink: being on top of everything for a moment does it. */
export function bringToFront(window: FrontableWindow | null | undefined): void {
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.setAlwaysOnTop(true);
  window.focus();
  window.moveTop();
  window.setAlwaysOnTop(false);
}
