/** What the main process and the process that holds the terminals say to each other. Both are the app's own: nothing here comes from outside. */

/** A program of a vendor's in a terminal of its own: the file itself with its arguments, never a line for a shell. */
export type TerminalStart = {
  readonly file: string;
  readonly args: readonly string[];
  readonly folder: string;
  readonly env: Readonly<Record<string, string>>;
  readonly cols: number;
  readonly rows: number;
};

/** How large a terminal is that is begun before anybody looks at it. */
export const FIRST_SIZE = { cols: 80, rows: 24 } as const;

export type ToTerminals =
  | { readonly type: 'open'; readonly id: string; readonly start: TerminalStart }
  | { readonly type: 'write'; readonly id: string; readonly text: string }
  | { readonly type: 'size'; readonly id: string; readonly cols: number; readonly rows: number }
  | { readonly type: 'close'; readonly id: string };

export type FromTerminals =
  | { readonly type: 'said'; readonly id: string; readonly text: string }
  /** `begun`: false when the program could not be started at all. The last word about this one. */
  | { readonly type: 'ended'; readonly id: string; readonly begun: boolean };
