import type { Said } from './adapter.ts';
import { plainLine } from '../contracts/plain-text.ts';

/** The model's plan as the app says it, from each step's words and state. The vendors word the state in two ways. */
export const planOf = (steps: readonly (readonly [words: string | null, state: unknown])[]): Extract<Said, { type: 'plan' }> => ({
  type: 'plan',
  steps: steps
    .map(([words, state]) => ({
      text: plainLine(words ?? '').slice(0, 400),
      status: state === 'completed' ? ('done' as const) : state === 'inProgress' || state === 'in_progress' ? ('doing' as const) : ('pending' as const),
    }))
    .filter((step) => step.text !== '')
    .slice(0, 100),
});
