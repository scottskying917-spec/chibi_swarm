import { TITLE_MOST, type ChatEvent, type ChatEventOf, type ChatRecord } from '../contracts/chat.ts';
import { recover } from './chat-log.ts';
import { cut } from './handover.ts';
import { tr } from '../words/tr.ts';

/**
 * Another conversation out of one there is (「從這裡另開對話」): it has all that was said up to the end of a turn, and
 * goes on by itself. Nothing in it leads to a conversation a vendor keeps: whoever leads it is told what was said, and
 * begins one of its own, so that no two of the app's ever write into the same one.
 */

/** A picture or a film that is kept beside a record. */
type Shown = ChatEventOf<'pictures'>['pictures'][number];
export type KeptPicture = { readonly id: string; readonly type: Shown['type'] };
export type Branch = { readonly records: readonly ChatRecord[]; /** What the turns in it show, each once. */ readonly pictures: readonly KeptPicture[] };

/** The turn a line of a record is about; null: it is about none. */
function turnOf(record: ChatRecord): number | null {
  if (record.type === 'event') return record.event.turn;
  if (record.type === 'changes-applied') return record.applied.turn;
  return record.type === 'answer-permission' || record.type === 'answer-question' || record.type === 'page-picture' ? record.turn : null;
}

/** An event as the branch has it: with no conversation of a vendor's in it, of no terminal, and with nothing to take back, for that is for the one it happened in. */
function eventIn(chat: string, e: ChatEvent): ChatEvent {
  if (e.type === 'session') return { ...e, chat, vendorSession: null };
  if (e.type === 'turn-files') return { ...e, chat, kept: e.kept === 'yes' ? 'original' : e.kept };
  if (e.type !== 'turn-started') return { ...e, chat };
  const { heard: _, late: __, ...begun } = e;
  return { ...begun, chat };
}

/** A line as the branch has it; none where it says something of the first conversation alone: how it was made and named, and what a vendor's own conversation was given. */
function lineIn(chat: string, record: ChatRecord): readonly ChatRecord[] {
  switch (record.type) {
    case 'created':
    case 'renamed':
    case 'branched':
    case 'handed':
      return [];
    case 'changes-applied':
      return [{ ...record, chat, applied: { ...record.applied, copied: true } }];
    case 'event':
      return [{ ...record, chat, event: eventIn(chat, record.event) }];
    default:
      return [{ ...record, chat }];
  }
}

/** The pictures these lines show. */
function picturesOf(records: readonly ChatRecord[]): readonly KeptPicture[] {
  const all = records.flatMap((record): readonly KeptPicture[] => {
    if (record.type === 'prompt') return (record.attached ?? []).flatMap((one) => (one.is === 'picture' ? [one] : []));
    if (record.type === 'page-picture') return [record.picture];
    return record.type === 'event' && record.event.type === 'pictures' ? record.event.pictures : [];
  });
  return [...new Map(all.map(({ id, type }) => [id, { id, type }])).values()];
}

/** What a branch of a conversation of this name is called, before the person names it. */
export function branchName(title: string): string {
  const room = TITLE_MOST - tr`${''}（分出來的）`.length;
  return tr`${cut(title, room)}（分出來的）`;
}

/**
 * The record of a new conversation, `chat`, that begins with all that is on this one's up to the end of `turn`, and
 * what is to be copied with it. What came later for that turn, as a picture made afterwards, is in it too. Null where
 * there is no such turn, or it is not over. `title`: what the first one is called.
 */
export function branchOf(records: readonly ChatRecord[], turn: number, { chat, title, at }: { readonly chat: string; readonly title: string; readonly at: string }): Branch | null {
  const [first] = records;
  const end = records.findIndex((record) => record.type === 'event' && record.event.type === 'turn-ended' && record.event.turn === turn);
  if (first?.type !== 'created' || end < 0) return null;
  const its = records.filter((record, place) => place <= end || (turnOf(record) ?? Infinity) <= turn);
  const said: readonly ChatRecord[] = [{ ...first, chat, at }, ...its.flatMap((record) => lineIn(chat, record))];
  const begins: readonly ChatRecord[] = [
    { v: 1, at, chat, type: 'branched', title },
    { v: 1, at, chat, type: 'renamed', title: branchName(title) },
  ];
  return { records: [...said, ...recover(said, at), ...begins], pictures: picturesOf(said) };
}

/** What happened in a conversation itself: without what it has from the one it was branched from, where that is counted already. */
export const ownRecords = (records: readonly ChatRecord[]): readonly ChatRecord[] => records.slice(records.findLastIndex((record) => record.type === 'branched') + 1);
