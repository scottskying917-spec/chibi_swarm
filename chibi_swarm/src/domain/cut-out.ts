/**
 * A character taken out of a picture somebody drew: what is behind it is made see-through, what lies about it far off
 * is left out, and it is found where in what is left it stands. Nothing here draws or reads: it is told the dots.
 *
 * What an image AI gives has often no see-through background, but one of a single colour, or the light and dark
 * squares that only look like one, or a colour that grows lighter to one side, as paper does under a lamp. All are
 * known by the picture's rim, and taken away from there inwards, as far as they go: a white shirt inside dark lines
 * stays. One whose rim is anything else is not cut at all: a figure with half its hair gone is worse than a word that
 * another picture is needed. What stays between an arm and the body the person can point at.
 */
export type Dots = { readonly data: Uint8ClampedArray; readonly width: number; readonly height: number };
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
/**
 * `box`: what is to be kept of the picture. Then, measured from its corner: where the figure's weight is from side to
 * side, its top, and the soles of its feet. `short`: it goes on below the picture, whose lower rim cuts it off.
 */
export type CutOut = { readonly box: Box; readonly middle: number; readonly top: number; readonly bottom: number; readonly short: boolean };
/** `busy`: there is no telling what is behind the figure. `empty`: there is no figure. */
export type NoCut = 'busy' | 'empty';

type Colour = readonly [number, number, number];

/** How far a dot may be from what is behind and still be of it: as far as the noise of a picture made small by a JPEG goes. */
const NEAR = 32;
/** So much of the rim has to be of what is behind. */
const RIM_LEAST = 0.85;
/** There are squares of two colours behind when so much of every side of the rim has the second: a figure touches one or two sides at the most. */
const SECOND_LEAST = 0.08;
/** What is behind is of a colour of its own, and not a white or a grey, when its channels are so far apart: then nothing of the figure is that colour. */
const COLOURED = 60;
/** And as strong a colour as that of the green cloth behind an actor when they are this far apart: then nothing of the figure comes near it. */
const SCREEN = 120;
const WEAK = NEAR * 2.5;
/** Through a gap a dot or two wide between dark lines such a colour is seen darker, and is still that one and a grey, mixed: from this much of it on nothing of the figure is it. All of it, and few dots, is a stone in a ring. */
const [DULLED, PURE] = [0.55, 0.95];
/** On from a gap that is taken away already, with no line between, it is still that colour with so little of it: some image AIs let it grow dull there. */
const FADED = 0.25;
/** What such a colour is mixed with in a gap is no lighter than this: a dark line. Mixed with something light it is a strand of hair or the rim of an eye. */
const LINE = 120;
/** So many dots to every side of one that are all of it, and it is no gap but a dress or a lock of hair of such a colour. */
const WIDE = 2;
/** And so far, as a part of the whole way, the third channel may be from what the other two tell of the mixture. */
const EVEN = 0.2;
/** So many dots deep the soft edge of a figure can be at the most: what was drawn small and made larger is soft that far. */
const SOFT = 14;
/** So much farther from what is behind than the dot before it, seen from outside, and a dot is still on the way to the figure's own colour. */
const RISE = 12;
/** Fainter than this is not there; and what is at least this strong holds together as one thing. */
const FAINT = 16;
const FIRM = 48;
/** Smaller than this part of the figure is a speck. */
const SPECK = 0.001;
/** So much of the figure's height around it is still about it: a drop of sweat, a heart, a note. What is farther off, such as words under it, is no part of it. */
const ABOUT = 0.2;
/** A figure lower than this, in dots, is none that could be shown. */
export const FIGURE_LEAST = 64;
/** Some image AIs put a mark of their own into the lower right corner of what they make, a pale star: that far in at the most, as a part of the shorter side. */
const CORNER = 0.12;
export const cornerOf = ({ width, height }: Pick<Dots, 'width' | 'height'>): number => Math.min(width, height) * CORNER;

const far = (r: number, g: number, b: number, [x, y, z]: Colour): number => Math.hypot(r - x, g - y, b - z);

