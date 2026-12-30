// What is worn in the face: glasses, plaster, freckles, patch ... Written for dl; the eyes are at (95,139) and (183.6,139), the middle between them at 139.3.
// A thing on one side of the face says side: true; the person chooses the character's left or right. Here it is drawn for the side turned to us (near) and laid on the other when it is the far one.
import { K, BK } from '../kit.js';
import { FACE } from '../face.js';
import { item } from '../figure.js';
const AXIS = 139.3;
const isNear = (d, id) => { const p = d.look.face.find((x) => x.id === id); return ((p?.side || 'left') === 'left') !== !!d.turned; };
const over = (d, id, f) => { d.g.save(); const near = isNear(d, id); if (!near) { d.g.translate(2 * AXIS, 0); d.g.scale(-1, 1); } f(near); d.g.restore(); };
// a frame of metal or horn: black, the colour in it, a gleam
// with the side hair behind the ear nothing covers the arm of the glasses
const tucked = (d) => d.look.hair?.side?.id === 'tucked';
const oval = (x, y, a, b, from = 0, to = 2 * Math.PI, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = from + (to - from) * i / n; return [x + Math.cos(t) * a, y + Math.sin(t) * b]; });
// the glass: it colours what is behind it and leaves the black of the eyes black. Before eyes that are a mere spiral it is quite clear (d.reels): nothing but skin is seen between the turns.
const lensOf = (d, f) => { if (d.reels) return; d.g.save(); d.g.globalCompositeOperation = 'multiply'; d.g.globalAlpha *= 0.4; f(); d.g.restore(); };
const HAIR = '32,150! 31.4,120 36.4,92 46.6,64 62,40 80,23 100,11.4 122,5 146,3.6 170,4.8 194,11 216,22 235,38 249,58 257,80 261,106 261.6,132! 250,190! 40,190!';
// a chain of beads, big enough to be counted
const beads = (d, run, c, r = 2.5, step = 5.8) => { const v = [], L = run.at(-1).l, n = Math.round(L / step); for (let i = 0; i <= n; i++) v.push(run.reduce((a, b) => Math.abs(b.l - L * i / n) < Math.abs(a.l - L * i / n) ? b : a)); d.dots(v.map((q) => [q.x, q.y, r + 1.4]), BK); d.dots(v.map((q) => [q.x, q.y, r]), c.base); d.dots(v.map((q) => [q.x - 0.7, q.y - 0.8, 0.8]), c.light); };
const wire = (d, v, c, w = 3) => { d.line(v, BK, w + 3.2); }, wire2 = (d, v, c, w = 3) => { d.line(v, c.base, w); };
const glint = (d, x, y, k = 1) => { if (!d.reels) d.alpha(0.5, () => { d.fill(`${x - 17 * k},${y - 2 * k}! ${x - 5 * k},${y - 19 * k}! ${x + 1.6 * k},${y - 19.6 * k}! ${x - 14 * k},${y + 5 * k}!`, '#ffffff'); d.fill(`${x - 11.6 * k},${y + 7.6 * k}! ${x + 6.4 * k},${y - 18.6 * k}! ${x + 9 * k},${y - 18 * k}! ${x - 9 * k},${y + 9.6 * k}!`, '#ffffff'); }); };

item({ kind: 'face', id: 'round-glasses', name: '圓框眼鏡', colours: ['#c98a3c', '#e6f4f8'], names: ['鏡框', '鏡片'],
  under(d) { const c = d.c[0], t = [[214, 134], [230, 134.6], [243, 134.2]]; wire(d, t, c, 2.6); wire2(d, t, c, 2.6); },
  front(d) { if (tucked(d)) this.under(d); const [c, l] = d.c, L = oval(94.6, 141, 32.4, 29.6), R = oval(184, 141, 32.4, 29.6), bridge = [[126, 135], [130.4, 131.4], [136, 129.6], [142.6, 129.6], [148.2, 131.4], [152.4, 135]];
    lensOf(d, () => d.dots([[94.6, 141, 31, 28], [184, 141, 31, 28]], l.base)); glint(d, 94.6, 141); glint(d, 184, 141);
    const lugs = [[[62, 133], [56.4, 132]], [[216.4, 133], [222.4, 132]]]; for (const v of [...lugs, bridge, L, R]) wire(d, v, c); for (const v of [...lugs, bridge, L, R]) wire2(d, v, c);
    for (const x of [94.6, 184]) { d.line(oval(x, 141, 32.4, 29.6, 0.15, 1.5, 16), c.shade, 3); d.line(oval(x, 141, 32.8, 30, 3.5, 4.5, 12), c.light, 1.7); } } });
