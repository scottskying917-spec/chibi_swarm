import { chance as luck } from './room-lights.ts';
import type { Show } from './screens.ts';

/**
 * What the screens of a room show, drawn from nothing but the time: the same moment is always the same picture, so any
 * of them can be looked at by itself. Games, films and all are our own. The race, the shooting game, the sonar, the
 * clock and the scroll are the approved sample's; there they moved twelve times a second, here as often as the screen does.
 * All is said in dots of the screen's own, a few dozen across, and lands on parts of a dot: it looks like an old game and moves like a new one.
 */
export type Pen = {
  box(colour: string, x: number, y: number, w: number, h: number, alpha?: number): void;
  oval(colour: string, x: number, y: number, rx: number, ry: number, alpha?: number): void;
  /** Only its line. */
  ring(colour: string, x: number, y: number, rx: number, ry: number, width: number, alpha?: number): void;
  line(colour: string, x0: number, y0: number, x1: number, y1: number, width: number, alpha?: number): void;
  shape(colour: string, points: readonly number[], alpha?: number): void;
  /** One sign written with a brush, its middle at the point. */
  brush(colour: string, sign: string, x: number, y: number, size: number): void;
};
/** `seconds`: the room's own time. `ended`: the game is over, won or not, and for how long. `time`: what the person's clock says. */
export type Moment = { readonly seconds: number; readonly ended: { readonly won: boolean; readonly seconds: number } | null; readonly time: Date };

/** How many dots each is across and down. The scroll is as high for its width as the paper it is written on. */
export const DOTS: Readonly<Record<Show, readonly [number, number]>> = {
  menu: [64, 36],
  films: [64, 36],
  race: [64, 36],
  attract: [40, 46],
  shoot: [40, 46],
  deep: [64, 36],
  sonar: [64, 36],
  clock: [32, 12],
  scroll: [20, 60],
};

const TURN = 2 * Math.PI;
const { sin, cos, floor, max, min, abs, PI, round } = Math;
const clamped = (n: number): number => max(0, min(1, n));
/** From 0 to 1, slow at both ends. */
const eased = (n: number): number => clamped(n) ** 2 * (3 - 2 * clamped(n));
const parts = (colour: string): number[] => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
const between = (a: string, b: string, share: number): string => {
  const [from, to] = [parts(a), parts(b)];
  return `#${from.map((v, i) => round(v + (to[i]! - v) * clamped(share)).toString(16).padStart(2, '0')).join('')}`;
};

/** A small picture put together of dots: a letter for each colour. */
function sprite(pen: Pen, rows: readonly string[], x: number, y: number, colours: Readonly<Record<string, string>>, size = 1, alpha = 1): void {
  rows.forEach((row, j) => {
    // Dots of one colour beside each other are one box.
    for (let i = 0; i < row.length; ) {
      let to = i + 1;
      while (to < row.length && row[to] === row[i]) to++;
      const colour = colours[row[i]!];
      if (colour !== undefined) pen.box(colour, x + i * size, y + j * size, (to - i) * size, size, alpha);
      i = to;
    }
  });
}

