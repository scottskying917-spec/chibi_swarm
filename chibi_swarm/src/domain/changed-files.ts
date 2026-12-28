import type { ChatEventOf, ChatRecord } from '../contracts/chat.ts';
import type { ChangedBy, FileNow, FileTrouble, KeptOnRecord, Ticked, Way, Went } from '../contracts/undo.ts';
import { sentences, tr } from '../words/tr.ts';
import { sinceTold } from './handover.ts';

/** The files a turn changed, as the person is shown them (「回到改之前」): which stand together, which are ticked to begin with, and all that is said of them. */

type Told = Pick<ChatEventOf<'turn-files'>, 'files' | 'more' | 'kept'>;
type File = Told['files'][number];
export type GroupName = ChangedBy | 'later' | 'no' | 'back';
export type Group = { readonly name: GroupName; readonly files: readonly (File & Pick<FileNow, 'no' | 'is'>)[] };

export const GROUP_WORDS: Readonly<Record<GroupName, string>> = {
  they: tr`他們改的`,
  other: tr`別的對話也改過的`,
  also: tr`同一段時間也變了的：可能是指令改的，也可能是你自己改的`,
  later: tr`後來又改過的：勾了會蓋掉後來的內容`,
  no: tr`沒辦法回去的`,
  back: tr`已經是改之前的樣子`,
};
const ORDER = Object.keys(GROUP_WORDS) as GroupName[];
/** The groups whose files can be ticked. */
export const canTick = (name: GroupName): boolean => name !== 'no' && name !== 'back';

/** Why what a file was is not kept, or why it was left as it is. */
export const TROUBLE_WORDS: Readonly<Record<FileTrouble, string>> = {
  big: tr`太大了，沒有記住原本的內容`,
  cloud: tr`內容只在雲端，沒有記住`,
  unread: tr`讀不到裡面的內容`,
  lost: tr`記住的內容不見了`,
  blocked: tr`那個位置現在放著別的東西`,
  busy: tr`正被別的程式打開，關掉再試一次`,
  'read-only': tr`設成唯讀了，沒有動它`,
  later: tr`剛剛又被改過，先沒有動它`,
  space: tr`硬碟空間不夠`,
  unknown: tr`沒有成功，可以再試一次`,
};

/** Why nothing of a turn can be put back. */
export const NOT_KEPT_WORDS: Readonly<Record<Exclude<KeptOnRecord, 'yes'>, string>> = {
  late: tr`這一輪開始時，來不及記住檔案原本的樣子，所以不能回到改之前。下一輪應該就可以了。`,
  many: tr`這個專案的檔案太多（超過兩萬個），App 沒有記住原本的樣子，所以不能回到改之前。`,
  heavy: tr`這個專案太大（超過 500 MB），App 沒有記住原本的樣子，所以不能回到改之前。`,
  space: tr`硬碟剩下的空間不夠，App 沒有記住檔案原本的樣子，所以不能回到改之前。`,
  trouble: tr`這一輪沒有成功記住檔案原本的樣子，所以不能回到改之前。`,
  original: tr`這是從另一個對話帶過來的。想回到改之前，請到原本的那個對話裡按。`,
};
export const GONE_WORDS = tr`原本的內容已經沒有留著了。App 只留每個專案最近 10 輪、14 天內的。`;
export const BUSY_WORDS = tr`這個專案還有人在做事。等他們做完，再按一次。`;
export const FAILED_WORDS = tr`沒有成功，請再試一次。`;

/** The one line of it. */
export function changedLine({ files, more }: Told): string {
  if (files.length + more === 0) return tr`這一輪可能改了檔案`;
  const theirs = files.filter(({ by }) => by === 'they').length;
  const rest = files.length - theirs + more;
  return theirs === 0 ? tr`這段時間有 ${rest} 個檔案變了` : rest === 0 ? tr`這次改了 ${theirs} 個檔案` : tr`這次改了 ${theirs} 個檔案，另外 ${rest} 個也變了`;
}

/** What is done to a file when it goes back, where that is more than another content. */
export const backWords = ({ change }: File): string | null => (change === 'added' ? tr`回去時會刪掉` : change === 'deleted' ? tr`回去時會放回來` : null);

/** The files in the groups they are shown in, by how each is now. One nothing is known of cannot be put back. */
export function groupsOf({ files }: Told, now: readonly FileNow[]): readonly Group[] {
  const by = new Map(now.map((file) => [file.path, file]));
  const nameOf = (file: File, is: FileNow | undefined): GroupName => (is === undefined ? 'no' : is.state === 'back' ? 'back' : is.no !== null ? 'no' : is.state === 'later' ? 'later' : file.by);
  const all = files.map((file) => ({ name: nameOf(file, by.get(file.path)), file: { ...file, no: by.has(file.path) ? by.get(file.path)!.no : ('lost' as const), is: by.get(file.path)?.is ?? '' } }));
  return ORDER.flatMap((name): Group[] => {
    const its = all.flatMap((one) => (one.name === name ? [one.file] : []));
    return its.length === 0 ? [] : [{ name, files: its }];
  });
}
/** Ticked before the person has touched anything: what the models said they changed, and nothing that could be the person's own. */
export const tickedFirst = (groups: readonly Group[]): readonly string[] => groups.flatMap(({ name, files }) => (name === 'they' ? files.map(({ path }) => path) : []));
/** What is asked for: with each file how it was when the person was shown it. */
export const askedFor = (groups: readonly Group[], ticked: ReadonlySet<string>): readonly Ticked[] => groups.flatMap(({ name, files }) => (canTick(name) ? files.flatMap(({ path, is }) => (ticked.has(path) ? [{ path, is }] : [])) : []));
/** Those that can go forth again. */
export const canGoForth = (groups: readonly Group[]): readonly Ticked[] => groups.flatMap(({ name, files }) => (name === 'back' ? files.flatMap(({ path, no, is }) => (no === null ? [{ path, is }] : [])) : []));

/** Files the person has put back or forth, and the model has not been told of. There and back again is as if nothing had happened: of such a one there is nothing to tell. */
export function noted(put: Map<string, Way>, files: readonly string[], way: Way): void {
  for (const file of files) if (put.has(file) && put.get(file) !== way) put.delete(file);
  else put.set(file, way);
}
/** Those of a conversation, by its record. A turn that began is no word of it: its words may never have gone out. */
export function notedSince(records: readonly ChatRecord[]): Map<string, Way> {
  const put = new Map<string, Way>();
  for (const record of sinceTold(records)) if (record.type === 'files-put') noted(put, record.files, record.way);
  return put;
}

/** What came of it, in a sentence. */
export function wentWords({ done, not }: Went, way: 'back' | 'forth'): string {
  const went = way === 'back' ? [tr`${done.length} 個檔案回到改之前了。`, tr`你下次說話時，App 會告訴主控。`] : [tr`${done.length} 個檔案換回改過的樣子了。`];
  return sentences(...(done.length === 0 ? [] : went), not.length > 0 && tr`${not.length} 個沒有動，原因寫在旁邊。`);
}
