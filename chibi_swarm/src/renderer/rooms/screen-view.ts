import { CanvasSource, Matrix, Sprite, Texture } from 'pixi.js';
import type { Layer } from '../../domain/room-picture.ts';
import { DOTS, drawShow, sameAs, type Pen } from '../../domain/screen-games.ts';
import { shownOf, spotOn, type Screen } from '../../domain/screen-glass.ts';
import type { Show, Showing } from '../../domain/screens.ts';

type Paper = OffscreenCanvasRenderingContext2D;
type OnPicture = Extract<Layer, { is: 'picture' }>;

/** How finely each dot of a screen is drawn: a thing in it moves by quarters of a dot. */
const FINE = 4;
const finely = (n: number): number => Math.round(n * FINE) / FINE;
/** How long a screen takes to come up with something else, in milliseconds. */
const COMES_UP = 260;
/** What is on a screen while nothing in the room is to move: its first moment, as of the lights, but for what is only under way a while later. */
const UNDER_WAY: ReadonlySet<Show> = new Set<Show>(['films', 'race', 'shoot', 'sonar']);
const stillOf = (show: Show): number => (UNDER_WAY.has(show) ? 1.3 : 0);
/** Fonts that write with a brush. Windows has the first; one without any of them writes with serifs. */
const BRUSH = '"DFKai-SB", "BiauKai", "KaiTi", "STKaiti", serif';

function penOn(paper: Paper): Pen {
  const fill = (colour: string, alpha: number): void => {
    paper.globalAlpha = alpha;
    paper.fillStyle = colour;
    paper.fill();
  };
  const stroke = (colour: string, width: number, alpha: number): void => {
    paper.globalAlpha = alpha;
    paper.strokeStyle = colour;
    paper.lineWidth = width;
    paper.stroke();
  };
  return {
    box(colour, x, y, w, h, alpha = 1) {
      // Boxes beside each other have no seam between them.
      const [x0, y0] = [finely(x), finely(y)];
      paper.globalAlpha = alpha;
      paper.fillStyle = colour;
      paper.fillRect(x0, y0, finely(x + w) - x0, finely(y + h) - y0);
    },
    oval(colour, x, y, rx, ry, alpha = 1) {
      paper.beginPath();
      paper.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, 2 * Math.PI);
      fill(colour, alpha);
    },
    ring(colour, x, y, rx, ry, width, alpha = 1) {
      paper.beginPath();
      paper.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, 2 * Math.PI);
      stroke(colour, width, alpha);
    },
    line(colour, x0, y0, x1, y1, width, alpha = 1) {
      paper.beginPath();
      paper.moveTo(x0, y0);
      paper.lineTo(x1, y1);
      stroke(colour, width, alpha);
    },
    shape(colour, points, alpha = 1) {
      paper.beginPath();
      for (let i = 0; i < points.length; i += 2) paper.lineTo(points[i]!, points[i + 1]!);
      fill(colour, alpha);
    },
    brush(colour, sign, x, y, size) {
      paper.globalAlpha = 1;
      paper.fillStyle = colour;
      paper.font = `700 ${size}px ${BRUSH}`;
      paper.fillText(sign, x, y);
      // A little heavier than the font has it: in the room each sign is a dozen dots high.
      paper.strokeStyle = colour;
      paper.lineWidth = size * 0.035;
      paper.lineJoin = 'round';
      paper.strokeText(sign, x, y);
    },
  };
}

