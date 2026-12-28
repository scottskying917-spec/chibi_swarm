// Hats. Each covers the dome of the head from the front and from behind; the fringe, the side hair and the back hair come out below its edge.
import { K, BK } from '../kit.js';
import { item, get } from '../figure.js';
import { hatOf } from './hair-tools.js';
import { bow, star, cast, hairTones } from './head.js';

const hairOf = (d) => hairTones(d.look?.hair?.colour);

// ---------- beret ----------
function beret(d, back) { const [c, r] = d.c; 
  d.form('150,-20! 147,-32 150,-39! 156.4,-39.6! 157,-30 158,-20!', { fill: r.base, line: BK, lw: 2.6, inside: () => d.fill('153,-44! 162,-44! 162,-16! 153,-16!', r.shade) });
  d.form('44,72! 58,63 80,51 112,43 148,40 186,43 218,51 240,63 254,74! 250,50! 148,20! 50,50!', { fill: r.base, line: BK, lw: 2.4, inside: () => { d.fill('196,30! 190,60! 270,90! 270,40!', r.shade); d.ink('70,53:0.5 88,45.6:1.4 112,39.4:1.4 134,37:0.5', r.light); } });
  d.form('48,72 28,64 15,46 16,24 34,3 66,-14 106,-23 152,-26 196,-21 234,-9 263,10 278,33 275,54 262,68 250,70 238,57 216,43.6 186,35.6 148,32.4 112,35.6 82,43.6 60,57', { fill: c.base, line: BK, lw: 3.4, inside: () => {
    d.fill('14,50! 34,58 60,50 92,38 124,31 152,30 184,32 214,40 244,53 264,55 278,44! 284,80! 10,80!', c.shade); d.fill('286,10! 262,8! 268,26 264,42 250,54! 270,62! 290,50!', c.shade); d.fill('30,10! 40,24 58,30! 46,34 30,30! 18,40! 20,20!', c.base);
    d.inks(['64,47:0.5 52,36:2 46,22:0.5', '100,35:0.5 93,22:1.8 92,8:0.4', '206,37:0.5 215,24:1.8 218,10:0.4', '240,50:0.5 254,38:2 260,24:0.5', '153,-24:1.8 156,-15:0.4', '150,-22:0.5 140,-17:1.6 128,-15:0.4', '158,-22:0.5 169,-17:1.6 181,-15:0.4'], c.line);
    d.ink('30,24:0.6 46,6:4 74,-8:4.4 104,-15.6:3.4 124,-18:0.6', c.light); } });
void back; }
item({ kind: 'head', id: 'beret', name: '貝雷帽', colours: ['#9c4a4f', '#6b3038'], names: ['帽子', '帽邊'],
  front(d) { cast(d, '44,80! 60,70 82,57 112,49 148,46 186,49 218,57 240,70 254,82! 240,50 148,28 56,50!'); beret(d, false); },
  rear(d) { d.g.save(); d.g.translate(-24, 2); cast(d, '44,80! 60,70 82,57 112,49 148,46 186,49 218,57 240,70 254,82! 240,50 148,28 56,50!', -24); beret(d, true); d.g.restore(); } });

