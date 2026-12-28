import type { Lock } from '../../maker/wearing.ts';

/** A sign for each group of what one can wear: small drawings in the colours of the app, not pieces of the figure, which look alike at that size. */

const [LILAC, DEEP, HONEY, SKIN, PINK, GLASS, PAPER] = ['#C9B8F0', '#9F88D8', '#F8CE76', '#FFE4D2', '#F6A9B8', '#CDE9F6', '#FFFFFF'];
/** Drawn on 32 by 32, the farthest first. No fill: a line alone. */
type Stroke = readonly [d: string, fill?: string, line?: string];

const KINDS: Readonly<Record<Lock, readonly Stroke[]>> = {
  hair: [
    ['M16 4C8.5 4 4.5 9.5 4.5 16.5L5 26.5C7.5 28.5 10 28 11 26H21C22 28 24.5 28.5 27 26.5L27.5 16.5C27.5 9.5 23.5 4 16 4Z', DEEP],
    ['M9 16C9 22.5 12 26 16 26S23 22.5 23 16V12H9Z', SKIN],
    ['M7.5 18C8 11.5 11 8 16 8S24 11.5 24.5 18C21.5 17.5 19.5 16 18.5 13.5C16.5 16.5 12 18.2 7.5 18Z', LILAC],
  ],
  face: [
    ['M16 4.5C9 4.5 4.5 9.5 4.5 16S9 27.5 16 27.5S27.5 22.5 27.5 16S23 4.5 16 4.5Z', SKIN],
    ['M7.8 18.7H10M22 18.7H24.2', 'none', PINK],
    ['M11.3 12.5V15.5M20.7 12.5V15.5'],
    ['M13 20.3C14.5 22.3 17.5 22.3 19 20.3'],
  ],
  ears: [
    ['M5.5 20L6 4.5L15 11.5H17L26 4.5L26.5 20Z', LILAC],
    ['M8.8 15L9 9.5L13 12.8ZM23.2 15L23 9.5L19 12.8Z', PINK],
    ['M4.5 26.5C4.5 17.5 9 12 16 12S27.5 17.5 27.5 26.5Z', LILAC],
  ],
  head: [
    ['M8.5 20C8 10.5 10.5 6 16 6S24 10.5 23.5 20Z', LILAC],
    ['M8.3 16H23.7L24 21H8Z', HONEY],
    ['M3 21.5C8 18.5 24 18.5 29 21.5C27 27 5 27 3 21.5Z', LILAC],
  ],
  things: [
    ['M14.8 16.2C15.5 15.2 16.5 15.2 17.2 16.2M4.5 14.5L2.8 12M27.5 14.5L29.2 12'],
    ['M9.7 11.5A5.3 5.3 0 1 0 9.71 11.5ZM22.3 11.5A5.3 5.3 0 1 0 22.31 11.5Z', GLASS],
  ],
  neck: [
    ['M14 17L10.5 27.5L15.5 25.5L16 19L16.5 25.5L21.5 27.5L18 17Z', HONEY],
    ['M15 14.5L6.5 8.5C5 7.7 3.8 8.5 3.8 10V19C3.8 20.5 5 21.3 6.5 20.5ZM17 14.5L25.5 8.5C27 7.7 28.2 8.5 28.2 10V19C28.2 20.5 27 21.3 25.5 20.5Z', HONEY],
    ['M13.5 11.5H18.5V17.8H13.5Z', PINK],
  ],
  top: [
    ['M11.5 5.5L3.5 10L6.8 16.8L10 15V26.5H22V15L25.2 16.8L28.5 10L20.5 5.5C19 9 13 9 11.5 5.5Z', LILAC],
    ['M16 14.2L17.2 16.8L20 17.1L17.9 19L18.5 21.8L16 20.3L13.5 21.8L14.1 19L12 17.1L14.8 16.8Z', HONEY],
  ],
  bottom: [
    ['M10 9.5L4 25C12 28.2 20 28.2 28 25L22 9.5Z', HONEY],
    ['M13 11L10.5 26.5M19 11L21.5 26.5M16 11V27'],
    ['M9.8 5.5H22.2V10.2H9.8Z', LILAC],
  ],
  socks: [
    ['M12 5H21V17.5C21 19.5 20 21 18.3 22L12.5 26C9.5 28 5.5 26.2 5.5 23C5.5 21 6.8 20 8.5 19L12 16.8Z', LILAC],
    ['M12 5H21V9.8H12Z', PAPER],
    ['M12 13H21'],
  ],
  shoes: [
    ['M5 9H12.5C12.8 13.5 15.5 15 20 16C25 17 28 18.8 28 23H5Z', LILAC],
    ['M4 22H28.5V26H4Z', PAPER],
    ['M13.3 13L16 11.3M16 14.8L18.5 13'],
  ],
  wrist: [
    ['M16 5C9 5 4 8.5 4 13S9 21 16 21S28 17.5 28 13S23 5 16 5Z', HONEY],
    ['M16 9C11.5 9 8 10.8 8 13S11.5 17 16 17S24 15.2 24 13S20.5 9 16 9Z', PAPER],
    ['M16 28.5C12 25.5 11 24 11 22.3C11 19.8 14.5 19.2 16 21.5C17.5 19.2 21 19.8 21 22.3C21 24 20 25.5 16 28.5Z', PINK],
  ],
  back: [
    ['M14.5 14C13 7 7.5 4.5 3 7C2.5 11 4 13.5 6 14.3C4.5 17.3 6 20 9 20.3C9.5 24 13 25 15 22.5ZM17.5 14C19 7 24.5 4.5 29 7C29.5 11 28 13.5 26 14.3C27.5 17.3 26 20 23 20.3C22.5 24 19 25 17 22.5Z', PAPER],
    ['M9 14C10.5 14.5 12 15.5 13 17M23 14C21.5 14.5 20 15.5 19 17'],
  ],
};

export const KindSign = ({ of, size = 34 }: { of: Lock; size?: number }): React.JSX.Element => (
  <svg className="dress-kind" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
    {KINDS[of].map(([d, fill = 'none', line], i) => (
      <path key={i} d={d} fill={fill} stroke={line} />
    ))}
  </svg>
);
