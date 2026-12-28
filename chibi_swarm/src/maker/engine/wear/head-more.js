// More for the head: a band for sport, a cloth band with a knot, sunglasses pushed up into the hair.
import { K, BK } from '../kit.js';
import { item } from '../figure.js';
import { hatOf } from './hair-tools.js';
import { headLine } from './ears.js';
import { cast } from './head.js';
import './head-hats.js';

const free = (f) => (d) => { if (!hatOf(d)) f(d); }; // a hat hides them
const mir = (s, c) => s.replace(/(-?[\d.]+),/g, (_, x) => `${+(c - x).toFixed(1)},`);

// ---------- band for sport: towelling, over the fringe ----------
const FRONT = { top: '35,97 60,76 98,64 146,60.4 194,64 233,76 257,97', low: '34,117 60,95 98,82.6 146,79 194,82.6 233,95 259,117', far: '33,107 60,85.6 98,73.4 146,69.8 194,73.4 233,85.6 258.6,107' };
const BACK = { top: '3.6,87 24,75.6 62,68.6 112,66 162,69 206,77 235,89', low: '1.8,105 24,94.4 62,87.4 112,84.6 162,87.6 206,96 239,108', far: '2,96 24,85 62,78 112,75.4 162,78.4 206,86.6 237.6,98.6' };
const rev = (s) => s.split(' ').reverse().join(' '), end = (s) => s.replace(/^(\S+)/, '$1!').replace(/(\S+)$/, '$1!');
function sweat(d, b, dx) { const [c, s] = d.c; cast(d, `${end(b.top.replace(/,(-?[\d.]+)/g, (_, y) => ',' + (+y + 12)))} ${end(rev(b.low.replace(/,(-?[\d.]+)/g, (_, y) => ',' + (+y + 6))))}`);
  d.form(`${end(b.top)} ${end(rev(b.low))}`, { fill: c.base, line: BK, lw: 2.9, inside: () => { const mid = K.walk(b.far, 6).map((q) => [q.x, q.y]), side = `${206 + dx},50! ${222 + dx},74 ${226 + dx},124! ${280 + dx},130! ${280 + dx},50!`; d.fill(side, c.shade); d.line(mid, s.base, 6.4); d.clip(side, () => d.line(mid, s.shade, 6.4)); const low = K.walk(b.low, 6).map((q) => [q.x, q.y - 1.4]); d.line(low, c.shade, 4.6); d.line(mid.map(([x, y]) => [x, y + 2.4]), s.shade, 1.8);
    const t = K.walk(b.far, 9); for (let i = 1; i < t.length; i += 1) { const { x, y } = t[i]; for (const o of [-6.4, 6.6]) d.ink(`${x},${y + o - 1.7}:1.2 ${x + 0.5},${y + o + 1.7}:1.2`, c.shade); } } }); }
item({ kind: 'head', id: 'sweatband', name: '運動髮帶', colours: ['#ffffff', '#e0524f'], names: ['髮帶', '條紋'], front: free((d) => sweat(d, FRONT, 0)), rear: free((d) => sweat(d, BACK, -22)) });

// ---------- a cloth band tied on top: the ends of the knot stand up like ears ----------
function ear(d, c, s, m) { d.form(m('0,4! -7,-3 -13,-14 -15,-27 -9,-39! 1,-34 8,-23 10,-11 7,0!'), { fill: c.base, line: BK, lw: 2.8, inside: () => { d.fill(m('7,3! 2,-9 1,-22 -9,-41! 16,-34! 16,4!'), c.shade); d.fill(m('8,6! -8,6! -8,-3 0,-6 9,-3!'), c.shade); d.inks([m('0,0:2 -3,-9:1.6 -5,-20:0.4'), m('3,0:1.7 3,-8:1.4 3,-15:0.4')], c.line); d.ink(m('-9.6,-12:0.5 -11.6,-22:2.2 -9.4,-31:0.5'), c.light); for (const [x, y, r] of [[-7, -17, 2.3], [-3, -28, 2.2], [3.4, -18, 2.1]]) { const [X, Y] = m(`${x},${y}`).split(',').map(Number); d.dots([[X, Y, r]], s.base); } } }); }
function cloth(d, line, x, y, rot = 0, tied = true) { const [c, s] = d.c, w = K.walk(line, 5), n = w.length - 1, P = (i, o) => { const q = w[i], h = q.a - Math.PI / 2; return [q.x + Math.cos(h) * q.w / 2 * o, q.y + Math.sin(h) * q.w / 2 * o]; }, S = ([a, b], e = '') => `${a.toFixed(1)},${b.toFixed(1)}${e}`, up = [], low = []; for (let i = 0; i <= n; i += 2) { up.push(S(P(i, 1))); low.unshift(S(P(i, -1))); } up[0] += '!'; up.push(up.pop() + '!'); low[0] += '!'; low.push(low.pop() + '!');
  cast(d, [...up, ...low].join(' ').replace(/,(-?[\d.]+)/g, (_, v) => ',' + (+v + 7).toFixed(1)));
  d.form([...up, ...low].join(' '), { fill: c.base, line: BK, lw: 2.8, inside: () => { const under = []; for (let i = 0; i <= n; i++) under.push(P(i, -0.62)); d.line(under, c.shade, 6.4); for (let k = 0, i = 3; i < n - 2; i += 5, k++) { const [a, b] = P(i, k % 2 ? 0.42 : -0.3); if (Math.hypot(a - x, b - y) > 15) d.dots([[a, b, 2.5]], s.base); } const hi = []; for (let i = Math.round(n * 0.14); i < n * 0.34; i += 2) hi.push(S(P(i, 0.62)) + ':2'); if (hi.length > 1) d.ink(hi.join(' '), c.light); } });
  if (tied) d.put(x, y, { rot }, () => { ear(d, c, s, (q) => q.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${(+a * 0.94 - 3 - +b * -0.32).toFixed(1)},${b}`)); ear(d, c, s, (q) => q.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${(-a + 3 - +b * 0.32).toFixed(1)},${b}`));
    d.form('-8.4,-6 0,-8.4 8.6,-6 11,1 8.6,8 0,10 -8.4,8 -11,1', { fill: c.base, line: BK, lw: 2.7, inside: () => { d.fill('3,-12! 16,-12! 16,14! -12,14! -10,8 1,6!', c.shade); d.inks(['-5,-6:0.5 -6.4,0:1.6 -4,7:0.5', '4,-6:0.5 5,1:1.6 3,8:0.5'], c.line); d.ink('-8,-2:0.4 -5,-4.4:1.8 -1,-5.4:0.4', c.light); } }); }); }