/** Every dot of the rim, by its place in the picture. */
function rimOf({ width, height }: Dots): Uint32Array {
  const rim: number[] = [];
  for (let x = 0; x < width; x++) rim.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y++) rim.push(y * width, y * width + width - 1);
  return Uint32Array.from(rim);
}

/** The colour most of these dots have, or nearly: the middle of all that are near it. */
function commonest({ data }: Dots, dots: readonly number[]): Colour {
  const counts = new Map<number, number>();
  for (const dot of dots) {
    const named = ((data[dot * 4]! >> 4) << 8) | ((data[dot * 4 + 1]! >> 4) << 4) | (data[dot * 4 + 2]! >> 4);
    counts.set(named, (counts.get(named) ?? 0) + 1);
  }
  const [most] = [...counts].reduce((best, one) => (one[1] > best[1] ? one : best));
  const about: Colour = [((most >> 8) << 4) + 8, (((most >> 4) & 15) << 4) + 8, ((most & 15) << 4) + 8];
  const [sum, count] = dots.reduce<[[number, number, number], number]>(
    ([all, n], dot) => {
      const [r, g, b] = [data[dot * 4]!, data[dot * 4 + 1]!, data[dot * 4 + 2]!];
      return far(r, g, b, about) > NEAR ? [all, n] : [[all[0] + r, all[1] + g, all[2] + b], n + 1];
    },
    [[0, 0, 0], 0],
  );
  return [sum[0] / count, sum[1] / count, sum[2] / count];
}

/** What is behind a figure: its colour at a place, for a dot of this colour there. `own`: how much of a colour of its own that is, from a white or a grey (0) to the green of a screen. */
type Behind = { at(dot: number, r: number, g: number, b: number): Colour; readonly own: number };

/** One colour, or two and all between them: where two squares meet they are mixed. */
function flat(one: Colour, other: Colour | null): Behind {
  if (other === null) return { at: () => one, own: Math.max(...one) - Math.min(...one) };
  const [x, y, z] = [other[0] - one[0], other[1] - one[1], other[2] - one[2]];
  const long = x * x + y * y + z * z;
  return {
    at(_dot, r, g, b) {
      const part = Math.min(1, Math.max(0, ((r - one[0]) * x + (g - one[1]) * y + (b - one[2]) * z) / long));
      return [one[0] + x * part, one[1] + y * part, one[2] + z * part];
    },
    own: 0,
  };
}

/** The numbers that solve these equations, each a row with its answer last; null when they have no one answer. */
function solved(rows: number[][]): number[] | null {
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    const best = rows.slice(i).reduce((most, row) => (Math.abs(row[i]!) > Math.abs(most[i]!) ? row : most));
    if (Math.abs(best[i]!) < 1e-9) return null;
    rows.splice(rows.indexOf(best), 1);
    rows.splice(i, 0, best);
    for (const row of rows) {
      if (row === best) continue;
      const by = row[i]! / best[i]!;
      for (let k = i; k <= n; k++) row[k]! -= best[k]! * by;
    }
  }
  return rows.map((row, i) => row[n]! / row[i]!);
}

