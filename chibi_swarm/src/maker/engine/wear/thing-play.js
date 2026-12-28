// Things to play with and to look things up with. Written round (0,0). A console lies flat in both hands (d.hold 'flat': the hands at x -34 and 34, we look on it from the far end) or is held up ('up': we see its back).
import { K, BK } from '../kit.js';
import { item } from '../figure.js';
// laid down: what is written upright, x -36..36 and y -17..17, is seen lying, turned a little; lines keep their width
const at = (x, y) => [x - y * 0.24, x * 0.09 + y * 0.66], lie = (s, dy = 0) => s.trim().split(/\s+/).map((t) => { const m = /^(-?[\d.]+),(-?[\d.]+)(.*)$/.exec(t), [x, y] = at(+m[1], +m[2]); return `${x.toFixed(2)},${(y + dy).toFixed(2)}${m[3]}`; }).join(' ');
const lying = (d) => ({ form: (s, o = {}, dy) => d.form(lie(s, dy), o), fill: (s, c, dy) => d.fill(lie(s, dy), c), ink: (s, c, dy) => d.ink(lie(s, dy), c), dots: (l, c) => d.dots(l.map(([x, y, r, q]) => { const [a, b] = at(x, y); return [a, b, r, q ?? r * 0.72, 0.09]; }), c) });
// one's own left is on the right of the picture, in dl and in dr
const own = (d) => (d.turned ? -1 : 1);

item({ kind: 'thing', sort: 'console', id: 'duo', name: '雙色遊戲機', colours: ['#4a4b57', '#46b7dd', '#ff6a5c', '#a8e4cf'], names: ['機身', '左手把', '右手把', '畫面'], front(d) { const [c, a, b, s] = d.c, L = own(d) > 0 ? a : b, R = own(d) > 0 ? b : a; // R is at the left of dl
  if (d.hold === 'up') { d.form('-20,-20! 20,-20! 20,18! -20,18!', { fill: c.base, line: BK, lw: 2.7, inside: () => { d.fill('-30,5! 0,8 30,1! 30,24! -30,24!', c.shade); d.ink('-16,-16.4:0.8 0,-17:2 15,-16.4:0.8', c.light); d.form('-12,6! 12,6! 12,20! -12,20!', { fill: c.shade, line: c.line, lw: 1.4 }); } });
    for (const [x, t] of [[-1, R], [1, L]]) d.put(0, 0, { sx: x }, () => { d.form('19,-21! 31,-20.6 37.4,-15 38.6,-4 38,8 34.6,16.6 19,19!', { fill: t.base, line: BK, lw: 2.7, inside: () => { d.fill('17,8! 30,4 42,-6! 42,24! 17,24!', t.shade); d.ink('23,-17:0.6 31,-16.4:1.8 34.6,-11:0.6', t.light); } });  }); return; }
  const l = lying(d), body = (o, dy) => l.form('-38,-11 -34,-15.6 -29,-17! 29,-17! 34,-15.6 38,-11 38.6,0 38,11 34,15.6 29,17! -29,17! -34,15.6 -38,11 -38.6,0', o, dy);
  body({ fill: c.deep, line: BK, lw: 2.8 }, 5); body({ fill: c.base, line: BK, lw: 2.6, inside: () => { l.fill('-44,-24! -19,-24! -19,24! -44,24!', R.base); l.fill('19,-24! 44,-24! 44,24! 19,24!', L.base); l.fill('-44,9! -19,9! -19,24! -44,24!', R.shade); l.fill('19,9! 44,9! 44,24! 19,24!', L.shade); l.ink('-34,-13:0.8 -28,-14:1.8', R.light); l.ink('28,-14:1.8 34,-12.6:0.8', L.light); } });
  l.ink('-19,-17:1.9 -19,17:1.9', BK); l.ink('19,-17:1.9 19,17:1.9', BK);
  l.form('-15.6,-13! 15.6,-13! 15.6,13! -15.6,13!', { fill: s.base, line: BK, lw: 1.8, inside: () => { l.fill('-24,4! -10,0 2,6 12,1 24,5! 24,16! -24,16!', s.shade); l.fill('-14,-16! -5,-16! -13,10! -20,10!', s.light); l.dots([[8, -5, 3]], '#fff2b8'); } });
  l.dots([[-25, -7, 3.1], [25, -7, 3.1]], BK); l.dots([[-25, -8, 1.9], [25, -8, 1.9]], c.light); l.dots([[-25, 6, 1.7], [25, 6, 1.7], [-29.4, 2.6, 1.3], [29.4, 2.6, 1.3]], c.dark); } });