/** The letters a game says something with, each five dots high. */
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  C: ['###', '#..', '#..', '#..', '###'],
  E: ['###', '#..', '##.', '#..', '###'],
  G: ['####', '#...', '#.##', '#..#', '####'],
  I: ['#', '#', '#', '#', '#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['####', '#..#', '#..#', '#..#', '####'],
  P: ['###', '#.#', '###', '#..', '#..'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['###', '#..', '###', '..#', '###'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  V: ['#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  '1': ['.#', '##', '.#', '.#', '.#'],
  '2': ['###', '..#', '###', '#..', '###'],
  '!': ['#', '#', '#', '.', '#'],
  ' ': ['..', '..', '..', '..', '..'],
};
const wideOf = (words: string): number => [...words].reduce((sum, one) => sum + LETTERS[one]![0]!.length + 1, -1);
/** Words in the middle of a line `across` dots long. */
function say(pen: Pen, words: string, across: number, y: number, size: number, colour: string, alpha = 1): void {
  let x = (across - wideOf(words) * size) / 2;
  for (const one of words) {
    sprite(pen, LETTERS[one]!, x, y, { '#': colour }, size, alpha);
    x += (LETTERS[one]![0]!.length + 1) * size;
  }
}

const CAR = ['....dccd....', '...dwwwwd...', '..dccccccd..', '.cccccccccc.', 'rccccccccccr', 'kddkkkkkkddk', 'kk........kk'];
const MINE = { c: '#3cf2ff', d: '#1a6c80', w: '#e8fbff', r: '#ff3864', k: '#0d0a1a' };
const YOURS = { c: '#ff7ad9', d: '#8a2c78', w: '#fff0fb', r: '#ffd24c', k: '#0d0a1a' };
const SHIP = ['...w...', '..wcw..', '.wcccw.', 'wwcwcww', 'w.ccc.w'];
const SHIP_COLOURS = { w: '#f4faff', c: '#3cf2ff' };
/** The little ones that come down in swarms: with their wings up, and down. */
const BUGS = [
  ['w...w', 'wyyyw', '.yky.', '.yyy.', '..y..'],
  ['.....', '.yyy.', 'wykyw', 'wyyyw', '..y..'],
] as const;
const BUG_COLOURS = [
  { w: '#e8fbff', y: '#ffd24c', k: '#2a1b4d' },
  { w: '#ffe3f6', y: '#ff7a59', k: '#2a1b4d' },
] as const;

/** Night, a low sun and the lights of a town, and the road that winds towards it; two race for it. */
function race(pen: Pen, { seconds: t, ended }: Moment): void {
  const [W, H, far] = [64, 36, 13];
  const curve = sin((t * PI) / 3) * 10;
  for (let y = 0; y < far; y++) pen.box(between('#1a0f36', '#4a2160', y / far), 0, y, W, 1);
  for (let i = 0; i < 9; i++) pen.box('#c9c3ff', luck(i) * W, luck(i + 20) * 7, 0.5, 0.5, 0.45 + 0.4 * sin(t * 1.5 + i * 2));
  // The sun stands over the end of the road and goes a little aside as the road turns.
  const sun = 38 - curve * 0.35;
  for (let y = 5; y < far; y += 0.5) {
    if (y > 8.5 && (y * 2) % 4 === 3) continue;
    const half = Math.sqrt(max(0, 49 - (y - 12) ** 2));
    pen.box(between('#ffd15c', '#ff5e9c', (y - 5) / 7), sun - half, y, half * 2, 0.5);
  }
  for (let i = -1; i < 18; i++) {
    const high = 2 + floor(luck(i + 60) * 5);
    const x = i * 4 - curve * 0.35;
    pen.box('#120a24', x, far - high, 4, high);
    if (luck(i + 90) > 0.45) pen.box('#ffd24c', x + 1, far - high + 1, 1, 1);
    if (luck(i + 130) > 0.6 && high > 3) pen.box('#3cf2ff', x + 2.5, far - high + 2.5, 0.75, 0.75);
  }
  const middleAt = (d: number): number => 32 + curve * (1 - d) ** 2;
  for (let y = far; y < H; y += 0.5) {
    const d = (y - far) / (H - far);
    const z = 1 / (d + 0.06);
    const [middle, half] = [middleAt(d), 2 + d * 30];
    const light = floor(z * 2 + t * 14) % 2 === 1;
    const edge = max(0.75, half * 0.12);
    pen.box(light ? '#2a1d4a' : '#241742', 0, y, W, 0.5);
    pen.box('#2d2647', middle - half, y, half * 2, 0.5);
    for (const side of [middle - half, middle + half - edge]) pen.box(light ? '#3cf2ff' : '#ffffff', side, y, edge, 0.5);
    if (light) pen.box('#ffd24c', middle - half * 0.03, y, max(0.75, half * 0.06), 0.5);
  }
  // Lamps beside the road, small far away and large near by. They are as far apart as eight of the road's stripes.
  for (let n = 0; n < 8; n++) {
    const z = 0.9 + ((((n * 2 - t * 7) % 16) + 16) % 16);
    const d = 1 / z - 0.06;
    if (d <= 0.02) continue;
    const [y, half, high] = [far + d * (H - far), 2 + d * 30, 1 + d * 13];
    for (const side of [-1, 1]) {
      const x = middleAt(d) + side * (half + 2 + d * 4);
      pen.box('#6a3f8f', x - 0.25 - d * 0.35, y - high, 0.5 + d * 0.7, high);
      pen.oval('#ff4fd8', x, y - high, 0.6 + d * 1.5, 0.6 + d * 1.5);
    }
  }
  // Arrows painted on the road, by turns on the one's side and on the other's, that make whoever goes over them faster.
  for (let n = 0; n < 2; n++) {
    const near = 0.6 + ((((n * 8 - t * 7) % 16) + 16) % 16);
    for (let k = 0; k < 2; k++) {
      const spot = (across: number, z: number): [number, number] => {
        const d = 1 / z - 0.06;
        return [middleAt(d) + across * (2 + d * 30), far + d * (H - far)];
      };
      const [z, side] = [near + k * 0.42, n === 0 ? -0.36 : 0.36];
      if (z > 9) continue;
      const arrow = [spot(side - 0.17, z + 0.12), spot(side, z + 0.42), spot(side + 0.17, z + 0.12), spot(side + 0.17, z), spot(side, z + 0.3), spot(side - 0.17, z)];
      pen.shape(floor(t * 6 + k) % 2 === 1 ? '#7bf0a0' : '#3fbf83', arrow.flat(), clamped((9 - z) / 3));
    }
  }
  // Now one of the two is ahead, now the other.
  const ahead = sin(t * 0.9) * 2;
  const cars = [
    { x: 16 - curve * 0.3 + sin(t * 2.1) * 0.8, y: 26.5 - ahead, colours: MINE },
    { x: 36 - curve * 0.3 + sin(t * 1.7 + 2) * 0.8, y: 26.5 + ahead, colours: YOURS },
  ];
  for (const { x, y, colours } of cars.sort((a, b) => a.y - b.y)) {
    pen.oval('#0d0a1a', x + 6, y + 7, 7, 1.2, 0.45);
    sprite(pen, CAR, x, y, colours);
    for (const pipe of [x + 3, x + 7.5]) pen.oval('#ffd24c', pipe + 0.75, y + 7 + 0.4 * sin(t * 40 + pipe), 0.9, 1, 0.85);
  }
  if (ended !== null) {
    // The flag comes down over the road, and it rains colours.
    const down = eased(ended.seconds / 0.35) * 12 - 12;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) pen.box((i + j) % 2 === 1 ? '#ffffff' : '#120a24', i * 4, down + j * 4, 4, 4, 0.94);
    pen.box('#120a24', 14, down + 1.5, 36, 9);
    say(pen, 'GOAL!', W, down + 2.25, 1.5, '#ffd24c');
    for (let i = 0; i < 22; i++) {
      const x = luck(i + 300) * W + sin(ended.seconds * 3 + i) * 1.5;
      const y = 10 + ((luck(i + 330) * 26 + ended.seconds * (9 + luck(i + 360) * 8)) % 28);
      pen.box(['#ffd24c', '#3cf2ff', '#ff4fd8', '#7bf0a0'][i % 4]!, x, y, 1.25, 0.6 + 0.6 * abs(sin(ended.seconds * 6 + i)), clamped(ended.seconds * 3));
    }
  }
}

/** The four things there are to choose from with nobody there: which of them is lit goes on by itself, quite seldom. */
const TILES = ['#3a2a78', '#8a5420', '#16707a', '#2c3a86'] as const;
const STAYS = 3.6;
/** Which of the four is lit, parts of one while the light goes from one to the next. */
function litOf(t: number): number {
  const step = t / STAYS;
  return (floor(step) % 4) + eased((step % 1) * STAYS * 3 - (STAYS * 3 - 1));
}
function menu(pen: Pen, { seconds: t }: Moment): void {
  const [W, H] = [64, 36];
  for (let y = 0; y < H; y++) pen.box(between('#241a4e', '#3d2470', y / H), 0, y, W, 1);
  pen.oval('#5a3fa0', 12, 32, 17, 12, 0.35);
  pen.oval('#8a3f94', 54, 5, 15, 10, 0.28);
  const at = litOf(t);
  for (const over of [at, at - 4]) if (over > -1 && over < 4) pen.box('#ffffff', 3.5 + over * 14.5, 10.5, 13.5, 13.5);
  TILES.forEach((colour, i) => {
    const [x, y] = [4.5 + i * 14.5, 11.5];
    pen.box(colour, x, y, 11.5, 11.5);
    pen.box('#ffffff', x, y, 11.5, 3, 0.08);
    if (i === 0) sprite(pen, CAR, x + 1.25, y + 3.4, MINE, 0.75);
    if (i === 1) chick(pen, x + 5.75, y + 9.3, 0.62, 0, false);
    if (i === 2) riceBall(pen, x + 5.75, y + 10, 0.62, 0);
    if (i === 3) {
      pen.oval('#fff1b8', x + 9.3, y + 2.5, 1.3, 1.3);
      pen.box('#e8574f', x + 2.6, y + 3, 5.6, 6.4);
      pen.box('#b8403c', x + 2.6, y + 7.6, 5.6, 1.8);
      pen.box('#ffe28a', x + 3.3, y + 4, 4.2, 2.4);
      for (const lamp of [x + 3.7, x + 7.1]) pen.oval('#fff6cf', lamp, y + 8.4, 0.6, 0.6);
      pen.box('#141b46', x + 1.8, y + 9.4, 7.2, 0.8);
    }
  });
  for (let i = 0; i < 4; i++) pen.oval('#ffffff', 26.5 + i * 3.6, 29.5, 0.7, 0.7, 0.3 + 0.7 * clamped(1 - min(abs(at - i), abs(at - 4 - i))));
  ['#ff8f5c', '#7bf0a0', '#6fb7ff', '#c9c3ff'].forEach((colour, i) => pen.oval(colour, 6 + i * 3.8, 5.2, 1.4, 1.4));
}

/** A chick, its feet at the point; `wing`: how far its wing is up, from 0 to 1. */
function chick(pen: Pen, x: number, y: number, size: number, wing: number, happy: boolean): void {
  const s = size;
  for (const foot of [-1.6, 1.2]) pen.box('#f08a2c', x + foot * s, y - 1.2 * s, 0.9 * s, 1.2 * s);
  pen.oval('#e8b52c', x, y - 5 * s, 5.4 * s, 4.5 * s);
  pen.oval('#ffd94f', x, y - 5.3 * s, 5.1 * s, 4.2 * s);
  pen.oval('#ffd94f', x + 1 * s, y - 9 * s, 4 * s, 3.7 * s);
  pen.oval('#f5c132', x - 2 * s, y - (5 + wing * 1.6) * s, 2.4 * s, (1.6 + wing * 0.5) * s);
  pen.shape('#f08a2c', [x + 4.6 * s, y - 9.6 * s, x + 7 * s, y - 8.6 * s, x + 4.6 * s, y - 7.6 * s]);
  if (happy) {
    // Its eye shut for joy: a little roof.
    pen.line('#4a2f1a', x + 1.7 * s, y - 9.1 * s, x + 2.6 * s, y - 10 * s, 0.5 * s);
    pen.line('#4a2f1a', x + 2.6 * s, y - 10 * s, x + 3.5 * s, y - 9.1 * s, 0.5 * s);
  }
  else pen.oval('#4a2f1a', x + 2.6 * s, y - 9.6 * s, 0.65 * s, 0.85 * s);
  pen.oval('#ff9d8a', x + 1.4 * s, y - 7.7 * s, 1 * s, 0.6 * s, 0.8);
}

/** A film: a chick hops over the hills. */
function hills(pen: Pen, t: number): void {
  const [W, H] = [64, 36];
  for (let y = 0; y < 26; y++) pen.box(between('#7fd0ff', '#d8f4ff', y / 26), 0, y, W, 1);
  pen.oval('#fff3b8', 53, 7, 5.6 + 0.3 * sin(t * 2), 5.6 + 0.3 * sin(t * 2), 0.6);
  pen.oval('#ffdf6b', 53, 7, 4, 4);
  for (let i = 0; i < 3; i++) {
    const x = ((((i * 31 + 8 - t * 2.4) % 84) + 84) % 84) - 10;
    const y = 6 + i * 3.4;
    pen.oval('#ffffff', x, y, 5, 2, 0.95);
    pen.oval('#ffffff', x + 2, y - 1.5, 3, 2.2, 0.95);
    pen.oval('#ffffff', x + 5, y + 0.2, 3.4, 1.6, 0.95);
  }
  const ridge = (colour: string, high: number, wave: number, long: number, speed: number): void => {
    const points = [0, H];
    for (let x = 0; x <= W; x += 2) points.push(x, high + sin(((x + t * speed) / long) * TURN) * wave + sin(((x + t * speed) / long) * TURN * 2.3) * wave * 0.3);
    pen.shape(colour, [...points, W, H]);
  };
  ridge('#a5e08a', 21, 3, 46, 4);
  ridge('#74c765', 27, 1.4, 60, 11);
  for (let i = 0; i < 6; i++) {
    const x = ((((i * 13 + 5 - t * 11) % 78) + 78) % 78) - 6;
    const y = 31 + (i % 3) * 1.6;
    pen.box('#4a9c4a', x - 0.25, y, 0.5, 2.6);
    for (let k = 0; k < 5; k++) pen.oval(['#ff8fb8', '#ffffff', '#ffd24c'][i % 3]!, x + cos((k * TURN) / 5) * 1.1, y + sin((k * TURN) / 5) * 1.1, 0.75, 0.75);
    pen.oval('#ffb02c', x, y, 0.65, 0.65);
  }
  // It is in the air for the longer part of a hop, and lands softly.
  const hop = abs(sin(t * 4.2));
  pen.oval('#3f8f46', 26, 30.2, 5 - hop * 1.6, 1 - hop * 0.3, 0.45);
  chick(pen, 26, 30 - hop * 6, 1.05, hop, hop > 0.5);
  const [fx, fy, flap] = [44 + sin(t * 0.9) * 6, 17 + sin(t * 1.7) * 3, 0.35 + 0.65 * abs(sin(t * 9))];
  for (const side of [-1, 1]) {
    pen.oval('#ff7ab0', fx + side * 1.5 * flap, fy - 0.7, 1.5 * flap, 1.6);
    pen.oval('#ffb3d2', fx + side * 1.2 * flap, fy + 1.1, 1.1 * flap, 1);
  }
  pen.box('#5a3a2a', fx - 0.25, fy - 1.4, 0.5, 3.4);
}

/** A rice ball, the middle of its foot at the point; `up`: how far up it looks, from 0 to 1. */
function riceBall(pen: Pen, x: number, y: number, s: number, up: number): void {
  pen.shape('#ffffff', [x - 7.8 * s, y - 1.4 * s, x - 7 * s, y - 4.4 * s, x - 1.6 * s, y - 12.5 * s, x + 1.6 * s, y - 12.5 * s, x + 7 * s, y - 4.4 * s, x + 7.8 * s, y - 1.4 * s, x + 6.6 * s, y, x - 6.6 * s, y]);
  pen.shape('#3a3440', [x - 3 * s, y, x - 3 * s, y - 3.6 * s, x + 3 * s, y - 3.6 * s, x + 3 * s, y]);
  for (const eye of [-1.6, 2.6]) pen.oval('#3a2a26', x + eye * s, y - (7.4 + up * 0.8) * s, 0.65 * s, 0.9 * s);
  for (const cheek of [-3.9, 4.1]) pen.oval('#ffa9a0', x + cheek * s, y - 5.7 * s, 1.1 * s, 0.7 * s, 0.9);
  pen.oval('#c9484a', x + 0.3 * s, y - 5.3 * s, 0.9 * s, (0.4 + up * 0.8) * s);
}

/** A film: a rice ball bakes pancakes, and throws them up to turn them. */
function kitchen(pen: Pen, t: number): void {
  const [W, H] = [64, 36];
  pen.box('#ffe9c9', 0, 0, W, H);
  for (let x = 0; x < W; x += 8) for (let y = 0; y < 24; y += 8) pen.box('#ffdfb3', x + ((y / 8) % 2) * 4, y, 4, 8);
  pen.box('#ffffff', 5, 3.5, 15, 12.5);
  pen.box('#a8e0ff', 6, 4.5, 13, 10.5);
  // Hills outside, no farther than the window goes.
  pen.shape('#8fd08a', [6, 15, 6, 12.4, 8, 11.6, 10.5, 12, 14, 15]);
  pen.shape('#74c765', [9, 15, 12, 12.9, 15.5, 12.2, 19, 13.2, 19, 15]);
  pen.box('#ffffff', 12.1, 4, 0.8, 11.5);
  pen.box('#ffffff', 5, 15, 15, 1.4);
  pen.box('#d9925c', 0, 27, W, 9);
  pen.box('#eab07a', 0, 27, W, 1.4);
  const turn = (t % 2) / 2;
  const up = turn < 0.6 ? sin((turn / 0.6) * PI) : 0;
  const dip = turn > 0.9 ? eased((turn - 0.9) / 0.1) * 1.2 : turn < 0.08 ? 1.2 - (turn / 0.08) * 1.2 : 0;
  // The cook looks after what it threw.
  const [cx, cy] = [24, 27 + 0.3 * sin(t * 4)];
  pen.shape('#e2d3c4', [cx - 8.4, cy, cx - 7.6, cy - 4.8, cx - 1.8, cy - 13.1, cx + 1.8, cy - 13.1, cx + 7.6, cy - 4.8, cx + 8.4, cy]);
  riceBall(pen, cx, cy, 1, up);
  pen.box('#ffffff', cx - 3.2, cy - 15.2, 6.4, 3.4);
  for (const [dx, r] of [[-2.6, 2], [0, 2.5], [2.6, 2]] as const) pen.oval('#ffffff', cx + dx, cy - 15.8, r, r);
  pen.box('#e3dcef', cx - 3.2, cy - 12.6, 6.4, 0.7);
  // The pan, and over it the pancake that turns as it flies.
  const [px, py] = [45, 25 + dip];
  pen.line('#4a4654', px - 12.5, py + 0.3, px - 6, py + 0.4, 1.5);
  pen.oval('#2f2c38', px, py + 0.9, 7.4, 2);
  pen.oval('#4a4654', px, py + 0.3, 7.4, 1.7);
  // Its arm goes from its side to the handle, and its hand holds it.
  for (const [colour, more] of [['#e2d3c4', 0.8], ['#ffffff', 0]] as const) {
    pen.line(colour, cx + 6, cy - 4, px - 11, py + 0.1, 1.9 + more);
    pen.oval(colour, px - 10.6, py + 0.2, 1.5 + more / 2, 1.4 + more / 2);
  }
  const cake = py - 0.2 - up * 15;
  const thin = up === 0 ? 1.1 : 1.2 + 2.9 * abs(sin((turn / 0.6) * TURN));
  pen.oval('#c98434', px, cake + 0.6, 5.2, thin);
  pen.oval('#f5c066', px, cake, 5.2, thin);
  if (up === 0) pen.oval('#ffe08f', px, cake - 0.2, 3.6, 0.6);
  for (let i = 0; i < 3; i++) {
    const rises = (t * 0.5 + i / 3) % 1;
    pen.oval('#ffffff', px - 4 + i * 4 + sin(t * 2 + i) * 0.8, py - 3 - rises * 8, 1 + rises, 1 + rises, 0.55 * (1 - rises) * clamped(rises * 6));
  }
  for (let i = 0; i < 4; i++) {
    const [sx, sy, big] = [px + [-9, 8, -6, 10][i]!, [8, 6, 15, 14][i]!, clamped(sin(t * 2.6 + i * 1.6)) * up];
    pen.box('#ffc23c', sx - big * 1.6, sy - 0.3, big * 3.2, 0.6);
    pen.box('#ffc23c', sx - 0.3, sy - big * 1.6, 0.6, big * 3.2);
  }
  pen.box('#ffffff', 55, 22.5, 6, 4.5);
  pen.box('#ff8f8f', 55, 24, 6, 1);
}

/** A film: a train goes by the sea at night. */
function train(pen: Pen, t: number): void {
  const [W, H] = [64, 36];
  for (let y = 0; y < 24; y++) pen.box(between('#1b2560', '#6a68b8', y / 24), 0, y, W, 1);
  for (let i = 0; i < 22; i++) pen.oval('#ffffff', luck(i + 500) * W, luck(i + 530) * 15, 0.35, 0.35, 0.35 + 0.5 * (0.5 + 0.5 * sin(t * 1.4 + i * 1.9)));
  pen.oval('#fff6cf', 49, 8, 6.4, 6.4, 0.18);
  pen.oval('#fff1b8', 49, 8, 4.2, 4.2);
  pen.oval('#f0dc92', 47.8, 7, 0.9, 0.9);
  pen.oval('#f0dc92', 50.4, 9.4, 1.2, 1.2);
  // One star in a while falls.
  const falls = (t % 5) / 0.9;
  if (falls < 1) pen.line('#ffffff', 30 - falls * 16, 3 + falls * 8, 34 - falls * 16, 1 + falls * 8, 0.6, sin(falls * PI));
  const points = [0, 24];
  for (let x = 0; x <= W; x += 2) points.push(x, 18.5 + sin(((x + t * 1.6) / 40) * TURN) * 2.2 + sin(((x + t * 1.6) / 17) * TURN) * 0.8);
  pen.shape('#3b4390', [...points, W, 24]);
  pen.box('#2f55a4', 0, 24, W, H - 24);
  // The moon's light on the waves: broken into pieces of every length, none right under another, and never still.
  for (const [i, [aside, long]] of ([[0.4, 2.6], [-1.9, 1.3], [1.5, 1.9], [-0.7, 3], [2.4, 1], [-1.4, 1.7]] as const).entries()) pen.oval('#fff1b8', 49 + aside + sin(t * 1.8 + i * 2.1) * 0.8, 28.1 + i * 1.35, long, 0.4, 0.5 - i * 0.05);
  pen.box('#0f1536', 0, 25.5, W, 1.4);
  for (let x = -((t * 9) % 8); x < W; x += 8) pen.box('#0f1536', x, 26.5, 1.2, 4.5);
  // Every fourteen seconds one goes through the whole picture and out of it.
  const head = -6 + (t / FILM) * 142;
  for (let i = 0; i < 5; i++) {
    const x = head - (i + 1) * 12.5;
    if (x > W || x < -13) continue;
    pen.box(i === 0 ? '#e8574f' : '#f4f1ff', x, 19.4, 12, 6.1);
    pen.box(i === 0 ? '#b8403c' : '#8f8ad0', x, 23.8, 12, 1);
    if (i === 0) pen.shape('#e8574f', [x + 12, 19.4, x + 14.4, 22.6, x + 14.4, 25.5, x + 12, 25.5]);
    for (let w = 0; w < 4; w++) pen.box('#ffe28a', x + 1.2 + w * 2.7, 20.6, 1.9, 2.1);
    for (let w = 0; w < 4; w++) pen.box('#ffe28a', x + 1.2 + w * 2.7 + sin(t * 3 + w) * 0.3, 28.4, 1.9, 2.4, 0.22);
    for (const wheel of [2.6, 9.4]) pen.oval('#0f1536', x + wheel, 25.7, 1.1, 1.1);
    // Its light goes out into the night little by little.
    if (i === 0) for (let k = 0; k < 9; k++) {
      const [from, to] = [k * 2, (k + 1) * 2].map((far) => [x + 14.4 + far, 0.6 + far * 0.15] as const) as [readonly [number, number], readonly [number, number]];
      pen.shape('#fff1b8', [from[0], 23.8 - from[1], to[0], 23.8 - to[1], to[0], 23.8 + to[1] * 0.8, from[0], 23.8 + from[1] * 0.8], 0.42 * (1 - k / 9) ** 1.3);
    }
  }
}

/** How long each film goes before the next. A round hole closes over the one and opens on the other, as in old cartoons. */
export const FILM = 14;
const HOLE = 0.55;
const FILMS = [hills, kitchen, train] as const;
function films(pen: Pen, { seconds }: Moment): void {
  const [into, n] = [seconds % FILM, floor(seconds / FILM) % FILMS.length];
  FILMS[n]!(pen, into);
  const open = eased(min(into, FILM - into) / HOLE);
  // A ring so thick that its hole is all there is to see.
  if (open < 1) pen.ring('#17122b', 32, 18, open * 40 + 40, open * 40 + 40, 80);
}

/** Space, with stars that come down at two speeds, and a far planet. */
function space(pen: Pen, t: number, speed: number): void {
  const [W, H] = [40, 46];
  pen.box('#140d2e', 0, 0, W, H);
  for (let i = 0; i < 24; i++) pen.box('#5a4f8a', (i * 17) % W, (i * 29 + t * 20 * speed) % H, 0.75, 0.75);
  for (let i = 0; i < 10; i++) pen.box('#c9c3ff', (i * 23 + 5) % W, (i * 41 + t * 42 * speed) % H, 0.75, 1 + speed);
  const [x, y] = [31, ((t * 4 * speed + 34) % 70) - 12];
  pen.oval('#2d2160', x, y, 6.5, 6.5);
  pen.oval('#3a2b78', x - 1, y - 1, 5, 5);
  pen.ring('#4a3a90', x, y, 10, 2.2, 0.75);
}
const shipAt = (t: number): number => 17 + sin(t * 1.3) * 10 + sin(t * 3.1) * 3;
/** How long it takes from one swarm to the next. */
const SWARM = 1.8;
/** The shooting game: the ship keeps out of the way of what comes down in swarms, and shoots it. */
function shoot(pen: Pen, { seconds: t, ended }: Moment): void {
  const [W, H] = [40, 46];
  const [lost, won] = [ended !== null && !ended.won, ended?.won === true];
  // When it was over: from then on none is shot at any more, and where it was won all that were left burst at once.
  const over = t - (ended?.seconds ?? 0);
  space(pen, t, 1);
  const x = shipAt(t);
  if (!lost) {
    for (let b = floor((t - 0.8) / 0.15) * 0.15; b <= t; b += 0.15) {
      const y = 35 - (t - b) * 60;
      if (y < -2 || b > over) continue;
      for (const gun of [1, 5]) pen.box('#3cf2ff', shipAt(b) + gun, y, 1, 2.5);
    }
  }
  for (let n = floor(t / SWARM) - 3; n <= floor(t / SWARM); n++) {
    if (n < 0 || n * SWARM > over) continue;
    for (let i = 0; i < 3; i++) {
      const u = t - n * SWARM;
      const [ex, ey] = [6 + i * 12 + sin(n + i + u * 1.6) * 3, -5 + u * 14];
      const shot = luck(n * 3 + i + 700) < 0.67 ? 1 + i * 0.25 + luck(n + i + 800) * 0.4 : Infinity;
      const dies = won ? min(shot, over - n * SWARM) : shot;
      if (u < dies) {
        if (ey >= H) continue;
        sprite(pen, BUGS[floor(t * 8 + i) % 2]!, ex, ey, BUG_COLOURS[n % 2]!);
        if (u % 1 > 0.5 && ey > 0) pen.oval('#ff3e8a', ex + 2.5, ey + 6 + (u % 0.5) * 30, 1, 1);
      } else if (u < dies + 0.36) {
        // It bursts: white, then gold, then pink.
        const k = (u - dies) / 0.36;
        const [bx, by] = [6 + i * 12 + sin(n + i + dies * 1.6) * 3 + 2.5, -5 + dies * 14 + 2.5];
        const colour = k < 0.5 ? between('#ffffff', '#ffd24c', k * 2) : between('#ffd24c', '#ff4fd8', k * 2 - 1);
        for (let a = 0; a < 8; a++) pen.oval(colour, bx + cos((a * TURN) / 8) * (1 + k * 6), by + sin((a * TURN) / 8) * (1 + k * 6), 1 - k * 0.6, 1 - k * 0.6);
      }
    }
  }
  if (!lost) {
    pen.oval('#ff4fd8', x + 2.5, 40.6 + 0.5 * sin(t * 45), 0.7, 1.3);
    pen.oval('#ff4fd8', x + 4.5, 40.6 + 0.5 * sin(t * 45 + 2), 0.7, 1.3);
    sprite(pen, SHIP, x, 35, SHIP_COLOURS);
  }
  pen.box('#3b2f5e', 0, 0, W, 2);
  pen.box('#3cf2ff', 0, 0, won ? W : W * ((over % 10) / 10), 2);
  if (ended === null) return;
  const { seconds: s } = ended;
  if (won) {
    for (let i = 0; i < 14; i++) {
      const [a, r] = [i * 0.63 + s, 4 + s * 18];
      pen.oval(i % 2 === 1 ? '#ffd24c' : '#ffffff', 20 + cos(a) * r, 24 + sin(a) * r, 0.9, 0.9, clamped(2.2 - s));
    }
    pen.box('#140d2e', 0, 16, W, 11, 0.72 * eased(s / 0.25));
    say(pen, 'CLEAR!', W, 18, 1.5, '#ffd24c', eased(s / 0.25));
  } else {
    const r = 1 + s * 14;
    for (let a = 0; a < 12; a++) pen.oval(a % 2 === 1 ? '#ff3864' : '#ffd24c', shipAt(t - s) + 3 + cos((a * TURN) / 12) * r, 37 + sin((a * TURN) / 12) * r * 0.8, 1.1, 1.1, clamped(1.4 - s));
    pen.box('#4a0a24', 0, 0, W, H, min(0.5, s * 0.6));
    say(pen, 'GAME', W, 14, 1.5, '#ffffff', eased(s / 0.3));
    say(pen, 'OVER', W, 24, 1.5, '#ffffff', eased(s / 0.3));
  }
}
/** The arcade while nobody plays: its name, the ship asleep over the stars, and that one may begin. */
function attract(pen: Pen, { seconds: t }: Moment): void {
  const W = 40;
  space(pen, t, 0.12);
  say(pen, 'SWARM', W, 8.1, 1.5, '#7a1f78');
  say(pen, 'SWARM', W, 7.5, 1.5, '#ff7ad9');
  for (let i = 0; i < 3; i++) sprite(pen, BUGS[1], 6 + i * 11.5, 19 + sin(t * 1.1 + i) * 0.8, BUG_COLOURS[i % 2]!);
  sprite(pen, SHIP, 16.5, 27.5 + sin(t * 0.9) * 0.6, SHIP_COLOURS);
  say(pen, '1P START', W, 36.5, 1, '#3cf2ff', 0.55 + 0.45 * cos((t * TURN) / 2.4));
}

/** The sonar's field, bright or dim. Its rings are wider than the screen is high: there is something of them everywhere on it. */
function field(pen: Pen, bright: boolean): void {
  pen.box('#04211f', 0, 0, 64, 36);
  for (const r of [7.5, 15, 22.5, 30]) pen.ring(bright ? '#1f8f6f' : '#17705a', 32, 18, r, r, 0.6);
  pen.box(bright ? '#1a6b55' : '#125846', 0, 17.75, 64, 0.5);
  pen.box(bright ? '#1a6b55' : '#125846', 31.75, 0, 0.5, 36);
}
function deep(pen: Pen): void {
  field(pen, false);
  pen.oval('#1f8f6f', 32, 18, 1.6, 1.6);
}
/** The beam goes round; a school of fish lights up as it comes over it, and fades. */
function sonar(pen: Pen, { seconds: t, ended }: Moment): void {
  field(pen, true);
  // Long enough for every corner.
  const [cx, cy, a, long] = [32, 18, t * 1.6, 38];
  const rim = (turn: number): [number, number] => [cx + cos(turn) * long, cy + sin(turn) * long];
  for (let k = 0; k < 16; k++) pen.shape('#66f0b0', [cx, cy, ...rim(a - k * 0.055), ...rim(a - (k + 1) * 0.055)], 0.5 * (1 - k / 16) ** 1.5);
  pen.line('#c8ffe4', cx, cy, ...rim(a), 0.6);
  for (let i = 0; i < 5; i++) {
    const way = i % 2 === 1 ? 1 : -1;
    const [x, y] = [((((i * 27 + t * 4 * way) % 72) + 72) % 72) - 4, 5 + i * 6.5];
    const since = (((a - Math.atan2(y - cy, x - cx)) % TURN) + TURN) % TURN;
    const lit = clamped(1 - since / 3);
    const colour = between('#3fae86', '#d6ffe9', lit);
    pen.oval(colour, x, y, 3, 1.8);
    pen.shape(colour, [x - way * 2.2, y, x - way * 5, y - 1.8, x - way * 5, y + 1.8]);
    pen.oval('#04211f', x + way * 1.5, y - 0.4, 0.4, 0.4);
  }
  if (ended === null) return;
  // Something large is found: a whale, its tail up.
  const [x, y] = [43, 18 + 0.6 * sin(t * 2.2)];
  for (let r = 0; r < 3; r++) {
    const wide = ((ended.seconds * 8 + r * 5) % 15) + 2;
    pen.ring('#ffd166', x, y, wide, wide, 0.7, 1 - wide / 17);
  }
  pen.oval('#04211f', x, y, 8.4, 5.6, 0.6);
  pen.shape('#ffd166', [x + 4, y - 1.6, x + 8.6, y - 3.4, x + 8, y + 1.6, x + 3.5, y + 2.6]);
  pen.shape('#ffd166', [x + 7.4, y - 2.4, x + 7, y - 6.6, x + 9, y - 4.8, x + 11.6, y - 6, x + 9.4, y - 1.8]);
  pen.oval('#ffd166', x, y, 6.6, 4);
  pen.oval('#fff0c2', x - 1.6, y + 1.9, 4.2, 1.7);
  pen.oval('#4a3410', x - 3.8, y - 0.5, 0.6, 0.75);
  for (const side of [-1, 1]) pen.line('#c8ffe4', x - 1.5, y - 4.6, x - 1.5 + side * 2, y - 6.6 + 0.4 * sin(t * 9), 0.7);
}

/** The digits of the clock, five dots wide and seven high: the sample's. */
const DIGIT = [
  ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
] as const;
function clock(pen: Pen, { seconds: t, time }: Moment): void {
  pen.box('#120a24', 0, 0, 32, 12);
  const [hours, minutes] = [time.getHours(), time.getMinutes()];
  [floor(hours / 10), hours % 10, floor(minutes / 10), minutes % 10].forEach((digit, i) => {
    const x = [3, 9, 18, 24][i]!;
    for (const [dx, dy] of [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]] as const) sprite(pen, DIGIT[digit]!, x + dx, 2.5 + dy, { '#': '#3cf2ff' }, 1, 0.16);
    sprite(pen, DIGIT[digit]!, x, 2.5, { '#': '#3cf2ff' });
  });
  for (const y of [4.5, 7.5]) pen.box('#ff4fd8', 15, y, 2, 1, dotsOf(t));
}
/** How bright the clock's two dots are: dimmer and brighter by turns, once in two seconds. */
const dotsOf = (t: number): number => round((0.65 + 0.35 * cos(t * PI)) * 50) / 50;

/** Paper with four signs written on it from the top down, and a small red seal. */
function scroll(pen: Pen): void {
  const [W, H] = [20, 60];
  pen.box('#F4ECD8', 0, 0, W, H);
  for (let i = 0; i < 160; i++) pen.box('#967850', luck(i + 900) * W, luck(i + 1100) * H, 0.3 + luck(i + 1300) * 0.7, 0.2, 0.05 + luck(i + 1500) * 0.08);
  const size = H / 5.3;
  [...'色即是空'].forEach((sign, i) => pen.brush('#2B2420', sign, W / 2, H * 0.09 + size * 0.55 + i * size * 1.06, size));
  pen.box('#C94A38', W / 2 + 2, H - 6, 3.2, 3.2);
  for (const [x, y, w, h] of [[0.6, 0.6, 2, 0.35], [0.6, 2.25, 2, 0.35], [0.6, 0.6, 0.35, 2], [2.25, 0.6, 0.35, 2]] as const) pen.box('#F4ECD8', W / 2 + 2 + x, H - 6 + y, w, h);
}

const DRAWS: Readonly<Record<Show, (pen: Pen, moment: Moment) => void>> = { menu, films, race, attract, shoot, deep, sonar, clock, scroll };
export const drawShow = (pen: Pen, show: Show, moment: Moment): void => DRAWS[show](pen, moment);
/** Words that are the same for two moments whose pictures are: what is on a screen already need not be drawn again. */
export function sameAs(show: Show, { seconds, ended, time }: Moment): string {
  if (show === 'deep' || show === 'scroll') return show;
  if (show === 'menu') return `${show} ${litOf(seconds)}`;
  if (show === 'clock') return `${show} ${time.getHours()} ${time.getMinutes()} ${dotsOf(seconds)}`;
  return `${show} ${seconds} ${ended === null ? '' : `${ended.won} ${ended.seconds}`}`;
}