/** A colour that changes gently over the picture: bent as little as the rim allows. What of the rim is far from it (the figure may touch the rim) is left out, and it is laid anew. */
function gentle(dots: Dots, seen: readonly number[]): Behind | null {
  const { data, width, height } = dots;
  const terms = (dot: number): number[] => {
    const [x, y] = [((dot % width) / (width - 1)) * 2 - 1, (Math.floor(dot / width) / (height - 1)) * 2 - 1];
    return [1, x, y, x * y, x * x, y * y];
  };
  let [held, ways]: [readonly number[], number[][] | null] = [seen, null];
  const colour = (dot: number): Colour => {
    const at = terms(dot);
    const [r, g, b] = ways!.map((way) => Math.min(255, Math.max(0, way.reduce((sum, value, i) => sum + value * at[i]!, 0))));
    return [r!, g!, b!];
  };
  for (let round = 0; round < 4; round++) {
    const sums = Array.from({ length: 6 }, () => new Array<number>(9).fill(0));
    for (const dot of held) {
      const at = terms(dot);
      for (let i = 0; i < 6; i++) {
        for (let k = 0; k < 6; k++) sums[i]![k]! += at[i]! * at[k]!;
        for (let c = 0; c < 3; c++) sums[i]![6 + c]! += at[i]! * data[dot * 4 + c]!;
      }
    }
    const found = [0, 1, 2].map((c) => solved(sums.map((row) => [...row.slice(0, 6), row[6 + c]!])));
    if (found.includes(null)) return null;
    ways = found as number[][];
    const off = seen.map((dot) => far(data[dot * 4]!, data[dot * 4 + 1]!, data[dot * 4 + 2]!, colour(dot)));
    // At first a figure at the rim pulls everything towards it: what is farthest off is let go of little by little.
    const most = Math.max(NEAR, [...off].sort((a, b) => a - b)[Math.floor(off.length * RIM_LEAST)]!);
    held = seen.filter((_, i) => off[i]! <= most);
  }
  const middle = colour(Math.floor(height / 2) * width + Math.floor(width / 2));
  return { at: colour, own: Math.max(...middle) - Math.min(...middle) };
}

/**
 * Takes away what is behind the figure: from the rim inwards, unless the picture came without it (`isOpen`), and
 * wherever the person pointed. False: it cannot be told what is behind it.
 */