// ---------- cap ----------
const CAPDOME = '35,84! 32,56 42,27 62,4 90,-12 122,-20 152,-22 184,-19 214,-10 240,8 258,33 265,60 263,86! 250,76 232,68 206,62! 148,56! 80,62! 60,70 46,78!';
const CAPBACK = CAPDOME.replace(/86! 250,76.*$/, '86! 232,78 190,73.6 148,72 106,73 66,77!');
function capCrown(d, m = (s) => s, dome = CAPDOME) { const [c, v] = d.c, S = dome === CAPDOME ? -13 : 15, bend = (s) => s.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${(+x + S * Math.max(0, (+y + 22) / 76) ** 0.8).toFixed(1)},${y}`); // the seams turn with the head
  d.form(m(dome), { fill: c.base, line: BK, lw: 3.4, inside: () => {
    d.fill(m('30,92! 36,76 66,58 108,50 148,48! 188,50 230,60 262,78! 270,100! 30,100!'), c.shade); d.fill(m('268,20! 244,14! 253,36 254,60 244,74! 276,96!'), c.shade);
    d.inks([m(bend('150,-21:1.8 122,-6:1.8 104,18:1.8 97,50:1.6')), m(bend('152,-21:1.8 186,-4:1.8 206,20:1.8 213,54:1.6')), ...(S > 0 ? [m('146,-21:1.6 100,-12:1.7 72,14:1.8 58,48:1.8 55,74:0.6')] : [m('158,-21:1.6 206,-9:1.7 234,20:1.8 243,56:1.6 243,76:0.6')])], c.line);
    d.ink(m('46,40:0.6 58,18:4 80,0:4.4 104,-9:3.4 116,-12:0.6'), c.light); for (const q of [[92, 6], [208, 9]]) { const [x, y] = m(`${q[0]},${q[1]}`).split(',').map(Number); d.dots([[x, y, 3.4, 2.6]], c.line); } } });
  const [bx, by] = m('152,-22').split(',').map(Number); d.form(`${bx - 9},${by + 2} ${bx - 5},${by - 4} ${bx + 1},${by - 5.4} ${bx + 7},${by - 4} ${bx + 10},${by + 2} ${bx},${by + 4}`, { fill: v.base, line: BK, lw: 2.4 }); }
item({ kind: 'head', id: 'cap', name: '棒球帽', colours: ['#3f7fc4', '#ffffff', '#ffd24d'], names: ['帽子', '帽簷', '星星'],
  front(d) { const [c, v, s] = d.c; cast(d, '34,88! 44,104 90,108 140,104 192,96 228,88 264,88! 240,60! 60,60!'); capCrown(d);
    d.steady(148, () => star(d, s, d.turned ? 170 : 126, 20, 17, d.turned ? 0.12 : -0.12));
    // the visor points where the face looks
    d.form('38,72! 25,82 21,92 28,99.4 50,102 86,101 126,98.6 168,94 204,86.6 232,77 246,68! 226,59 190,51.4 148,48.4 106,50.4 66,59!', { fill: v.base, line: BK, lw: 3.2, inside: () => { d.fill('10,90! 34,93.4 70,93 124,89.4 172,82.6 208,74 250,60! 260,110! 10,110!', v.shade); d.inks(['44,78:0.5 72,66:1.4 108,58.4:1.5 148,56.6:1.5 188,59.6:1.4 222,67:0.5', '36,86:0.5 70,75.6:1.4 108,68.4:1.5 148,66:1.5 186,67.4:1.4 208,71:0.5'], v.soft); } }); },
  rear(d) { const [c, v] = d.c, m = (s) => s.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${(+a - 26).toFixed(1)},${(+b + 1).toFixed(1)}`), h = hairOf(d);
    d.form('16,64! 2,70 -14,80 -24,91! -22,96 -8,97.4 8,93 22,85!', { fill: v.base, line: BK, lw: 3, inside: () => d.fill('-30,92! -10,90 24,78! 24,104! -30,104!', v.shade) });
    cast(d, '8,86! 40,96 82,99 122,100 164,99 206,95 238,86! 200,60! 60,60!'); capCrown(d, m, CAPBACK);
    d.form('8,86! 40,78 82,73.6 122,72.6 164,74 206,79 238,87! 237,78.4! 206,70 164,65 122,63.6 82,64.6 40,69 9,77!', { fill: c.base, line: c.line, lw: 1.7 }); d.edge('8,87 40,78.6 82,74.4 122,73.4 164,74.8 206,79.8 238,88', BK, 3, { live: 0 });
    // the opening with the strap, opposite the visor
    d.g.translate(19, 0.6);
    d.form('86,76! 88,52 100,37 122,31 144,37 157,52 160,77! 122,74.6!', { fill: h.base, line: BK, lw: 2.8, inside: () => { d.fill('80,80! 84,30! 164,30! 164,60! 150,46 122,40 98,48 92,80!', h.shade); d.inks(['112,44:0.4 110,58:1.5 112,72:0.5', '134,44:0.4 137,58:1.5 135,72:0.5'], h.line); } });
    d.form('85,77! 122,72.6 161,78! 160.6,66.6! 122,61.6 86,65.6!', { fill: c.base, line: BK, lw: 2.6, inside: () => { d.fill('80,74! 122,69 166,75! 166,84! 80,84!', c.shade); } }); d.dots([[106, 69.4, 2], [122, 68, 2], [138, 69.2, 2]], c.line); } });

