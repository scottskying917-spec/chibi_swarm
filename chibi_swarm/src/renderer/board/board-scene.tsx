import type { CSSProperties, ReactNode } from 'react';
import type { Theme } from '../../domain/prefs.ts';
import './board-scene.css';

/**
 * What is far behind the board and behind the page of the four: small things of cut paper at its edges, one for each
 * of the four among them, that float, turn, twinkle and cross it slowly. Drawn by the designer (Neon, 2026-12-23) for
 * each look of the frame. It is scenery only: it lies under everything, stays where it is while the board is moved,
 * and nobody is told of it.
 */
type Shape = { readonly wide: number; readonly high: number; readonly drawn: ReactNode };
type Thing = {
  readonly shape: string;
  /** Its middle, in hundredths of the ground's width and height. One that crosses has no place of its own from side to side. */
  readonly x: number;
  readonly y: number;
  /** In pixels, on a ground of the usual size; larger on a very wide one. */
  readonly wide: number;
  /** How much of it shows, from 0 to 1: about twice what the designer had, which was hardly seen. */
  readonly shows: number;
  readonly moves: 'floats' | 'crosses' | 'turns' | 'twinkles';
  /** How long it takes until it is as it was, in seconds, and how far into that it is at the start: no two in step. */
  readonly loop: number;
  readonly into: number;
};

