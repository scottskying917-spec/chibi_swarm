/** The app's background music, as scores: six small pieces of its own, three bright ones and three quiet ones. */
import { bass, block, box, dice, drop, felt, game, hall, hat, keys, kick, makeWay, pad, RATE, rim, shaker, snap, snare, string, tape, thumb, whistle, wood, type Drum, type Instrument, type Mix } from './instruments.ts';
import { chordsOf, sungOf, voiced, type Chord, type Sung } from './score.ts';

type Section = { readonly chords: string; readonly tune?: string };
export type Piece = { readonly id: string; readonly speed: number; readonly beats: number; readonly parts: Readonly<Record<string, Section>>; readonly order: readonly string[]; play(on: Stage): void };

/** Where a piece is played: it turns beats into seconds, with the lilt of the piece and a hand that is never quite exact. */
type Stage = {
  readonly mix: Mix;
  readonly luck: () => number;
  /** The bars one after the other, each with the part it is of. */
  readonly bars: readonly { readonly part: string; readonly nth: number; readonly first: boolean; readonly last: boolean }[];
  readonly chords: readonly Chord[];
  readonly tune: readonly (Sung & { readonly part: string })[];
  note(play: Instrument, key: number, beat: number, beats: number, gain: number, side?: number, hall?: number): void;
  drum(play: Drum, beat: number, gain: number, side?: number, hall?: number, lasts?: number): void;
};

/** A low note for the bass, near the one before. */
const low = (tone: number, floor = 33): number => floor + ((tone - (floor % 12) + 12) % 12);

const milkTea: Piece = {
  id: 'milk-tea', speed: 76, beats: 4,
  parts: {
    rest: { chords: 'Gm9 | C13sus' },
    a: { chords: 'Fmaj9 | Em7 A7 | Dm9 | Am7 | Bbmaj9 | Am7 D7 | Gm9 | C13sus C13', tune: 'r*.5 A5*.5 C6*.5 A5*.5 G5 E5 | r*.5 G5*.5 A5*.5 G5*.5 E5 C#5 | r*.5 D5*.5 F5*.5 A5*.5 E5*1.5 r*.5 | r*.5 E5*.5 G5*.5 E5*.5 D5 C5 | r*.5 D5*.5 F5*.5 A5*.5 C6*1.5 A5*.5 | G5 E5*.5 C5*.5 D5 F#5 | G5*1.5 Bb5*.5 A5 F5 | G5 F5*.5 D5*.5 E5*1.5 r*.5' },
    a2: { chords: 'Fmaj9 | Em7 A7 | Dm9 | Am7 | Bbmaj9 | Am7 D7 | Gm9 C13 | F6', tune: 'r*.5 A5*.5 C6*.5 E6*.5 D6 C6 | r*.5 B5*.5 A5*.5 G5*.5 E5 C#5 | r*.5 D5*.5 F5*.5 A5*.5 C6*1.5 A5*.5 | r*.5 A5*.5 G5*.5 E5*.5 D5 C5 | r*.5 D5*.5 F5*.5 A5*.5 D6*1.5 C6*.5 | A5 G5*.5 E5*.5 F#5 A5 | Bb5 A5*.5 G5*.5 E5 D5 | F5*2.5 r*1.5' },
    b: { chords: 'Bbmaj9 | C7/Bb | Am7 | Dm9 | Gm9 | C13 | Fmaj9 | C9sus', tune: 'D6*1.5 C6*.5 A5 F5 | E5 G5 Bb5 C6 | C6*1.5 G5*.5 E5*2 | F5*.5 A5*.5 C6*.5 E6*.5 D6*2 | Bb5*1.5 A5*.5 G5 D5 | E5*.5 G5*.5 Bb5*.5 D6*.5 C6 A5 | A5*2.5 r*.5 G5*.5 E5*.5 | F5 G5 Bb5 C6' },
  },
  order: ['a', 'a2', 'rest', 'b', 'a2', 'rest'],
  play({ mix, luck, bars, chords, tune, note, drum }) {
    const hands = voiced(chords, 53, 72);
    chords.forEach((chord, i) => {
      hands[i]!.forEach((key, k) => {
        note(keys, key, chord.from + k * 0.02, chord.beats * 0.9, 0.19, -0.25 + k * 0.12, 0.35);
        if (chord.beats === 4 && luck() < 0.75) note(keys, key, chord.from + 2.5, 1.2, 0.11, 0.2 - k * 0.1, 0.35);
      });
      const root = low(chord.bass);
      note(bass, root, chord.from, chord.beats > 2 ? 1.6 : 1.3, 0.68);
      if (chord.beats > 2) {
        note(bass, root, chord.from + 2, 0.45, 0.4);
        note(bass, root + (luck() < 0.5 ? 7 : 12), chord.from + 2.5, 1, 0.42);
      }
    });
    // A thumb piano, and a soft piano an octave down in the middle and the last time round.
    for (const one of tune) {
      const soft = one.part === 'b' || bars[Math.floor(one.from / 4)]!.nth === 1;
      note(soft ? felt : thumb, one.key - (soft ? 12 : 0), one.from, one.beats, soft ? 0.27 : 0.125, 0.15, 0.6);
    }
    bars.forEach((bar, i) => {
      const at = i * 4;
      drum(kick, at, 0.95);
      if (bar.part !== 'rest') drum(kick, at + (i % 2 === 0 ? 2.5 : 1.5), 0.7);
      for (const beat of [1, 3]) drum(snare, at + beat, 0.46, 0.05, 0.22);
      if (i % 2 === 1) drum(snare, at + 2.75, 0.07, 0.05, 0.22);
      if (i % 4 === 3) drum(snare, at + 3.5, 0.11, 0.05, 0.22);
      for (let k = 0; k < 8; k++) drum(hat, at + k / 2, (k % 2 === 0 ? 0.28 : 0.15) * (0.8 + luck() * 0.4), 0.3, 0.05, k === 7 ? 0.5 : 0.1);
    });
    makeWay(mix, 0.2);
    hall(mix, 1, 0.8);
    tape(mix, { dull: 0.42, uneven: 0.5, dust: 0.4 }, luck);
  },
};