item({ kind: 'thing', sort: 'console', id: 'retro', name: '黃色掌機', colours: ['#f3c65b', '#5d6b4a', '#c8453f'], names: ['機身', '畫面', '按鍵'], front(d) { const [c, s, k] = d.c, dark = K.mixHex('#4b4a57', c.dark, 0.3);
  // held up we see its back: as wide as from the front, a lid for the batteries, the two keys at the upper edge
  if (d.hold === 'up') { for (const x of [-1, 1]) d.form(`${x * 14},-14! ${x * 15},-20.6! ${x * 28},-20! ${x * 33},-14!`, { fill: k.base, line: BK, lw: 2.2, inside: () => d.ink(`${x * 17},-18.4:0.6 ${x * 26},-18:1.6`, k.light) });
    d.form('-26,-17! 26,-17! 34,-14.6 38,-7 38.6,2 36.6,11 31,17 24,18.6! -24,18.6! -31,17 -36.6,11 -38.6,2 -38,-7 -34,-14.6', { fill: c.base, line: BK, lw: 2.8, inside: () => { d.fill('-44,7! -20,11.6 0,12.6 22,10 34,2 44,-8! 44,26! -44,26!', c.shade); d.ink('-28,-13:0.8 0,-13.8:2.2 24,-13:0.8', c.light); d.form('-13,-6! 13,-6! 13,10! -13,10!', { line: c.line, lw: 1.5, fill: K.mixHex(c.base, c.shade, 0.35) }); d.form('-4,-6! 4,-6! 3,-2.6 -3,-2.6', { fill: c.shade, line: c.line, lw: 1.2 }); d.dots([[-19, -8, 1.5], [19, -8, 1.5], [-19, 9.6, 1.5], [19, 9.6, 1.5]], c.line); } }); return; }
  // laid down: the screen in the middle, cross and keys at its sides
  const l = lying(d), body = (o, dy) => l.form('-27,-17.6! 27,-17.6! 34,-15.6 38,-9.6 39,0 38,9.6 34,15.6 27,17.6! -27,17.6! -34,15.6 -38,9.6 -39,0 -38,-9.6 -34,-15.6', o, dy), L = own(d);
  body({ fill: c.shade, line: BK, lw: 2.8 }, 5.4); body({ fill: c.base, line: BK, lw: 2.6, inside: () => { l.fill('28,-24! 34,-6 30,10 20,15! 20,24! 46,24! 46,-24!', c.shade); l.ink('-35,-6:0.6 -32,-12.6:2 -26,-14.6:0.8', c.light); } });
  l.form('-17,-14! 17,-14! 18.4,-12 18.4,12 17,14! -17,14! -18.4,12 -18.4,-12', { fill: dark, line: BK, lw: 1.8 }); l.form('-13.6,-10! 13.6,-10! 13.6,9! -13.6,9!', { fill: K.mixHex(s.base, '#d8e8a0', 0.62), line: s.dark, lw: 1.2, inside: () => { l.fill('-18,3! -8,-1 0,5 8,0 18,4! 18,14! -18,14!', K.mixHex(s.base, '#d8e8a0', 0.25)); l.fill('-12,-12! -4,-12! -11,11! -19,11!', K.mixHex(s.base, '#ffffff', 0.86)); } });
  const p = 27.6 * L, a = 2.6, b = 7; l.form(`${p - b},${-a}! ${p - a},${-a}! ${p - a},${-b * 1.25}! ${p + a},${-b * 1.25}! ${p + a},${-a}! ${p + b},${-a}! ${p + b},${a}! ${p + a},${a}! ${p + a},${b * 1.25}! ${p - a},${b * 1.25}! ${p - a},${a}! ${p - b},${a}!`, { fill: '#4b4a57', line: BK, lw: 1.3 });
  for (const [x, y] of [[-24.6, 5.4], [-31, -5]]) { l.dots([[x * L, y, 4.3]], BK); l.dots([[x * L, y - 1, 2.9]], k.base); l.dots([[x * L - 0.8, y - 2.2, 0.9]], k.light); } } });

