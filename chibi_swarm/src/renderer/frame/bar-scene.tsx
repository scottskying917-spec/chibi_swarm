import type { CSSProperties, ReactNode } from 'react';
import './bar-scene.css';

/**
 * The paper-cut scenery behind the top bar: one for each room style, in three layers one before the other, with a
 * small thing or two that moves slowly. Drawn by the designer (Neon, 2026-12-23) for a bar 52 high; a wider window
 * shows it larger, cut at the top. It is scenery only: nothing in it can be pressed, and nobody is told of it.
 */

type Scene = {
  /** The three layers, the farthest first. */
  back: ReactNode;
  middle: ReactNode;
  front: ReactNode;
  /** What moves, over the layers. */
  moving: ReactNode;
};

/** A star with four points around 0,0. */
const Star = ({ x, y, r, paint, wait }: { x: number; y: number; r: number; paint: string; wait: number }) => (
  <path className="scene-star" style={{ animationDelay: `${wait}ms` }} fill={paint} transform={`translate(${x} ${y})`} d={`M0 ${-r} Q${r * 0.2} ${-r * 0.2} ${r} 0 Q${r * 0.2} ${r * 0.2} 0 ${r} Q${-r * 0.2} ${r * 0.2} ${-r} 0 Q${-r * 0.2} ${-r * 0.2} 0 ${-r}Z`} />
);
/** Something that crosses the bar and comes again: `from` and `to` in points of the scenery. */
const crossing = (from: string, to: string, ms: number, wait: number = 0): CSSProperties => ({ '--from': from, '--to': to, animationDuration: `${ms}ms`, animationDelay: `${wait}ms` }) as CSSProperties;

const Fish = ({ y, ms, wait, size }: { y: number; ms: number; wait: number; size: number }) => (
  <g className="scene-crossing" style={crossing('440px', '1240px', ms, wait)}>
    <g transform={`translate(0 ${y}) scale(${size})`} fill="#8AF7EE" fillOpacity="0.9">
      <ellipse cx="0" cy="0" rx="6" ry="4" />
      <path d="M-5 0 L-10 -3.6 Q-8.6 0 -10 3.6 Z" />
      <circle cx="3" cy="-1" r="0.9" fill="#0E2C42" />
    </g>
  </g>
);
const Petal = ({ x, wait }: { x: number; wait: number }) => (
  <g className="scene-falling" style={{ animationDelay: `${wait}ms`, '--at': `${x}px` } as CSSProperties}>
    <path fill="#F4B8C4" d="M0 0 Q3 -4 6 0 Q3 4 0 0Z" />
  </g>
);
const Cloud = ({ y, ms, wait }: { y: number; ms: number; wait: number }) => (
  <g className="scene-crossing" style={crossing('380px', '1180px', ms, wait)}>
    <path fill="#FFF6EC" fillOpacity="0.78" transform={`translate(0 ${y})`} d="M3 13 Q-2 13 0 8.6 Q2 5 7 6.4 Q9 0 16 1.4 Q21 -1.4 25 4 Q34 2 36 8 Q39 13 33 13Z" />
  </g>
);