// ---------- a witch's hat ----------
function witch(d, back) { const [c, r, g] = d.c, w = (f) => f();
  w(() => d.form((back ? '-8,68! 18,43 56,20 100,8 148,4 200,8 246,21 280,38 304,58!' : '-8,68! 22,44 74,26 148,18 222,24 276,38 304,58!') + ' 284,68 246,71 214,66 148,57 82,63 44,74 12,76!', { fill: c.base, line: BK, lw: 3.4, inside: () => {
    d.fill('-14,72! 24,62 76,49 148,42 222,46 278,54 310,56! 310,90! -14,90!', c.shade); d.ink('2,64:0.6 28,48:3 66,36:3.4 88,31:0.6', c.light); d.inks(['30,72:0.5 44,60:1.7 66,52:0.4', '262,69:0.5 246,57:1.7 226,50:0.4'], c.line); } }));
  d.form('60,48! 72,20 88,-8 108,-30 132,-47 160,-56 186,-54! 204,-47 214,-35 215,-22! 206,-27 196,-29.6 188,-28! 200,-8 214,18 226,46! 190,37 148,33.4 104,37!', { fill: c.base, line: BK, lw: 3.4, inside: () => {
    d.fill('186,-60! 176,-44 178,-24! 184,-4 188,20 186,44! 240,54! 230,-60!', c.shade); d.fill('188,-28! 176,-32 166,-42! 172,-24 184,-16!', c.deep); d.inks(['186,-28:2.2 174,-32:1.9 164,-41:0.5', '150,-50:0.5 160,-40:1.8 162,-28:0.5', '122,-34:0.5 136,-25:1.7 148,-23:0.4'], c.line); d.ink('78,20:0.6 92,-5:3.6 110,-24:3.8 126,-36:0.6', c.light); } });
  d.form('58,51! 64,34 68,24! 106,13.4 148,10.4 190,13.6 216,23! 222,34 228,49! 190,37.4 148,33.8 102,38!', { fill: r.base, line: BK, lw: 2.8, inside: () => { d.fill('180,8! 184,24 184,40! 236,60! 236,8!', r.shade); d.fill('54,54! 62,44 104,30 148,26.6 192,30 230,42! 236,60! 54,60!', r.shade); d.ink('74,28:0.5 104,18.8:2 136,16:0.5', r.light); } });
  if (!back) { d.form('130,12! 166,12! 168,35.4! 129,35.4!', { fill: g.base, line: BK, lw: 2.4, inside: () => { d.fill('130,30! 170,30! 170,40! 128,40!', g.shade); d.fill('160,8! 172,8! 172,40! 162,40!', g.shade); d.ink('134,16:0.6 148,15.4:1.8 156,15.6:0.6', g.light); } }); d.form('138.6,18.4! 158,18.4! 158.8,29.4! 138,29.4!', { fill: r.base, line: BK, lw: 2 }); } }
item({ kind: 'head', id: 'witch', name: '魔女帽', colours: ['#4b3f6b', '#d98a4a', '#ffd766'], names: ['帽子', '帽帶', '扣環'],
  front(d) { cast(d, '32,82! 60,84 96,74 148,66 204,74 238,82 262,82! 240,50! 60,50!'); witch(d, false); },
  rear(d) { d.g.save(); d.g.translate(-25, 3); cast(d, '34,82! 60,84 96,74 148,66 204,74 238,82 264,80! 240,50! 60,50!', -25); /* the point hangs backwards, away from the face: at the right in ul as in dl */ witch(d, true); d.g.restore(); } });

