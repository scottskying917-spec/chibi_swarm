import type { Vendor } from '../contracts/activity.ts';
import type { Effort } from '../contracts/board.ts';
import type { Program } from './programs.ts';

/** What a line of PowerShell cannot carry inside its single quotes, whatever is done to it: the curly quotes it takes for its own, and control characters. */
const UNSAFE = /[‘-„\u0000-\u001f]/;
/** What starts a program in PowerShell; null for a path no line of it can carry. */
export function startWords(program: Program): string | null {
  const words = [program.file, ...program.before];
  if (words.some((word) => UNSAFE.test(word) || word.includes('"'))) return null;
  return `& ${words.map((word) => `'${word.replaceAll("'", "''")}'`).join(' ')}`;
}

/** With what each vendor's program goes on with a conversation it knows by this id: one it had in the chat is one of its own. */
export const goesOnWith: Readonly<Record<Vendor, (session: string) => readonly string[]>> = {
  claude: (session) => ['--resume', session],
  gpt: (session) => ['resume', session],
  gemini: (session) => ['--conversation', session],
  grok: (session) => ['--resume', session],
};

/** With what a new conversation is begun by this name, where the program is told that at its start: the others have begun it by then. */
export const beginsWith = (session: string): readonly string[] => ['--session-id', session];

/** With what each vendor's program is started on this model, thinking this hard: else it would take whichever the person last had there, which may cost far more. */
export const withModel: Readonly<Record<Vendor, (model: string, effort: Effort | null) => readonly string[]>> = {
  claude: (model, effort) => ['--model', model, ...(effort === null ? [] : ['--effort', effort])],
  gpt: (model, effort) => ['-m', model, ...(effort === null ? [] : ['-c', `model_reasoning_effort=${effort}`])],
  gemini: (model, effort) => ['--model', model, ...(effort === null ? [] : ['--effort', effort])],
  grok: (model, effort) => ['-m', model, ...(effort === null ? [] : ['--reasoning-effort', effort])],
};
