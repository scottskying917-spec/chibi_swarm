import type { FromTerminals, TerminalStart, ToTerminals } from '../contracts/terminal.ts';

/** A program in a terminal, as `node-pty` holds it. */
export type Pty = {
  onData(told: (text: string) => void): unknown;
  onExit(told: () => void): unknown;
  write(text: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
};

/** What a program says is gathered for this long before it is passed on: one that draws its whole screen anew says it in many small pieces. */
export const GATHERED_MS = 12;

/** The terminals there are, each by the id the main process gave it. */
export function createTerminals(parts: { spawn(start: TerminalStart): Pty; say(message: FromTerminals): void; later(ms: number, run: () => void): void }): (message: ToTerminals) => void {
  const open = new Map<string, Pty>();
  /** Told to end, and not over yet. Told so a second time, `node-pty` brings this whole process down, and every other terminal in it. */
  const ending = new Set<string>();

  function begin(id: string, start: TerminalStart): void {
    let pty: Pty;
    try {
      pty = parts.spawn(start);
    } catch {
      return parts.say({ type: 'ended', id, begun: false });
    }
    open.set(id, pty);
    let gathered = '';
    const pass = (): void => {
      if (gathered !== '') parts.say({ type: 'said', id, text: gathered });
      gathered = '';
    };
    pty.onData((text) => {
      if (gathered === '') parts.later(GATHERED_MS, pass);
      gathered += text;
    });
    pty.onExit(() => {
      open.delete(id);
      ending.delete(id);
      pass();
      parts.say({ type: 'ended', id, begun: true });
    });
  }

  /** One that ended a moment ago throws at what is still asked of it, and one that is ending is past all of it: there is nothing left to do it to. */
  const on = (id: string, does: (pty: Pty) => void): void => {
    const pty = open.get(id);
    if (pty === undefined || ending.has(id)) return;
    try {
      does(pty);
    } catch {
      // Its end is on its way.
    }
  };

  return (message) => {
    switch (message.type) {
      case 'open':
        return begin(message.id, message.start);
      case 'write':
        return on(message.id, (pty) => pty.write(message.text));
      case 'size':
        return on(message.id, (pty) => pty.resize(message.cols, message.rows));
      case 'close':
        return on(message.id, (pty) => {
          ending.add(message.id);
          pty.kill();
        });
    }
  };
}