item({ kind: 'thing', sort: 'console', id: 'pad', name: '遊戲手把', colours: ['#efeaf4', '#8a6fd1', '#4a4658'], names: ['手把', '燈光', '按鍵'], front(d) { const [c, g, k] = d.c, L = own(d);
  const shape = '-22,-14 -12,-13.6 0,-12.4 12,-13.6 22,-14 30,-11.4 35.4,-3 38.4,8 37,16.4 31,18.4 25,14 19,8 10,6.6 0,6.8 -10,6.6 -19,8 -25,14 -31,18.4 -37,16.4 -38.4,8 -35.4,-3 -30,-11.4';
  if (d.hold === 'up') { for (const x of [-1, 1]) d.put(0, 0, { sx: x }, () => { d.form('12,-12! 14,-19 21,-21 28,-18.4 32,-9! 24,-11 18,-12', { fill: k.base, line: BK, lw: 2.3, inside: () => d.ink('16.6,-16.4:0.6 21.4,-18:1.6 26,-16:0.6', k.light) }); }); d.form(shape, { fill: c.base, line: BK, lw: 2.8, inside: () => { d.fill('-42,8! -26,6 -14,0 0,2 14,0 26,4 42,-2! 42,24! -42,24!', c.shade); d.ink('-26,-9.6:0.8 -10,-10:2 6,-9.4:0.8', c.light); d.form('-8,-7! 8,-7! 6,1! -6,1!', { fill: g.base, line: g.line, lw: 1.5, inside: () => d.fill('-10,-2! 10,-3! 10,4! -10,4!', g.shade) }); } }); return; }
  d.put(-1, -1, { sy: 0.86, rot: 0.05 }, () => { d.put(0, 5, {}, () => d.form(shape, { fill: c.shade, line: BK, lw: 2.8 })); d.form(shape, { fill: c.base, line: BK, lw: 2.6, inside: () => { d.fill('42,-18! 31,-6 33,8 29,22! 44,22!', c.shade); d.fill('-14,12! 0,3.4 14,12!', c.shade); d.ink('-30,-6:0.6 -26,-10:2.2 -18,-11:0.6', c.light); } });
    d.form('-8.6,-11! 8.6,-11! 6.6,-3.4! -6.6,-3.4!', { fill: g.base, line: BK, lw: 1.7, inside: () => { d.fill('-10,-6! 10,-7! 10,0! -10,0!', g.shade); d.ink('-6,-9.4:0.6 0,-9.6:1.4', g.light); } });
    for (const x of [-9, 9]) { d.dots([[x, 2.4, 4.7, 4.3]], BK); d.dots([[x, 1.5, 3.3, 2.9]], k.base); d.dots([[x - 0.8, 0.5, 1.3, 0.9]], k.light); }
    const p = 19.4 * L; d.form(`${p - 5.6},-6! ${p - 1.8},-6! ${p - 1.8},-9.8! ${p + 1.8},-9.8! ${p + 1.8},-6! ${p + 5.6},-6! ${p + 5.6},-2.4! ${p + 1.8},-2.4! ${p + 1.8},1.4! ${p - 1.8},1.4! ${p - 1.8},-2.4! ${p - 5.6},-2.4!`, { fill: k.base, line: BK, lw: 0.9 });
    const q = -19.6 * L; [[0, -8.6, '#ffd34f'], [4.6, -4.2, '#ff7f86'], [0, 0.2, '#6fc8a4'], [-4.6, -4.2, '#6bb1ea']].forEach(([x, y, col]) => { d.dots([[q + x, y, 2.6]], BK); d.dots([[q + x, y - 0.3, 1.7]], col); }); }); } });