item({ kind: 'head', id: 'earband', name: '兔耳髮帶', colours: ['#e8586c', '#ffffff'], names: ['髮帶', '圓點'], front: free((d) => cloth(d, '39,118:2 37.4,104:8 42,72:14.6 62,42:16 98,20:17 146,12:18 196,20:17 232,42:16 252,72:14.6 256.6,104:8 255,118:2', 150, 7, 0.03)),
  // it goes on behind the knot, over the crown and down on the far side; the near end runs in under the hair above the ear
  rearIn: { hairFar: free((d) => { cloth(d, '108,8:12 126,1:14 148,0:14 170,5:13 188,15:12 204,30:12', 117, 9, 0, false); headLine(d); }), hat: free((d) => { cloth(d, '99,122:11 91,117:13 80,106:14.6 73,90:15.6 73,68:16 81,45:17 95,25:16 111,12:14 122,7:12', 117, 9, 0.1); const h = K.hair(d.look.hair.colour); d.fill('102,82! 96.4,95 92,108 89.6,127! 97,130! 105,122! 110,102!', h.base); d.ink('102.4,81:0.5 96.4,95:2.2 92,108:2.6 89.6,127:2.2', h.line); }) } });

// ---------- sunglasses pushed up ----------
const lens = (d, f, g, m) => { const q = m('-21,-9! 0,-12 20,-10! 22,-1 17,10 5,15.4 -8,14 -18,6'); d.form(q, { fill: g.base, line: BK, lw: 7.4 }); d.edge(q, f.base, 3.6, { closed: true, live: 0 }); d.form(q, { fill: g.base, inside: () => { d.fill(m('-24,-14! 26,-14! 26,-4! 0,-3 -24,-1!'), g.shade); d.fill(m('-12,-14! -3,-14! -14,14! -23,12!'), g.light); d.fill(m('1,-14! 4.4,-14! -7,17! -10.4,17!'), g.light); } }); };
item({ kind: 'head', id: 'shades', name: '頭上墨鏡', colours: ['#3a3444', '#5a6fa8'], names: ['鏡框', '鏡片'],
  front: free((d) => { const [f, g] = d.c; cast(d, '82,58! 100,68 124,69 142,58 160,69 186,68 206,56! 200,30! 90,30!'); d.inks(['84,38:6.4 64,45:6 45,64:5'], BK); d.inks(['84,38:2.6 64,45:2.4 45,64:1.8'], f.light); d.inks(['205,37:6.4 226,45:6 244,64:5'], BK); d.inks(['205,37:2.6 226,45:2.4 244,64:1.8'], f.light); d.ink('134,37:7.4 144,33:7 154,37:7.4', BK); d.ink('134,37:3 144,33:2.8 154,37:3', f.base);
    d.put(111, 41, { rot: -0.08 }, () => lens(d, f, g, (s) => s)); d.put(177, 41, { rot: 0.08 }, () => lens(d, f, g, (s) => mir(s, 0))); }),
  rearIn: { hat: free((d) => { const [f] = d.c; d.fill('30,58! 46,64 60,80 72,108! 90,112! 78,78 56,54!', d.look.hair ? K.hair(d.look.hair.colour).shade : f.shade); d.ink('30,50:7.6 44,49:7.6 58,60:7.6 70,79:7.6 78,99:7.6 84,113:7.4 91,118.4:6.6', BK); d.ink('30,50:3.4 44,49:3.4 58,60:3.4 70,79:3.4 78,99:3.4 84,113:3.2 90,117.6:2.6', f.light); { const q = '13.4,53! 24,38.6 34.6,41.4! 36,54! 28,66 13,68.4!', g = d.c[1]; d.form(q, { fill: g.base, line: BK, lw: 6.6 }); d.edge(q, f.base, 3, { closed: true, live: 0 }); d.form(q, { fill: g.base, inside: () => { d.fill('8,36! 40,36! 40,47! 26,49 10,58!', g.shade); d.fill('27,40! 30.6,40! 20,70! 16,70!', g.light); } }); } }) } });
