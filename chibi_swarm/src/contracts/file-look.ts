import type { SHOWN_TYPES } from './chat.ts';

/** What the page is given to show of a file a conversation tells of. It never says where on this computer the file lies. */

/** A table out of a file: what each column is called, and the lines under that. `moreRows`, `moreColumns`: so many of the file's are not among them. */
export type FileTable = { readonly head: readonly string[]; readonly rows: readonly (readonly string[])[]; readonly moreRows: number; readonly moreColumns: number };

/**
 * `words`: Markdown. `page`: a page of the web, with what could run or fetch taken out of it (`stillPage`). `other`: a kind that is not
 * shown. `pdf`: where the window finds it, for as long as no other is looked at. `heavy`: too much to be shown. `secret`: its name says that it holds passwords or keys. `outside`: it is not in
 * the project, or leads out of it.
 */
export type FileLook =
  | ({ readonly name: string; /** In bytes. */ readonly size: number } & (
      | { readonly is: 'words' | 'text'; readonly text: string }
      | { readonly is: 'table'; readonly table: FileTable }
      | { readonly is: 'page'; readonly html: string }
      | { readonly is: 'picture'; readonly type: (typeof SHOWN_TYPES)[number] | 'svg+xml'; readonly bytes: Uint8Array<ArrayBuffer> }
      | { readonly is: 'pdf'; readonly at: string }
      | { readonly is: 'other' | 'heavy' | 'secret' }
    ))
  | { readonly is: 'folder'; readonly name: string }
  | { readonly is: 'outside' };