item({ kind: 'face', id: 'square-glasses', name: '方框眼鏡', colours: ['#3b3f63', '#e2edff'], names: ['鏡框', '鏡片'],
  under(d) { const c = d.c[0], t = [[214, 126], [230, 128.4], [243, 129.8]]; wire(d, t, c, 3.6); wire2(d, t, c, 3.6); },
  front(d) { if (tucked(d)) this.under(d); const [c, l] = d.c, lens = '62.4,121! 64,116.6 70,115.6 95,115 120,115.8 125.4,117.6 127,122! 125.4,144 121.4,157.4 115,164.4 105,166.4 88,166.4 76.4,164 69,156.4 64.4,142', other = (s) => { d.g.save(); d.g.translate(2 * AXIS, 0); d.g.scale(-1, 1); s(); d.g.restore(); };
    const one = () => { lensOf(d, () => d.fill(lens, l.base)); }, rim = () => { d.edge(lens, BK, 5.9, { closed: true, live: 0.05 }); }, rim2 = () => { d.edge(lens, c.base, 2.8, { closed: true, live: 0 }); d.ink('125,146:0.6 121,157.6:2.6 114.6,164:3 104,166.4:3 90,166.4:1', c.shade); };
    one(); other(one); glint(d, 94, 141); glint(d, 184, 141);
    const bridge = [[125, 125], [132, 121.8], [139.3, 120.8], [146.6, 121.8], [153.6, 125]]; d.line(bridge, BK, 7.4); rim(); other(rim); d.line(bridge, c.base, 4);
    rim2(); other(rim2); const bar = '61.6,122! 62.6,114.6 68,112.6 95,111.8 120,112.6 126.6,114.8 128.2,121.8! 122,118.8 95,118.2 68,119!'; for (const f of [(s) => s(), other]) f(() => d.form(bar, { fill: c.base, line: BK, lw: 2, inside: () => { d.fill('60,119! 95,116.2 130,119! 130,126! 60,126!', c.shade); } })); for (const x of [0, 89]) d.ink(`${70 + x},114.6:0.6 ${84 + x},113.9:1.6 ${100 + x},114:0.6`, c.light); } });
item({ kind: 'face', id: 'freckles', name: '雀斑', colours: ['#c4785a'], names: ['雀斑'],
  under(d) { d.alpha(0.86, () => d.dots([[104, 168, 1.7, 1.5], [111.6, 163.8, 1.9, 1.6], [113, 172.4, 1.6, 1.4], [120.6, 168.4, 1.7, 1.4], [97.6, 171.4, 1.6, 1.4], [174.6, 168, 1.7, 1.5], [167, 163.8, 1.9, 1.6], [165.6, 172.4, 1.6, 1.4], [158, 168.4, 1.7, 1.4], [181, 171.4, 1.6, 1.4], [134.4, 150.4, 1.8, 1.55], [144.2, 149.4, 1.8, 1.55], [139.2, 154.4, 1.6, 1.4]], d.c[0].base)); } });
item({ kind: 'face', id: 'plaster', name: 'OK 繃', side: true, colours: ['#f2b98c', '#ffe6cf'], names: ['貼布', '中間'],
  under(d) { over(d, 'plaster', () => d.put(192, 176, { rot: -0.42 }, () => { const [c, p] = d.c;
    d.form('-15.6,-6.6! 15.6,-6.6! 20,-4 21.4,0 20,4 15.6,6.6! -15.6,6.6! -20,4 -21.4,0 -20,-4', { fill: c.base, line: BK, lw: 2.2, inside: () => { d.fill('-24,2.6! 0,3.6 24,2! 24,9! -24,9!', c.shade); d.ink('-17,-4.4:0.6 -8,-4.8:1.5', c.light); } });
    d.form('-7,-6.4! 7,-6.4! 7,6.4! -7,6.4!', { fill: p.base, line: c.line, lw: 1.3, inside: () => d.fill('-8,3! 8,2.4! 8,8! -8,8!', p.shade) });
    d.dots([[-12.6, -2.2, 0.95], [-16.4, 0.6, 0.95], [-12.4, 2.8, 0.95], [12.6, -2.6, 0.95], [16.4, 0, 0.95], [12.6, 2.4, 0.95]], c.line); })); } });