const SHAPES: Readonly<Record<Theme, Readonly<Record<string, Shape>>>> = {
  v1: {
    planet: {
      wide: 112,
      high: 80,
      drawn: (
        <>
          <path d="M12 40 A44 12 0 0 1 100 40" transform="rotate(-16 56 40)" fill="none" stroke="#5A6394" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M32.3 44 A24 24 0 1 1 79.7 44 Z" fill="#E04E88" />
          <path d="M33.2 47.5 L78.8 47.5 A24 24 0 0 1 76.5 52.5 L35.5 52.5 A24 24 0 0 1 33.2 47.5 Z" fill="#B64E8A" />
          <path d="M38.1 56 L73.9 56 A24 24 0 0 1 38.1 56 Z" fill="#7D5696" />
          <path d="M12 40 A44 12 0 0 0 100 40" transform="rotate(-16 56 40)" fill="none" stroke="#8B94C2" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M96 9 Q98 15 104 17 Q98 19 96 25 Q94 19 88 17 Q94 15 96 9 Z" fill="#E04E88" />
          <circle cx="105" cy="11" r="2" fill="#E04E88" />
        </>
      ),
    },
    cartridge: {
      wide: 68,
      high: 76,
      drawn: (
        <>
          <path d="M14 6 L49 6 Q51 6 52.5 7.5 L58.5 13.5 Q60 15 60 17 L60 64 Q60 70 54 70 L14 70 Q8 70 8 64 L8 12 Q8 6 14 6 Z" fill="#4A5282" stroke="#7B84B2" strokeWidth="1.5" />
          <path d="M14 12 H42 M14 16 H42 M14 20 H42" fill="none" stroke="#6D759E" strokeWidth="2" strokeLinecap="round" />
          <path d="M18 26 H50 Q54 26 54 30 V52 Q54 56 50 56 H18 Q14 56 14 52 V30 Q14 26 18 26 Z" fill="#353B61" />
          <path d="M18 26 H50 Q54 26 54 30 V35 H14 V30 Q14 26 18 26 Z" fill="#E66E26" />
          <path d="M20 42 H37 M20 48 H31" fill="none" stroke="#6D759E" strokeWidth="2" strokeLinecap="round" />
          <path d="M45 40 Q46.2 43.8 50 45 Q46.2 46.2 45 50 Q43.8 46.2 40 45 Q43.8 43.8 45 40 Z" fill="#E66E26" />
          <path d="M30 62 L38 62 L34 67 Z" fill="#6D759E" />
        </>
      ),
    },
    dart: {
      wide: 112,
      high: 56,
      drawn: (
        <>
          <path d="M6 38 C18 38 30 34 36 26 C42 18 30 12 26 20 C22 28 38 36 66 26" fill="none" stroke="#8A5EE0" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="4 5" />
          <path d="M68 25 L106 20 L79 28 Z" fill="#A482F0" />
          <path d="M79 28 L106 20 L82 37 Z" fill="#8A5EE0" />
          <path d="M79 28 L82 37 L75 31 Z" fill="#5E3EA8" />
          <path d="M18 13 Q19.2 16.8 23 18 Q19.2 19.2 18 23 Q16.8 19.2 13 18 Q16.8 16.8 18 13 Z" fill="#46E5E5" />
        </>
      ),
    },
    crown: {
      wide: 68,
      high: 58,
      drawn: (
        <>
          <g transform="rotate(-11 32 32)">
            <path d="M16 42 L10 21 Q9 16 14 19 L23 26 L32 13 Q33 11 34 13 L43 26 L52 19 Q57 16 56 21 L50 42 Q49 45 45 45 L21 45 Q17 45 16 42 Z" fill="#C98E12" />
            <path d="M18 39 Q33 36 48 39 L47 43 Q33 41 19 43 Z" fill="#F0C24B" />
            <path d="M23 31 L25 34 L23 37 L21 34 Z M33 29 L35.2 32 L33 35 L30.8 32 Z M43 31 L45 34 L43 37 L41 34 Z" fill="#FFF1C2" />
          </g>
          <path d="M58 6 L52 15 L57 15 L53 23 L62 13 L57 13 Z" fill="#F0C24B" />
        </>
      ),
    },
    cloud: {
      wide: 96,
      high: 54,
      drawn: (
        <>
          <path d="M18 44 Q6 44 8 34 Q10 24 21 25 Q26 11 43 13 Q56 8 66 19 Q84 16 88 29 Q92 44 76 44 Z" fill="#3C436D" stroke="#6D759E" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M26 29.5 H42 Q44 29.5 44 31.5 V32.5 Q44 34.5 42 34.5 H26 Q24 34.5 24 32.5 V31.5 Q24 29.5 26 29.5 Z M31.5 24 Q31.5 22 33.5 22 H34.5 Q36.5 22 36.5 24 V40 Q36.5 42 34.5 42 H33.5 Q31.5 42 31.5 40 Z" fill="#6D759E" />
          <circle cx="60" cy="34" r="3.4" fill="#46E5E5" />
          <circle cx="70" cy="29" r="3.4" fill="#E04E88" />
        </>
      ),
    },
    spark: {
      wide: 32,
      high: 32,
      drawn: (
        <>
          <path d="M14 5 Q16.4 13.6 25 16 Q16.4 18.4 14 27 Q11.6 18.4 3 16 Q11.6 13.6 14 5 Z" fill="#46E5E5" />
          <path d="M14 11 Q15.2 14.8 19 16 Q15.2 17.2 14 21 Q12.8 17.2 9 16 Q12.8 14.8 14 11 Z" fill="#C8F7F7" />
          <path d="M26 4 Q26.8 6.2 29 7 Q26.8 7.8 26 10 Q25.2 7.8 23 7 Q25.2 6.2 26 4 Z" fill="#C98E12" />
        </>
      ),
    },
  },
  v2: {
    plane: {
      wide: 116,
      high: 60,
      drawn: (
        <>
          <path d="M6 42 C18 42 30 36 37 26 C43 17 29 12 26 21 C23 30 40 37 68 27" fill="none" stroke="#8A5EE0" strokeWidth="2" strokeLinecap="round" strokeDasharray="4 5" />
          <path d="M70 25 L110 17 L85 30 Z" fill="#FFFBF4" stroke="#A89786" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M85 30 L110 17 L89 40 Z" fill="#8A5EE0" stroke="#A89786" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M85 30 L89 40 L80 33 Z" fill="#D6C7B4" stroke="#A89786" strokeWidth="1.2" strokeLinejoin="round" />
        </>
      ),
    },
    teacup: {
      wide: 72,
      high: 72,
      drawn: (
        <>
          <path d="M27 24 Q24 19 28 15 Q31 12 28 8" fill="none" stroke="#A89786" strokeWidth="2" strokeLinecap="round" />
          <path d="M38 23 Q35 18 39 14 Q42 11 39 7" fill="none" stroke="#E66E26" strokeWidth="2" strokeLinecap="round" />
          <path d="M50 34 Q61 34 61 42 Q61 50 50 50" fill="none" stroke="#A89786" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M14 31 Q14 29 17 29 H49 Q52 29 52 31 V44 Q52 57 33 57 Q14 57 14 44 Z" fill="#FFFBF4" stroke="#A89786" strokeWidth="1.6" />
          <path d="M14.8 39 H51.2 V44 Q51.2 46 50.6 47 H15.4 Q14.8 46 14.8 44 Z" fill="#E66E26" />
          <path d="M10 59 Q33 65 56 59 Q58 58 58 60 Q58 63 33 64 Q8 63 8 60 Q8 58 10 59 Z" fill="#D6C7B4" stroke="#A89786" strokeWidth="1.3" />
        </>
      ),
    },
    sticker: {
      wide: 84,
      high: 84,
      drawn: (
        <>
          <path d="M59.4 36 Q70 44 59.4 52 Q61.2 65.2 48 63.4 Q40 74 32 63.4 Q18.8 65.2 20.6 52 Q10 44 20.6 36 Q18.8 22.8 32 24.6 Q40 14 48 24.6 Q61.2 22.8 59.4 36 Z" fill="#FFFBF4" stroke="#E04E88" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M40 30 A14 14 0 1 1 39.9 30 Z" fill="#E04E88" fillOpacity="0.22" stroke="#E04E88" strokeWidth="1.2" strokeDasharray="3 3" />
          <path d="M62 18 L69 11 M67 24 L76 20 M56 14 L59 7" fill="none" stroke="#E04E88" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ),
    },
    crown: {
      wide: 74,
      high: 58,
      drawn: (
        <>
          <g transform="rotate(-9 37 30)">
            <path d="M24 28 L37 12 L50 28 Z" fill="#C98E12" />
            <path d="M17 44 L11 22 Q10 17 15 20 L28 31 L37 22 L46 31 L59 20 Q64 17 63 22 L57 44 Q56 47 52 47 H22 Q18 47 17 44 Z" fill="#E5B642" stroke="#A89786" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M20 42 H54" fill="none" stroke="#C98E12" strokeWidth="2" strokeLinecap="round" />
          </g>
          <path d="M64 6 Q65.2 9.8 69 11 Q65.2 12.2 64 16 Q62.8 12.2 59 11 Q62.8 9.8 64 6 Z" fill="#C98E12" />
        </>
      ),
    },
    cloud: {
      wide: 104,
      high: 56,
      drawn: (
        <>
          <path d="M22 46 Q9 46 11 36 Q13 26 24 27 Q29 13 46 15 Q59 10 70 21 Q87 18 91 31 Q95 46 79 46 Z" fill="#FFFBF4" stroke="#B7A694" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M20 20 L34 8 L36 11 L39 10 L40 13 L43 13 L29 25 L27 22 L24 23 L23 20 Z" fill="#D8C6B0" fillOpacity="0.72" stroke="#A89786" strokeWidth="1" strokeLinejoin="round" />
        </>
      ),
    },
    blossom: {
      wide: 36,
      high: 36,
      drawn: (
        <>
          <path d="M18 16 Q13 9 18 4 Q23 9 18 16 Z M20 18 Q27 13 32 18 Q27 23 20 18 Z M18 20 Q23 27 18 32 Q13 27 18 20 Z M16 18 Q9 23 4 18 Q9 13 16 18 Z" fill="#D8C3AD" stroke="#A89786" strokeWidth="1" strokeLinejoin="round" />
          <circle cx="18" cy="18" r="2.8" fill="#E66E26" />
        </>
      ),
    },
  },
};

