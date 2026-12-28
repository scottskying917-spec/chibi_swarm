import type { SoundSet } from '../contracts/app-api.ts';

/**
 * The app's own small tunes, worked out as numbers and not kept as files: for each set one that calls for a decision
 * (a question: it goes up and stays there) and one for work that is done (it climbs, lands, and glitters away). All of
 * them are in one key, short, soft at the start and gone within two seconds, so that hearing them often does not tire.
 */
export type RingName = 'need' | 'done';
export type Tune = { readonly left: Float32Array; readonly right: Float32Array };

type Mix = { readonly rate: number; readonly left: Float32Array; readonly right: Float32Array };
/** A note's place in the scale of equal steps, from the A of 440. */
const pitch = (steps: number): number => 440 * 2 ** (steps / 12);
/** The notes the tunes are made of: C major with no F and no B, in which nothing clashes. */
const NOTE = { G4: pitch(-2), C5: pitch(3), E5: pitch(7), G5: pitch(10), A5: pitch(12), C6: pitch(15), D6: pitch(17), E6: pitch(19), G6: pitch(22), A6: pitch(24), C7: pitch(27), E7: pitch(31) } as const;

/** Puts one sound into the mix from second `at`: `of` gives it for each second since. `side`: -1 left to 1 right. */
function put({ rate, left, right }: Mix, at: number, lasts: number, gain: number, side: number, of: (t: number) => number): void {
  const from = Math.round(at * rate);
  const many = Math.min(Math.round(lasts * rate), left.length - from);
  const [toLeft, toRight] = [gain * Math.cos(((side + 1) * Math.PI) / 4), gain * Math.sin(((side + 1) * Math.PI) / 4)];
  for (let i = 0; i < many; i++) {
    const s = of(i / rate);
    left[from + i]! += s * toLeft;
    right[from + i]! += s * toRight;
  }
}

const TURN = 2 * Math.PI;
/** From nothing to full in `up` seconds, then falling to a third every `fall` seconds. */
const struck = (t: number, up: number, fall: number): number => (t < up ? t / up : 1) * Math.exp(-t / fall);

/** A comb of a music box: a round tone, an octave that fades sooner, and the small bright ring of the metal as it is plucked. */
const comb = (mix: Mix, at: number, note: number, gain: number, side: number, ring = 0.5): void =>
  put(mix, at, ring * 5, gain, side, (t) => {
    const sway = 1 + 0.0012 * Math.sin(TURN * 5.2 * t);
    return (
      Math.sin(TURN * note * sway * t) * struck(t, 0.003, ring) +
      0.34 * Math.sin(TURN * note * 2.001 * t) * struck(t, 0.002, ring * 0.5) +
      0.13 * Math.sin(TURN * note * 3.01 * t) * struck(t, 0.002, ring * 0.26) +
      0.035 * Math.sin(TURN * note * 5.42 * t) * struck(t, 0.001, 0.045)
    );
  });

/** A bar of wood: round and short, with the fourth harmonic only as it is struck. */
const bar = (mix: Mix, at: number, note: number, gain: number, side: number): void =>
  put(mix, at, 1.1, gain, side, (t) => Math.sin(TURN * note * t) * struck(t, 0.004, 0.19) + 0.2 * Math.sin(TURN * note * 3.98 * t) * struck(t, 0.002, 0.04));

/** A bubble that pops: a tone that leaps upward as it goes out. `leap`: how many times its pitch it reaches. */
const bubble = (mix: Mix, at: number, note: number, gain: number, side: number, leap = 1.9, lasts = 0.075): void =>
  put(mix, at, lasts * 5, gain, side, (t) => {
    // How far round the tone has come: the sum of a pitch that nears `leap` times the note.
    const round = note * (leap * t - (leap - 1) * lasts * 0.7 * (1 - Math.exp(-t / (lasts * 0.7))));
    return Math.sin(TURN * round) * struck(t, 0.006, lasts) + 0.16 * Math.sin(2 * TURN * round) * struck(t, 0.004, lasts * 0.6);
  });

/** A small thumb piano: a warm tone with the thud of the thumb under it, and a tongue that rings an octave and a half up. */
const thumb = (mix: Mix, at: number, note: number, gain: number, side: number, ring = 0.34): void =>
  put(mix, at, ring * 5, gain, side, (t) => {
    const settle = 1 + 0.006 * Math.exp(-t / 0.02);
    return (
      Math.sin(TURN * note * settle * t) * struck(t, 0.004, ring) +
      0.16 * Math.sin(TURN * note * 2 * t) * struck(t, 0.003, ring * 0.4) +
      0.07 * Math.sin(TURN * note * 5.8 * t) * struck(t, 0.001, 0.03) +
      0.22 * Math.sin(TURN * 150 * t) * struck(t, 0.003, 0.025)
    );
  });

/** The room the tune is in: a few soft echoes that come back lower each time, other ones for each ear. */
function echo({ rate, left, right }: Mix, much: number): void {
  for (const [ear, waits] of [[left, [0.0297, 0.0371, 0.0411, 0.0437]], [right, [0.0307, 0.0359, 0.0423, 0.0451]]] as const) {
    const dry = ear.slice();
    for (const wait of waits) {
      const back = Math.round(wait * rate);
      const line = new Float32Array(back);
      let dull = 0;
      for (let i = 0; i < dry.length; i++) {
        const came = line[i % back]!;
        dull += (came - dull) * 0.45;
        line[i % back] = dry[i]! + dull * 0.8;
        ear[i]! += (came * much) / waits.length;
      }
    }
  }
}

