import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import type { OwnSay, OwnSettings } from '../../contracts/own-settings.ts';
import { ask } from '../app-link.ts';

/** What the project shown brings along that acts by itself, whether its list is open, and what the person says of it. */
export type Brings = {
  /** The project it is about. */
  readonly project: string | null;
  /** Null: not known yet. */
  readonly own: OwnSettings | null;
  readonly open: boolean;
  onOpen(open: boolean): void;
  /** Resolves when it is kept; false: it was not, or is not what the person was shown any more. */
  onSay(say: OwnSay): Promise<boolean>;
  /** Looks again: something was just kept from beginning by what there is now. */
  onAgain(): void;
};

/**
 * Looks again when `after` changes, as a turn's end does, and when the person comes back to the window: whoever writes
 * in the project can have put something there. What the vendors' programs are started with does not hang on this.
 */
export function useBrings(project: string | null, after: string): Brings {
  const [seen, setSeen] = useState<{ readonly project: string; readonly own: OwnSettings } | null>(null);
  const [openIn, setOpenIn] = useState<string | null>(null);
  const [times, setTimes] = useState(0);
  const again = useCallback((): void => setTimes((before) => before + 1), []);
  useEffect(() => {
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [again]);
  const take = useEffectEvent((of: string, own: OwnSettings) => {
    setSeen({ project: of, own });
    if (own.state === 'none') setOpenIn((before) => (before === of ? null : before));
  });
  useEffect(() => {
    if (project === null) return;
    let here = true;
    void ask({ type: 'own-settings', project }).then((reply) => {
      if (here && reply.ok) take(project, reply.value);
    });
    return () => void (here = false);
  }, [project, after, times]);
  const own = seen !== null && seen.project === project ? seen.own : null;
  return {
    project,
    onAgain: again,
    own,
    open: project !== null && openIn === project,
    onOpen: (open) => setOpenIn(open ? project : null),
    async onSay(say) {
      if (project === null || own === null) return false;
      const reply = await ask({ type: 'own-settings-say', project, say, mark: own.mark });
      if (!reply.ok) return false;
      setSeen({ project, own: reply.value });
      return reply.value.state === (say === 'use' ? 'used' : 'left') || reply.value.state === 'none';
    },
  };
}
