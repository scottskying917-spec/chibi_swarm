/**
 * What is on the stage of the page besides the figure: the floor and the wall, and what one sits on or works at. The
 * places are those of a figure's own picture (440 by 482, the soles at 466, the middle at 220), as it looks to the left:
 * whoever draws turns them over for one that looks to the right.
 */

export type Pen = CanvasRenderingContext2D;
type AnyPen = Pen | OffscreenCanvasRenderingContext2D;

const INK = '#17131f';
/** A shape with its outline. */
function shape(on: Pen, line: string, fill: string, ink: string | null = INK, wide = 5): Path2D {
  const path = new Path2D(line);
  on.fillStyle = fill;
  on.fill(path);
  if (ink !== null) {
    on.strokeStyle = ink;
    on.lineWidth = wide;
    on.lineJoin = on.lineCap = 'round';
    on.stroke(path);
  }
  return path;
}

export function shadow(on: Pen, x: number, y: number, rx: number, ry: number, dark: number): void {
  on.save();
  on.translate(x, y);
  on.scale(1, ry / rx);
  const soft = on.createRadialGradient(0, 0, rx * 0.35, 0, 0, rx);
  soft.addColorStop(0, `rgba(16, 12, 34, ${dark})`);
  soft.addColorStop(1, 'rgba(16, 12, 34, 0)');
  on.fillStyle = soft;
  on.beginPath();
  on.arc(0, 0, rx, 0, 2 * Math.PI);
  on.fill();
  on.restore();
}

/** The sofa, so placed that the figure sits in the middle of its first seat, with the knees over the edge; `x` is its right side. */
export const SOFA = { x: 551, y: 150, w: 498, h: 423 } as const;
export function sofa(on: Pen, picture: CanvasImageSource | undefined): void {
  shadow(on, 297, 522, 270, 46, 0.3);
  if (picture === undefined) return;
  on.save();
  // It faces the way the figure does.
  on.translate(SOFA.x, SOFA.y);
  on.scale(-1, 1);
  on.drawImage(picture, 0, 0, SOFA.w, SOFA.h);
  on.restore();
}

/** What one sits on that is at no desk and on no sofa: the figure sits on the middle of it, its feet on the floor before it. */
export function cushion(on: Pen): void {
  on.save();
  on.translate(9, 27);
  on.scale(0.9, 0.9);
  shadow(on, 232, 462, 150, 26, 0.34);
  const body = shape(on, 'M108 402 C102 424 102 444 116 455 C150 474 306 475 344 455 C358 444 358 424 352 402 C340 380 120 380 108 402 Z', '#8f7fd6');
  on.save();
  on.clip(body);
  on.fillStyle = '#6f5fb8';
  on.fill(new Path2D('M100 446 C160 466 300 466 360 444 L360 490 L100 490 Z M322 400 C334 420 334 444 320 470 L372 470 L372 396 Z'));
  on.strokeStyle = '#5b4c9f';
  on.lineWidth = 2.4;
  on.lineCap = 'round';
  for (const fold of ['M150 420 C145 436 147 452 152 463', 'M196 428 C193 442 194 456 197 468', 'M258 429 C261 442 261 456 259 469', 'M308 420 C314 436 313 451 307 463']) on.stroke(new Path2D(fold));
  on.restore();
  const top = shape(on, 'M108 402 C108 384 156 374 230 374 C304 374 352 384 352 402 C352 421 304 432 230 432 C156 432 108 421 108 402 Z', '#a99be8');
  on.save();
  on.clip(top);
  on.fillStyle = '#9384da';
  on.fill(new Path2D('M100 408 C160 436 300 436 360 406 L360 440 L100 440 Z'));
  on.fillStyle = 'rgba(255, 255, 255, 0.35)';
  on.fill(new Path2D('M136 392 C160 382 206 379 236 379 C206 384 168 389 142 398 Z'));
  on.restore();
  on.restore();
}

/**
 * The desk before one that types, seen from the same side as the rooms are. The figure sits at its long side, and the
 * long side of the keyboard lies along that one, as in the rooms. A place on it is told by how far it is along that side
 * (from the left of the picture to the right) and how far away from the figure, both from 0 to 1.
 */
const DESK = { corner: [150, 300], along: [168, 60], away: [-134, 46], thick: 14 } as const;
type Place = readonly [x: number, y: number];
export const onDesk = (along: number, away: number, up = 0): Place => [DESK.corner[0] + DESK.along[0] * along + DESK.away[0] * away, DESK.corner[1] + DESK.along[1] * along + DESK.away[1] * away - up];
const lined = (corners: readonly Place[]): string => `M${corners.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')} Z`;
type Area = readonly [along: number, away: number, toAlong: number, toAway: number];
/** Such a part of the desk, or what lies on it, seen from above. */
const flat = ([along, away, to, end]: Area, up = 0): string => lined([onDesk(along, away, up), onDesk(to, away, up), onDesk(to, end, up), onDesk(along, end, up)]);
/** The two sides of it that are seen, from so high down to so low. */
const sides = ([along, away, to, end]: Area, up: number, down: number): string =>
  lined([onDesk(along, end, up), onDesk(to, end, up), onDesk(to, away, up), onDesk(to, away, down), onDesk(to, end, down), onDesk(along, end, down)]);