// ---------- a knitted hat with a pompom ----------
function pompom(d, c, x, y, r) { const v = [], n = 15; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, q = r * (1 + 0.05 * Math.sin(i * 5.3)), b = a + Math.PI / n; v.push(`${(x + Math.cos(a) * q).toFixed(1)},${(y + Math.sin(a) * q).toFixed(1)}`, `${(x + Math.cos(b) * r * 0.88).toFixed(1)},${(y + Math.sin(b) * r * 0.88).toFixed(1)}!`); }
  d.form(v.join(' '), { fill: c.base, line: BK, lw: 3, inside: () => { d.fill(`${x + r * 1.2},${y - r * 0.6}! ${x + r * 0.5},${y} ${x + r * 0.1},${y + r * 0.44} ${x - r * 0.7},${y + r * 0.5}! ${x - r},${y + r * 1.3}! ${x + r * 1.3},${y + r * 1.3}!`, c.shade); for (const [a, l] of [[0.15, 0.5], [0.75, 0.55], [1.35, 0.5], [2, 0.46], [2.7, 0.4], [3.5, 0.36], [5.4, 0.4], [6, 0.46], [4.5, 0.3]]) { const u = Math.cos(a), w = Math.sin(a); d.ink(`${x + u * r * 0.96},${y + w * r * 0.96}:1.8 ${x + u * r * (0.96 - l * 0.5) - w * 1.6},${y + w * r * (0.96 - l * 0.5) + u * 1.6}:1.4 ${x + u * r * (0.96 - l)},${y + w * r * (0.96 - l)}:0.4`, c.soft); } d.inks([`${x - r * 0.7},${y - r * 0.2}:0.5 ${x - r * 0.5},${y - r * 0.56}:2.6 ${x - r * 0.14},${y - r * 0.76}:0.5`], c.light); } }); }
function knitHat(d) { const [c, r, p] = d.c; pompom(d, p, 150, -36, 22);
  d.form('40,90! 36,56 46,28 66,6 94,-9 124,-16.6 152,-18 182,-15.4 210,-7 236,10 254,32 263,58 260,90! 246,68 222,54 190,45 150,42 110,45 78,54 54,68!', { fill: c.base, line: BK, lw: 3.4, inside: () => {
    d.fill('30,90! 40,66 70,48 108,39 148,36 190,39 228,49 258,66 270,90!', c.shade); d.fill('270,10! 238,8! 248,30 248,52! 236,60! 280,80!', c.shade);
    // plaits of the wool, running to the top
    const rows = [['72,58', '77,30', '100,4', '136,-14'], ['148,44', '149,18', '150,0', '151,-17'], ['226,58', '221,30', '198,4', '164,-14']];
    for (const q of rows) { const s = q.join(' '), w = K.walk(s, 10), P = (i, o) => { const a = w[Math.min(i, w.length - 1)], k = 1 - i / w.length * 0.62; return `${(a.x + Math.cos(a.a + Math.PI / 2) * o * k).toFixed(1)},${(a.y + Math.sin(a.a + Math.PI / 2) * o * k).toFixed(1)}`; }, n = w.length - 3;
      // a cable: two cords that cross, between two ribs
      for (const o of [-10.5, 10.5]) { const v = []; for (let i = 0; i <= n; i += 3) v.push(P(i, o) + (i + 3 > n ? ':0.6' : ':1.6')); d.ink(v.join(' '), c.soft); }
      for (let i = 1; i + 6 < n; i += 7) { d.ink(`${P(i, -7)}:0.7 ${P(i + 2, -3)}:2.1 ${P(i + 5, 3)}:2.1 ${P(i + 7, 7)}:0.7`, c.soft); d.ink(`${P(i, 7)}:0.7 ${P(i + 2, 4.4)}:1.7 ${P(i + 3, 2.6)}:0.6`, c.soft); d.ink(`${P(i + 4, -2.6)}:0.6 ${P(i + 5, -4.4)}:1.7 ${P(i + 7, -7)}:0.7`, c.soft); } }
    for (const q of ['108,46:0.5 112,20:1.7 130,-4:0.5', '190,48:0.5 186,20:1.7 169,-4:0.5']) d.ink(q, c.soft);
    d.ink('48,40:0.6 62,18:4 84,2:4.2 106,-6:0.6', c.light); } });
  const T = [], B = [], cuff = (t) => { const x = 30 + 238 * t, k = 1 - (2 * t - 1) ** 2; return [x, 100 - 54 * k ** 0.6]; }; for (let i = 0; i <= 16; i++) { const [x, y] = cuff(i / 16); B.unshift(`${(149 + (x - 149) * (1 - 0.055 * Math.abs(2 * i / 16 - 1) ** 6)).toFixed(1)},${(y + 15 - 7 * Math.abs(2 * i / 16 - 1) ** 8).toFixed(1)}`); T.push(`${(149 + (x - 149) * 0.975).toFixed(1)},${(y - 16).toFixed(1)}`); }
  T[0] += '!'; B[16] += '!'; T[16] += '!'; B[0] += '!';
  const form = [...T.slice(0, 17), '270.6,95', ...B, '27.4,95'].join(' '); d.form(form, { fill: r.base, line: BK, lw: 3.2, inside: () => { d.clip(form, () => { const v = []; for (let i = 0; i <= 16; i++) { const [x, y] = cuff(i / 16); v.push(`${x.toFixed(1)},${(y + 5).toFixed(1)}`); } d.fill(v.join(' ') + '! 290,120! 10,120!', r.shade); d.fill('230,40! 246,64! 250,110! 290,110! 290,40!', r.shade); }); const l = []; for (let i = 1; i < 21; i++) { const t = i / 21, [x, y] = cuff(t), m = (2 * t - 1); l.push(`${149 + (x - 149) * 0.975 + m},${y - 15}:0.6 ${x + m * 2.4},${y - 3}:1.9 ${x},${y + 14}:0.8`); } d.inks(l, r.line); d.ink('44,66:0.5 64,45:2.6 92,34:2.6 112,30:0.5', r.light); } }); }