// ---------- books: open, a hand at each side below; the pages are towards us ----------
const COVER = '0,9! -14,4 -30,4 -44,8! -47,10.6! -38,-15! -34,-18! -20,-20.6 -8,-19 0,-14! 8,-19 20,-20.6 34,-18! 38,-15! 47,10.6! 44,8! 30,4 14,4!', PAGES = '0,8! -14,2 -30,1.6 -42.6,5! -34.6,-16! -20,-20 -8,-18.6 0,-13! 8,-18.6 20,-20 34.6,-16! 42.6,5! 30,1.6 14,2!', FRONT = '-41,9.6! -30,5.6 -14,6.4 0,12! 14,6.4 30,5.6 41,9.6! 41.6,13.4! 30,10 14,11 0,16.4! -14,11 -30,10 -41.6,13.4!';
// a place on the right page (x 0..1 from the fold outwards, y 0..1 downwards); the left page is the same with s -1
const pg = (s, x, y) => { const top = -13 + (-19.4 + 13) * Math.sin(Math.min(1, x * 1.7) * Math.PI / 2) + Math.max(0, x - 0.58) * 7.6, bot = 8 - 6.4 * Math.sin(Math.min(1, x * 1.6) * Math.PI / 2) + Math.max(0, x - 0.62) * 8.4; const X = x * (34.6 + 8 * y); return [s * X, top + (bot - top) * y]; }, on = (s, pts) => pts.map(([x, y, e = '']) => { const [a, b] = pg(s, x, y); return `${a.toFixed(2)},${b.toFixed(2)}${e}`; }).join(' ');
const row = (d, s, y, a, b, c, w = 1.3) => d.ink(on(s, [[a, y, `:${w * 0.7}`], [(a + b) / 2, y, `:${w}`], [b, y, `:${w * 0.6}`]]), c);

item({ kind: 'thing', sort: 'book', id: 'novel', name: '小說', colours: ['#3e5a8c', '#f4e8cf', '#d9a441'], names: ['封面', '書頁', '書籤'], front(d) { const [c, p, m] = d.c;
  d.form(COVER, { fill: c.base, line: BK, lw: 2.8 }); for (const x of [-1, 1]) d.put(0, 0, { sx: x }, () => d.form('47,10.6! 44.6,3.6! 37.4,5.6! 40,8.4!', { fill: m.base, line: BK, lw: 1.4 }));
  d.form('0,10! -14,4.6 -30,4.2 -43.6,7.4! -42.6,3! 0,6! 42.6,3! 43.6,7.4! 30,4.2 14,4.6!', { fill: p.shade, line: BK, lw: 2 }); d.form(PAGES, { fill: p.base, line: BK, lw: 2.1, inside: () => { d.fill('0,-14! -7,-17! -8,3! 0,9! 6,3.6! 3,-15!', p.shade); d.fill('34,-20! 31,-8 38,8! 48,8! 40,-20!', K.mixHex(p.base, p.shade, 0.5)); } });
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) row(d, s, 0.2 + i * 0.145, 0.24, i === 4 ? (s < 0 ? 0.6 : 0.5) : 0.86, p.soft);
  d.ink('0,-13:1.2 0,8:2', p.line); d.form(FRONT, { fill: c.base, line: BK, lw: 2.2, inside: () => d.fill('-44,11! 0,14 44,9.6! 44,18! -44,18!', c.shade) });
  // the ribbon that keeps the place
  d.form('1,-14! 6,-15! 7.4,4 9.6,20! 12.4,29.6! 8,27! 4.6,31! 4.4,20 3,6!', { fill: m.base, line: BK, lw: 1.9, inside: () => d.fill('5.4,-16! 7,8 8.6,32! 16,32! 10,-16!', m.shade) }); } });

