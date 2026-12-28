import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * What is said in a terminal the app has opened with Claude Code: that program tells nobody afterwards, so the hook it was
 * started with (`--settings`, for this one start alone) writes down what the person said and the last the model answered.
 * It goes into the app's own folder, is read into the conversation it belongs to, and is taken away again.
 */
const NAMED = /^[\w-]{1,80}$/;
/** What of one thing Claude Code tells is kept, as a line of the file; null: nothing. */
export function saidLine(told: unknown): string | null {
  if (typeof told !== 'object' || told === null) return null;
  const { hook_event_name: event, session_id: session, prompt, last_assistant_message: answer } = told as Record<string, unknown>;
  const by = event === 'UserPromptSubmit' ? 'person' : event === 'Stop' ? 'model' : null;
  const text = by === 'person' ? prompt : answer;
  return by === null || typeof session !== 'string' || typeof text !== 'string' ? null : JSON.stringify({ session, by, text });
}
export function keepSaid(folder: string, terminal: string, told: unknown): void {
  const line = saidLine(told);
  if (line !== null && NAMED.test(terminal)) appendFileSync(join(folder, `${terminal}.jsonl`), `${line}\n`);
}
