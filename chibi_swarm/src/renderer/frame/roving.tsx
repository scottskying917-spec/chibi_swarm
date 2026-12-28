import { useLayoutEffect, useRef } from 'react';

const CHOSEN = '[aria-checked="true"], [aria-pressed="true"], [aria-selected="true"], [aria-current="true"]';
/** The one that is next to it in that direction, as they stand on the page. */
function towards(all: readonly HTMLElement[], from: HTMLElement, key: string): HTMLElement | undefined {
  const at = all.indexOf(from);
  if (key === 'ArrowRight') return all[at + 1];
  if (key === 'ArrowLeft') return all[at - 1];
  if (key === 'Home') return all[0];
  if (key === 'End') return all.at(-1);
  if (key !== 'ArrowDown' && key !== 'ArrowUp') return undefined;
  const way = key === 'ArrowDown' ? 1 : -1;
  const here = from.getBoundingClientRect();
  const middle = here.left + here.width / 2;
  const others = all.map((one) => ({ one, at: one.getBoundingClientRect() })).filter((other) => (other.at.top - here.top) * way > 4);
  const row = Math.min(...others.map((other) => Math.abs(other.at.top - here.top)));
  const aside = (other: (typeof others)[number]): number => Math.abs(other.at.left + other.at.width / 2 - middle);
  return others.filter((other) => Math.abs(Math.abs(other.at.top - here.top) - row) < 4).sort((a, b) => aside(a) - aside(b))[0]?.one;
}
/** A group of buttons in which Tab stops once, and the arrow keys go on from one to the next: up and down as the rows stand on the page. `chooses`: the one they come to is chosen, as with any other choice of one of a few; not where that does more than be seen in the same card. */
export function Roving({ chooses = false, children, ...more }: React.ComponentProps<'div'> & { chooses?: boolean }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const buttons = (): HTMLElement[] => [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
  const stopAt = (one: Element | undefined): void => {
    for (const button of buttons()) button.tabIndex = button === one ? 0 : -1;
  };
  // Who is chosen, or whether there is a button at all, may be another with each drawing.
  useLayoutEffect(() => {
    const all = buttons();
    stopAt(all.find((one) => one === document.activeElement) ?? all.find((one) => one.matches(CHOSEN)) ?? all[0]);
  });
  return (
    <div
      ref={box}
      {...more}
      onFocus={(event) => stopAt(event.target.closest('button') ?? undefined)}
      onKeyDown={(event) => {
        const from = (event.target as Element).closest('button');
        if (from === null || event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey || !/^(Arrow|Home$|End$)/.test(event.key)) return;
        event.preventDefault();
        const to = towards(buttons(), from, event.key);
        to?.focus();
        if (chooses) to?.click();
        to?.scrollIntoView({ block: 'nearest' });
      }}
    >
      {children}
    </div>
  );
}
