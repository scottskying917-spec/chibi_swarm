// Earrings: a pair. The near ear is always seen, the far one only when it is long. Each is written round (0,0) = the hole in the lobe, hanging down.
import { K, BK } from '../kit.js';
import { item } from '../figure.js';

const swing = (d) => (d.sway || 0) * 0.14;
const pair = (draw) => ({
  front(d) { d.put(250.4, 166.4, { rot: swing(d) }, () => draw(d)); if (d.look.ears?.id === 'elf') d.put(47.6, 167.6, { rot: swing(d), sx: -1 }, () => draw(d)); },
  rearIn: { ear: (d) => { const elf = d.look.ears?.id === 'elf'; d.put(elf ? 88 : 85, elf ? 168.6 : 168, { rot: swing(d) }, () => draw(d)); } } });
const earring = (o, draw) => item({ kind: 'face', ...o, ...pair(draw) });
// a round bead with its black edge, dark side and gleam
const bead = (d, x, y, r, c, edge = 1.7) => { d.dots([[x, y, r + edge]], BK); d.dots([[x, y, r]], c.shade); d.dots([[x - r * 0.24, y - r * 0.24, r * 0.78]], c.base); d.dots([[x - r * 0.36, y - r * 0.4, r * 0.26, r * 0.34, 0.6]], '#ffffff'); };
const chain = (d, x, y0, y1, c) => { d.ink(`${x},${y0}:4 ${x},${y1}:4`, BK); d.ink(`${x},${y0}:1.7 ${x},${y1}:1.7`, c.base); };

earring({ id: 'ear-drop', name: '水滴耳環', colours: ['#e2ad48', '#d9465f'], names: ['金屬', '寶石'] }, (d) => { const [m, s] = d.c; chain(d, 0, 0, 9, m); bead(d, 0, 0.6, 3, m);
  d.form('0,6.4! 3.4,12.4 8,18.4 8.4,24 5,29 0,30.6 -5,29 -8.4,24 -8,18.4 -3.4,12.4', { fill: m.base, line: BK, lw: 2.3, inside: () => d.fill('2,4! 5.4,14 6,24 -2,31! 10,33! 13,10!', m.shade) });
  d.form('0,13.4! 3,17 4.8,21 3.8,25 0,27 -3.8,25 -4.8,21 -3,17', { fill: s.base, line: s.line, lw: 1.3, inside: () => { d.fill('1.4,12! 2.6,20 0,28! 8,28! 8,12!', s.shade); d.dots([[-1.8, 20, 1.3, 2.4, 0.2]], '#ffffff'); } }); });

earring({ id: 'ear-pearl', name: '珍珠耳環', colours: ['#fdf2ee', '#e2ad48'], names: ['珍珠', '金屬'] }, (d) => { const [p, m] = d.c; chain(d, 0, 0, 12, m); bead(d, 0, 0.4, 4, p); bead(d, 0, 11.4, 2, m, 1.4); bead(d, 0, 20.6, 6.6, p, 2); });

earring({ id: 'ear-hoop', name: '圈圈耳環', colours: ['#e2ad48'], names: ['金屬'] }, (d) => { const m = d.c[0], v = Array.from({ length: 37 }, (_, i) => { const a = -Math.PI / 2 + i / 36 * 2 * Math.PI; return [Math.cos(a) * 9, 11 + Math.sin(a) * 11]; }); d.line(v, BK, 7.4); d.line(v, m.base, 3.6); d.line(v.slice(2, 17), m.shade, 3.6); d.line(v.slice(24, 32), m.light, 1.7); bead(d, 0, 0.4, 2.6, m); });

