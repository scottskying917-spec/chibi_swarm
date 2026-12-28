import { FitAddon } from '@xterm/addon-fit';
import { Terminal, type ITheme } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { FIRST_SIZE } from '../../contracts/terminal.ts';
import type { MakeScreen } from './terminals.ts';

/** How long the place has to have kept its size before the program is told of it: it draws all of its screen anew each time. */
const SETTLED_MS = 80;
/** The least a vendor's program can draw itself in. */
const LEAST = { cols: 20, rows: 5 };

/** A terminal's screen as `xterm` draws it, in an element that can be put anywhere. */
export const makeScreen: MakeScreen = async (told) => {
  const themed = document.querySelector('.frame') ?? document.documentElement;
  const theme = (): ITheme => {
    const colours = getComputedStyle(themed);
    const colour = (name: string): string => colours.getPropertyValue(name).trim();
    return { background: colour('--term-bg'), foreground: colour('--term-text'), cursor: colour('--term-cursor'), cursorAccent: colour('--term-bg'), selectionBackground: colour('--term-select') };
  };
  const term = new Terminal({
    ...FIRST_SIZE,
    fontFamily: '"Cascadia Mono", Consolas, "Microsoft JhengHei", monospace',
    fontSize: 13,
    scrollback: 3000,
    cursorBlink: true,
    // Without one of its own it would ask in a dialog that stops the whole page, and open a window.
    linkHandler: { activate: (_event, url) => told.link(url) },
    theme: theme(),
  });
  const fitting = new FitAddon();
  term.loadAddon(fitting);
  const element = document.createElement('div');
  element.className = 'terminal-screen';
  // What is typed there is the program's alone: Escape stops it, and does not put the chat away.
  element.addEventListener('keydown', (event) => event.stopPropagation());
  term.attachCustomKeyEventHandler((event) => {
    // The one key that is not the program's: whoever has only the keyboard could not get out again. None of the four has a use for it.
    if (event.key === 'F6' && event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (event.type === 'keydown') told.left();
      return false;
    }
    // Nobody takes it any more: the page goes on to the next thing by it, as everywhere.
    if (event.key === 'Tab' && told.isOver()) return false;
    // A new line, as in the chat. A terminal has no word of its own for it: the programs take a bare line feed (their Ctrl+J) for one.
    if (event.key === 'Enter' && event.shiftKey && !event.ctrlKey && !event.altKey && !event.isComposing) {
      event.preventDefault();
      if (event.type === 'keydown') told.typed('\n');
      return false;
    }
    if (event.type !== 'keydown' || !event.ctrlKey || event.altKey) return true;
    const key = event.key.toLowerCase();
    // As in Windows' own terminal: with something marked, Ctrl+C copies it; else it is the program's.
    if (key === 'c' && term.hasSelection()) {
      event.preventDefault();
      void navigator.clipboard.writeText(term.getSelection()).catch(() => undefined);
      term.clearSelection();
      return false;
    }
    // Left to the page, which then gives what is pasted to the screen.
    return key !== 'v';
  });
  term.onData(told.typed);
  term.onResize(({ cols, rows }) => told.sized(cols, rows));

  let opened = false;
  const fit = (): { cols: number; rows: number } => {
    if (!opened && element.isConnected) {
      opened = true;
      term.open(element);
    }
    const place = fitting.proposeDimensions();
    if (place !== undefined && Number.isFinite(place.cols) && Number.isFinite(place.rows)) term.resize(Math.max(place.cols, LEAST.cols), Math.max(place.rows, LEAST.rows));
    return { cols: term.cols, rows: term.rows };
  };
  let settling: ReturnType<typeof setTimeout> | undefined;
  const sizes = new ResizeObserver(() => {
    clearTimeout(settling);
    settling = setTimeout(() => element.isConnected && element.clientHeight > 0 && fit(), SETTLED_MS);
  });
  sizes.observe(element);
  // It is there for as long as its program, and the person may choose the other look meanwhile.
  const looks = new MutationObserver(() => void (term.options.theme = theme()));
  looks.observe(themed, { attributeFilter: ['data-theme'] });

  return {
    element,
    fit,
    write: (text) => term.write(text),
    read() {
      const { active } = term.buffer;
      const lines: string[] = [];
      let at = 0;
      for (let y = 0; y < active.length; y++) {
        const line = active.getLine(y)!;
        // Its end is of the line when that goes on in the next row, and else only what the screen is wider.
        const text = line.translateToString(active.getLine(y + 1)?.isWrapped !== true);
        if (line.isWrapped && lines.length > 0) lines[lines.length - 1] += text;
        else lines.push(text);
        if (y === active.baseY + active.cursorY) at = lines.length - 1;
      }
      return { lines, at };
    },
    reset: () => term.reset(),
    from(build) {
      if (build !== null) term.options.windowsPty = { backend: 'conpty', buildNumber: build };
    },
    focus: () => term.focus(),
    dispose() {
      clearTimeout(settling);
      sizes.disconnect();
      looks.disconnect();
      term.dispose();
      element.remove();
    },
  };
};