const TOP: Area = [0, 0, 1, 1];

export function desk(on: Pen): void {
  shadow(on, 176, 470, 156, 20, 0.3);
  for (const [along, away, h] of [[0.06, 0.92, 80], [0.94, 0.92, 58], [0.94, 0.08, 80]] as const) {
    const [x, y] = onDesk(along, away, -DESK.thick / 2);
    shape(on, `M${x - 7} ${y} L${x - 5} ${y + h} L${x + 5} ${y + h} L${x + 7} ${y} Z`, '#4c4470', INK, 4);
  }
  shape(on, sides(TOP, 0, -DESK.thick), '#5a4f86');
  shape(on, flat(TOP), '#8678bf');
  shape(on, flat([0.07, 0.09, 0.93, 0.91]), '#978ad0', null);
  keyboard(on);
}
/** Where the desk covers the figure: there its arms are laid over it once more. */
export const OVER_DESK = lined([onDesk(0, 0, 4), onDesk(1, 0, 4), onDesk(1, 0, -DESK.thick - 3), onDesk(1, 1, -DESK.thick - 5), onDesk(0, 1, -DESK.thick - 3), onDesk(0, 1, 4)]);

/** Where the keyboard lies, how high it is, and its keys: four rows of them, and the long one in the row nearest to the figure. */
export const BOARD: Area = [0.09, 0.13, 0.93, 0.56];
export const HIGH = 7;
const ROWS: readonly (readonly number[])[] = [[2, 1.2, 5.4, 1.2, 2.2], [1.6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.4], [1.2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.8], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]];
function keyboard(on: Pen): void {
  const [along, away, to, end] = BOARD;
  shape(on, sides(BOARD, HIGH, 0), '#2e2a45', INK, 4);
  shape(on, flat(BOARD, HIGH), '#f3effa', INK, 3.4);
  on.fillStyle = '#c9c1e6';
  const [aside, before] = [0.035 * (to - along), 0.09 * (end - away)];
  const deep = (end - away - 2 * before) / ROWS.length;
  ROWS.forEach((row, i) => {
    const one = (to - along - 2 * aside) / row.reduce((all, wide) => all + wide, 0);
    let x = along + aside;
    for (const wide of row) {
      const y = away + before + i * deep;
      on.fill(new Path2D(flat([x + 0.004, y + 0.012, x + wide * one - 0.004, y + deep - 0.012], HIGH)));
      x += wide * one;
    }
  });
}

/** The wall and the floor it all stands on, `fine` dots to a point of the page; from near, the wall alone. */
export function ground(on: AnyPen, w: number, h: number, fine: number, near: boolean): void {
  const line = h * 0.6;
  const down = (from: number, to: number, first: string, last: string): CanvasGradient => {
    const its = on.createLinearGradient(0, from, 0, to);
    its.addColorStop(0, first);
    its.addColorStop(1, last);
    return its;
  };
  on.fillStyle = down(0, line, '#2c2450', '#4a3d78');
  on.fillRect(0, 0, w, h);
  on.strokeStyle = 'rgba(23, 18, 46, 0.32)';
  on.lineWidth = 2 * fine;
  for (let x = (w / 2) % (60 * fine); x < w; x += 60 * fine) {
    on.beginPath();
    on.moveTo(x, 0);
    on.lineTo(x, near ? h : line);
    on.stroke();
  }
  if (!near) {
    on.fillStyle = down(line, h, '#5d5189', '#6a5d99');
    on.fillRect(0, line, w, h - line);
    on.save();
    on.beginPath();
    on.rect(0, line, w, h - line);
    on.clip();
    on.fillStyle = 'rgba(38, 29, 74, 0.17)';
    const [a, b] = [62 * fine, 31 * fine];
    const wide = 2 * Math.ceil(w / a / 4) + 2;
    for (let y = line - b * 0.75; y < h + b; y += 2 * b) {
      for (let k = -wide; k <= wide; k += 2) {
        const x = w / 2 + k * a;
        on.beginPath();
        on.moveTo(x, y - b);
        on.lineTo(x + a, y);
        on.lineTo(x, y + b);
        on.lineTo(x - a, y);
        on.fill();
      }
    }
    on.restore();
    on.fillStyle = INK;
    on.fillRect(0, line - 13 * fine, w, 13 * fine);
    on.fillStyle = '#41366c';
    on.fillRect(0, line - 10.5 * fine, w, 8 * fine);
    on.fillStyle = on.shadowColor = '#57d6d9';
    on.shadowBlur = 12 * fine;
    on.fillRect(0, line - 20 * fine, w, 2.4 * fine);
    on.shadowBlur = 0;
  }
  const light = on.createRadialGradient(w / 2, h * 0.5, h * 0.08, w / 2, h * 0.5, h * 0.72);
  light.addColorStop(0, 'rgba(214, 196, 255, 0.3)');
  light.addColorStop(0.55, 'rgba(160, 140, 230, 0.08)');
  light.addColorStop(1, 'rgba(14, 10, 34, 0.34)');
  on.fillStyle = light;
  on.fillRect(0, 0, w, h);
}
