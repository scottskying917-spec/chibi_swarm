// What only one that is held up has: the mouth of somebody in a panic, and the drops that fly off.
import { pen, BK, SKIN } from './pen.js';
/** How many drawings there are of that mouth. It stays open: it is the same mouth all the time, only its edge runs, a dot or so where it is seen small. */
export const TREMBLE = 4;
export function drawTremble(g, view, n) {
  const p = pen(g), X = (view === 'dr' ? 78 : 0) + 922, a = n / TREMBLE * Math.PI * 2, up = (i) => 7 * Math.sin(a + i * 2.1), low = (i) => 7 * Math.sin(a * 2 + i * 1.7 + 1);
  const s = [[-60, 868 + up(0)], [-31, 857 + up(1)], [0, 860 + up(2)], [31, 856 + up(3)], [60, 868 + up(4)], [74, 900 + up(5) / 2], [66, 938 + low(0)], [34, 954 + low(1)], [0, 951 + low(2)], [-34, 955 + low(3)], [-66, 938 + low(4)], [-74, 900 + low(5) / 2]].map(([x, y]) => `${(X + x).toFixed(1)},${y.toFixed(1)}`).join(' ');
  p.form(s, { fill: SKIN.mouth, w: 27 });
}
/** A drop, its point up. */
export function drawDrop(g) { const p = pen(g); p.form('0,-46! 20,-12 27,12 16,33 0,39 -16,33 -27,12 -20,-12', { fill: '#e4f6ff', w: 20 }); p.dots([[8, 14, 6, 9, 0.3]], '#ffffff'); }