export function clearBehind(dots: Dots, isOpen: boolean, pointed: readonly number[]): boolean {
  const { data, width, height } = dots;
  const nearTo = (at: Behind['at'], dot: number, near = NEAR): boolean => {
    const [r, g, b, a] = [data[dot * 4]!, data[dot * 4 + 1]!, data[dot * 4 + 2]!, data[dot * 4 + 3]!];
    return a < FAINT || far(r, g, b, at(dot, r, g, b)) <= near;
  };
  const lowest = (height - 1) * width;
  /** What is behind, by these dots of the rim. */
  const behind = (seen: readonly number[]): Behind | null => {
    if (seen.length === 0) return null;
    const isIt = (what: Behind | null): boolean => what !== null && seen.filter((dot) => nearTo(what.at, dot)).length >= seen.length * RIM_LEAST;
    const one = commonest(dots, seen);
    const others = seen.filter((dot) => far(data[dot * 4]!, data[dot * 4 + 1]!, data[dot * 4 + 2]!, one) > NEAR);
    const sides = (some: readonly number[]): number[] => some.reduce((all, dot) => ((all[dot < width ? 0 : dot >= lowest ? 1 : dot % width === 0 ? 2 : 3]! += 1), all), [0, 0, 0, 0]);
    const [all, second] = [sides(seen), sides(others)];
    const back = flat(one, others.length > 0 && all.every((count, side) => second[side]! >= count * SECOND_LEAST) ? commonest(dots, others) : null);
    if (isIt(back)) return back;
    const bent = gentle(dots, seen);
    return isIt(bent) ? bent : null;
  };
  /** How much of a dot is the strong colour of a screen, with nothing but a grey beside it; 0: it is no such mixture. */
  const partOf = (at: Behind['at'], dot: number): number => {
    const seen = [data[dot * 4]!, data[dot * 4 + 1]!, data[dot * 4 + 2]!];
    const its = at(dot, seen[0]!, seen[1]!, seen[2]!);
    const [low, high] = [its.indexOf(Math.min(...its)), its.indexOf(Math.max(...its))];
    // Where what is behind goes over into another colour it can be a grey in places: nothing is told of a mixture there.
    if (its[high]! - its[low]! < SCREEN) return 0;
    const part = (seen[high]! - seen[low]!) / (its[high]! - its[low]!);
    const grey = seen[low]! - its[low]! * part;
    return data[dot * 4 + 3]! >= FAINT && seen.every((value, i) => Math.abs(value - its[i]! * part - grey) <= EVEN * 255) ? part : 0;
  };
  let back: Behind | null = null;
  if (!isOpen) {
    const seen = [...rimOf(dots)].filter((dot) => data[dot * 4 + 3]! >= FAINT);
    back = behind(seen);
    if (back === null) {
      // A figure that goes on below the picture can have most of the lower side: the other three tell then. In both lower corners what is behind is still seen, or it is a floor.
      back = behind(seen.filter((dot) => dot < lowest));
      if (back === null || !nearTo(back.at, lowest) || !nearTo(back.at, data.length / 4 - 1)) return false;
    }
  }

  // 1: taken away. 2 to 4: so many dots from there, counting itself. 0: farther in.
  const gone = new Uint8Array(width * height);
  const queue = new Uint32Array(width * height);
  /** Takes away all of this colour that hangs together with this dot. Gives how many dots that were; they are the first of the queue. */
  const flood = (from: number, at: Behind['at'], isOf: (dot: number) => boolean = () => true, near = NEAR): number => {
    let [read, written] = [0, 0];
    gone[from] = 1;
    queue[written++] = from;
    while (read < written) {
      const dot = queue[read++]!;
      const x = dot % width;
      for (const next of [x > 0 ? dot - 1 : -1, x < width - 1 ? dot + 1 : -1, dot - width, dot + width]) {
        if (next < 0 || next >= gone.length || gone[next] !== 0 || !isOf(next) || !nearTo(at, next, near)) continue;
        gone[next] = 1;
        queue[written++] = next;
      }
    }
    return written;
  };
  /** Takes away what goes on from these gaps, growing dull. A soft edge does so too, and stays: it is nowhere so wide. */
  const fade = (gaps: readonly number[], at: Behind['at']): void => {
    const around = (dot: number, by: number, told: (next: number) => void): void => {
      const [x, y] = [dot % width, Math.floor(dot / width)];
      for (let ny = Math.max(0, y - by); ny <= Math.min(height - 1, y + by); ny++) for (let nx = Math.max(0, x - by); nx <= Math.min(width - 1, x + by); nx++) told(ny * width + nx);
    };
    const seen = new Set<number>();
    // In a larger picture a soft edge is wider too.
    const wide = Math.max(WIDE, Math.round(height / 700));
    for (const gap of gaps)
      around(gap, 1, (from) => {
        if (gone[from] === 1 || seen.has(from) || partOf(at, from) < FADED) return;
        const some = new Set([from]);
        for (const dot of some) around(dot, 1, (next) => void (gone[next] !== 1 && !some.has(next) && partOf(at, next) >= FADED && some.add(next)));
        const isWide = [...some].some((dot) => {
          let count = 0;
          around(dot, wide, (next) => void (some.has(next) && count++));
          return count === (2 * wide + 1) ** 2;
        });
        for (const dot of some) {
          seen.add(dot);
          if (isWide) gone[dot] = 1;
        }
      });
  };
  if (back !== null) for (const dot of rimOf(dots)) if (gone[dot] === 0 && nearTo(back.at, dot)) flood(dot, back.at);
  // Between an arm and the body it is seen too. Only a colour of its own is known for it there: white could be the white of an eye.
  if (back !== null && back.own >= COLOURED) {
    // Seen through a narrow gap the green of a screen is dulled by what is beside it.
    const gaps: number[] = [];
    const [first, rest] = back.own >= SCREEN ? [NEAR * 1.5, WEAK] : [NEAR, NEAR];
    for (let dot = 0; dot < gone.length; dot++) {
      if (gone[dot] !== 0 || !nearTo(back.at, dot, first)) continue;
      const count = flood(dot, back.at, undefined, rest);
      // A dot or two of nearly that colour is the edge of something, and no gap.
      if (count < 12) for (let i = 0; i < count; i++) gone[queue[i]!] = 5;
      else if (back.own >= SCREEN) for (let i = 0; i < count; i++) gaps.push(queue[i]!);
    }
    fade(gaps, back.at);
  }
  if (back !== null && back.own >= SCREEN) {
    const { at } = back;
    const light = (dot: number): number => (data[dot * 4]! + data[dot * 4 + 1]! + data[dot * 4 + 2]!) / 3;
    /** Whether there are dark lines beside it, that dull it: what it is mixed with is dark, and what is around it is darker than it is. */
    const isLined = (gap: readonly number[], its: number): boolean => {
      let [own, grey, rest, around, count] = [0, 0, 0, 0, 0];
      for (const dot of gap) {
        const [part, [r, g, b]] = [partOf(at, dot), at(dot, data[dot * 4]!, data[dot * 4 + 1]!, data[dot * 4 + 2]!)];
        own += light(dot);
        grey += light(dot) - (part * (r + g + b)) / 3;
        rest += 1 - part;
        const [x, y] = [dot % width, Math.floor(dot / width)];
        for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++)
          for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++)
            if (seen[ny * width + nx] !== its) {
              around += light(ny * width + nx);
              count++;
            }
      }
      return grey <= LINE * rest && around / count < own / gap.length;
    };
    /** Which of them a dot was found to be of, by the dot that one began with, and 1 more. */
    const seen = new Uint32Array(gone.length);
    for (let from = 0; from < gone.length; from++) {
      if (gone[from] === 1 || seen[from] !== 0 || partOf(at, from) < DULLED) continue;
      // All of it that hangs together. Along the figure's edge there is such a mixture too, and there it is an edge: only what is shut in is a gap.
      const gap = [from];
      let [isShutIn, most] = [true, 0];
      seen[from] = from + 1;
      for (const dot of gap) {
        most = Math.max(most, partOf(at, dot));
        const [x, y] = [dot % width, Math.floor(dot / width)];
        for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++)
          for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
            const next = ny * width + nx;
            if (gone[next] === 1) isShutIn = false;
            else if (seen[next] === 0 && partOf(at, next) >= DULLED) {
              seen[next] = from + 1;
              gap.push(next);
            }
          }
      }
      const isAllOfIt = (dot: number): boolean => {
        const [x, y] = [dot % width, Math.floor(dot / width)];
        if (x < WIDE || x >= width - WIDE || y < WIDE || y >= height - WIDE) return false;
        for (let dy = -WIDE; dy <= WIDE; dy++) for (let dx = -WIDE; dx <= WIDE; dx++) if (seen[dot + dy * width + dx] !== from + 1) return false;
        return true;
      };
      if (isShutIn && most < PURE && !gap.some(isAllOfIt) && isLined(gap, from + 1)) for (const dot of gap) gone[dot] = 1;
    }
  }
  let spot: Behind | null = null;
  const isThere = (dot: number): boolean => data[dot * 4 + 3]! >= FAINT;
  for (const dot of pointed) {
    if (gone[dot] === 1 || !isThere(dot)) continue;
    const colour: Colour = [data[dot * 4]!, data[dot * 4 + 1]!, data[dot * 4 + 2]!];
    spot ??= flat(colour, null);
    // Only what is there: through what is see-through already it would come to every white thing at the figure's edge.
    flood(dot, () => colour, isThere);
  }
  for (let dot = 0; dot < gone.length; dot++) if (gone[dot] === 1) data[dot * 4 + 3] = 0;
  // A picture that came without what is behind it has soft edges of its own.
  if (back === null && spot === null) return true;
  const { at } = (back ?? spot)!;
  unmix(dots, gone, at, back !== null && back.own >= SCREEN);
  return true;
}

