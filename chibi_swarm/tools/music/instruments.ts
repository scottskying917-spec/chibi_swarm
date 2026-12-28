/** The instruments the app's music is played on: each of them worked out as numbers, none of them a recording. */

export const RATE = 48_000;
/** What is played so far: the two ears, what of it goes to the room for its echo, and where the drum falls that everything makes way for. */
export type Mix = { readonly left: Float32Array; readonly right: Float32Array; readonly hallLeft: Float32Array; readonly hallRight: Float32Array; readonly kicks: number[] };
/** One note: from second `at`, for `lasts` seconds as it is held, `gain` 0 to 1, `side` -1 left to 1 right, `hall`: how much of it the room gives back. */
export type Struck = { readonly at: number; readonly lasts: number; readonly gain: number; readonly side: number; readonly hall: number };

const TURN = 2 * Math.PI;
export const hertz = (key: number): number => 440 * 2 ** ((key - 69) / 12);

/** Chance that comes out the same every time: the music is to be made again as it was. */
export function dice(seed: number): () => number {
  let now = seed >>> 0;
  return () => {
    now = (now + 0x6d2b79f5) >>> 0;
    let x = Math.imul(now ^ (now >>> 15), 1 | now);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
}

function put({ left, right, hallLeft, hallRight }: Mix, { at, gain, side, hall }: Struck, seconds: number, of: (t: number, i: number) => number): void {
  // The piece goes round: what still rings at its end is heard over its beginning.
  const from = (Math.round(at * RATE) + left.length) % left.length;
  const [toLeft, toRight] = [gain * Math.cos(((side + 1) * Math.PI) / 4), gain * Math.sin(((side + 1) * Math.PI) / 4)];
  const many = Math.round(seconds * RATE);
  for (let i = 0; i < many; i++) {
    // The last hundredth of a second goes out softly, whatever is still sounding.
    const s = of(i / RATE, i) * Math.min(1, (many - i) / 480);
    const place = (from + i) % left.length;
    left[place]! += s * toLeft;
    right[place]! += s * toRight;
    hallLeft[place]! += s * toLeft * hall;
    hallRight[place]! += s * toRight * hall;
  }
}
/** Up within `up` seconds, falling to a third every `fall` seconds, and let go of after `held` within `off`. */
const shape = (t: number, up: number, fall: number, held: number, off: number): number => Math.min(1, t / up) * Math.exp(-t / fall) * (t < held ? 1 : Math.exp(-(t - held) / off));

export type Instrument = (mix: Mix, key: number, note: Struck, luck: () => number) => void;

/** An electric piano: a warm tone with a bell in it that goes out first, and a slow sway from ear to ear. */
export const keys: Instrument = (mix, key, note, luck) => {
  const f = hertz(key);
  const [turn, hard] = [luck() * TURN, 0.5 + note.gain];
  const long = Math.min(note.lasts, 6);
  put(mix, note, long + 0.5, (t) => {
    const bell = Math.sin(TURN * f * 14.02 * t) * Math.exp(-t / 0.05) * 0.28 * hard;
    const body = Math.sin(TURN * f * t + (0.95 * hard * Math.exp(-t / 0.55) + 0.12) * Math.sin(TURN * f * t + 0.3) + bell);
    return (body + 0.22 * Math.sin(TURN * f * 2.003 * t) * Math.exp(-t / 0.7)) * shape(t, 0.006, 1.7, long, 0.12) * (1 + 0.1 * Math.sin(TURN * 4.4 * t + turn)) * 0.62;
  });
};
/** A music box: a round tone, an octave that fades sooner, the small bright ring of the metal as it is plucked. */
export const box: Instrument = (mix, key, note) => {
  const f = hertz(key);
  put(mix, note, 2.6, (t) => (Math.sin(TURN * f * t) * Math.exp(-t / 0.75) + 0.13 * Math.sin(TURN * f * 2.001 * t) * Math.exp(-t / 0.3) + 0.025 * Math.sin(TURN * f * 3.01 * t) * Math.exp(-t / 0.14)) * Math.min(1, t / 0.012));
};
/** A thumb piano: warm, with the thud of the thumb under it. */
export const thumb: Instrument = (mix, key, note) => {
  const f = hertz(key);
  put(mix, note, 1.9, (t) => (Math.sin(TURN * f * (t + 0.00012 * (1 - Math.exp(-t / 0.02)))) * Math.exp(-t / 0.46) + 0.17 * Math.sin(TURN * f * 2 * t) * Math.exp(-t / 0.15) + 0.03 * Math.sin(TURN * f * 5.8 * t) * Math.exp(-t / 0.03) + 0.2 * Math.sin(TURN * 150 * t) * Math.exp(-t / 0.025)) * Math.min(1, t / 0.007));
};
/** A bar of wood under a soft mallet. */
export const wood: Instrument = (mix, key, note) => {
  const f = hertz(key);
  put(mix, note, 1.2, (t) => (Math.sin(TURN * f * t) * Math.exp(-t / 0.24) + 0.12 * Math.sin(TURN * f * 3.98 * t) * Math.exp(-t / 0.045) + 0.02 * Math.sin(TURN * f * 9.2 * t) * Math.exp(-t / 0.014)) * Math.min(1, t / 0.008));
};
/** A plucked string of nylon: a breath of noise goes round in a loop as long as the string and grows duller each time. */
export const string: Instrument = (mix, key, note, luck) => {
  const f = hertz(key);
  const loop = RATE / f - 0.5;
  const [whole, part] = [Math.floor(loop), loop - Math.floor(loop)];
  const line = new Float32Array(whole + 1);
  let soft = 0;
  for (let i = 0; i < line.length; i++) line[i] = soft += (luck() * 2 - 1 - soft) * (0.1 + 0.3 * note.gain);
  const middle = line.reduce((sum, one) => sum + one, 0) / line.length;
  for (let i = 0; i < line.length; i++) line[i]! -= middle;
  const keeps = Math.exp(-1 / (f * (0.62 + 60 / f)));
  let [place, before, past, far] = [0, 0, 0, 0];
  put(mix, note, Math.min(2.2, note.lasts + 0.35), (t) => {
    const now = line[place]!;
    const next = line[(place + 1) % line.length]!;
    const read = now + (next - now) * (1 - part);
    const dull = (read * 0.62 + before * 0.38) * keeps * (t > note.lasts ? 0.992 : 1);
    before = read;
    line[place] = dull;
    place = (place + 1) % line.length;
    // The box of the instrument: what is low in it comes out rounder.
    past += (read - past) * 0.26;
    far += (past - far) * 0.3;
    return (past * 0.5 + far) * Math.min(1, t / 0.004) * 3.4;
  });
};
/** A piano with felt between its hammers and strings: soft at the start, and warm. */
export const felt: Instrument = (mix, key, note, luck) => {
  const f = hertz(key);
  const parts = [1, 2, 3, 4, 5, 6].map((n) => ({ f: f * n * Math.sqrt(1 + 0.00035 * n * n), loud: 1 / n ** (1.5 - 0.5 * note.gain), fall: (1.5 * (60 / key)) / n ** 0.75, turn: luck() * TURN })).filter((one) => one.f < 5_000);
  let thud = 0;
  const long = Math.min(note.lasts, 5);
  put(mix, note, long + 0.6, (t) => {
    let sum = 0;
    // Two strings to a key, a hair apart: they fall quickly at first, and ring on softly.
    for (const one of parts) sum += (Math.sin(TURN * one.f * t + one.turn) + 0.7 * Math.sin(TURN * one.f * 1.0011 * t)) * one.loud * (0.62 * Math.exp(-t / (one.fall * 0.2)) + 0.38 * Math.exp(-t / one.fall));
    thud += (luck() * 2 - 1 - thud) * 0.03;
    return (sum * 0.74 + thud * 1.6 * Math.exp(-t / 0.03)) * Math.min(1, t / 0.009) * (t < long ? 1 : Math.exp(-(t - long) / 0.12)) * 0.8;
  });
};
/** Somebody whistling: a plain tone with a little breath, that sways once it is held and slides in from below. */
export const whistle: Instrument = (mix, key, note, luck) => {
  const f = hertz(key);
  const long = note.lasts;
  let [round, near, far] = [luck() * TURN, 0, 0];
  const [quick, wide] = [4.7 + luck(), 0.004 + 0.0025 * luck()];
  // The breath that goes with the note: noise, but only what lies about its pitch.
  const [turn, keep, much] = [2 * Math.cos((TURN * f) / RATE), 0.988, 0.055 * Math.sin((TURN * f) / RATE)];
  put(mix, note, long + 0.12, (t) => {
    // It comes up to the note from below, and shakes a little once it has been held.
    const slide = -0.055 * Math.exp(-t / 0.028);
    const shake = wide * Math.min(1, Math.max(0, t - 0.22) / 0.25) * Math.sin(TURN * quick * t);
    round += (TURN * f * (1 + slide + shake)) / RATE;
    const breath = (luck() * 2 - 1) * much + turn * keep * near - keep * keep * far;
    [far, near] = [near, breath];
    const held = Math.min(1, t / 0.07) * (t < long ? 1 : Math.exp(-(t - long) / 0.035));
    return (Math.sin(round) * 0.72 + breath * 0.6 + 0.03 * Math.sin(2 * round)) * held;
  });
};
/** The voice of a small game machine, with its corners taken off. */
export const game: Instrument = (mix, key, note) => {
  const f = hertz(key);
  const parts = [1, 3, 5, 7, 9].filter((n) => f * n < 9_000);
  put(mix, note, note.lasts + 0.12, (t) => {
    const sway = t + (0.0016 / 5.5) * Math.sin(TURN * 5.5 * t) * Math.min(1, t / 0.3) * 0.5;
    let sum = 0;
    for (const n of parts) sum += Math.sin(TURN * f * n * sway) / n ** 1.8;
    return sum * shape(t, 0.006, 0.9, note.lasts * 0.86, 0.035) * 0.62;
  });
};
/** Many soft voices holding a chord in the distance. */
export const pad: Instrument = (mix, key, note, luck) => {
  const f = hertz(key);
  const voices = [-0.0032, 0, 0.0034].map((off) => ({ f: f * (1 + off), turn: luck() * TURN }));
  put(mix, note, note.lasts + 1.2, (t) => {
    let sum = 0;
    for (const one of voices) sum += Math.sin(TURN * one.f * t + one.turn) + 0.3 * Math.sin(TURN * one.f * 2 * t + one.turn * 2) + 0.1 * Math.sin(TURN * one.f * 3 * t + one.turn);
    return (sum / 3) * Math.min(1, t / 0.7) * (t < note.lasts ? 1 : Math.exp(-(t - note.lasts) / 0.35)) * 0.7;
  });
};
/** A round bass, plucked by a finger. */
export const bass: Instrument = (mix, key, note) => {
  const f = hertz(key);
  put(mix, note, note.lasts + 0.14, (t) => Math.tanh((Math.sin(TURN * f * t) + 0.62 * Math.sin(TURN * f * 2 * t) * Math.exp(-t / 0.5) + 0.26 * Math.sin(TURN * f * 3 * t) * Math.exp(-t / 0.22)) * 1.1) * shape(t, 0.008, 1.1, note.lasts, 0.045) * 0.85);
};

export type Drum = (mix: Mix, note: Struck, luck: () => number) => void;
export const kick: Drum = (mix, note) => {
  mix.kicks.push(note.at);
  put(mix, note, 0.42, (t) => (Math.sin(TURN * (54 * t + 2.6 * (1 - Math.exp(-t / 0.03)))) * Math.exp(-t / 0.13) + 0.4 * Math.sin(TURN * (118 * t + 1.6 * (1 - Math.exp(-t / 0.02)))) * Math.exp(-t / 0.055) + 0.08 * Math.sin(TURN * 1_300 * t) * Math.exp(-t / 0.004)) * Math.min(1, t / 0.002));
};
/** Noise with what is under `low` and over `high` (0 to 1, the step of a simple filter) taken away. */
const hiss = (luck: () => number, low: number, high: number): (() => number) => {
  let [slow, soft] = [0, 0];
  return () => {
    const raw = luck() * 2 - 1;
    soft += (raw - soft) * high;
    slow += (soft - slow) * low;
    return soft - slow;
  };
};
export const snare: Drum = (mix, note, luck) => {
  // No two strokes are the same.
  const [noise, fall, skin] = [hiss(luck, 0.1, 0.4 + 0.12 * luck()), 0.062 + 0.028 * luck(), 172 + 12 * luck()];
  put(mix, note, 0.34, (t) => (noise() * 1.1 * Math.exp(-t / fall) + 0.55 * Math.sin(TURN * (skin * t + 0.35 * (1 - Math.exp(-t / 0.02)))) * Math.exp(-t / 0.06)) * Math.min(1, t / 0.0015));
};
/** The stick laid across the drum. */
export const rim: Drum = (mix, note, luck) => {
  const noise = hiss(luck, 0.3, 0.7);
  put(mix, note, 0.12, (t) => (0.8 * Math.sin(TURN * 830 * t) * Math.exp(-t / 0.014) + 0.5 * Math.sin(TURN * 420 * t) * Math.exp(-t / 0.022) + noise() * 0.5 * Math.exp(-t / 0.006)) * Math.min(1, t / 0.001));
};
export const hat: Drum = (mix, note, luck) => {
  const noise = hiss(luck, 0.62, 0.8);
  put(mix, note, 0.14, (t) => noise() * Math.exp(-t / (0.018 + note.lasts * 0.12)) * Math.min(1, t / 0.001) * 0.8);
};
export const shaker: Drum = (mix, note, luck) => {
  const noise = hiss(luck, 0.45, 0.8);
  put(mix, note, 0.16, (t) => noise() * Math.min(1, t / 0.028) * Math.exp(-Math.max(0, t - 0.028) / 0.026) * 0.75);
};
/** One drop of rain on the sill, each of its own size. */
export const drop: Drum = (mix, note, luck) => {
  const [f, fall] = [700 + 1_900 * luck() ** 2, 0.006 + 0.012 * luck()];
  put(mix, note, 0.12, (t) => Math.sin(TURN * (f * t + 260 * t * t)) * Math.exp(-t / fall) * Math.min(1, t / 0.001));
};
/** Two fingers snapped. */
export const snap: Drum = (mix, note, luck) => {
  const noise = hiss(luck, 0.35, 0.6);
  put(mix, note, 0.2, (t) => (noise() * 1.2 + 0.5 * Math.sin(TURN * 1_850 * t)) * (Math.exp(-t / 0.012) + 0.35 * Math.exp(-Math.abs(t - 0.017) / 0.01)) * Math.min(1, t / 0.0012));
};
/** Two small pieces of hollow wood. */
export const block: Drum = (mix, note) => put(mix, note, 0.14, (t) => (Math.sin(TURN * (note.side > 0 ? 1_180 : 880) * t) + 0.4 * Math.sin(TURN * (note.side > 0 ? 1_990 : 1_480) * t)) * Math.exp(-t / 0.02) * Math.min(1, t / 0.001) * 0.6);

/** The room: what was sent to it comes back from eight walls, duller each time, spread over both ears. */
export function hall({ left, right, hallLeft, hallRight }: Mix, much: number, long: number): void {
  const waits = [1_557, 1_617, 1_491, 1_422, 1_277, 1_356, 1_188, 1_116].map((n) => Math.round((n * RATE) / 44_100));
  for (const [ear, sent, more] of [[left, hallLeft, 0], [right, hallRight, 23]] as const) {
    const back = new Float32Array(ear.length);
    for (const wait of waits) {
      const line = new Float32Array(wait + more);
      let [dull, at] = [0, 0];
      // From well before the end on, so that at the beginning the room is as full as it was at the end.
      for (let k = -4 * RATE; k < ear.length; k++) {
        const came = line[at]!;
        dull += (came - dull) * 0.62;
        line[at] = sent[(k + ear.length) % ear.length]! + dull * long;
        at = at + 1 === line.length ? 0 : at + 1;
        if (k >= 0) back[k]! += came;
      }
    }
    for (const wait of [556, 441, 341, 225].map((n) => Math.round(((n + more) * RATE) / 44_100))) {
      const line = new Float32Array(wait);
      let at = 0;
      const was = back.slice();
      for (let k = -RATE; k < back.length; k++) {
        const [came, now] = [line[at]!, was[(k + back.length) % back.length]!];
        line[at] = now + came * 0.5;
        if (k >= 0) back[k] = came - now * 0.5;
        at = at + 1 === wait ? 0 : at + 1;
      }
    }
    for (let i = 0; i < ear.length; i++) ear[i]! += back[i]! * much * 0.09;
  }
}

/** Under every beat of the drum all the rest goes down a little and comes up again. */
export function makeWay({ left, right, kicks }: Mix, deep: number): void {
  for (const at of kicks) for (let i = 0; i < RATE * 0.3; i++) {
    const place = (Math.round(at * RATE) + i) % left.length;
    const by = 1 - deep * Math.min(1, i / 240) * Math.exp(-i / (RATE * 0.09));
    left[place]! *= by;
    right[place]! *= by;
  }
}

/** An old tape: it runs a hair unevenly, what is very high is lost, loud places are rounded off, and dust crackles on it. */
export function tape(mix: Mix, { dull, uneven, dust, rain = 0 }: { dull: number; uneven: number; dust: number; rain?: number }, luck: () => number): void {
  const seconds = mix.left.length / RATE;
  // A whole number of turns over the piece: it runs at its end as it did at its beginning.
  const [slow, quick] = [Math.round(seconds * 0.55), Math.round(seconds * 6.1)];
  const wet = hiss(luck, 0.02, 0.06);
  const swell = Math.round(seconds / 17);
  // Only its loudest places come near what the tape can take.
  const top = [mix.left, mix.right].reduce((most, ear) => ear.reduce((sum, s) => Math.max(sum, Math.abs(s)), most), 0);
  const into = 0.62 / top;
  let [drop, dropAt] = [0, 0];
  for (const ear of [mix.left, mix.right]) {
    const was = ear.slice();
    let [one, two] = [0, 0];
    for (let k = -RATE; k < ear.length; k++) {
      const t = k / ear.length;
      const from = k - uneven * (60 + 46 * Math.sin(TURN * slow * t) + 3 * Math.sin(TURN * quick * t));
      const whole = Math.floor(from);
      const a = was[(whole + 2 * ear.length) % ear.length]!;
      const s = a + (was[(whole + 1 + 2 * ear.length) % ear.length]! - a) * (from - whole);
      one += (s - one) * dull;
      two += (one - two) * dull;
      if (k >= 0) ear[k] = Math.tanh(two * into);
    }
  }
  for (let i = 0; i < mix.left.length; i++) {
    if (luck() < dust * 0.00022) [drop, dropAt] = [(luck() - 0.5) * 0.055 * (luck() < 0.12 ? 2.4 : 1), 0];
    const tick = drop * Math.exp(-dropAt++ / 9) * Math.cos(dropAt * 0.9);
    const soft = (luck() * 2 - 1) * 0.0016 * dust + wet() * 0.05 * rain * (0.8 + 0.2 * Math.sin((TURN * swell * i) / mix.left.length));
    mix.left[i]! += tick + soft;
    mix.right[i]! += tick * 0.7 + soft * 0.9;
  }
}