const SCENES: Readonly<Record<string, Scene>> = {
  gaming: {
    back: (
      <>
        <circle cx="960" cy="44" r="22" fill="#FF5C9E" />
        <path fill="#4b2559" d="M936 33h48v2.5h-48zM936 40h48v2.5h-48z" />
        <path fill="#322357" d="M0 52 L0 36 Q120 24 240 36 T480 34 T720 38 T960 40 T1200 38 Q1320 42 1440 38 L1440 52 Z" />
      </>
    ),
    middle: (
      <path
        fill="#241C44"
        d="M0 52 L0 42 L80 42 Q84 42 84 38 L84 26 Q84 22 88 22 L126 22 Q130 22 130 26 L130 40 L210 40 Q214 40 214 36 L214 28 Q214 24 218 24 L256 24 Q260 24 260 28 L260 42 L760 42 Q764 42 764 38 L764 24 Q764 20 768 20 L808 20 Q812 20 812 24 L812 42 L1120 42 Q1124 42 1124 38 L1124 30 Q1124 26 1128 26 L1164 26 Q1168 26 1168 30 L1168 44 L1440 44 L1440 52 Z"
      />
    ),
    front: <path fill="#191533" stroke="#46E5E5" strokeWidth="1.5" d="M-4 56 L-4 46 Q360 41 720 45 T1444 46 L1444 56 Z" />,
    moving: [640, 860, 1080].map((x, i) => <Star key={x} x={x} y={[12, 9, 16][i]!} r={5} paint={i === 1 ? '#FF8FC2' : '#46E5E5'} wait={i * 700} />),
  },
  sea: {
    back: <path fill="#6FF2E8" fillOpacity="0.14" d="M220 0 L280 0 L210 52 L130 52 Z M680 0 L750 0 L660 52 L570 52 Z M1020 0 L1075 0 L1000 52 L930 52 Z" />,
    middle: <path fill="#15405C" d="M0 52 L0 36 Q150 22 300 36 T600 34 T900 38 T1200 36 Q1320 40 1440 38 L1440 52 Z" />,
    front: (
      <>
        <path fill="#FF8A7A" d="M356 46 Q352 36 358 36 Q362 36 361 41 Q363 30 368 30 Q373 30 371 41 Q374 35 378 36 Q383 38 377 47Z" />
        <path fill="#0E2C42" d="M0 52 L0 44 Q90 30 180 42 Q260 48 340 40 Q430 32 520 44 Q740 48 960 40 Q1060 32 1160 44 Q1300 48 1440 45 L1440 52 Z" />
      </>
    ),
    moving: (
      <>
        <Fish y={18} ms={24000} wait={0} size={1} />
        <Fish y={27} ms={31000} wait={-14000} size={0.72} />
        {[620, 790, 1010].map((x, i) => (
          <circle key={x} className="scene-rising" style={{ animationDelay: `${i * 1400}ms` }} cx={x} cy="46" r={[2, 1.5, 2.4][i]} fill="#C9FFFB" fillOpacity="0.75" />
        ))}
      </>
    ),
  },
  zen: {
    back: (
      <>
        <circle cx="1040" cy="21" r="13" fill="#FFF3CE" />
        <path fill="#4D5E7D" d="M0 52 L0 38 Q180 26 360 36 T720 34 T1080 38 Q1260 42 1440 38 L1440 52 Z" />
      </>
    ),
    middle: <path fill="#43565A" d="M0 52 L0 40 Q140 18 290 38 Q480 46 660 26 Q820 14 980 38 Q1160 46 1440 40 L1440 52 Z" />,
    front: (
      <>
        <path fill="#B94E3E" d="M828 27 Q842 30 856 27 L855 31 L829 31Z M832 34h20v2.4h-20z M833.5 31h2.6v14h-2.6z M848 31h2.6v14h-2.6z" />
        <path fill="#2F3E3B" d="M0 52 L0 45 Q200 36 420 44 T880 42 Q1160 46 1440 45 L1440 52 Z" />
      </>
    ),
    moving: [520, 700, 920, 1120].map((x, i) => <Petal key={x} x={x} wait={-i * 3100} />),
  },
  royal: {
    back: <path fill="#E8CDA0" d="M0 0 L1440 0 L1440 6 Q1360 8 1280 6 Q1160 18 1040 6 Q900 20 760 6 Q620 20 480 6 Q340 20 200 6 Q100 18 0 10 Z" />,
    middle: <path fill="#EFE2D0" d="M0 52 L0 36 Q60 28 120 36 T240 36 T360 36 T480 36 T600 36 T720 36 T840 36 T960 36 T1080 36 T1200 36 Q1320 42 1440 40 L1440 52 Z" />,
    front: (
      <path
        fill="#E2B2BC"
        stroke="#D9B36C"
        strokeWidth="1.2"
        d="M-4 56 L-4 44 Q45 34 90 44 Q135 36 180 45 Q420 48 680 44 Q730 35 780 44 Q830 36 880 45 Q1140 48 1444 46 L1444 56 Z"
      />
    ),
    moving: [560, 720, 930, 1100].map((x, i) => <Star key={x} x={x} y={[26, 30, 25, 29][i]!} r={4.5} paint="#D9B36C" wait={i * 800} />),
  },
  loft: {
    back: (
      <path
        fill="#D98E71"
        d="M0 52 L0 36 L140 36 Q144 36 144 32 L144 20 Q144 16 148 16 L186 16 Q190 16 190 20 L190 36 L640 36 Q644 36 644 32 L644 18 Q644 14 648 14 L692 14 Q696 14 696 18 L696 36 L1020 36 Q1024 36 1024 32 L1024 22 Q1024 18 1028 18 L1068 18 Q1072 18 1072 22 L1072 38 L1440 38 L1440 52 Z"
      />
    ),
    middle: (
      <path
        fill="#B86B55"
        d="M0 52 L0 40 L260 40 Q264 40 264 36 L264 26 Q264 22 268 22 L316 22 Q320 22 320 26 L320 40 L820 40 Q824 40 824 36 L824 24 Q824 20 828 20 L876 20 Q880 20 880 24 L880 42 L1440 42 L1440 52 Z"
      />
    ),
    front: <path fill="#464A59" d="M0 52 L0 45 Q60 36 120 45 Q380 48 640 44 Q700 35 760 45 Q1080 48 1440 46 L1440 52 Z" />,
    moving: (
      <>
        <Cloud y={7} ms={38000} wait={0} />
        <Cloud y={12} ms={47000} wait={-22000} />
      </>
    ),
  },
  office: {
    back: <path fill="#A6CBE8" d="M0 52 L0 40 Q180 28 360 40 T720 38 T1080 42 Q1260 44 1440 41 L1440 52 Z" />,
    middle: <path fill="#FFFFFF" fillOpacity="0.82" d="M0 52 L0 42 Q60 26 130 38 Q190 24 260 38 Q480 46 680 36 Q750 22 830 36 Q900 26 970 40 Q1200 46 1440 42 L1440 52 Z" />,
    front: <path fill="#FFFFFF" stroke="#CFE4F5" strokeWidth="1.2" d="M-4 56 L-4 46 Q110 38 220 46 T440 45 T660 46 T880 44 T1100 46 Q1270 48 1444 46 L1444 56 Z" />,
    moving: (
      <g className="scene-crossing scene-gliding" style={crossing('460px', '1200px', 17000)}>
        <path transform="translate(0 14)" fill="#FFFFFF" stroke="#4A7BA6" strokeWidth="1.2" strokeLinejoin="round" d="M0 5 L16 0 L9 10 L7 6.4Z M7 6.4 L16 0" />
      </g>
    ),
  },
};

/** The scenery of the room of this style, filling the bar it is in. A style with none of its own has the gaming room's. */
export function BarScene({ style }: { style: string }): React.JSX.Element {
  const scene = SCENES[Object.hasOwn(SCENES, style) ? style : 'gaming']!;
  return (
    <svg className="bar-scene" data-scene={style} viewBox="0 0 1440 52" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g className="scene-back">{scene.back}</g>
      <g className="scene-moving">{scene.moving}</g>
      <g className="scene-middle">{scene.middle}</g>
      <g className="scene-front">{scene.front}</g>
    </svg>
  );
}