/**
 * The dots along the edge are of the figure and of what is behind it, mixed: of the second nothing is to be left, or a
 * rim of its colour goes about with the figure. How deep that goes is seen in the picture: from what is taken away
 * (`gone` is 1) inwards, for as long as the colour still goes away from that of what is behind.
 */
function unmix({ data, width, height }: Dots, gone: Uint8Array, at: Behind['at'], isScreen: boolean): void {
  const was = data.slice();
  const behindAt = (dot: number): Colour => at(dot, was[dot * 4]!, was[dot * 4 + 1]!, was[dot * 4 + 2]!);
  const about = (dot: number, tell: (near: number) => void): void => {
    const [x, y] = [dot % width, Math.floor(dot / width)];
    for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) if (nx !== x || ny !== y) tell(ny * width + nx);
  };
  /** How many dots from the edge, the first being 1; 0: farther in, or gone. And how far from what is behind in colour. */
  const deep = new Uint8Array(width * height);
  const off = new Float32Array(width * height);
  /** Still on the way from what is behind to the figure's own colour, or just there. */
  const rises = new Uint8Array(width * height);
  const rings: number[][] = [[]];
  const enter = (dot: number, depth: number): void => {
    deep[dot] = depth;
    off[dot] = far(was[dot * 4]!, was[dot * 4 + 1]!, was[dot * 4 + 2]!, behindAt(dot));
    rings[depth]!.push(dot);
  };
  // So near to a colour that nothing of the figure has, it is not the figure's own yet, whether it goes on from there evenly or not.
  const weak = isScreen ? WEAK : 0;
  for (let depth = 1; depth <= SOFT; depth++) {
    rings.push([]);
    if (depth === 1) {
      for (let dot = 0; dot < gone.length; dot++) {
        if (gone[dot] === 1) continue;
        let isEdge = false;
        about(dot, (near) => void (isEdge ||= gone[near] === 1));
        if (isEdge) enter(dot, 1);
      }
    } else for (const outer of rings[depth - 1]!) if (rises[outer] === 1) about(outer, (near) => void (gone[near] !== 1 && deep[near] === 0 && enter(near, depth)));
    for (const dot of rings[depth]!) {
      let isOn = depth === 1 || off[dot]! < weak;
      if (!isOn) about(dot, (near) => void (isOn ||= rises[near] === 1 && off[dot]! >= off[near]! + RISE));
      if (isOn) rises[dot] = 1;
    }
  }

  // The figure's own colour behind each of them: where the way up ends.
  const own = new Map<number, number>();
  for (const dot of rings.flat().sort((one, other) => off[other]! - off[one]!)) {
    if (rises[dot] !== 1) continue;
    let next = dot;
    about(dot, (near) => void (rises[near] === 1 && off[near]! > off[next]! && (next = near)));
    own.set(dot, own.get(next) ?? dot);
  }

  for (const [dot, top] of own) {
    const [r, g, b] = [was[dot * 4]!, was[dot * 4 + 1]!, was[dot * 4 + 2]!];
    const behind = behindAt(dot);
    let [part, its]: [number, Colour] = [1, [r, g, b]];
    if (top !== dot) {
      its = [was[top * 4]!, was[top * 4 + 1]!, was[top * 4 + 2]!];
      const [x, y, z] = [its[0] - behind[0], its[1] - behind[1], its[2] - behind[2]];
      part = Math.min(1, Math.max(0, ((r - behind[0]) * x + (g - behind[1]) * y + (b - behind[2]) * z) / (x * x + y * y + z * z)));
    }
    // It never comes to a colour the figure could have: noise of what is behind.
    if (off[top]! < weak) part = 0;
    data[dot * 4 + 3] = Math.round(was[dot * 4 + 3]! * part);
    if (part < 0.04) continue;
    // What it is without what is behind; the less there is of it, the more by the colour farther in, or noise is all that shows.
    const alone = [r, g, b].map((had, i) => {
      const seen = Math.min(255, Math.max(0, behind[i]! + (had - behind[i]!) / part));
      return top === dot ? seen : its[i]! + (seen - its[i]!) * part;
    });
    if (isScreen) {
      // The light of a screen falls on the figure's edge as well: what is there of its colour over the others is taken off.
      const half = (Math.max(...behind) + Math.min(...behind)) / 2;
      const isOf = (_: number, i: number): boolean => behind[i]! > half;
      const over = Math.min(...alone.filter(isOf)) - Math.max(...alone.filter((value, i) => !isOf(value, i)));
      if (over > 0) alone.forEach((value, i) => (alone[i] = isOf(value, i) ? value - over : value));
    }
    alone.forEach((value, i) => (data[dot * 4 + i] = value));
  }
}