item({ kind: 'thing', sort: 'book', id: 'picture', name: '繪本', colours: ['#f08a6c', '#fffdf6', '#9fd3ea'], names: ['封面', '書頁', '圖畫'], front(d) { const [c, p, s] = d.c; d.put(0, -2, { size: 1.07 }, () => {
  d.form(COVER, { fill: c.base, line: BK, lw: 2.7 }); d.form(PAGES, { fill: p.base, line: BK, lw: 2, inside: () => {
    d.steady(0, () => { // one picture over both pages: sky, hills, a little house, the sun
      for (const k of [-1, 1]) d.clip(on(k, [[0.05, 0.12, '!'], [0.5, 0.1], [0.93, 0.1, '!'], [0.93, 0.86, '!'], [0.5, 0.84], [0.05, 0.88, '!']]), () => { d.fill('-60,-30! 60,-30! 60,20! -60,20!', s.base); const g = K.mixHex('#8cc56e', s.base, 0.12), g2 = K.mixHex('#6aa95c', s.base, 0.1);
        d.dots([[-22, -12.4, 5.6]], '#ffd95e'); d.dots([[14, -13, 4.6, 2.4], [19, -14.4, 4.4, 2.8], [23.6, -12.8, 4.2, 2.2]], '#ffffff'); d.fill('-60,-2! -34,-8 -14,-2 0,2! 0,20! -60,20!', g2); d.fill('-60,3! -30,-3 -6,4 14,-6 34,-7 60,0! 60,20! -60,20!', g);
        d.form('17,-4.6! 28,-5.4! 29,2.4! 17.6,2.6!', { fill: '#fff3df', line: '#6b4a44', lw: 1.1 }); d.form('14.6,-4.4! 22,-10.6! 30.4,-5.4!', { fill: '#e8695c', line: '#6b4a44', lw: 1.1 }); d.fill('21,-2.4! 24.4,-2.6! 24.8,2.4! 21.2,2.6!', '#8a5a44');
        d.dots([[-27, -1.6, 2.6, 3.4], [-31, 0, 2.2, 3]], '#4f8f55'); d.dots([[-14, 1.4, 1.3], [-9.6, 3.6, 1.2], [9, -0.4, 1.3]], '#ffb0c4'); }); });
    d.alpha(0.55, () => d.fill('0,-14! -4.6,-16! -5,5! 0,9! 4,4.6! 2.6,-15!', p.shade)); } });
  d.ink('0,-13:1.2 0,8:2', p.line); d.form(FRONT, { fill: c.base, line: BK, lw: 2.2, inside: () => d.fill('-44,11! 0,14 44,9.6! 44,18! -44,18!', c.shade) }); }); } });

item({ kind: 'thing', sort: 'book', id: 'notebook', name: '筆記本', colours: ['#7ab8a8', '#ffffff', '#f2b33d'], names: ['封面', '紙', '鉛筆'], front(d) { const [c, p, m] = d.c;
  const flat = '-44,8! -36,-16.6! -33,-18.4! 0,-17 33,-18.4! 36,-16.6! 44,8! 42,10.6! 0,12.6 -42,10.6!'; d.form(flat, { fill: c.base, line: BK, lw: 2.8 });
  // tabs that stick out at the side
  d.steady(0, () => { for (const [y, col] of [[-13, '#ff8f8f'], [-7.4, '#ffd25e'], [-1.8, '#8fc7f0']]) { const x = 36.4 + (y + 16) * 0.32; d.form(`${x - 4},${y - 2}! ${x + 5},${y - 2}! ${x + 5.8},${y + 2}! ${x - 4},${y + 2}!`, { fill: col, line: BK, lw: 1.5 }); } });
  d.form('0,8! -20,8.4 -40.4,6.4! -33,-15.4! -16,-16 0,-14.6! 16,-16 33,-15.4! 40.4,6.4! 20,8.4!', { fill: p.base, line: BK, lw: 2, inside: () => { d.fill('-5,-18! 4,-18! 5,12! -6,12!', p.shade); d.fill('32,-18! 27,-6 33,12! 46,12! 40,-18!', p.shade); } });
  d.steady(0, () => { const blue = K.mixHex(p.soft, '#7fa6d8', 0.6); for (let i = 0; i < 5; i++) { const y = -10.6 + i * 3.7, w = 31.4 + (y + 15) * 0.32; d.ink(`-7,${y + 0.4}:0.8 ${-w * 0.6},${y + 0.2}:1.1 ${-w + 4},${y - 0.4}:0.8`, blue); }
    d.ink('-28,-11:0.6 -24,-12:1.5 -20,-10.6:1.4 -14,-11.6:0.6', p.line); d.ink('-29,-3.6:0.6 -24,-4.6:1.4 -18,-3:1.4 -12,-4:0.6', p.line);
    // a small drawing: a star and a heart
    d.form('17,-12! 18.8,-8.4! 22.8,-8! 19.8,-5.2! 20.6,-1.4! 17,-3.4! 13.4,-1.4! 14.2,-5.2! 11.2,-8! 15.2,-8.4!', { fill: '#ffe08a', line: '#a2742c', lw: 1.2 }); d.ink('10,3.4:0.6 16,2.6:1.3 22,3.8:1.3 29,2.8:0.6', p.line); });
  for (let i = 0; i < 6; i++) { const y = -13 + i * 3.9; d.ink(`-4.4,${y + 0.6}:1.2 -2.6,${y - 1.8}:2 2.6,${y - 1.8}:2 4.4,${y + 0.6}:1.2`, BK); d.ink(`-2.4,${y - 1.9}:0.8 2.4,${y - 1.9}:0.8`, '#dfe3ea'); }
  // the pencil lies across
  d.steady(4, () => d.put(8, 3.2, { rot: -0.34 }, () => { d.form('-15,-2.5! 9,-2.5! 15.4,0! 9,2.5! -15,2.5! -17.6,1.8 -17.6,-1.8', { fill: m.base, line: BK, lw: 1.9, inside: () => { d.fill('-12,0.6! 9,0.6! 9,4! -12,4!', m.shade); d.fill('-20,-4! -13.6,-4! -13.6,4! -20,4!', '#ff9fae'); d.fill('8.4,-4! 17,-4! 17,4! 8.4,4!', '#f6dcb8'); d.fill('12.6,-3! 17,-3! 17,3! 12.6,3!', BK); } }); })); } });

