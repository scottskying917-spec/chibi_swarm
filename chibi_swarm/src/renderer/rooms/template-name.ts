import { TEMPLATE_NAME_MOST, type SavedRoom } from '../../contracts/rooms.ts';
import { cut } from '../../domain/model-answer.ts';

/** This name for a new template, with a number where it is taken. */
export function freeName(base: string, templates: readonly Pick<SavedRoom, 'name'>[]): string {
  const taken = new Set(templates.map(({ name }) => name));
  for (let i = 1; ; i++) {
    const number = i === 1 ? '' : ` ${i}`;
    const name = `${cut(base, TEMPLATE_NAME_MOST - number.length)}${number}`;
    if (!taken.has(name)) return name;
  }
}