item({ kind: 'face', id: 'mole', name: '淚痣', side: true, colours: ['#5b3136'], names: ['痣'],
  under(d) { over(d, 'mole', () => { d.dots([[204.4, 163.6, 2.7, 2.6]], d.c[0].base); }); } });
const star = (x, y, r, rot = 0, fat = 0.52) => Array.from({ length: 10 }, (_, i) => { const a = rot - Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * fat : r; return `${(x + Math.cos(a) * q).toFixed(2)},${(y + Math.sin(a) * q).toFixed(2)}!`; }).join(' ');
item({ kind: 'face', id: 'stars', name: '星星貼紙', side: true, colours: ['#ffd34f', '#ff8fb4'], names: ['大星', '小星'],
  under(d) { over(d, 'stars', () => { for (const [x, y, r, a, i] of [[187, 175.4, 11.4, -0.16, 0], [205.4, 165.4, 7.4, 0.3, 1], [168.4, 184, 6, 0.2, 1]]) { const c = d.c[i]; d.form(star(x, y, r, a), { fill: c.base, line: BK, lw: 1.8, join: 'round', inside: () => { d.fill(`${x + r * 0.1},${y - r}! ${x + r * 1.1},${y - r}! ${x + r},${y + r}! ${x - r},${y + r}! ${x + r * 0.1},${y + r * 0.42}!`, c.shade); d.dots([[x - r * 0.28, y - r * 0.2, r * 0.16, r * 0.24, 0.5]], c.light); } }); } }); } });
item({ kind: 'face', id: 'eyepatch', name: '眼罩', side: true, colours: ['#2f2c3a', '#e9b64c'], names: ['眼罩', '圖案'],
  front(d) { d.clip(HAIR, () => over(d, 'eyepatch', () => { const [c, p] = d.c;
    const strap = (s) => { d.inks([s], BK); d.ink(s.replace(/:7/g, ':3.4'), c.base); };
    strap('160,122:7 144,106:7 120,90:7 92,76:7 62,66:7 28,60:7'); strap('206,122:7 222,126.4:7 242,129.4:7 270,131:7');
    d.form('155.6,121.6! 168,114.4 186,112.4 204,115.6 212.6,121.6! 214,136 209.6,151 200.6,162 187.6,167.6! 173.6,162.6 162,151.6 155.8,137', { fill: c.base, line: BK, lw: 2.8, inside: () => { d.fill('214,112! 212,138 202,152 186,159 168,154! 172,170! 220,170! 224,112!', c.shade); d.ink('160,126:0.6 163.4,120.6:2.6 174,116.6:2.8 190,115.4:0.6', c.light); d.ink('166,150:0.5 174,158:1.6 184,162.4:0.5', c.light); } });
    d.steady(184.6, () => { d.form(star(184.6, 139.6, 12.6, 0, 0.56), { fill: p.base, line: p.line, lw: 1.6 }); d.dots([[181, 136.6, 1.7, 2.6, 0.5]], p.light); }); })); } });