/** What a piece's screen shows, on a canvas of its own: what of it lies under the frame is left out, and a faint slanted gleam lies over it. */
function canvasFor(screen: Screen, show: Show, mirrored: boolean): { readonly canvas: OffscreenCanvas; draw(showing: Showing, seconds: number, over: number, time: Date, dark: number): void } {
  const [across, down] = DOTS[show];
  const [w, h] = [across * FINE, down * FINE];
  const mask = new OffscreenCanvas(w, h);
  const cut = mask.getContext('2d')!;
  const dots = cut.createImageData(w, h);
  shownOf(screen, w, h, mirrored).forEach((much, i) => (dots.data[i * 4 + 3] = much));
  cut.putImageData(dots, 0, 0);
  const canvas = new OffscreenCanvas(w, h);
  const paper = canvas.getContext('2d')!;
  const pen = penOn(paper);
  const edges = paper.createRadialGradient(across / 2, down / 2, Math.min(across, down) * 0.35, across / 2, down / 2, Math.hypot(across, down) / 2);
  edges.addColorStop(0, 'rgba(20, 10, 50, 0)');
  edges.addColorStop(1, 'rgba(20, 10, 50, 0.38)');
  return {
    canvas,
    draw(showing, seconds, over, time, dark) {
      paper.setTransform(FINE, 0, 0, FINE, 0, 0);
      paper.globalCompositeOperation = 'source-over';
      paper.lineCap = 'round';
      paper.textAlign = 'center';
      paper.textBaseline = 'middle';
      drawShow(pen, showing.show, { seconds, ended: showing.ended && { won: showing.ended.won, seconds: over }, time });
      if (showing.show !== 'scroll') {
        // Darker towards its edges, as a lit screen is that does not only stick to its frame.
        paper.globalAlpha = 1;
        paper.fillStyle = edges;
        paper.fillRect(0, 0, across, down);
      }
      if (showing.show !== 'scroll') pen.shape('#ffffff', [across * 0.62, 0, across * 0.8, 0, across * 0.5, down, across * 0.32, down], 0.06);
      if (dark > 0) pen.box('#0b0818', 0, 0, across, down, dark);
      paper.setTransform(1, 0, 0, 1, 0, 0);
      paper.globalAlpha = 1;
      paper.globalCompositeOperation = 'destination-in';
      paper.drawImage(mask, 0, 0);
    },
  };
}

/** Where a canvas so large lies in the room: on the screen of the piece's picture, never the other way round, whichever way the picture is. */
function placeOf(screen: Screen, { box, flipped }: OnPicture, w: number, h: number): [number, number, number, number, number, number] {
  const at = (u: number, v: number): [number, number] => {
    const [x, y] = spotOn(screen, flipped ? 1 - u : u, v);
    const across = (x / screen.w) * box.w;
    return [flipped ? box.x + box.w - across : box.x + across, box.y + (y / screen.h) * box.h];
  };
  const [corner, right, below] = [at(0, 0), at(1, 0), at(0, 1)];
  return [(right[0] - corner[0]) / w, (right[1] - corner[1]) / w, (below[0] - corner[0]) / h, (below[1] - corner[1]) / h, corner[0], corner[1]];
}

/** What one screen in the room shows. `draw` puts what it shows at this moment on it, and does nothing where that is what it shows already. */
export type ScreenView = { readonly node: Sprite; draw(showing: Showing, now: number, still: boolean): void };
export function screenView(screen: Screen, layer: OnPicture, first: Show): ScreenView {
  const { canvas, draw } = canvasFor(screen, first, layer.flipped);
  const source = new CanvasSource({ resource: canvas, alphaMode: 'premultiply-alpha-on-upload', autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' });
  const texture = new Texture({ source, label: `screen:${layer.key}` });
  const node = new Sprite(texture);
  node.setFromMatrix(new Matrix(...placeOf(screen, layer, canvas.width, canvas.height)));
  // It is this screen's alone, and goes with it.
  node.once('destroyed', () => texture.destroy(true));
  let [last, shown, came] = ['', null as Show | null, -Infinity];
  return {
    node,
    draw(showing, now, still) {
      if (showing.show !== shown) [came, shown] = [shown === null ? -Infinity : now, showing.show];
      const time = new Date();
      const seconds = still ? stillOf(showing.show) : now / 1000;
      const over = showing.ended === null ? 0 : still ? 1.3 : Math.max(0, now - showing.ended.since) / 1000;
      const dark = still ? 0 : Math.max(0, 1 - (now - came) / COMES_UP);
      const same = sameAs(showing.show, { seconds, ended: showing.ended && { won: showing.ended.won, seconds: over }, time }) + (dark > 0 ? ` ${dark}` : '');
      if (same === last) return;
      last = same;
      draw(showing, seconds, over, time, dark);
      source.update();
    },
  };
}

/** The same on a picture of a room or of a piece: as it is with nobody there, at one moment. */
export function drawScreen(context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, screen: Screen, layer: OnPicture, show: Show): void {
  const { canvas, draw } = canvasFor(screen, show, layer.flipped);
  draw({ show, ended: null }, stillOf(show), 0, new Date(), 0);
  context.save();
  context.transform(...placeOf(screen, layer, canvas.width, canvas.height));
  context.drawImage(canvas, 0, 0);
  context.restore();
}