item({ kind: 'thing', sort: 'book', id: 'tablet', name: '平板電腦', colours: ['#565b6b', '#bfe3f5', '#ff9f6e'], names: ['外框', '畫面', '重點色'], front(d) { const [c, s, a] = d.c, T = '-34,-19! 34,-19! 37,-17 43.4,8 41,11.4! -41,11.4! -43.4,8 -37,-17';
  d.put(0, 5.4, {}, () => d.form(T, { fill: K.mixHex(c.base, c.light, 0.3), line: BK, lw: 2.6 })); d.form(T, { fill: c.base, line: BK, lw: 2.6, inside: () => d.ink('-33,-17.2:0.8 0,-17.6:1.4 33,-17.2:0.8', c.light) });
  d.form('-31.6,-14.8! 31.6,-14.8! 37.4,7.4! -37.4,7.4!', { fill: K.mixHex(s.base, '#ffffff', 0.55), line: BK, lw: 1.7, inside: () => d.steady(0, () => {
    d.fill('-40,-16! 40,-16! 40,-10.4! -40,-10.4!', s.shade); d.dots([[-28, -12.6, 1.2], [-24, -12.6, 1.2], [-20, -12.6, 1.2]], '#ffffff'); d.form('-13,-13.8! 25,-13.8! 25.6,-11.4! -13,-11.4!', { fill: '#ffffff' });
    d.form('-30,-7.6! -9,-7.6! -9.8,4.6! -33,4.6!', { fill: s.base, line: s.line, lw: 1.1, inside: () => { d.dots([[-14.6, -4.4, 2]], '#ffd95e'); d.fill('-36,2! -26,-4! -20,0.6! -16,-2! -8,3! -8,8! -36,8!', '#7fbf78'); } });
    for (const [y, w] of [[-6.6, 30], [-3.4, 32.6], [-0.2, 27], [3.2, 34]]) d.ink(`-4.6,${y}:1.7 ${w * 0.4},${y}:1.7 ${w - 3},${y}:1.7`, y === -6.6 ? a.base : s.soft); d.alpha(0.5, () => d.fill('14,-16! 24,-16! 12,9! 0,9!', '#ffffff')); }) }); } });