item({ kind: 'face', id: 'monocle', name: '單片眼鏡', side: true, colours: ['#e2b04a', '#e6f4f8'], names: ['鏡框', '鏡片'],
  // the chain runs back under the side hair to the ear
  under(d) { over(d, 'monocle', (near) => { const c = d.c[0];
    const chain = K.walk(tucked(d) ? '203.4,163.6 204,172 210,179.6 222,180.6 236,174 246,161' : '203.4,163.6 202.4,172 205.4,180 213,185 225,185 237,177 246,162', 10), hang = () => beads(d, chain, c);
    // on the far side it goes round the cheek
    if (near) hang(); else { d.g.save(); d.g.translate(2 * AXIS, 0); d.g.scale(-1, 1); d.g.clip(K.path(FACE)); d.g.translate(2 * AXIS, 0); d.g.scale(-1, 1); hang(); d.g.restore(); }
    if (near) { const [x, y] = [246.4, tucked(d) ? 159 : 161]; d.dots([[x, y, 4]], BK); d.dots([[x, y, 2.6]], c.base); d.dots([[x - 0.7, y - 0.8, 0.8]], c.light); } }); },
  front(d) { if (tucked(d)) this.under(d); over(d, 'monocle', () => { const [c, l] = d.c, R = oval(184, 141, 31.4, 29.4);
    lensOf(d, () => d.dots([[184, 141, 30, 28]], l.base)); glint(d, 184, 141);
    wire(d, R, c, 3.4); wire2(d, R, c, 3.4); d.line(oval(184, 141, 31.4, 29.4, 0.15, 1.5, 16), c.shade, 3.4); d.line(oval(184, 141, 31.8, 29.8, 3.5, 4.5, 12), c.light, 1.8); d.dots([[204, 164.4, 4.4]], BK); d.dots([[204, 164.4, 2.8]], c.base); d.dots([[203.2, 163.6, 1]], c.light); }); } });