const STAR = (r, r2 = r * 0.52) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r2 : r; return `${(Math.cos(a) * q).toFixed(2)},${(Math.sin(a) * q).toFixed(2)}!`; }).join(' ');
earring({ id: 'ear-star', name: '星星耳環', colours: ['#ffd45c', '#9fd3f0'], names: ['星星', '珠子'] }, (d) => { const [s, b] = d.c; chain(d, 0, 0, 14, s); bead(d, 0, 0.6, 3.4, b);
  d.put(0, 20.6, { rot: 0.1 }, () => d.form(STAR(10.4, 5.6), { fill: s.base, line: BK, lw: 2.3, join: 'round', inside: () => { d.fill('0,-12! 2,0 -8,10! 14,12! 14,-12!', s.shade); d.dots([[-3, -1.6, 1.4, 2.4, 0.5]], '#ffffff'); } })); });

earring({ id: 'ear-tassel', name: '流蘇耳環', colours: ['#b9bccb', '#7b5cc4'], names: ['金屬', '流蘇'] }, (d) => { const [m, t] = d.c; chain(d, 0, 0, 9, m); bead(d, 0, 0.6, 3, m);
  d.form('-4,13! -6.4,22 -8.2,30! -5.6,33 -3,30.6! 0,35 2.6,31.4! 5.2,33.4 8,30! 6.4,22 4,13!', { fill: t.base, line: BK, lw: 2.2, inside: () => { d.fill('1,12! 2.6,24 1.6,36! 12,36! 9,12!', t.shade); d.inks(['-2.4,17:0.5 -3.2,24:1.4 -3.4,31:0.6', '1.4,17:0.5 2,24:1.4 2,31:0.6'], t.line); } });
  d.form('0,3.6! 5,8.6! 4.6,14! -4.6,14! -5,8.6!', { fill: m.base, line: BK, lw: 2.2, inside: () => { d.fill('0.6,2! 2,16! 8,16! 8,2!', m.shade); d.ink('-3,9.6:0.5 -1.6,7.6:1.6 -0.4,6.4:0.5', m.light); } }); });

// a clasp high on the rim and one at the lobe, with a chain between them
earring({ id: 'ear-cuff', name: '鍊條耳骨夾', colours: ['#c3c6d3'], names: ['金屬'] }, (d) => { const m = d.c[0], elf = d.look.ears?.id === 'elf', rear = !!d.skeleton, [x, y] = rear ? (elf ? [-28, -27] : [8.4, -16]) : elf ? [29, -31] : [10, -17];
  const v = K.walk(elf ? `${x},${y + 4} ${x * 0.94},${y * 0.36} ${x * 0.6},9 ${x * 0.24},12.4 0,4` : `${x + 0.6},${y + 4} ${x + 1.8},-3 ${x + 1.4},8 ${x * 0.7},15 3,12.6 0.6,4`, 14).map((q) => [q.x, q.y]); { const len = v.reduce((a, q, i) => i ? a + Math.hypot(q[0] - v[i - 1][0], q[1] - v[i - 1][1]) : 0, 0), R = elf ? 4 : 3.7, n = Math.max(3, Math.round(len / (elf ? 6 : 6.8))); let l = 0, k = 1; const b = []; for (let i = 1; i < v.length && k < n; i++) { const s = Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]); while (k < n && l + s >= len * k / n) { const f = (len * k / n - l) / s; b.push([v[i - 1][0] + (v[i][0] - v[i - 1][0]) * f, v[i - 1][1] + (v[i][1] - v[i - 1][1]) * f]); k++; } l += s; } d.dots(b.map((q) => [...q, R]), BK); d.dots(b.map((q) => [...q, R - 1.4]), m.base); d.dots(b.map(([x, y]) => [x - 0.7, y - 0.8, 1]), m.light); }
  d.put(x, y, { rot: elf ? (rear ? -0.7 : 0.7) : 0.5 }, () => /* it is bent round the rim */ d.form('-5.4,-2! -1,-3.9 5,-2.8! 5.9,0.4 5,3.6! -1,2.8 -5.4,4.4! -6.2,1.2', { fill: m.base, line: BK, lw: 2.1, inside: () => { d.fill('-7,1! 0,2 7,0.6! 7,6! -7,6!', m.shade); d.ink('-3,-0.8:0.4 0,-1.4:1.3 3,-0.8:0.4', m.light); } })); bead(d, 0, 0.6, 3, m); });
