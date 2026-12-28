import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { DeskNews, RoomNews, RoomTalk } from '../contracts/app-api.ts';
import { MOODS } from './character.ts';
import { NAMES } from './name-tags.ts';
import { deskView, type DeskView } from './office.ts';
import type { PendingCard } from './pending.ts';
import type { LiveDesks } from './room-day.ts';
import { tr } from '../words/tr.ts';

/** What the page makes of a project's news: what the four show in the room, and what of it waits for the person. */

/** A desk nobody works at. */
const AT_REST = deskView({ works: [], helpers: [], foretold: [] });

/** The desk's view as the room draws it. A mood this app does not know is none. */
function viewOf(desk: DeskNews | undefined): DeskView {
  if (desk === undefined) return AT_REST;
  const { shown } = desk;
  return shown.mood !== null && !(MOODS as readonly string[]).includes(shown.mood) ? AT_REST : (shown as DeskView);
}

/** The four desks of a project, told of at `at`, and the discussion under way there. A project nothing was heard of is at rest. */
export function liveDesks(news: RoomNews | undefined, lead: Vendor, at: number, talk: RoomTalk | null = null): LiveDesks {
  const each = <T>(of: (desk: DeskNews | undefined) => T): Record<Vendor, T> => Object.fromEntries(VENDORS.map((vendor) => [vendor, of(news?.desks[vendor])])) as Record<Vendor, T>;
  return { views: each(viewOf), helpers: each((desk) => desk?.helpers ?? 0), crew: each((desk) => desk?.crew ?? []), lead, at, talk };
}

/** The same while the person arranges the room: the four stay at their places, whatever they want or talk over, and go on with their work there. */
export const seatedDesks = (live: LiveDesks): LiveDesks => ({ ...live, talk: null, views: Object.fromEntries(VENDORS.map((vendor) => [vendor, { ...live.views[vendor], call: null }])) as Record<Vendor, DeskView> });

/** The answer on a card of work done outside the app: the person has seen it. */
export const SEEN = 'seen';
/** The answer that shows the conversation a card is about. */
export const OPEN_CHAT = 'open-chat';

/**
 * The cards for what waits for the person in a project, outside the conversations of the app: what is asked in a
 * terminal can only be answered there, and the card says so; what is done, and an allowance used up, is put away once
 * seen. The conversation `open` has its own cards in the chat; one for another conversation leads there.
 */
export function outsideCards(news: RoomNews | undefined, project: string, open: string | null): PendingCard[] {
  return VENDORS.flatMap((vendor): PendingCard[] => {
    const desk = news?.desks[vendor];
    if (desk === undefined || desk.shown.call === null || (desk.chat !== null && desk.chat === open)) return [];
    const { call, allowanceGone, failed, said } = desk.shown;
    const card = { vendor, name: NAMES[vendor], room: project, ask: desk.chat ?? '', tryout: false } as const;
    if (desk.chat !== null) {
      const reason = allowanceGone ? tr`額度用完了，先停在這裡` : call !== 'done' ? tr`另一個對話有事要你決定` : failed ? tr`另一個對話沒做完就停了，去看看怎麼了` : tr`另一個對話做完了，去看看結果`;
      return [{ ...card, reason, answers: [{ id: OPEN_CHAT, name: tr`打開對話`, tone: 'confirm', does: tr`換到那個對話` }] }];
    }
    const seen = { id: SEEN, name: tr`知道了`, tone: 'plain', does: tr`讓它回座位` } as const;
    if (allowanceGone) return [{ ...card, reason: tr`額度用完了，先停在這裡`, answers: [{ ...seen, does: tr`讓它去睡覺，補滿後可以再叫它` }] }];
    if (call === 'done') return [{ ...card, reason: failed ? tr`在終端機沒做完就停了，請到終端機看看怎麼了` : said === null ? tr`這是在終端機做完的，請到終端機看結果` : tr`這是在終端機做完的，請到終端機看。它說：${said}`, answers: [seen] }];
    return [{ ...card, reason: said === null ? tr`有事要你決定（請回到終端機的視窗回答）` : tr`${said}（請回到終端機的視窗回答）`, answers: [] }];
  });
}