// ---------- from behind (ul): the cheek with the tip of a lash at (18,137), the ear at (86,152) ----------
const sideRim = (d, c, x, y, a, b, w, glass) => { d.fill(glass ? '24,115! 14.6,128 12.6,141 14.6,154 24,167! 24.6,141' : '24,115! 14.6,128 12.6,141 14.6,154 24,167! 22,141', glass ? K.mixHex(d.c[1].base, d.c[1].shade, 0.3) : d.c[1].light); if (glass) { /* the far half of the rim closes the ring */ d.line([[24.4, 120], [25.4, 127], [26, 141], [25.4, 155], [22.6, 167]], BK, 4.2); d.line([[24.4, 120], [25.4, 127], [26, 141], [25.4, 155], [22.6, 167]], c.shade, 1.7); d.ink('20.4,127:0.5 18.8,136:2.4 19.2,145:0.5', '#ffffff'); } /* it runs out thin where the cheek covers it */ const v = oval(x, y, a, b, Math.PI * 0.56, Math.PI * 1.46, 24), t = (k) => v.map(([p, q], i) => ({ x: p + 0.8, y: q, w: (k + 1.6) * Math.min(1, 0.12 + 2.4 * Math.sin(Math.PI * i / 24)) })); K.ink(d.g, t(w + 3), BK); K.ink(d.g, t(w), c.base); };
const ACROSS = '34,36 70,70 116,98 170,118 214,126.4 256,129'; // and on the other side of the head
const TEMPLE = [[26, 131], [38, 132.4], [50, 132.8], [62, 131.6], [74, 128.8], [86, 126.8]]; // where the strap of the eyepatch runs from the patch to the hair
const band = (d, v, c) => { d.line(v, BK, 7); d.line(v, c.base, 3.4); };
const bar = (d, c, v, w) => { d.line(v, BK, w + 3); d.line(v, c.base, w); };
item({ kind: 'face', id: 'round-glasses', rear(d) { const c = d.c[0]; sideRim(d, c, 24, 141, 11.4, 26, 2.6); bar(d, c, [[16, 133], [40, 132], [78, 131], [86, 132], [92, 136]], 2.8); } });
item({ kind: 'face', id: 'square-glasses', rear(d) { d.fill('25,113! 14,118 12.6,140 16.6,157 25,164! 22,140', d.c[1].light); const c = d.c[0], q = (k) => `25,${113}:${k} 16.4,115:${k + 2} 12.6,122:${k + 2.6} 13,144:${k + 2.6} 16.6,157:${k + 1.6} 25,164:${k}`; d.ink(q(5.4), BK); d.ink(q(2.4), c.base); bar(d, c, [[15, 120.6], [40, 123], [78, 129.6], [86, 131.6], [92, 136]], 4); } });
item({ kind: 'face', id: 'freckles', rear(d) { d.alpha(0.86, () => d.dots([[17.4, 158, 1.1, 1.4], [19, 166.6, 1.1, 1.4], [22.4, 162, 1.4, 1.4]], d.c[0].base)); } });
item({ kind: 'face', id: 'plaster', rear(d) { d.put(27, 172, { rot: 0.3, sx: 0.72 }, () => { const [c, p] = d.c; d.form('-13,-6.4! 15,-6.4! 19,-4 20.4,0 19,4 15,6.4! -13,6.4!', { fill: c.base, line: BK, lw: 2.2, inside: () => d.fill('-24,2.6! 24,2! 24,9! -24,9!', c.shade) }); d.form('-7,-6! 6,-6! 6,6! -7,6!', { fill: p.base, line: c.line, lw: 1.3 }); d.dots([[11, -2.4, 1], [15, 0, 1], [11, 2.6, 1]], c.line); }); } });
item({ kind: 'face', id: 'mole', rear(d) { d.dots([[23.4, 154.6, 1.9, 2.2]], d.c[0].base); } });
item({ kind: 'face', id: 'stars', rear(d) { for (const [x, y, r, a, i] of [[22, 171, 8, 0.1, 0], [33, 158.6, 5.4, -0.3, 1]]) { const c = d.c[i]; d.form(star(x, y, r, a), { fill: c.base, line: BK, lw: 2, inside: () => d.fill(`${x + r * 0.1},${y - r}! ${x + r},${y - r}! ${x + r},${y + r}! ${x - r},${y + r}! ${x},${y + r * 0.4}!`, c.shade) }); } } });
const rearChain = (d) => { const c = d.c[0], chain = K.walk('29.4,164.6 38,170.6 51,173 65,169.6 78,162', 10) /* it hangs from the lower end of the rim, not across it */; beads(d, chain, c); d.dots([[78, 162, 4]], BK); d.dots([[78, 162, 2.6]], c.base); d.dots([[77.3, 161.2, 0.8]], c.light); };
item({ kind: 'face', id: 'monocle', rearIn: { ear(d) { sideRim(d, d.c[0], 24, 141, 11.4, 26, 3.6, true); rearChain(d); }, lock(d) { if (tucked(d)) rearChain(d); } } });
// the band of the patch goes round the head: low from the outer corner of the patch, high on the other side. around: it is to be seen from both sides
item({ kind: 'face', id: 'eyepatch', around: true, rearIn: { ear(d) { const p = d.look.face.find((x) => x.id === 'eyepatch'); if ((p?.side || 'left') !== d.near) return; const c = d.c[0]; d.form('28,120! 17,121 11.4,130 11,144 15,156 28,164! 32,150 32,134', { fill: c.base, line: BK, lw: 2.6, inside: () => { d.fill('10,146! 34,140! 34,170! 10,170!', c.shade); d.ink('26,124:0.5 19.6,127:2.2 16.4,136:2 16,144:0.5', c.light); } }); band(d, [...TEMPLE.slice(0, 4), [71, 129.7]], c); /* its end lies under the side hair */ }, // over the bare temple, below the tips of the fringe, and above the ear under the hair
  // hair tucked behind the ear paints the skin of the temple anew: the strap once more, below the edge of that hair and behind its thin lock
  lock(d) { const p = d.look.face.find((x) => x.id === 'eyepatch'), e = d.look.ears?.id; if ((p?.side || 'left') !== d.near) return /* on the other side it goes on over the side hair and the fringe, as far as the edge of the head */ d.clip('58.3,20.3! 45,25.4 30,33 16.7,46 6.8,62.4 2,81 0.8,98.4 112,110! 112,1.4! 88.3,5.6 71.7,12.2', () => band(d, [[14, 18], ...K.walk(ACROSS, 14).map((q) => [q.x, q.y])], d.c[0])); if (!tucked(d) || e === 'elf') return; d.clip('61,100! 62,114.2 70,122.3 80,128.3 90,130.2! 90,146! 61,146!', () => band(d, TEMPLE, d.c[0])); },
  hairBack(d) { const p = d.look.face.find((x) => x.id === 'eyepatch'), mine = (p?.side || 'left') === d.near, c = d.c[0], w = K.walk(mine ? '62,131.6 74,128.8 86,126.8 116,124.8 154,118 196,102 226,83 250,61' : ACROSS, 14);
    d.clip('58.3,20.3! 71.7,12.2 88.3,5.6 106.7,1.8 121.7,0.6 133.3,1.5 138.3,2.7! 148.3,1.9 166.7,4.2 186.7,11.2 205,22.6 220,37 231,55 238,75 241.6,95 242.4,118 241.8,140 240.6,160! 70,160! 62,60!', () => band(d, w.map((q) => [q.x, q.y]), c)); } } });
