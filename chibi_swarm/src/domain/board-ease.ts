import type { Effort, Pick, Seat } from '../contracts/board.ts';

/**
 * Up to 0.32.1 every seat of the app's own boards was asked to think hard, whatever its work. The boards that were saved
 * then have their small work set to less, once. What the person chose is not known by its value alone: so it is done
 * only where nothing says that they chose anything, in a seat of the app's own, by its id, whose place still has the
 * very model and effort that board had there.
 */
const one = (vendor: Pick['vendor'], model: string | null, effort: Effort | null): Pick => ({ vendor, model, effort });
const [NEON, ASTRA, OPUS, SONNET, GROK] = [one('gemini', 'gemini-4-neon', 'high'), one('gpt', 'gpt-6.3-astra', 'high'), one('claude', 'claude-opus-5-6', 'high'), one('claude', 'claude-sonnet-5-6', 'high'), one('grok', null, null)];

/** The seats for small work as those boards had them: this is how it was, and stays so whatever the boards of now have. */
const WERE: ReadonlyMap<string, readonly Pick[]> = new Map(
  Object.entries({
    lead: [OPUS, NEON, ASTRA],
    idea: [NEON, SONNET],
    doubt: [ASTRA, GROK],
    analysis: [NEON, SONNET, ASTRA],
    google: [NEON],
    x: [GROK, NEON],
    read: [NEON],
    'art-find': [NEON, GROK],
    'art-draw': [NEON, ASTRA, GROK],
    'art-mend': [NEON, ASTRA, GROK],
    'motion-script': [OPUS, NEON, ASTRA],
    'motion-key': [NEON, ASTRA, GROK],
    'ui-find': [NEON, GROK],
    'ui-words': [SONNET, ASTRA],
    'writing-find': [NEON, GROK],
    'writing-plan': [NEON, OPUS, ASTRA],
    'writing-art': [NEON, ASTRA, GROK],
    'research-find': [NEON, GROK],
    'research-people': [GROK, NEON],
    'research-match': [NEON, SONNET, ASTRA],
    'research-table': [NEON, SONNET],
  }),
);
const isSame = (a: Pick, b: Pick | undefined): boolean => a.vendor === b?.vendor && a.model === b.model && a.effort === b.effort;

export const withEase = <T extends { readonly seats: readonly Seat[] }>(board: T): T => ({
  ...board,
  seats: board.seats.map((seat) => ({ ...seat, picks: seat.picks.map((pick, at) => (pick.effort === 'high' && isSame(pick, WERE.get(seat.id)?.[at]) ? { ...pick, effort: 'medium' as const } : pick)) })),
});