const THINGS: Readonly<Record<Theme, readonly Thing[]>> = {
  v1: [
    { shape: 'planet', x: 88, y: 11, wide: 104, shows: 0.32, moves: 'floats', loop: 8.2, into: 2.8 },
    { shape: 'cartridge', x: 6, y: 14, wide: 54, shows: 0.32, moves: 'floats', loop: 7.4, into: 4.2 },
    { shape: 'crown', x: 90, y: 79, wide: 58, shows: 0.34, moves: 'floats', loop: 5.8, into: 1.8 },
    { shape: 'cloud', x: 8, y: 73, wide: 84, shows: 0.27, moves: 'floats', loop: 9.4, into: 6.4 },
    { shape: 'dart', x: 0, y: 9, wide: 96, shows: 0.32, moves: 'crosses', loop: 41.6, into: 14.2 },
    { shape: 'cloud', x: 0, y: 86, wide: 88, shows: 0.25, moves: 'crosses', loop: 57.4, into: 33.7 },
    { shape: 'cloud', x: 0, y: 23, wide: 66, shows: 0.19, moves: 'crosses', loop: 51.1, into: 25.3 },
    { shape: 'spark', x: 15, y: 8, wide: 24, shows: 0.5, moves: 'twinkles', loop: 3.2, into: 1.0 },
    { shape: 'spark', x: 94, y: 31, wide: 20, shows: 0.46, moves: 'twinkles', loop: 3.8, into: 2.5 },
    { shape: 'spark', x: 5, y: 47, wide: 22, shows: 0.42, moves: 'twinkles', loop: 5.2, into: 3.2 },
    { shape: 'spark', x: 82, y: 91, wide: 26, shows: 0.48, moves: 'twinkles', loop: 7.2, into: 4.7 },
    { shape: 'spark', x: 78, y: 17, wide: 18, shows: 0.38, moves: 'turns', loop: 27.9, into: 9.5 },
    { shape: 'spark', x: 17, y: 79, wide: 20, shows: 0.4, moves: 'turns', loop: 32.1, into: 20.5 },
    { shape: 'spark', x: 93, y: 56, wide: 22, shows: 0.38, moves: 'turns', loop: 37.4, into: 23.2 },
  ],
  v2: [
    { shape: 'teacup', x: 6, y: 13, wide: 58, shows: 0.46, moves: 'floats', loop: 7.4, into: 3.2 },
    { shape: 'crown', x: 88, y: 12, wide: 64, shows: 0.44, moves: 'floats', loop: 6.2, into: 1.8 },
    { shape: 'cloud', x: 8, y: 74, wide: 92, shows: 0.42, moves: 'floats', loop: 9.4, into: 5.8 },
    { shape: 'cloud', x: 91, y: 45, wide: 68, shows: 0.36, moves: 'floats', loop: 8.6, into: 4.2 },
    { shape: 'plane', x: 0, y: 10, wide: 98, shows: 0.46, moves: 'crosses', loop: 43.7, into: 16.3 },
    { shape: 'cloud', x: 0, y: 85, wide: 96, shows: 0.38, moves: 'crosses', loop: 59.5, into: 35.8 },
    { shape: 'plane', x: 0, y: 24, wide: 72, shows: 0.32, moves: 'crosses', loop: 53.2, into: 27.9 },
    { shape: 'sticker', x: 89, y: 79, wide: 66, shows: 0.44, moves: 'turns', loop: 35.3, into: 12.6 },
    { shape: 'sticker', x: 5, y: 48, wide: 52, shows: 0.38, moves: 'turns', loop: 38.4, into: 21.6 },
    { shape: 'blossom', x: 81, y: 90, wide: 30, shows: 0.48, moves: 'turns', loop: 31.1, into: 8.9 },
    { shape: 'blossom', x: 16, y: 9, wide: 26, shows: 0.53, moves: 'twinkles', loop: 3.2, into: 1.2 },
    { shape: 'blossom', x: 79, y: 17, wide: 24, shows: 0.48, moves: 'twinkles', loop: 3.8, into: 2.3 },
    { shape: 'blossom', x: 17, y: 81, wide: 28, shows: 0.5, moves: 'twinkles', loop: 4.8, into: 1.8 },
    { shape: 'blossom', x: 94, y: 64, wide: 24, shows: 0.46, moves: 'twinkles', loop: 6.8, into: 4.5 },
  ],
};

export function BoardScene({ theme }: { theme: Theme }): React.JSX.Element {
  return (
    <div className="board-scene" aria-hidden="true">
      {THINGS[theme].map(({ shape, x, y, wide, shows, moves, loop, into }, i) => {
        const { drawn, ...size } = SHAPES[theme][shape]!;
        const style = { left: moves === 'crosses' ? 0 : `${x}%`, top: `${y}%`, opacity: shows, aspectRatio: `${size.wide} / ${size.high}`, '--wide': wide, '--loop': `${loop}s`, '--into': `${-into}s` } as CSSProperties;
        return (
          <span key={`${theme} ${i}`} data-moves={moves} style={style}>
            <svg viewBox={`0 0 ${size.wide} ${size.high}`}>{drawn}</svg>
          </span>
        );
      })}
    </div>
  );
}
