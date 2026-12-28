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

/** What one sits on that is at no desk and on no sofa: its top is where the seat of the figure is. */
export function cushion(on: Pen): void {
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
}

/** The desk before one that types, seen from the same side as the rooms are. */
export function desk(on: Pen): void {
  shadow(on, 170, 470, 150, 20, 0.3);
  for (const [x, y, h] of [[40, 372, 82], [152, 410, 62], [286, 372, 82]] as const) shape(on, `M${x - 7} ${y} L${x - 5} ${y + h} L${x + 5} ${y + h} L${x + 7} ${y} Z`, '#4c4470', INK, 4);
  shape(on, 'M18 352 L18 366 L150 420 L306 366 L306 352 Z', '#5a4f86');
  shape(on, 'M18 352 L170 304 L306 352 L150 406 Z', '#8678bf');
  shape(on, 'M44 352 L170 312 L262 347 L141 388 Z', '#978ad0', null);
  keyboard(on);
}
/** Where the desk covers the figure: there its arms are laid over it once more. */
export const OVER_DESK = 'M14 349 L14 369 L150 425 L310 369 L310 349 L170 300 Z';

function keyboard(on: Pen): void {
  shape(on, 'M78 345 L176 316 L238 341 L140 374 L78 351 Z', '#2e2a45', INK, 4);
  shape(on, 'M78 344 L176 315 L238 339 L140 368 Z', '#f3effa', INK, 3.4);
  const at = (u: number, v: number): [number, number] => [78 + 98 * u + 62 * v, 344 - 29 * u + 24 * v];
  on.fillStyle = '#c9c1e6';
  for (let row = 0; row < 4; row++) {
    for (let key = 0; key < 9; key++) {
      const [u, v] = [0.06 + key * 0.1, 0.1 + row * 0.21];
      on.beginPath();
      on.moveTo(...at(u, v));
      for (const corner of [at(u + 0.075, v), at(u + 0.075, v + 0.15), at(u, v + 0.15)]) on.lineTo(...corner);
      on.fill();
    }
  }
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
