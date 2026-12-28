import { useEffect, useRef, useState } from 'react';
import { tr } from '../words/tr.ts';

const SAID_MS = 1500;

/** Puts words on the clipboard, and says for a moment that it did, or that it could not. */
export function useCopy(): readonly [said: string | null, copy: (text: string) => void] {
  const [said, setSaid] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = (what: typeof said) => {
    setSaid(what);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaid(null), SAID_MS);
  };
  return [said, (text) => void navigator.clipboard.writeText(text).then(() => say(tr`已複製`), () => say(tr`沒複製到`))];
}