item({ kind: 'head', id: 'knit', name: '毛線帽', colours: ['#6fa8a0', '#f4ead8', '#f4ead8'], names: ['帽子', '反摺', '毛球'],
  front(d) { cast(d, '38,124! 60,94 90,78 122,69.4 149,67.6 178,69.4 208,78 238,94 260,124! 240,60! 60,60!'); knitHat(d); },
  rear(d) { d.g.save(); d.g.translate(-27, 0); cast(d, '34,124! 60,94 90,78 122,69.4 149,67.6 178,69.4 208,78 238,94 266,124! 240,60! 60,60!', -27); knitHat(d); d.g.restore(); } });

// ---------- a straw hat with a ribbon ----------
function straw(d, back) { const [c, r] = d.c;
  const brim = '-2,74! 14,52 58,36 104,29 150,27 198,29 244,37 286,53 300,75! 282,82 250,78 206,69 150,65 94,69 50,78 18,82!';
  d.form(brim, { fill: c.base, line: BK, lw: 3.4, inside: () => { d.fill('-10,82! 20,70 56,60 104,52 150,49.6 200,52 246,61 304,76! 304,100! -10,100!', c.shade); const l = []; for (let i = 0; i < 15; i++) { const t = i / 14 * 2 - 1, x0 = 150 + 92 * t, x1 = 150 + 150 * t; l.push(`${x0},${47 + 8 * t * t}:0.5 ${x0 * 0.6 + x1 * 0.4},${52 + 11 * t * t}:1.5 ${x0 * 0.3 + x1 * 0.7},${58 + 13 * t * t}:0.5`); } d.inks(l, c.soft); d.ink('14,68:0.6 50,50:2.4 90,41.6:2.6 112,39:0.6', c.light); } });
  d.form('52,54! 50,32 60,9 80,-9 108,-20 150,-24 192,-20 220,-9 240,9 250,32 248,54! 206,43 150,39 94,43!', { fill: c.base, line: BK, lw: 3.4, inside: () => { d.fill('256,-20! 212,-18! 226,4 230,26 226,60! 270,60!', c.shade); const l = []; for (const [a, b] of [[-9, 0.6], [5, 0.87]]) l.push(`${150 - 100 * b},${a + 14}:0.5 ${150 - 58 * b},${a - 1}:1.3 150,${a - 5}:1.4 ${150 + 58 * b},${a - 1}:1.3 ${150 + 100 * b},${a + 14}:0.5`); d.inks(l, c.soft); for (const [x, y, k] of [[112, -11, 0.5], [146, -14.6, 0], [182, -11, -0.4], [88, 1, 0.7], [126, -5, 0.2], [164, -5.6, -0.2], [206, 2, -0.6], [72, 15, 0.8], [104, 9, 0.35], [146, 6.6, 0], [190, 9, -0.35], [222, 15, -0.7]]) d.ink(`${x + 3.4 * k},${y}:0.6 ${x},${y + 4.6}:1.6 ${x - 3.4 * k},${y + 9}:0.6`, c.soft); d.ink('62,16:0.6 78,0:3.6 104,-11:4 122,-14:0.6', c.light); } });
  d.form('50,56! 50,44 52,29! 96,18.4 150,14.6 204,18.4 248,29! 250,44 250,56! 206,43.4 150,39.4 94,43.4!', { fill: r.base, line: BK, lw: 2.8, inside: () => { d.fill('44,62! 52,50 96,37 150,33 204,37 250,49! 256,62!', r.shade); d.fill('222,10! 226,30 224,60! 260,66! 260,10!', r.shade); d.ink('60,34:0.5 96,24:2.2 134,20:0.5', r.light); } }); void back; }
