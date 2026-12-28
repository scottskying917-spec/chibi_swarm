import { readAnswer, wishWords } from '../../maker/ask.ts';
import type { Came } from './asking.ts';
import { keepDraft, newDraft } from './draft.ts';

/** What 「AI 幫我搭」 needs of the wardrobe (`asking.ts`): it is large, so it is a part of its own. */
export const words = wishWords;
export function keep(text: string): Came | null {
  const answer = readAnswer(text);
  if (answer === null) return null;
  const of = newDraft();
  if (!keepDraft(of, answer.look)) throw new Error('no room to keep it');
  return { of, name: answer.look.name, says: answer.says, missing: answer.missing };
}