const littleSteps: Piece = {
  id: 'little-steps', speed: 108, beats: 4,
  parts: {
    rest: { chords: 'Dm7 | G9sus', tune: 'r A5*.5 C6*.5 D6*.5 C6*.5 A5 | r A5*.5 G5*.5 D5*2' },
    a: { chords: 'C6 | Am7 | Dm7 | G7 | C6 | A7 | Dm7 G7 | C6', tune: 'E5*.5 G5*.5 C6 B5*.5 A5*.5 G5 | A5*.5 G5*.5 E5*1.5 r*1.5 | F5*.5 A5*.5 D6 C6*.5 B5*.5 A5 | G5*1.5 F5*.5 D5 r | E5*.5 G5*.5 C6 E6*.5 D6*.5 C6 | C#6 A5 G5 E5 | F5*.5 A5*.5 D6 B5 G5 | C6*2 r*2' },
    b: { chords: 'Fmaj7 | Em7 | Dm7 G7 | C6 C7 | Fmaj7 | Em7 A7 | D7 | G7', tune: 'A5 C6 F6*1.5 E6*.5 | D6 B5 G5*2 | F5*.5 A5*.5 C6 B5*.5 A5*.5 G5 | E5*2 G5*.5 Bb5*.5 C6 | A5 C6 E6 C6 | D6 B5 C#6 E6 | D6*1.5 C6*.5 A5 F#5 | G5 A5*.5 B5*.5 D6*2' },
  },
  order: ['a', 'rest', 'b', 'a', 'b', 'rest'],
  play({ mix, luck, bars, chords, tune, note, drum }) {
    const hands = voiced(chords, 60, 76);
    const strum = (chord: Chord, hand: readonly number[], beat: number, down: boolean, gain: number) => (down ? hand : [...hand].reverse()).forEach((key, k) => note(string, key, beat + k * (0.024 + 0.012 * luck()), 0.42, gain * (bars[Math.floor(beat / 4)]!.part === 'rest' ? 0.46 : 0.6) * (1 - k * 0.07), -0.35, 0.25));
    chords.forEach((chord, i) => {
      const bar = bars[Math.floor(chord.from / 4)]!;
      // In the middle the strings rest, and a soft piano holds the chords; the second time it has the tune, and they are back.
      if (bar.part === 'b' && bar.nth === 0) hands[i]!.forEach((key, k) => note(felt, key - 12, chord.from + k * 0.03, chord.beats * 0.95, 0.15, -0.3 + k * 0.15, 0.4));
      else for (const [beat, down, gain] of [[0, true, 0.3], [1, true, 0.19], [2, true, 0.26], [2.5, false, 0.12], [3, true, 0.19]] as const) if (beat < chord.beats) strum(chord, hands[i]!, chord.from + beat, down, gain);
      const root = low(chord.bass, 36);
      for (let beat = 0; beat < chord.beats; beat += 1) if (beat % 2 === 0 || chord.beats === 4) note(bass, beat % 2 === 0 ? root : root - 5 < 31 ? root + 7 : root - 5, chord.from + beat, 0.5, beat % 2 === 0 ? 0.58 : 0.4);
    });
    let turn = 0;
    for (const one of tune) {
      const { nth } = bars[Math.floor(one.from / 4)]!;
      if (one.part === 'rest') {
        note(box, one.key, one.from, one.beats, 0.07, -0.4, 0.9);
        continue;
      }
      // On low wooden bars first, then whistled, both together, and at last by the soft piano alone.
      if ((one.part === 'b') === (nth === 0)) note(whistle, one.key, one.from, one.beats * 0.9, (nth === 1 ? 0.065 : 0.088) * (one.key > 84 ? 0.8 : 1), 0.12, 0.75);
      if (one.part === 'a') note(wood, one.key - 12, one.from, one.beats, nth === 1 ? 0.17 : 0.23, 0.3, 0.6);
      if (one.part === 'a' && nth === 0) note(felt, one.key - 12, one.from, one.beats, 0.13, 0, 0.6);
      if (one.part === 'b' && nth === 1) note(felt, one.key - 12, one.from, one.beats, 0.27, 0.12, 0.65);
      if (one.beats >= 2) for (const [k, step] of [0, 4, 7].entries()) note(box, one.key + (step === 4 && [2, 4, 9, 11].includes(one.key % 12) ? 3 : step), one.from + 1 + k * 0.25, 0.4, 0.05, turn++ % 2 === 0 ? -0.6 : 0.6, 0.9);
    }
    bars.forEach((bar, i) => {
      const at = i * 4;
      for (let k = 0; k < 8; k++) drum(shaker, at + k / 2, (k % 2 === 0 ? 0.12 : 0.21) * (0.8 + luck() * 0.3), 0.45, 0.1);
      drum(kick, at, 0.62);
      drum(kick, at + 2, 0.52);
      if (bar.part !== 'rest') for (const beat of [1, 3]) drum(snap, at + beat, 0.3, -0.1, 0.35);
      if (i % 4 === 3) for (const [beat, side] of [[2.5, -0.4], [3, 0.4], [3.5, -0.4]] as const) drum(block, at + beat, 0.2, side, 0.3);
    });
    hall(mix, 1, 0.76);
    tape(mix, { dull: 0.5, uneven: 0.12, dust: 0 }, luck);
  },
};