item({ kind: 'head', id: 'straw', name: '草帽', colours: ['#f2d79a', '#e8667a'], names: ['帽子', '緞帶'],
  front(d) { cast(d, '32,90! 60,92 96,80 150,75 206,80 240,92 262,90! 240,60! 60,60!'); straw(d, false); },
  rear(d) { d.g.save(); d.g.translate(-27, 2); cast(d, '34,90! 60,92 96,80 150,75 206,80 240,92 266,88! 240,60! 60,60!', -27); straw(d, true); d.g.restore(); bow(d, d.c[1], { x: 122, y: 32, size: 0.86, tails: 2 }); } });

// ---------- a soft bucket hat ----------
function bucket(d, back) { const [c, r] = d.c;
  // the brim slopes down all round, with rows of stitches
  const brim = '18,92! 26,70 44,50 72,38 110,31.6 150,30 190,31.6 228,38 256,50 274,70 282,92! ' + (back ? '264,97 240,95.4 212,90.4 182,87.4 150,86.4 118,87.4 88,90.4 60,95.4 36,97' : '262,97 240,92! 214,82 184,76.4 150,74.6 116,76.4 86,82 60,92! 38,97'); // at the back it hangs down, in front it is turned up a little
  d.form(brim, { fill: c.base, line: BK, lw: 3.4, inside: () => { d.fill('10,96! 34,82 62,70 104,60.6 150,58 196,60.6 238,70 266,82 290,96! 290,110! 10,110!', c.shade); d.fill('256,44! 262,64 262,100! 296,100! 290,60!', c.shade); d.inks(['30,84:0.6 58,63:1.5 100,51.4:1.5 150,48.6:1.5 200,51.4:1.5 242,63:1.5 270,84:0.6', '25,91:0.6 58,74:1.4 102,62.6:1.4 150,60:1.4 198,62.6:1.4 242,74:1.4 275,91:0.6'], c.soft); d.ink('32,70:0.6 52,54:2.8 80,43:3 104,38.6:0.6', c.light); } });
  d.form('50,60! 51,34 60,8 72,-8 92,-16.6 120,-20.6 150,-21.6 180,-20.6 208,-16.6 228,-8 240,8 249,34 250,60! 206,47.6 150,43 94,47.6!', { fill: c.base, line: BK, lw: 3.4, inside: () => { d.fill('262,-20! 214,-18! 226,6 230,30 226,62! 272,66!', c.shade); d.inks(['74,-7:0.6 96,1:1.7 150,4.4:1.8 204,1:1.7 226,-7:0.6', '104,1.6:1.6 97,24:1.6 95,46:0.5', '197,1.6:1.6 204,24:1.6 206,46:0.5'], c.line); d.ink('60,28:0.6 68,10:3.6 80,-1:3.6 92,-4:0.6', c.light); if (back) return; d.dots([[118, 14, 4.6, 4], [182, 14, 4.6, 4]], c.line); d.dots([[118, 14, 3.2, 2.7], [182, 14, 3.2, 2.7]], c.light); d.dots([[118, 14.3, 1.7, 1.4], [182, 14.3, 1.7, 1.4]], c.line); } });
  d.form('49.4,62! 49.6,51 51,43! 94,31 150,26.6 206,31 249,43! 250.4,51 250.6,62! 206,49.6 150,45 94,49.6!', { fill: r.base, line: BK, lw: 2.7, inside: () => { d.fill('44,66! 52,55 96,42 150,38 204,42 248,55! 256,66!', r.shade); d.fill('224,30! 228,46 226,66! 262,72! 262,30!', r.shade); d.ink('60,46:0.5 96,36.6:1.8 134,33:0.5', r.light); } }); }
