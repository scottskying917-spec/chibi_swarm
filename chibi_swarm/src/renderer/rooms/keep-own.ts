import { TEMPLATES_MOST, type Arrangement, type SavedRoom } from '../../contracts/rooms.ts';
import { goneBy, sameRoom, type Arranged } from '../../domain/own-room.ts';
import { tr } from '../../words/tr.ts';
import type { Arranger } from './arranging.ts';
import { freeName } from './template-name.ts';

/**
 * Another room in the place of the person's own: what they arranged themselves is saved as a template by itself first,
 * and only once that is on the disk does the other one come. The steps back are there only until 「完成」, and what was
 * arranged for an hour is not to hang on one press. Where it cannot be saved the room stays, and the person is told why.
 */
export type KeepOwn = {
  readonly arranger: Pick<Arranger, 'seen' | 'tell' | 'inOrder'>;
  readonly templates: readonly SavedRoom[];
  /** The rooms that were asked for and are still there to look at. */
  readonly asked: readonly Arranged[];
  save(name: string, room: Arranged): Promise<boolean>;
  /** Whether this template is kept for sure: those that are shown can be older than what is on the disk. */
  isThere(id: string): Promise<boolean>;
};
type Next = { readonly style: string; readonly own: Arrangement | null };

/** Keeps what is there and is nowhere else, and then does `use`, which puts `next` there (`own` null: the style as it came). */
export async function keepingOwn(parts: KeepOwn, next: Next, use: () => void): Promise<void> {
  const project = parts.arranger.seen()?.project;
  if (project !== undefined) await parts.arranger.inOrder(() => putThere(parts, project, next, use));
}

/** False: the room stayed as it was, which the person was told. */
async function putThere({ arranger, templates, asked, save, isThere }: KeepOwn, project: string, next: Next, use: () => void): Promise<boolean> {
  let names: readonly { readonly name: string }[] = templates;
  const [there, sure]: [Arranged[], Set<SavedRoom>] = [[...asked], new Set()];
  for (;;) {
    const now = arranger.seen();
    // The person has gone elsewhere meanwhile.
    if (now?.project !== project) return true;
    // Looked at anew after each time: they may have gone on arranging.
    const gone = goneBy(next, now.history.now, there);
    // What is a template already need not be saved again, once it is known that it is one.
    const like = templates.find((one) => !sure.has(one) && gone.some((room) => sameRoom(room, { style: one.style, own: one })));
    if (like !== undefined) {
      sure.add(like);
      if (await isThere(like.id).catch(() => false)) there.push({ style: like.style, own: like });
      continue;
    }
    if (gone.length === 0) break;
    if (names.length + gone.length > TEMPLATES_MOST) {
      arranger.tell(tr`模板滿了，你的房間存不進去，所以先不換。刪掉幾個模板再試一次。`);
      return false;
    }
    for (const room of gone) {
      const name = freeName(tr`之前的房間`, names);
      if (!(await save(name, room).catch(() => false))) {
        if (arranger.seen()?.project === project) arranger.tell(tr`你的房間沒有存好，所以先不換。再試一次。`);
        return false;
      }
      names = [...names, { name }];
      there.push(room);
    }
  }
  use();
  if (names !== templates) arranger.tell(tr`換好了，你之前的房間存進「模板」了。`);
  return true;
}