const TUNES: Readonly<Record<SoundSet, Readonly<Record<RingName, { lasts: number; echo: number; play(mix: Mix): void }>>>> = {
  bell: {
    need: {
      lasts: 1.3,
      echo: 0.3,
      play(mix) {
        comb(mix, 0, NOTE.E5, 0.75, -0.25, 0.4);
        comb(mix, 0.12, NOTE.G5, 0.8, 0.2, 0.4);
        comb(mix, 0.31, NOTE.E5, 0.6, -0.25, 0.4);
        comb(mix, 0.43, NOTE.C6, 0.85, 0.25, 0.45);
      },
    },
    done: {
      lasts: 1.6,
      echo: 0.3,
      play(mix) {
        [NOTE.C6, NOTE.E6, NOTE.G6].forEach((note, i) => comb(mix, i * 0.095, note, 0.6, -0.4 + i * 0.3, 0.4));
        comb(mix, 0.33, NOTE.C7, 0.5, 0.1, 0.5);
        comb(mix, 0.33, NOTE.E6, 0.42, -0.2, 0.5);
        comb(mix, 0.33, NOTE.C5, 0.34, 0, 0.5);
        comb(mix, 0.52, NOTE.E7, 0.11, 0.55, 0.3);
        comb(mix, 0.62, NOTE.G6, 0.15, -0.55, 0.3);
      },
    },
  },
  bubble: {
    need: {
      lasts: 1.2,
      echo: 0.3,
      play(mix) {
        bubble(mix, 0, NOTE.G4, 0.9, -0.3, 1.7);
        bubble(mix, 0.12, NOTE.C5, 0.9, 0.2, 1.95, 0.08);
        bubble(mix, 0.42, NOTE.G4, 0.75, -0.3, 1.7);
        bubble(mix, 0.53, NOTE.E5, 0.82, 0.3, 1.95, 0.08);
        bar(mix, 0.55, NOTE.A5, 0.34, 0.2);
      },
    },
    done: {
      lasts: 1.5,
      echo: 0.28,
      play(mix) {
        [NOTE.G4, NOTE.C5, NOTE.E5, NOTE.G5].forEach((note, i) => {
          bubble(mix, i * 0.085, note, 0.75, i % 2 === 0 ? -0.4 : 0.4, 1.6, 0.06);
          bar(mix, i * 0.085, note, 0.32, 0);
        });
        for (const [note, gain, side] of [[NOTE.C5, 0.5, -0.2], [NOTE.E5, 0.4, 0.2], [NOTE.C6, 0.62, 0]] as const) bar(mix, 0.37, note, gain, side);
        bubble(mix, 0.6, NOTE.C6, 0.38, 0.5, 1.8, 0.065);
        bubble(mix, 0.72, NOTE.E6, 0.28, -0.5, 1.8, 0.055);
      },
    },
  },
  wood: {
    need: {
      lasts: 1.2,
      echo: 0.25,
      play(mix) {
        thumb(mix, 0, NOTE.C5, 0.8, -0.2);
        thumb(mix, 0.13, NOTE.E5, 0.75, 0.15);
        thumb(mix, 0.26, NOTE.D6 / 2, 0.7, -0.1);
        thumb(mix, 0.42, NOTE.A5, 0.9, 0.2, 0.42);
      },
    },
    done: {
      lasts: 1.7,
      echo: 0.28,
      play(mix) {
        thumb(mix, 0, NOTE.C5, 0.7, -0.3);
        thumb(mix, 0.11, NOTE.G5, 0.65, 0.2);
        thumb(mix, 0.22, NOTE.E5, 0.65, -0.1);
        thumb(mix, 0.33, NOTE.A5, 0.7, 0.3);
        thumb(mix, 0.5, NOTE.C6, 0.85, 0, 0.46);
        thumb(mix, 0.5, NOTE.G4, 0.5, -0.2, 0.42);
        thumb(mix, 0.53, NOTE.E5, 0.42, 0.2, 0.42);
        thumb(mix, 0.74, NOTE.G5 * 2, 0.16, 0.5, 0.3);
        thumb(mix, 0.84, NOTE.C7, 0.12, -0.5, 0.3);
      },
    },
  },
};

/** The loudest a tune gets. */
export const PEAK = 0.8;

/** How long one of them is heard, in seconds. */
export const lastsOf = (set: SoundSet, ring: RingName): number => TUNES[set][ring].lasts;

/** One tune as it is to be played, at `rate` samples a second. The same every time. */
export function tuneOf(set: SoundSet, ring: RingName, rate: number): Tune {
  const { lasts, echo: much, play } = TUNES[set][ring];
  const many = Math.round(lasts * rate);
  const mix: Mix = { rate, left: new Float32Array(many), right: new Float32Array(many) };
  play(mix);
  echo(mix, much);
  let most = 0;
  for (let i = 0; i < many; i++) most = Math.max(most, Math.abs(mix.left[i]!), Math.abs(mix.right[i]!));
  const out = Math.round(0.12 * rate);
  for (let i = 0; i < many; i++) {
    // Down to nothing at its end, so that it does not click.
    const gain = (PEAK / most) * Math.min(1, (many - 1 - i) / out);
    mix.left[i]! *= gain;
    mix.right[i]! *= gain;
  }
  return { left: mix.left, right: mix.right };
}