type Thing = { id: number; dots: number; left: number; right: number; top: number; bottom: number; weight: number };
/** Whether it is the mark of the one that made the picture: by itself in that corner, and about as wide as it is high. */
const isMark = ({ left, right, top, bottom }: Thing, width: number, height: number, corner: number): boolean => left >= width - corner && top >= height - corner && Math.abs(Math.log((right - left) / (bottom - top))) < 0.35;
/** What hangs together in the picture, the largest first: how many dots, the box around it, and where its weight is from side to side. */
function thingsIn({ data, width, height }: Dots): { of: Int32Array; things: Thing[] } {
  const of = new Int32Array(width * height).fill(-1);
  const queue = new Uint32Array(width * height);
  const things: Thing[] = [];
  for (let from = 0; from < of.length; from++) {
    if (of[from] !== -1 || data[from * 4 + 3]! < FIRM) continue;
    const thing = { id: things.length, dots: 0, left: width, right: 0, top: height, bottom: 0, weight: 0 };
    let [read, written] = [0, 0];
    of[from] = thing.id;
    queue[written++] = from;
    while (read < written) {
      const dot = queue[read++]!;
      const [x, y] = [dot % width, Math.floor(dot / width)];
      thing.dots += 1;
      thing.weight += x + 0.5;
      [thing.left, thing.right, thing.top, thing.bottom] = [Math.min(thing.left, x), Math.max(thing.right, x + 1), Math.min(thing.top, y), Math.max(thing.bottom, y + 1)];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [x + dx, y + dy];
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const next = ny * width + nx;
          if (of[next] !== -1 || data[next * 4 + 3]! < FIRM) continue;
          of[next] = thing.id;
          queue[written++] = next;
        }
    }
    things.push(thing);
  }
  return { of, things: things.sort((a, b) => b.dots - a.dots) };
}