const nightLight: Piece = {
  id: 'night-light', speed: 66, beats: 4,
  parts: {
    rest: { chords: 'Fm9 | Bb13sus' },
    a: { chords: 'Abmaj9 | Gm7 | Fm9 | Ebmaj9 | Abmaj9 | Gm7 C7 | Fm9 Bb13 | Ebmaj9', tune: 'C6*1.5 Bb5*.5 G5*2 | Bb5*1.5 F5*.5 D5*2 | Ab5 C6 G5*2 | F5*.5 G5*.5 Bb5 D5*2 | C6*1.5 Eb6*.5 Bb5*2 | D6 Bb5 G5 E5 | Ab5 C6 D6 G5 | G5*3 r' },
    b: { chords: 'Cm9 | Fm9 | Bb13 | Ebmaj9 | Cm9 | F9 | Abmaj9 | Bb13sus', tune: 'Eb6*2 D6 Bb5 | C6*2 Ab5 G5 | D6*1.5 C6*.5 G5*2 | Bb5*3 G5 | Eb6 G6 D6*2 | C6 A5 G5*2 | C6 Eb6 G5*2 | F5 Ab5 Bb5*2' },
  },
  order: ['a', 'rest', 'b', 'a', 'rest'],
  play({ mix, luck, bars, chords, tune, note, drum }) {
    const hands = voiced(chords, 51, 70);
    chords.forEach((chord, i) => {
      hands[i]!.forEach((key, k) => {
        note(pad, key, chord.from, chord.beats, 0.085, k % 2 === 0 ? -0.5 : 0.5, 0.7);
        // A hand that opens the chord from below, one note after the other.
        note(keys, key, chord.from + 0.5 * k, chord.beats - 0.5 * k, 0.2, -0.3 + 0.2 * k, 0.5);
      });
      const root = low(chord.bass, 32);
      note(bass, root, chord.from, chord.beats * 0.72, 0.54);
      if (chord.beats === 4) note(bass, root + 7, chord.from + 3, 0.8, 0.27);
    });
    for (const one of tune) {
      // The box at first, and the last time round a soft piano below it that leaves the box only its long notes.
      const again = one.part === 'a' && bars[Math.floor(one.from / 4)]!.nth === 1;
      if (again) note(felt, one.key - 12, one.from, one.beats, 0.25, 0.1, 0.7);
      if (!again || one.beats >= 2) note(box, one.key, one.from, one.beats, again ? 0.042 : one.key > 84 ? 0.07 : 0.105, 0.18, 0.95);
    }
    // The rain falls through all of it, now a drop here and now two there.
    for (let at = 0; at < bars.length * 4; at += 0.05 + 0.28 * luck()) drum(drop, at, 0.016 + 0.075 * luck() ** 3, luck() * 1.6 - 0.8, 0.5);
    bars.forEach((bar, i) => {
      const at = i * 4;
      drum(kick, at, 0.8);
      if (bar.part === 'rest') return;
      if (i % 2 === 1) drum(kick, at + 2.5, 0.54);
      drum(rim, at + 2, 0.42, 0.12, 0.6);
      for (let k = 0; k < 4; k++) drum(shaker, at + k + 0.5, 0.21 + luck() * 0.04, -0.4, 0.2);
    });
    makeWay(mix, 0.14);
    hall(mix, 1.35, 0.86);
    tape(mix, { dull: 0.38, uneven: 0.55, dust: 0.3, rain: 0.15 }, luck);
  },
};

