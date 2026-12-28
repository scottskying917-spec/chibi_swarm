// What is worn round the wrist: written round (0,0), x runs towards the hand, y across the arm; d.wrist.w = how wide the arm is there, d.wrist.bow = to which side the ring is seen to bow (px).
import { K, BK } from '../kit.js';
import { item } from '../figure.js';

const n = (v) => +v.toFixed(1);
/** Points of a line round the arm: x px along it, o px wider than the arm. */
const round = (d, x, o = 0, m = 10) => { const { w, bow } = d.wrist, h = w / 2 + o; return Array.from({ length: m + 1 }, (_, i) => { const s = i / m * 2 - 1; return [n(x + bow * Math.sqrt(Math.max(0, 1 - s * s))), n(h * s)]; }); };
const words = (v) => v.map(([x, y], i) => `${x},${y}${i === 0 || i === v.length - 1 ? '!' : ''}`).join(' ');
/** A band from x0 to x1; o0, o1: how much wider than the arm. */
const ring = (d, x0, x1, c, { o = 1.4, lw = 2.2, inside } = {}) => d.form(words(round(d, x0, o)) + ' ' + words(round(d, x1, o).reverse()), { fill: c.base, line: BK, lw, inside: () => { const h = d.wrist.w / 2 + o; d.g.fillStyle = c.shade; d.g.fill(K.area([...round(d, x0 - 3, o + 3).slice(6), ...round(d, x1 + 3, o + 3).slice(6).reverse()])); void h; inside?.(); } });
const spot = (d, x, s, o = 0) => { const { w, bow } = d.wrist, h = w / 2 + o; return [x + bow * Math.sqrt(Math.max(0, 1 - s * s)), h * s]; };

item({ kind: 'wrist', id: 'bangle', name: '銀手環', colours: ['#dfe2ee'], names: ['手環'], front(d) { const c = d.c[0]; ring(d, -5.6, 3.6, c, { inside: () => { d.line(round(d, -3.2, 2), c.line, 1.1); d.line(round(d, 1.4, 2), c.line, 1.1); d.g.fillStyle = '#ffffff'; d.g.fill(K.area([...round(d, -5, 1).slice(2, 5), ...round(d, 3, 1).slice(2, 5).reverse()])); } }); } });
item({ kind: 'wrist', id: 'beads', name: '珠珠手鍊', colours: ['#f7a8b8', '#ffd97a'], names: ['珠子', '星星'], front(d) { const m = 5; for (let i = 0; i < m; i++) { const [x, y] = spot(d, 0, -0.92 + 1.84 * i / (m - 1), 0.6), c = i === 2 ? d.c[1] : d.c[0], r = i === 2 ? 3.7 : 3; d.dots([[x, y, r + 1.1]], BK); d.dots([[x, y, r]], c.shade); d.dots([[x - 0.5, y - 0.6, r - 0.7]], c.base); d.dots([[x - 1, y - 1, 0.9]], '#ffffff'); } } });
item({ kind: 'wrist', id: 'frill', name: '蕾絲腕飾', colours: ['#ffffff', '#2f2a33'], names: ['蕾絲', '緞帶'], front(d) { const [c, r] = d.c, w = d.wrist.w, sc = (x, dir, o) => { const v = []; const m = 36; for (let i = 0; i <= m; i++) { const s = i / m * 2 - 1, [X, Y] = spot(d, x + dir * (dir > 0 ? 3 : 2.4) * Math.abs(Math.sin((i / m) * Math.PI * 4)), s, o); v.push([X, Y]); } return v; };
  void w; K.form(d.g, K.area([...sc(-5.4, -1, 2.6), ...sc(4.6, 1, 3).reverse()]), { fill: c.base, line: BK, lw: 2.1, inside: () => { d.g.fillStyle = c.shade; d.g.fill(K.area([...round(d, -10, 5).slice(7), ...round(d, 10, 5).slice(7).reverse()])); for (const s of [-0.62, -0.2, 0.24, 0.66]) { const [a, b] = spot(d, -4.4, s, 2), [e, f] = spot(d, 4, s, 2.2); d.ink(`${n(a)},${n(b)}:1.2 ${n(e)},${n(f)}:0.5`, c.line); } } });
  ring(d, -3, 1.4, r, { o: 1.6, lw: 1.6 }); } });
item({ kind: 'wrist', id: 'watch', name: '手錶', side: true, colours: ['#7a4a35', '#fff8e6', '#e6b84f'], names: ['錶帶', '錶面', '外框'], front(d) { const [b, f, r] = d.c; ring(d, -3.4, 2.8, b, { o: 1.2 }); const [x, y] = spot(d, -0.3, d.wrist.w > 0 ? -0.12 : 0); d.dots([[x, y, 6.7]], BK); d.dots([[x, y, 5.3]], r.base); d.dots([[x, y, 3.9]], f.base); d.inks([`${n(x)},${n(y)}:1.2 ${n(x + 2.2)},${n(y - 1.2)}:0.9`, `${n(x)},${n(y)}:1.2 ${n(x - 0.6)},${n(y - 2.8)}:0.9`], BK); } });