/** Beside the larger of two hands the other is at least so large, in dots; or the two of them hang together. */
const BESIDE = 0.2;
/** So many dots around what holds together are still its soft edge. */
const RIM = 2;
/**
 * The two things in a picture that holds two, a left and a right hand, each by itself; what is behind them is
 * see-through already. What is small beside them goes with the nearer one. `touch`: there are no two. `corner`, `least`: as in `cutOut`.
 */
export function cutTwo(dots: Dots, corner = 0, least = 0): readonly [{ readonly dots: Dots; readonly cut: CutOut }, { readonly dots: Dots; readonly cut: CutOut }] | 'empty' | 'touch' {
  const { data, width, height } = dots;
  const { of, things: all } = thingsIn(dots);
  const things = all.filter((thing) => !isMark(thing, width, height, corner));
  const [first, second] = things;
  if (first === undefined || first.bottom - first.top < least) return 'empty';
  if (second === undefined || second.dots < first.dots * BESIDE || second.bottom - second.top < least) return 'touch';
  const pair = [first, second].sort((a, b) => a.weight / a.dots - b.weight / b.dots);
  /** How far apart the boxes of two are. */
  const apart = (one: Thing, other: Thing): number => Math.max(one.left - other.right, other.left - one.right, one.top - other.bottom, other.top - one.bottom, 0);
  const about = (first.bottom - first.top) * ABOUT;
  const small = things.slice(2).filter((thing) => thing.dots >= first.dots * SPECK && pair.some((one) => apart(one, thing) <= about));
  const [left, right] = pair.map((one, i) => {
    const its = [one, ...small.filter((thing) => (apart(pair[0]!, thing) <= apart(pair[1]!, thing) ? 0 : 1) === i)];
    const isIts = new Uint8Array(all.length);
    for (const { id } of its) isIts[id] = 1;
    const own = new Uint8ClampedArray(data.length);
    const [x0, y0] = [Math.max(0, Math.min(...its.map((thing) => thing.left)) - 1), Math.max(0, Math.min(...its.map((thing) => thing.top)) - 1)];
    const [x1, y1] = [Math.min(width, Math.max(...its.map((thing) => thing.right)) + 1), Math.min(height, Math.max(...its.map((thing) => thing.bottom)) + 1)];
    const isNear = (x: number, y: number): boolean => {
      for (let ny = Math.max(0, y - RIM); ny <= Math.min(height - 1, y + RIM); ny++) for (let nx = Math.max(0, x - RIM); nx <= Math.min(width - 1, x + RIM); nx++) if (of[ny * width + nx] !== -1 && isIts[of[ny * width + nx]!] === 1) return true;
      return false;
    };
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const dot = y * width + x;
        if (data[dot * 4 + 3]! < FAINT || (of[dot] === -1 ? !isNear(x, y) : isIts[of[dot]!] === 0)) continue;
        own.set(data.subarray(dot * 4, dot * 4 + 4), dot * 4);
      }
    return { dots: { data: own, width, height }, cut: { box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, middle: (x1 - x0) / 2, top: 0, bottom: y1 - y0, short: false } };
  });
  return [left!, right!];
}

