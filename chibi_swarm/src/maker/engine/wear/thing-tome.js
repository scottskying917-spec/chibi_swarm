// The thick book that is carried closed before the breast (sort 'tome', gesture 抱著書): its cover to us, its pages to the right. Written round its middle, 46 wide and 62 high.
import { K, BK } from '../kit.js';
import { item } from '../figure.js';

/** The fingers that lie over the lower edge of the cover: the hand itself is behind the book. */
const fingers = (d) => { const s = d.skin; for (const [x, y, r] of [[-19.6, 24.6, -0.1], [-19, 18.4, -0.06], [-19.6, 12.2, 0], [-21, 6.2, 0.08]]) d.put(x, y, { rot: r }, () => d.form('-9,-3.4! 2,-3.7 7.4,-3 9.2,0 7.4,3.2 2,3.7 -9,3.4!', { fill: s.base, line: BK, lw: 2, edge: '-6,-3.6 2,-3.7 7.4,-3 9.2,0 7.4,3.2 2,3.7 -6,3.6', inside: () => d.fill('-10,1! 2,1.4 8,0.4 10,5! -10,5!', s.shade) })); };
const book = (d, [c, o, p], emblem) => {
  // the block of pages behind, then the cover over it
  d.form('-20,-29! 23,-33! 29.6,-26.6! 29.6,24.6! 23.6,29.6! -20,32!', { fill: c.shade, line: BK, lw: 2.6, join: 'miter' });
  d.form('-18,-28.6! 22,-32! 26.6,-27! 26.6,23.6! 20,28!', { fill: p.base, line: BK, lw: 1.8, join: 'miter', inside: () => { d.fill('21,-24! 30,-29! 30,32! 21,32!', p.shade); d.inks(['22.4,-23:0.5 22.8,0:1 22.4,26:0.5', '24.6,-25:0.5 25,0:1 24.6,24:0.5', '-10,-28.6:0.5 6,-30:1 21,-30.6:0.5'], p.line); } });
  d.form('-24.6,-26! -22,-28.4! 18.4,-26.8! 20.6,-24.6! 20.6,28.4! 18,31! -22,32.6! -24.6,30!', { fill: c.base, line: BK, lw: 2.6, join: 'miter', inside: () => { d.fill('-28,-32! -17.4,-32! -17.4,36! -28,36!', c.shade); d.fill('10,40! 24,-6! 24,40!', c.shade); d.ink('-15.6,-25.4:0.6 0,-25:1.8 16,-24.2:0.6', c.light); } });
  d.line([[-17.2, -27], [-17.2, 31]], c.line, 1.4); d.edge('-13.6,-22! 16.4,-21! 16.4,25.6! -13.6,27!', o.base, 1.5, { closed: true, live: 0 });
  for (const [x, y, a] of [[-13.6, -22, 0], [16.4, -21, 1], [16.4, 25.6, 2], [-13.6, 27, 3]]) d.put(x, y, { rot: a * Math.PI / 2 }, () => d.fill('0,0! 5.4,0! 0,5.4!', o.base));
  d.put(1.4, 2, {}, () => emblem(o)); d.inks(['-23,-18:1.6 -18,-18:1.6', '-23,22:1.6 -18,22:1.6'], o.base); fingers(d); };
item({ kind: 'thing', id: 'tome', sort: 'tome', name: '厚精裝書', colours: ['#5b372c', '#e59a4c', '#fbf1dc'], names: ['封面', '花紋', '書頁'], front(d) { book(d, d.c, (o) => { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 8 : 10.4; d.g.save(); d.g.rotate(a); d.ink(`0,-2.6:1.1 0,${-r}:1.5`, o.base); if (i % 2 === 0) d.dots([[0, -r - 0.8, 1.5]], o.base); d.g.restore(); } d.dots([[0, 0, 3.4]], o.base); d.dots([[0, 0, 1.6]], d.c[0].base); }); } });
item({ kind: 'thing', id: 'spells', sort: 'tome', name: '星月魔法書', colours: ['#3d3a78', '#f2cf6a', '#fbf3e2'], names: ['封面', '星月', '書頁'], front(d) { book(d, d.c, (o) => { d.steady(0, () => { d.fill('3.6,-10! -4,-9 -9,-3 -8,4 -2,9 5,8! -0.6,5 -2.6,0 -1,-6!', o.base); d.fill('5.6,-6.6! 7,-3 10.6,-2.6! 7.8,-0.2 8.6,3.4! 5.4,1.4 2.4,3.2! 3.2,-0.4 0.8,-2.8! 4.2,-3!', o.base); }); }); } });