item({ kind: 'head', id: 'bucket', name: '漁夫帽', colours: ['#7fa7c9', '#f6f0e2'], names: ['帽子', '帽帶'],
  front(d) { cast(d, '32,104! 60,100 88,90 118,84.6 150,82.6 182,84.6 212,90 240,100 262,104! 240,60! 60,60!'); bucket(d); },
  rear(d) { d.g.save(); d.g.translate(-28, 1); cast(d, '34,104! 60,100 88,90 118,84.6 150,82.6 182,84.6 212,90 240,100 266,104! 240,60! 60,60!', -28); bucket(d, true); d.g.restore(); } });

// ---------- a hat and something else on the head ----------
// Whatever the order in which the person put them on: bands, wreaths, small crowns and the sprout are hidden by the hat, headphones and horns come out from under it,
// two bows sit below its edge, and the large bow becomes a small one at the side of the hat.
{ const each = (it, wrap) => { for (const k of ['under', 'mid', 'front', 'far', 'rear']) if (it[k]) it[k] = wrap(it[k], k === 'front' || k === 'rear', k === 'rear'); if (it.rearIn) it.rearIn = Object.fromEntries(Object.entries(it.rearIn).map(([k, f]) => [k, wrap(f, k === 'hat', true)])); };
  const again = (d, id, back) => { const it = get('head', id), part = d.look.head.find((x) => x.id === id), c = it.colours.map((q, i) => K.tones(part.c?.[i] || q)), e = { ...d, c }; const f = back ? it.rear || it.rearIn?.hat : it.front; if (f) { d.g.save(); f(e); d.g.restore(); } };
  const later = (d, id, hat) => { const l = d.look.head.map((x) => x.id); return l.indexOf(id) > l.indexOf(hat); };
  for (const id of ['tiara', 'crown', 'maidband', 'wreath', 'sprout']) each(get('head', id), (f) => (d) => { if (!hatOf(d)) f(d); });
  for (const id of ['headphones', 'catphones', 'horns', 'ram', 'imphorns', 'halo', 'batwings']) each(get('head', id), (f, top, back) => (d) => { const hat = hatOf(d); d.g.save(); f(d); d.g.restore(); if (hat && top && later(d, id, hat)) again(d, hat, back); });
  each(get('head', 'twobows'), (f) => (d) => { if (hatOf(d)) d.g.translate(0, 58); f(d); });
  const bowOn = { beret: [222, 26, 0.5], cap: [226, 34, 0.5], knit: [226, 58, 0.45], witch: [204, 42, 0.3], straw: [214, 44, 0.3], bucket: [216, 34, 0.4] };
  each(get('head', 'bow'), (f, top, back) => (d) => { const hat = hatOf(d); if (!hat) return f(d); const [x, y, r] = bowOn[hat], b = d.look.head.find((q) => q.id === 'bow'), side = (b?.side || 'left') === 'left', right = back ? d.near !== (side ? 'left' : 'right') : side !== !!d.turned; if (!later(d, 'bow', hat) && !d.fromHat) return;
    d.g.translate(right ? x : (back ? 286 : 296) - x, y); d.g.rotate(right ? r : -r); d.g.scale(0.56, 0.56); d.g.translate(back ? -124 : -150, 6); d.onHat = true; f(d); });
  for (const hat of ['beret', 'cap', 'knit', 'witch', 'straw', 'bucket']) each(get('head', hat), (f, top, back) => (d) => { d.g.save(); f(d); d.g.restore(); if (top && d.look.head.some((x) => x.id === 'bow') && !later(d, 'bow', hat)) again({ ...d, fromHat: true }, 'bow', back); }); }