/** Whether what is behind the figure is see-through already: the picture was made to be laid over something. A figure may touch the rim. */
export const isOpen = (dots: Dots): boolean => {
  const rim = rimOf(dots);
  return rim.filter((dot) => dots.data[dot * 4 + 3]! < FAINT).length >= rim.length / 2;
};

/**
 * Takes the figure out of the picture: what is not of it is see-through afterwards, in the very dots given. `points`:
 * the places the person pointed at because what is behind still shows there, across and down, as parts of the picture.
 * `corner`: so many dots of the lower right corner can hold the mark of the one that made it, both ways; not told, that
 * goes by whether there is anything behind the figure, for a picture that comes without has been cut out by somebody.
 */
export function cutOut(dots: Dots, points: readonly (readonly [number, number])[] = [], corner?: number, least: number = FIGURE_LEAST): CutOut | NoCut {
  const { data, width, height } = dots;
  if (width < least || height < least) return 'empty';
  if (!data.some((value, i) => i % 4 === 3 && value >= FIRM)) return 'empty';
  const open = isOpen(dots);
  const pointed = points.map(([x, y]) => Math.min(height - 1, Math.floor(y * height)) * width + Math.min(width - 1, Math.floor(x * width)));
  if ((!open || pointed.length > 0) && !clearBehind(dots, open, pointed)) return 'busy';

  const { of, things: all } = thingsIn(dots);
  const marked = corner ?? (open ? 0 : cornerOf(dots));
  const things = all.filter((thing) => !isMark(thing, width, height, marked));
  const figure = things[0];
  if (figure === undefined || figure.bottom - figure.top < least) return 'empty';
  const about = (figure.bottom - figure.top) * ABOUT;
  const kept = things.filter(
    (thing) =>
      thing === figure ||
      (thing.dots >= figure.dots * SPECK &&
        thing.left >= figure.left - about &&
        thing.right <= figure.right + about &&
        thing.top >= figure.top - about &&
        thing.bottom <= figure.bottom + about),
  );
  const isKept = new Uint8Array(all.length);
  for (const { id } of kept) isKept[id] = 1;
  for (let dot = 0; dot < of.length; dot++) if (data[dot * 4 + 3]! < FAINT || (of[dot] !== -1 && isKept[of[dot]!] === 0)) data[dot * 4 + 3] = 0;

  // One dot more all around, for the soft edge.
  const x = Math.max(0, Math.min(...kept.map((thing) => thing.left)) - 1);
  const y = Math.max(0, Math.min(...kept.map((thing) => thing.top)) - 1);
  const w = Math.min(width, Math.max(...kept.map((thing) => thing.right)) + 1) - x;
  const h = Math.min(height, Math.max(...kept.map((thing) => thing.bottom)) + 1) - y;
  return { box: { x, y, w, h }, middle: figure.weight / figure.dots - x, top: figure.top - y, bottom: figure.bottom - y, short: figure.bottom >= height - 1 };
}