const pocketGame: Piece = {
  id: 'pocket-game', speed: 118, beats: 4,
  parts: {
    rest: { chords: 'Cmaj7 | D9sus', tune: 'r*.5 G5*.5 C6*.5 E6*.5 D6*.5 C6*.5 G5 | r*.5 A5*.5 C6*.5 E6*.5 D6 r' },
    a: { chords: 'G | D/F# | Em7 | D | Cmaj7 | G/B | Am7 | D7', tune: 'B5*.5 D6*.5 G6*.5 D6*.5 B5 G5 | A5*.5 D6*.5 F#6*.5 D6*.5 A5*2 | G5*.5 B5*.5 E6*.5 B5*.5 G5 E5 | F#5*.5 A5*.5 D6 r*.5 C6*.5 B5*.5 A5*.5 | G5*.5 C6*.5 E6 D6*.5 C6*.5 G5 | B5*.5 D6*.5 G6 D6 B5 | C6*.5 B5*.5 A5*.5 G5*.5 E5 A5 | F#5*.5 A5*.5 C6*.5 A5*.5 D6 r' },
    b: { chords: 'Em7 | Bm7 | Cmaj7 | G | Em7 | A7 | Cmaj7 | D7', tune: 'E6*1.5 D6*.5 B5*2 | D6*1.5 B5*.5 A5 F#5 | E6 G6 E6 C6 | D6*2 B5*.5 A5*.5 G5 | E6*1.5 F#6*.5 G6*2 | E6 C#6 A5 G5 | C6*.5 E6*.5 G6 E6*.5 C6*.5 A5 | D6 F#6 A6 r' },
  },
  order: ['a', 'rest', 'b', 'a', 'rest', 'b', 'rest'],
  play({ mix, luck, bars, chords, tune, note, drum }) {
    const hands = voiced(chords, 60, 77);
    chords.forEach((chord, i) => {
      const hand = hands[i]!;
      // A small wheel of notes that goes round in the chord.
      const middle = bars[Math.floor(chord.from / 4)]!.part === 'b';
      for (let k = 0; k < chord.beats * 2; k += middle ? 2 : 1) note(k % 2 === 0 ? wood : string, hand[[0, 2, 1, 2][k % 4]! % hand.length]!, chord.from + k / 2, 0.4, k % 4 === 0 ? 0.145 : 0.08, k % 2 === 0 ? -0.45 : 0.45, 0.3);
      hand.forEach((key, k) => note(pad, key - 12, chord.from, chord.beats, middle ? 0.075 : 0.045, k % 2 === 0 ? -0.6 : 0.6, 0.5));
      const root = low(chord.bass, 35);
      for (let beat = 0; beat < chord.beats; beat += 1) {
        note(bass, root, chord.from + beat, 0.42, 0.5);
        if (beat % 2 === 1) note(bass, root + 12, chord.from + beat + 0.5, 0.3, 0.28);
      }
    });
    for (const one of tune) {
      const nth = bars[Math.floor(one.from / 4)]!.nth;
      if (one.part === 'rest') {
        note(box, one.key, one.from, one.beats, 0.065, nth % 2 === 0 ? -0.4 : 0.4, 0.85);
        continue;
      }
      note(game, one.key - (nth === 1 && one.part === 'a' ? 12 : 0), one.from, one.beats * 0.82, (one.part === 'b' ? 0.078 : 0.082) * (one.key > 86 ? 0.72 : 1), 0.08, 0.45);
      if (nth === 1) note(box, one.key - 12, one.from, one.beats, 0.1, -0.2, 0.6);
    }
    bars.forEach((bar, i) => {
      const at = i * 4;
      drum(kick, at, 0.64);
      drum(kick, at + 2, 0.54);
      if (i % 2 === 1) drum(kick, at + 2.5, 0.38);
      if (bar.part !== 'rest') for (const beat of [1, 3]) drum(snare, at + beat, 0.2, 0.1, 0.2);
      for (let k = 0; k < 8; k++) drum(hat, at + k / 2, (k % 2 === 0 ? 0.055 : 0.115) * (0.85 + luck() * 0.3), 0.35, 0.05, 0.1);
      if (i % 8 === 7) for (const [beat, side] of [[2, 0.4], [2.5, 0.4], [3, -0.4], [3.25, -0.4], [3.5, 0.4]] as const) drum(block, at + beat, 0.17, side, 0.3);
    });
    makeWay(mix, 0.12);
    hall(mix, 0.9, 0.74);
    tape(mix, { dull: 0.52, uneven: 0, dust: 0 }, luck);
  },
};

