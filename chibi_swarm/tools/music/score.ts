/** Reading a score: chords by their names and melodies by notes and beats, as they stand in tunes.ts. */

const STEP: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const sign = (text: string): number => (text === '#' ? 1 : text === 'b' ? -1 : 0);
/** What a chord is made of over its root: first what tells it apart, then what colours it. */
const CHORDS: Readonly<Record<string, readonly number[]>> = {
  '': [0, 4, 7], m: [0, 3, 7], 6: [4, 7, 9, 0], m6: [3, 7, 9, 0], 7: [4, 10, 7, 0], maj7: [4, 11, 7, 0], m7: [3, 10, 7, 0], 9: [4, 10, 2, 7], maj9: [4, 11, 2, 7], m9: [3, 10, 2, 7],
  13: [4, 10, 9, 2], '7b9': [4, 10, 1, 7], '9sus': [5, 10, 2, 7], '13sus': [5, 10, 2, 9], dim: [0, 3, 6, 9], add9: [0, 4, 7, 2],
};

export type Chord = { readonly name: string; readonly bass: number; readonly root: number; readonly tones: readonly number[]; readonly from: number; readonly beats: number };
export type Sung = { readonly key: number; readonly from: number; readonly beats: number };

/** Bars between bars, chords within one between blanks: they share it evenly. */
export function chordsOf(text: string, beats: number): Chord[] {
  return text.split('|').flatMap((bar, i) => {
    const names = bar.trim().split(/\s+/);
    return names.map((name, k) => {
      const read = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(name);
      const kind = read === null ? undefined : CHORDS[read[3]!];
      if (read === null || kind === undefined) throw new Error(`no such chord: ${name}`);
      const root = (STEP[read[1]!]! + sign(read[2]!) + 12) % 12;
      return { name, root, bass: read[4] === undefined ? root : (STEP[read[4]]! + sign(read[5]!) + 12) % 12, tones: kind.map((step) => (root + step) % 12), from: i * beats + (k * beats) / names.length, beats: beats / names.length };
    });
  });
}

/** `E5*1.5` is a note and its beats (one, if it says none), `r` a rest. Each bar has to be full. */
export function sungOf(text: string, beats: number): Sung[] {
  return text.split('|').flatMap((bar, i) => {
    let at = 0;
    const notes: Sung[] = [];
    for (const word of bar.trim().split(/\s+/)) {
      const read = /^(?:r|([A-G])([#b]?)(\d))(?:\*([\d.]+))?$/.exec(word);
      if (read === null) throw new Error(`no such note: ${word}`);
      const long = Number(read[4] ?? 1);
      if (read[1] !== undefined) notes.push({ key: 12 * (Number(read[3]) + 1) + STEP[read[1]]! + sign(read[2]!), from: i * beats + at, beats: long });
      at += long;
    }
    if (Math.abs(at - beats) > 1e-6) throw new Error(`bar ${i + 1} has ${at} beats: ${bar}`);
    return notes;
  });
}

/** The chords laid under a hand: each tone where it is nearest to one of the chord before, between `low` and `high`. */
export function voiced(chords: readonly Chord[], low: number, high: number): number[][] {
  let before: number[] = [];
  return chords.map(({ tones }) => {
    const spots = tones.map((tone) => Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((key) => key % 12 === tone));
    let best: { hand: number[]; cost: number } | null = null;
    const middle = (low + high) / 2;
    const go = (i: number, hand: number[]): void => {
      if (i === spots.length) {
        const keys = [...hand].sort((a, b) => a - b);
        const wide = keys.at(-1)! - keys[0]!;
        const close = keys.slice(1).filter((key, k) => key - keys[k]! < 2).length;
        const moved = before.length === 0 ? 0 : keys.reduce((sum, key) => sum + Math.min(...before.map((was) => Math.abs(was - key))), 0);
        const cost = moved + Math.max(0, wide - 14) * 3 + close * 5 + Math.abs(keys.reduce((a, b) => a + b, 0) / keys.length - middle) * 0.7;
        if (best === null || cost < best.cost) best = { hand: keys, cost };
        return;
      }
      for (const key of spots[i]!) go(i + 1, [...hand, key]);
    };
    go(0, []);
    return (before = best!.hand);
  });
}

/** Whether a long note on the beat sits badly in its chord: a half step over one of its tones, which grates. Empty: all is well. */
export function clashes(sung: readonly Sung[], chords: readonly Chord[]): string[] {
  return sung.flatMap(({ key, from, beats }) => {
    if (beats < 1) return [];
    const chord = chords.find((one) => from >= one.from - 1e-6 && from < one.from + one.beats - 1e-6);
    if (chord === undefined || chord.tones.includes(key % 12)) return [];
    const under = chord.tones.find((tone) => (tone + 1) % 12 === key % 12);
    return under === undefined ? [] : [`beat ${from} of ${chord.name}: ${key} is a half step over ${under}`];
  });
}
