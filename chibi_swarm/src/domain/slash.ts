import type { Command } from '../contracts/chat.ts';
import type { Phrase } from '../contracts/phrases.ts';
import { COMPACT } from './commands.ts';
import { phraseWords } from './phrases.ts';
import { tr } from '../words/tr.ts';

/** What comes up over the input once a slash is written there: what the app does, the sentences the person says often, and what the one who leads brings along. */

export const APP_ACTS = ['meeting', 'new', 'plan', 'compact', 'board'] as const;
export type AppAct = (typeof APP_ACTS)[number];
const ACTS: Readonly<Record<AppAct, { readonly name: string; readonly does: string }>> = {
  meeting: { name: tr`開會`, does: tr`請兩位以上一起想一個問題，最後整理成結論` },
  new: { name: tr`開新對話`, does: tr`換一件事，從頭開始聊` },
  plan: { name: tr`先規劃`, does: tr`只看不改，先把計畫寫給你看` },
  compact: { name: tr`整理對話`, does: tr`聊很久變慢時用。前面的內容濃縮成重點，接著聊更省額度` },
  board: { name: tr`打開分工板`, does: tr`看看或調整誰做什麼` },
};

export type SlashRow = {
  readonly key: string;
  readonly group: 'app' | 'phrases' | 'own';
  readonly name: string;
  /** What can be written for it; none for a sentence. */
  readonly code: string | null;
  readonly does: string;
} & ({ readonly group: 'app'; readonly act: AppAct } | { readonly group: 'phrases' | 'own' });

/** What the person looks for, once what is written is a slash and one word at the most; null: it is something else. A keyboard for Chinese writes a wide slash. */
export function slashQuery(draft: string): string | null {
  const [, query] = /^[/／](\S*)$/u.exec(draft) ?? [];
  return query?.toLowerCase() ?? null;
}

/** All there are: `acts`, those of the app that can be done just now. */
export function slashRows(acts: readonly AppAct[], phrases: readonly Phrase[], own: readonly Command[]): readonly SlashRow[] {
  return [
    ...acts.map((act): SlashRow => ({ key: `app:${act}`, group: 'app', act, code: `/${act}`, ...ACTS[act] })),
    ...phrases.map((one): SlashRow => ({ key: `phrase:${one.id}`, group: 'phrases', name: phraseWords(one), code: null, does: '' })),
    // To put in short what was said is among those of the app, which says what that is good for.
    ...own.filter(({ name }) => name !== COMPACT).map(({ name, does, hint }): SlashRow => ({ key: `own:${name}`, group: 'own', name, code: `/${name}`, does: does === '' ? (hint ?? '') : does })),
  ];
}

/** How well one fits what is looked for, the best 0; null: not at all. A plugin's stand behind its name (`tools:pdf`). */
function fits(row: SlashRow, query: string): number | null {
  const [name, code] = [row.name.toLowerCase(), row.code?.slice(1).toLowerCase() ?? ''];
  // What is written out in full comes before a sentence that is called the same.
  if (code === query) return 0;
  if (name === query) return 1;
  if (code !== '' && code.startsWith(query)) return 2;
  if (name.startsWith(query) || code.split(':').some((part) => part.startsWith(query))) return 3;
  if (name.includes(query) || code.includes(query)) return 4;
  return row.does.toLowerCase().includes(query) ? 5 : null;
}
/** Those that fit, the best first; all of them, as they stand, where nothing is looked for yet. */
export function slashFound(rows: readonly SlashRow[], query: string): readonly SlashRow[] {
  if (query === '') return rows;
  return rows
    .flatMap((row) => {
      const how = fits(row, query);
      return how === null ? [] : [{ row, how }];
    })
    .sort((a, b) => a.how - b.how)
    .map(({ row }) => row);
}