const catNap: Piece = {
  id: 'cat-nap', speed: 96, beats: 3,
  parts: {
    rest: { chords: 'Gm7 | C9sus' },
    a: {
      chords: 'F | F/A | Bb | C7 | F | Dm7 | Gm7 | C7 | F | Am7 | Bbmaj7 | C7 | F/C | Dm7 | Gm7 C7 | F6',
      tune: 'A5 C6 F6 | E6*2 C6 | D6 F6 D6 | C6*2 G5 | A5 C6 A5 | F5*2 A5 | Bb5 A5 G5 | E5*3 | A5 C6 F6 | E6*2 C6 | D6 F6 D6 | C6*2 Bb5 | C6 A5 F5 | F5 A5 C6 | Bb5 G5*.5 E5*1.5 | F5*3',
    },
    b: {
      chords: 'Bbmaj7 | C6 | Am7 | Dm7 | Gm7 | C7 | Fmaj7 | F6 | Bbmaj7 | C6 | Am7 | Dm7 | Gm7 | Gm7 | C9sus | C7',
      tune: 'D6*2 F6 | E6*2 C6 | C6 G5 E5 | F5 A5 D6 | Bb5*2 D6 | C6 Bb5 G5 | A5*3 | r A5 C6 | D6*2 F6 | G6 E6 C6 | C6*2 A5 | F5 A5 C6 | Bb5*2 D6 | F6*2 D6 | C6*2 F5 | E5 G5 Bb5',
    },
  },
  order: ['a', 'rest', 'b', 'a', 'rest'],
  play({ mix, luck, bars, chords, tune, note, drum }) {
    const hands = voiced(chords, 55, 72);
    chords.forEach((chord, i) => {
      note(bass, low(chord.bass, 33), chord.from, 1.5, 0.5);
      hands[i]!.forEach((key, k) => {
        note(pad, key, chord.from, chord.beats, 0.05, k % 2 === 0 ? -0.5 : 0.5, 0.6);
        // Rather leant on than struck, and every other bar only once.
        for (const beat of i % 2 === 0 ? [1, 2] : [1]) if (beat < chord.beats) note(felt, key, chord.from + beat + k * 0.03, i % 2 === 0 ? 0.8 : 1.8, 0.15 - beat * 0.02, -0.35 + k * 0.12, 0.45);
      });
    });
    for (const one of tune) {
      const nth = bars[Math.floor(one.from / 3)]!.nth;
      if (one.part === 'b') note(thumb, one.key - 12, one.from, one.beats, 0.3, 0.15, 0.7);
      else if (nth === 0) note(box, one.key, one.from, one.beats, 0.095, 0.12, 0.8);
      else {
        // The last time round the soft piano has it, and the box only touches the beginnings of the bars.
        note(felt, one.key - 12, one.from, one.beats, 0.22, 0.12, 0.65);
        if (one.from % 3 === 0) note(box, one.key, one.from, one.beats, 0.055, -0.3, 0.9);
      }
      if (one.beats >= 3) for (const [k, step] of [0, 7, 12].entries()) note(box, one.key + step - (one.key % 12 === 5 ? 0 : 5), one.from + 1 + k * 0.5, 0.4, 0.045, 0.5 - k * 0.5, 0.95);
    }
    bars.forEach((bar, i) => {
      drum(kick, i * 3, 0.5);
      if (bar.part === 'rest') return;
      for (const beat of [1, 2]) drum(shaker, i * 3 + beat, 0.2 + luck() * 0.04, 0.4, 0.2);
      if (i % 4 === 3) drum(block, i * 3 + 2, 0.12, 0.5, 0.5);
    });
    hall(mix, 1.2, 0.82);
    tape(mix, { dull: 0.4, uneven: 0.25, dust: 0.25 }, luck);
  },
};

