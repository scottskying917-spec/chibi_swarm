import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Paper } from '../contracts/app-api.ts';

/**
 * What the list of rules and skills shows as one. A skill for all four lies in more than one place, for not all of them
 * look in the same one, and each place may have it in words of its own: to the person it is one skill all the same.
 */

/** All the copies of one of them, the one that is shown first at the head. */
export type PaperCard = readonly [Paper, ...Paper[]];

/** Of a project and of everybody are two: each goes for other work, and is taken away by itself. */
const sameOne = (a: Paper, b: Paper): boolean => a.kind === 'skill' && b.kind === 'skill' && a.everywhere === b.everywhere && a.name.toLowerCase() === b.name.toLowerCase();

export function cardsOf(papers: readonly Paper[]): readonly PaperCard[] {
  const cards: [Paper, ...Paper[]][] = [];
  for (const paper of papers) {
    const its = cards.find(([first]) => sameOne(first, paper));
    if (its === undefined) cards.push([paper]);
    else its.push(paper);
  }
  return cards;
}

/** Whoever reads one of the copies, each once. */
export const faces = (card: readonly Paper[]): readonly Vendor[] => VENDORS.filter((vendor) => card.some(({ readBy }) => readBy.includes(vendor)));

/** Who has it no more without this copy: whoever reads another one as well goes on with that. */
export function onlyBy(card: readonly Paper[], paper: Paper): readonly Vendor[] {
  const rest = faces(card.filter((one) => one.id !== paper.id));
  return paper.readBy.filter((vendor) => !rest.includes(vendor));
}
