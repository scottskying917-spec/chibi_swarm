import { useEffect, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { Command } from '../../contracts/chat.ts';
import { commandsOf } from '../../domain/commands.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { slashFound, slashQuery, type SlashRow } from '../../domain/slash.ts';
import { ask } from '../app-link.ts';
import { useDismiss } from './dismiss.ts';
import './slash-menu.css';
import { tr } from '../../words/tr.ts';

/** The list that comes up over the input once a slash is written there. The keyboard stays in the input, which goes through it. */

export const SLASH_ID = 'slash-menu';
export const slashRowId = (at: number): string => `${SLASH_ID}-${at}`;

export type Slash = {
  readonly rows: readonly SlashRow[];
  /** The one that Enter takes. */
  readonly at: number;
  /** Nothing is looked for yet: they stand in their groups. */
  readonly whole: boolean;
  readonly vendor: Vendor;
  onAt(at: number): void;
  onPick(row: SlashRow): void;
  onClose(): void;
};

/** The list for what is written: the person goes through it and may close it. What it gives makes the list of all there are; null: nothing comes up. */
export function useSlash(draft: string): { shut(): void; list(vendor: Vendor, all: readonly SlashRow[], onPick: (row: SlashRow) => void): Slash | null } {
  const query = slashQuery(draft);
  /** The person closed the list: it stays so until they begin with a slash anew. */
  const [isShut, setIsShut] = useState(false);
  if (isShut && query === null) setIsShut(false);
  const [mark, setMark] = useState({ query, at: 0 });
  const list = (vendor: Vendor, all: readonly SlashRow[], onPick: (row: SlashRow) => void): Slash | null => {
    const rows = query === null || isShut ? [] : slashFound(all, query);
    if (rows.length === 0) return null;
    // With other words to look for it is the first again.
    const at = mark.query === query ? Math.min(mark.at, rows.length - 1) : 0;
    return { rows, at, whole: query === '', vendor, onAt: (next) => setMark({ query, at: next }), onPick, onClose: () => setIsShut(true) };
  };
  // For words that are put at the input as they stand, which are not looked for.
  return { shut: () => setIsShut(true), list };
}

export function SlashMenu({ rows, at, whole, vendor, field, onAt, onPick, onClose }: Slash & { readonly field: React.RefObject<HTMLTextAreaElement | null> }): React.JSX.Element {
  const menu = useRef<HTMLDivElement>(null);
  useDismiss(menu, field, onClose);
  useEffect(() => void menu.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }), [at, rows]);
  const heads: Readonly<Record<SlashRow['group'], string>> = { app: tr`常用動作`, phrases: tr`常用的話`, own: tr`${NAMES[vendor]} 的技能和指令` };
  return (
    <div ref={menu} id={SLASH_ID} className="slash-menu" role="listbox" aria-label={tr`常用指令`}>
      {rows.map((row, index) => (
        <div key={row.key} role="presentation">
          {whole && row.group !== rows[index - 1]?.group && <p className="slash-head">{heads[row.group]}</p>}
          <div
            id={slashRowId(index)}
            className="slash-row"
            role="option"
            aria-selected={index === at}
            // The input keeps the keyboard.
            onMouseDown={(event) => event.preventDefault()}
            onMouseMove={() => index !== at && onAt(index)}
            onClick={() => onPick(row)}
          >
            <b>{row.name}</b>
            {row.group === 'app' && <code>{row.code}</code>}
            {row.does !== '' && <small>{row.does}</small>}
          </div>
        </div>
      ))}
      <p className="slash-foot">{tr`↑↓ 選，Enter 使用，Esc 關掉`}</p>
    </div>
  );
}

/**
 * What the one who leads can be told to do by name. `told`: as its program has said; until it has, the skills that lie on
 * this computer for it, which are looked for once `isWanted`.
 */
export function useAble(project: string | null, vendor: Vendor, told: readonly Command[] | null, isWanted: boolean): readonly Command[] {
  const [found, setFound] = useState<{ readonly of: string; readonly commands: readonly Command[] } | null>(null);
  const of = `${project} ${vendor}`;
  const looks = isWanted && told === null && project !== null;
  useEffect(() => {
    if (!looks) return;
    let isGone = false;
    void ask({ type: 'papers', project }).then((reply) => {
      if (isGone || !reply.ok) return;
      const skills = reply.value.filter((one) => one.kind === 'skill' && one.readBy.includes(vendor));
      setFound({ of, commands: commandsOf(skills.map(({ name, does }) => ({ name, does }))) });
    });
    return () => void (isGone = true);
  }, [looks, project, vendor, of]);
  return told ?? (found?.of === of ? found.commands : []);
}