const afterClass: Piece = {
  id: 'after-class', speed: 84, beats: 4,
  parts: {
    rest: { chords: 'Dm9 | G13sus' },
    a: { chords: 'Fmaj9 | G6 | Em7 | Am9 | Dm9 | G13 | Cmaj9 | Am7', tune: 'A5*.5 C6*.5 E6*1.5 r*.5 G5 | B5*.5 D6*.5 G5*2 r | G5*.5 B5*.5 D6*1.5 r*.5 E5 | C6*1.5 B5*.5 G5 r | F5*.5 A5*.5 C6*1.5 r*.5 E5 | D5*.5 F5*.5 B5*1.5 r*.5 G5 | G5*2 E5*.5 D5*.5 r | r E5*.5 G5*.5 A5*2' },
    b: { chords: 'Fmaj9 | Em7 | Dm9 | Cmaj9 | Fmaj9 | Em7 | Am9 | G9sus', tune: 'E6*2 C6 A5 | D6*1.5 B5*.5 G5*2 | A5 C6 E6*1.5 r*.5 | D6*1.5 B5*.5 G5 r | A5 C6 E6*1.5 C6*.5 | D6*1.5 B5*.5 G5*2 | C6 B5 A5*1.5 r*.5 | D6 C6 A5*1.5 r*.5' },
  },
  order: ['a', 'rest', 'b', 'a', 'b', 'rest'],
  play({ mix, luck, bars, chords, tune, note, drum }) {
    const hands = voiced(chords, 52, 70);
    chords.forEach((chord, i) => {
      const hand = hands[i]!;
      hand.forEach((key, k) => {
        note(keys, key, chord.from + 0.02 * k, chord.beats * 0.92, 0.19, 0.35 - 0.12 * k, 0.4);
        if (chord.beats === 4 && i % 2 === 1) note(keys, key, chord.from + 2.5, 1.1, 0.11, 0.35 - 0.12 * k, 0.4);
      });
      // Now and then a few strings picked under it.
      if (i % 2 === 0) for (const [k, beat] of [1, 1.5, 2, 3].entries()) if (beat < chord.beats) note(string, hand[k % hand.length]!, chord.from + beat, 1, 0.085 + 0.03 * luck(), -0.4, 0.4);
      const root = low(chord.bass);
      note(bass, root, chord.from, chord.beats > 2 ? 1.4 : 0.9, 0.6);
      if (chord.beats > 2) {
        note(bass, root, chord.from + 1.75, 0.6, 0.4);
        note(bass, root + 7, chord.from + 2.75, 0.9, 0.42);
      } else note(bass, root + 12, chord.from + 1.5, 0.4, 0.3);
    });
    for (const one of tune) {
      const { nth } = bars[Math.floor(one.from / 4)]!;
      // The soft piano and the thumb piano take turns.
      const thumbs = (one.part === 'b') === (nth === 0);
      note(thumbs ? thumb : felt, one.key - 12, one.from, one.beats * 0.96, thumbs ? 0.23 : 0.21, 0.15, 0.6);
      if (nth === 1 && one.beats >= 1.5) note(box, one.key, one.from, one.beats, 0.035, -0.35, 0.9);
    }
    bars.forEach((bar, i) => {
      const at = i * 4;
      drum(kick, at, 0.82);
      if (bar.part !== 'rest') drum(kick, at + 1.75, 0.46);
      drum(kick, at + 2.5, 0.6);
      for (const beat of [1, 3]) drum(snare, at + beat, 0.36, 0.04, 0.25);
      if (i % 2 === 1) drum(snare, at + 3.75, 0.08, 0.04, 0.25);
      for (let k = 0; k < 8; k++) drum(hat, at + k / 2, (k % 2 === 0 ? 0.21 : 0.12) * (0.8 + luck() * 0.4), -0.25, 0.05, k === 3 && i % 2 === 1 ? 0.6 : 0.1);
    });
    makeWay(mix, 0.18);
    hall(mix, 0.95, 0.79);
    tape(mix, { dull: 0.4, uneven: 0.4, dust: 0.6 }, luck);
  },
};