// ---------- magnifiers: the fist lies round (0,0); the glass stands clear above it, the end of the handle comes out below ----------
// they lean outwards, so that the face does not lie on the glass. `over` is what lies before the fist and the wrist.
const lean = (d, f) => d.put(0, 0, { rot: -0.27 }, f);
const glass = (d, path, l) => d.form(path, { fill: l.base, line: BK, lw: 1.8, inside: () => { d.fill('-26,-36! -8,-30 8,-35 24,-46! 24,-14! -26,-14!', K.mixHex(l.base, l.shade, 0.5)); d.fill('-13,-30! 5,-62! 11,-62! -7,-28!', '#ffffff'); d.fill('-3.4,-28! 14,-58! 16.6,-58! -0.4,-28!', '#ffffff'); } });
const stick = (d, c, end) => { d.form('-3.6,-26! 3.6,-26! 4,-8 4.6,6 5,20! -5,20! -4.6,6 -4,-8', { fill: c.base, line: BK, lw: 2.4, inside: () => { d.fill('1,-30! 9,-30! 9,24! 0.8,24!', c.shade); d.ink('-1.8,-22:0.5 -2,-12:1.4 -2.2,0:0.5', c.light); } }); void end; };
item({ kind: 'thing', sort: 'magnifier', id: 'cat-glass', name: '貓耳放大鏡', colours: ['#f7a8b8', '#fff4ec', '#c9e9fa'], names: ['鏡框', '握把', '鏡片'], front(d) { const [c, h, l] = d.c; lean(d, () => { stick(d, h);
  d.g.translate(0, -13); d.form('-20,-38! -19.6,-56! -5,-50! 5,-50! 19.6,-56! 20,-38 20.4,-31 17,-21 9,-14 0,-12 -9,-14 -17,-21 -20.4,-31', { fill: c.base, line: BK, lw: 2.7, inside: () => { d.fill('24,-58! 14,-46! 17,-32 11,-18 -4,-13! 0,-8! 24,-10!', c.shade); for (const x of [-1, 1]) d.fill(`${x * 17},-51! ${x * 16.6},-45! ${x * 10.6},-48.6!`, K.mixHex(c.base, '#ffffff', 0.6)); d.ink('-17.4,-36:0.6 -16.8,-26:2 -11,-19:0.6', c.light); } });
  d.g.save(); d.g.translate(0, 11); glass(d, '0,-58.4 10,-54.4 14.6,-44 10,-33.6 0,-29.4 -10,-33.6 -14.6,-44 -10,-54.4', l); d.g.restore(); d.form('-5,-15.6! 5,-15.6! 5,-10.2! -5,-10.2!', { fill: c.base, line: BK, lw: 2 }); }); },
  over(d) { const [c, h] = d.c; lean(d, () => { d.form('-4.8,11.6! 4.8,11.6! 5.8,20 4,25.4 0,27 -4,25.4 -5.8,20', { fill: h.base, line: BK, lw: 2.4, inside: () => { d.fill('1.6,8! 9,8! 9,30! 1,30!', h.shade); d.dots([[0, 21.6, 2.3, 1.9], [-2.9, 18.2, 1, 1.2], [0, 17, 1, 1.2], [2.9, 18.2, 1, 1.2]], c.base); } }); }); } });
item({ kind: 'thing', sort: 'magnifier', id: 'heart-glass', name: '愛心放大鏡', colours: ['#c94f62', '#e6b65a', '#c9e9fa'], names: ['鏡框', '握把', '鏡片'], front(d) { const [c, h, l] = d.c; lean(d, () => { stick(d, h);
  d.g.translate(0, -15); d.form('0,-7.6! -15,-20 -22.6,-32 -22,-44 -14.4,-52 -5.4,-51.4 0,-44.6! 5.4,-51.4 14.4,-52 22,-44 22.6,-32 15,-20', { fill: c.base, line: BK, lw: 2.8, inside: () => { d.fill('26,-54! 18,-46 18,-34 11,-21 -2,-8! 4,-2! 30,-18!', c.shade); d.ink('-19.6,-36:0.6 -19,-44:2 -12.4,-49.4:0.6', c.light); } });
  d.g.save(); d.g.translate(0, 9); glass(d, '0,-25! -11.2,-34.6 -17,-43 -17,-51.4 -12,-55.6 -5,-54.4 0,-47! 5,-54.4 12,-55.6 17,-51.4 17,-43 11.2,-34.6', l); d.g.restore(); d.form('-4.6,-12.6! 4.6,-12.6! 4.8,-7.4! -4.8,-7.4!', { fill: h.base, line: BK, lw: 1.9 }); }); },
  over(d) { const [, h] = d.c; lean(d, () => d.form('-4.6,11.6! 4.6,11.6! 5.6,19 4.4,24 0,27.6 -4.4,24 -5.6,19', { fill: h.base, line: BK, lw: 2.4, inside: () => { d.fill('1.2,8! 9,8! 9,30! 0.6,30!', h.shade); d.inks(['-6,16:1.2 6,17:1.2', '-6,20.6:1.2 6,21.6:1.2'], h.line); } })); } });