// ---------- the same thick book held up open while reading: we see its covers and the back (sort 'upright') ----------
// Written round its middle, 118 wide and 88 high; the hands take it at both sides, at about (-52,6) and (57,4).
const upright = (d, [c, o, p], emblem) => {
  // the pages that look out above the covers, falling to the middle
  d.form('-60,-43! -50,-46.6 -34,-46 -20,-38.6 -8,-26.6! 4,-37 22,-43.6 40,-46.4 57,-43.6! 58,-30! 2,-8! -56,-28!', { fill: p.base, line: BK, lw: 2.5, inside: () => { d.fill('-22,-40! -8,-27! -6,-8! 8,-14! -24,-14!', p.shade); d.inks(['-55,-40.6:0.5 -36,-41.6:1.2 -20,-33.6:1.2 -10,-23:0.5', '53,-41:0.5 34,-41.6:1.2 14,-35:1.2 0,-23.4:0.5', '-56,-37:0.5 -38,-37.4:1 -22,-29.6:1 -13,-20:0.4', '54,-37.4:0.5 36,-37:1 18,-31:1 4,-20:0.4'], p.line); } });
  const lid = (q, inside) => d.form(q, { fill: c.base, line: BK, lw: 2.8, join: 'round', inside });
  lid('-61,-41! -58,-43! -13,-24! -12,42! -16,42! -47,24! -49.6,20!', () => { d.fill('-64,18! -44,12! -10,30! -10,50! -50,40!', c.shade); d.fill('-24,-40! -8,-40! -8,50! -19,50! -20,20!', c.shade); d.ink('-55,-36.6:0.6 -40,-31:2 -26,-25:0.6', c.light); });
  lid('62,-41! 59,-43.4! 2,-23! 3,43! 7,42.6! 66,20.4! 67.4,16.6!', () => { d.fill('0,30! 34,18 70,2! 76,30! 6,56!', c.shade); d.fill('54,-50! 74,-50! 74,30! 61,28!', c.shade); d.ink('12,-22.4:0.6 30,-29:2.1 48,-35:0.6', c.light); });
  // the back of the book with its raised bands
  lid('-14,-25! -5,-21.6 4,-24.6! 5.4,42.6! -4,46.4 -13,42.6!', () => { d.fill('0,-30! 10,-30! 10,50! 1,50!', c.shade); for (const y of [-14, -8, 26, 32]) d.ink(`-14,${y - 1}:1.5 -4.6,${y + 2.4}:1.5 5.4,${y - 1}:1.5`, o.base); d.ink('-10.6,-18:0.4 -10.4,4:1.7 -10,22:0.4', c.light); });
  // the gilt frame on both lids, following their slant
  d.edge('-52.6,-33.6! -19.4,-19.4! -18.6,32.6! -42,19.4!', o.base, 1.5, { closed: true, live: 0 }); d.edge('55,-34.6! 9.6,-18.4! 10.6,34.4! 59.4,15.4!', o.base, 1.5, { closed: true, live: 0 });
  d.fill('-52.6,-33.6! -46,-30.8! -50.6,-26.6!', o.base); d.fill('-19.4,-19.4! -25,-21.8! -19.3,-14!', o.base); d.fill('55,-34.6! 48,-32! 55.7,-27.6!', o.base); d.fill('59.4,15.4! 58.7,8.4! 52.6,18!', o.base); d.fill('10.6,34.4! 10.5,27.4! 17.2,31.8!', o.base);
  d.g.save(); d.g.transform(1, -0.36, 0.03, 1, 34, -1); emblem(o); d.g.restore(); d.put(-4.6, 9, { size: 0.42 }, () => emblem(o)); };
const sun = (d, o) => { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 9 : 12.4; d.g.save(); d.g.rotate(a); d.ink(`0,-3:1.2 0,${-r}:1.7`, o.base); if (i % 2 === 0) d.dots([[0, -r - 1, 1.7]], o.base); d.g.restore(); } d.dots([[0, 0, 4]], o.base); d.dots([[0, 0, 1.9]], d.c[0].base); };
item({ kind: 'thing', id: 'folio', sort: 'upright', name: '立起來的厚書', colours: ['#5b372c', '#e59a4c', '#fbf1dc'], names: ['封面', '花紋', '書頁'], front(d) { upright(d, d.c, (o) => sun(d, o)); } });