export const PIECES: readonly Piece[] = [littleSteps, pocketGame, catNap, milkTea, afterClass, nightLight];
/** How far the second half of a beat comes late: those of the quiet pieces that have a lilt. */
const LILT: Readonly<Record<string, number>> = { 'milk-tea': 0.1, 'after-class': 0.09, 'little-steps': 0.11, 'night-light': 0.04 };

/** The whole of a piece as it sounds: its end runs into its beginning. */
export function played(piece: Piece): { left: Float32Array; right: Float32Array; chords: Chord[]; tune: Sung[] } {
  const beat = 60 / piece.speed;
  const [chords, tune, bars]: [Chord[], (Sung & { part: string })[], { part: string; nth: number; first: boolean; last: boolean }[]] = [[], [], []];
  const times = new Map<string, number>();
  for (const part of piece.order) {
    const from = bars.length * piece.beats;
    const nth = times.get(part) ?? 0;
    times.set(part, nth + 1);
    const section = piece.parts[part]!;
    const many = section.chords.split('|').length;
    chords.push(...chordsOf(section.chords, piece.beats).map((one) => ({ ...one, from: one.from + from })));
    if (section.tune !== undefined) {
      if (section.tune.split('|').length !== many) throw new Error(`${piece.id} ${part}: ${section.tune.split('|').length} bars of tune over ${many} of chords`);
      tune.push(...sungOf(section.tune, piece.beats).map((one) => ({ ...one, from: one.from + from, part })));
    }
    for (let i = 0; i < many; i++) bars.push({ part, nth, first: i === 0, last: i === many - 1 });
  }
  const long = Math.round(bars.length * piece.beats * beat * RATE);
  const ear = () => new Float32Array(long);
  const mix: Mix = { left: ear(), right: ear(), hallLeft: ear(), hallRight: ear(), kicks: [] };
  const luck = dice([...piece.id].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7));
  const lilt = LILT[piece.id] ?? 0;
  const when = (at: number): number => (at + (Math.abs((at % 1) - 0.5) < 0.02 ? lilt : 0)) * beat + 0.02;
  const by = (much: number): number => (luck() - 0.5) * much;
  // A hand leans on the beginning of a bar and passes lightly over what lies between the beats.
  const leans = (at: number): number => (at % 1 > 0.05 && at % 1 < 0.95 ? 0.8 : Math.round(at) % piece.beats === 0 ? 1.1 : 0.95);
  piece.play({
    mix, luck, bars, chords, tune,
    note: (play, key, at, beats, gain, side = 0, room = 0.2) => play(mix, key, { at: when(at) + by(0.014), lasts: beats * beat, gain: gain * leans(at) * (1 + by(0.24)), side, hall: room }, luck),
    drum: (play, at, gain, side = 0, room = 0.08, lasts = 0.1) => play(mix, { at: when(at) + by(0.008), lasts, gain: gain * (1 + by(0.24)), side, hall: room }, luck),
  });
  return { left: mix.left, right: mix.right, chords, tune };
}
