// What is made of hair and sits on the head: a strand that stands up, buns, a small tail, one lock of another colour.
import { K, BK } from '../kit.js';
import { item, get } from '../figure.js';
import './first.js';
import { tails } from './first-rear.js';
import { tipHair, hatOf, lock, locks, tie, toBlack } from './hair-tools.js';

const hairOf = (d, y0, y1) => { const t = tipHair(d, y0, y1); return t; };
const HAIR = { hair: true };
// a tone between two; hair with coloured tips has tones that run over already and cannot be mixed: there it stays the first
const between = (a, b, t) => (typeof a === 'string' && typeof b === 'string' ? K.mixHex(a, b, t) : a);

// ---------- one strand that stands up ----------
// It grows out of the dome: broad at the root, laid over the line of the head there, so that nothing cuts through it. Written round the root (0,0) = a little below the top of the head.
const sprig = (d, h, x, y, { size = 1, sx = 1, rot = 0 } = {}) => d.put(x, y, { size, sx, rot }, () => { const out = '-7,9 -8.4,0 -11.6,-9 -12.4,-21 -7,-32.4 4,-39 17.4,-38.6 28,-31 33.4,-17.6!', inn = '33.4,-17.6! 26,-24.6 16.6,-28 7.8,-26 1.6,-19.4 0.4,-10.6 2.4,-2.4 6.8,3.6 12,8.4';
  d.form(out + ' ' + inn + ' 3,12', { fill: h.base, inside: () => { d.fill('33.4,-17.6! 26,-24.6 16.6,-28 7.8,-26 1.6,-19.4 0.4,-10.6 2.4,-2.4 6,3! -0.6,-1 -4.6,-10 -3.4,-21 3.4,-30 14,-32.6 24,-28!', h.shade); d.inks(['-8.6,-12:0.5 -8.4,-22:2.3 -3,-30.4:2.5 5,-34.6:0.6'], h.light); d.ink('-3,6:0.4 -4.4,-2:1.5 -6.4,-11:0.4', h.soft); } });
  d.inks(['-7.2,8:0.4 -8.4,0:1.6 -11.6,-9:2.5 -12.4,-21:2.6 -7,-32.4:2.6 4,-39:2.6 17.4,-38.6:2.5 28,-31:2.2 33.4,-17.6:1.1', '33.4,-17.6:1.1 26,-24.6:2 16.6,-28:2.4 7.8,-26:2.6 1.6,-19.4:2.6 0.4,-10.6:2.6 2.4,-2.4:2.3 6.8,3.6:1.5 11.6,8:0.4'], BK); });
// s = -1: from behind the tip is on the other side, as with Gemini
const one = (d, h, x, s = 1) => sprig(d, h, x, 8, { sx: s }), two = (d, h, x, s = 1) => { sprig(d, h, x - 8 * s, 9, { size: 0.72, sx: -s }); sprig(d, h, x + 4 * s, 8, { size: 0.96, sx: s }); };
for (const [id, name, f] of [['ahoge', '呆毛', one], ['ahoge2', '兩根呆毛', two]]) item({ kind: 'head', id, name, ...HAIR, mid: (d) => { if (!hatOf(d)) f(d, d.c[0], 143); }, rearIn: { hat: (d) => { if (!hatOf(d)) f(d, K.hair(d.look.hair.colour), 140, -1); } } });

// ---------- buns ----------
// a bun round (0,0), r about 24: hair wound into a ball. Broad locks laid round one another, the last of them round the outside; a loose end below. over: it lies on the hair (from behind), so only its outer half has the black line
export const bun = (d, h, { r = 24, over = false, end = true, flat = false, calm = false } = {}) => { const q = '-24,3 -23.4,-9 -16.6,-19.4 -5,-24.8 7.4,-23.6! 18.4,-19.6 25.6,-8 24.4,5 19.6,13! 16.4,20 6,25.6 -5.6,24.4 -13.4,20.2! -20.6,14.6'; // the locks wound round it end in it: three small dents in its outline
  const ink = K.lch(h.base)[0] < 0.42 ? K.mixHex(h.base, h.light, 0.62) : between(h.line, h.soft, 0.4); /* on near-black hair the locks part in a lighter line, or nothing would be seen of them */
  d.put(0, 0, { size: r / 24 }, () => {
    if (end) d.form('-3,20! -7.4,26 -14.6,28.4 -23.6,24.6! -19,32 -9.6,34.4 -0.6,30 4,21!', { fill: h.shade, line: BK, lw: 2.2, inside: () => d.fill('-3,20! -7.4,26 -14.6,28.4 -23.6,24.6! -18,30 -9.6,30.6 -2,26 1,20!', h.base) });
    d.form(q, { fill: h.base, inside: () => {
      // the outer lock, darker where it goes under
      d.fill('9,-25! 15,-14 15.4,0 9.4,13.6 -1.6,26! 28,30! 30,-20!', h.shade); d.fill('13,-22! 20,-11 20.6,2 15,14 6,24! 11,23! 21,14 26,2 25,-10 19,-20!', h.base);
      d.fill('-19,5! -13.6,14.6 -4,18.6 6.6,16.4! 1,26! -14,26! -26,12!', h.shade); d.fill('-22.6,4! -16.6,16 -5,21.8 3,21! 0,27! -16,24! -27,10!', h.base);
      // the ball in the middle: three locks over one another
      d.fill('-13,-12! -14,0 -8,11.6 3,16.6! 12,9 14.4,-3 11,-14 2,-18 -8,-17!', h.base);
      d.fill('-12.6,7.4! -4,8.4 3,4 6.6,-3! 11,3.6 12.6,8! 3,16.6! -7,12.4!', h.shade); d.fill('-13.6,-3! -5,-7.6 4,-5 11,3.6! 13.8,0 13.6,-4! 7,-11 -3,-14.6 -13,-12!', K.mixHex(d.look.hair.tip ? K.hair(d.look.hair.colour).base : h.base, d.look.hair.tip ? K.hair(d.look.hair.colour).shade : h.shade, 0.42));
      d.inks(['-13,-13:0.6 -14.6,-1:1.9 -9,10.6:2 1,16.6:1.7 5.4,17:0.4', '-13.6,-3:0.5 -5,-7.6:1.7 4,-5:1.8 11,3.6:1.5 12.4,8:0.4', '6.6,-3:0.5 3,4:1.6 -4,8.4:1.7 -12.6,7.4:0.5', '-12.6,-12:0.5 -3,-14.6:1.6 7,-11:1.8 13.8,-3:0.6', '8,-23.6:0.6 14.4,-14:2 15.4,0:2.1 9.6,13.6:2.1 -1,25:0.8', ...(calm ? [] : ['-20,-1:0.5 -18.4,9:1.7 -10,17.4:1.9 0,19.6:1.5 4.4,19:0.4', '19.6,-10:0.4 20.6,1:1.4 16,12.6:0.5'])], ink);
      d.inks(['-19.6,-5:0.5 -16.4,-14:3.4 -6,-20.4:3.4 3,-20.6:0.6', '-9.4,2:0.5 -4.6,-1.6:2.2 0.6,-1:0.5'], h.light); } });
    if (flat) d.edge(q, h.line, 2.5, { closed: true }); else if (over) { d.edge(q, h.line, 2.4, { closed: true }); d.ink('8,-23.8:0.8 -5,-24.6:2.6 -16.6,-19.4:2.9 -23.4,-9:3 -24,3:3 -20,14.6:2.9 -10.6,22.8:2.4 -4,24.6:0.8', BK); } else d.edge(q, BK, 2.6, { closed: true }); }); };
const rays = (d, h, x, y, list) => { for (const [a, r0, r1, b = 0] of list) { const c = Math.cos(a), s = Math.sin(a), m = (r0 + r1) / 2; d.ink(`${(x + c * r0).toFixed(1)},${(y + s * r0).toFixed(1)}:1.9 ${(x + c * m - s * b).toFixed(1)},${(y + s * m + c * b).toFixed(1)}:2.5 ${(x + c * r1).toFixed(1)},${(y + s * r1).toFixed(1)}:0.4`, h.line); } };
const seat = (d, h, x, y, r) => d.fill(`${x - r},${y + 2}! ${x},${y + r + 5} ${x + r + 2},${y + 6}! ${x + r},${y - r * 0.4} ${x},${y - r} ${x - r},${y - r * 0.3}`, h.shade);
const T = (d) => K.hair(d.look.hair.colour);
// where a bun stands on the head the line of the head is open: the hair runs into it in three gathered strands, and only a thin line parts the two
const rooted = (d, h, patch, line, strands) => { d.fill(patch, h.base); d.ink(line, h.line); if (strands) d.inks(strands, h.line); };
// on the crown the light of the hair would lie over the strands: they come last, unless something that is worn there would be crossed by them
const bare = (d) => !hatOf(d) && d.look.head.every((x) => ['bun', 'buns', 'lowbun', 'sidetail', 'streak', 'ahoge', 'ahoge2'].includes(x.id));
const sideRoot = (d, h) => rooted(d, h, '246.4,65! 251,76 253.6,86 255.4,98! 264.6,98! 263.6,86 260.6,74 253.6,60!', '248.6,58:5 253,64:3 257.8,72:2.2 261.2,83:2.2 262.4,92:2.8 262.6,101:5', ['257.4,72:2 247,66.4:2 233,64:0.4', '261.6,88:2 252,91:2 243,101:0.4']);
const sideBun = (d) => { const far = d.near === false, low = hatOf(d); d.put(far ? 240 : low ? 263 : 267, low ? 128 : far ? 80 : 77, { rot: 0.1, sx: -1 }, () => bun(d, d.c[0], { r: far || low ? 26 : 29, calm: true })); };
item({ kind: 'head', id: 'bun', name: '側邊丸子頭', ...HAIR, side: true, at: [246, 62], under(d) { sideBun(d); }, mid(d) { if (d.near !== false && !hatOf(d)) sideRoot(d, d.c[0]); }, front(d) { if (d.near === false) sideBun(d); },
  rearIn: { hat: (d) => { if (hatOf(d)) d.g.translate(30, 52); const h = T(d); seat(d, h, 113, 78, 28); rays(d, h, 113, 76, [[0.22, 30, 60, 2], [0.72, 30, 56, 2.4], [-0.24, 30, 52, -1.6], [-0.86, 29, 46, -1.6], [1.24, 30, 54, 1.6]]); d.put(113, 74, {}, () => bun(d, h, { r: 27, over: true })); } } });
// with ears of fur or a hat the two buns sit lower, at the sides
const lowBuns = (d) => !!hatOf(d) || ['cat', 'fox', 'bear', 'rabbit'].includes(d.look.ears?.id);
item({ kind: 'head', id: 'buns', name: '雙丸子頭', ...HAIR, under(d) { const h = d.c[0]; if (lowBuns(d)) { d.put(256, 74, { rot: 0.5 }, () => bun(d, h, { r: 26 })); d.put(35, 76, { rot: -0.4, sx: -1 }, () => bun(d, h, { r: 25 })); return; } d.put(218, 12, { rot: 0.3 }, () => bun(d, h, { r: 28 })); d.put(66, 15, { rot: -0.2, sx: -1 }, () => bun(d, h, { r: 27 })); },
  mid(d) { const h = d.c[0]; if (hatOf(d)) return; if (lowBuns(d)) { d.put(-3, -5, {}, () => sideRoot(d, h)); rooted(d, h, '51,66! 46,76 43,86 41.4,97! 32,97! 33,86 36,75 43,61!', '49.4,60.4:5 44,66:3 38.8,74:2.2 35.6,84:2.2 34.4,91:2.8 34,100:5', ['39,73:2.1 47,68:1.9 57,63:0.4', '36.4,83:2.1 45,83:1.9 55,84:0.4', '34.8,92:2.1 42,95:1.9 49,101:0.4']); return; }
    rooted(d, h, '195,17! 209,27 224,39! 230,33! 214,18 198,9!', '189,10:5 195,15.6:3 203,24:2.2 214,31.4:2.2 224,36:2.8 235,40:5');
    rooted(d, h, '93,12! 78,22 64,36! 70,42! 83,30 97,18!', '102,12:5 96.6,18:3 90,26:2.2 80,34.4:2.2 72,38.6:2.8 62,42.4:5'); },
  front(d) { if (bare(d) && !lowBuns(d)) d.inks([/* two long ones each: three short ones looked like grass */ '205,25.4:2 200,38:2 186,51:0.4', '219,33.6:2 222.6,48:2 221,66:0.4', '88,27.4:2 94,40:2 107,52:0.4', '75,37:2 72.4,51:2 75,68:0.4'], between(d.c[0].line, d.c[0].soft, 0.35)); },
  rearIn: { hairFar: (d) => { if (lowBuns(d)) d.put(241, 80, { rot: 0.4 }, () => bun(d, T(d), { r: 25 })); else d.put(204, 14, { rot: 0.4 }, () => bun(d, T(d), { r: 27 })); }, hat: (d) => { const h = T(d); if (hatOf(d)) d.g.translate(42, 106); else if (lowBuns(d)) d.g.translate(13, 76); seat(d, h, 92, 26, 27); rays(d, h, 92, 24, [[0.34, 30, 54, 2], [0.84, 30, 58, 2], [1.32, 31, 57, 1], [1.8, 31, 54, -1], [2.3, 30, 46, -2]]); d.put(92, 21, {}, () => bun(d, h, { r: 27, over: true, end: false })); } } });
// the band of the low bun: gathered cloth that shows all round it
const gathered = (d, c, r) => { const v = [], f = [], P = (a, k) => `${(Math.cos(a) * r * k).toFixed(1)},${(Math.sin(a) * r * k).toFixed(1)}`; let a = -0.3; /* folds of cloth: no two are as wide or as high */ for (const [w, k] of [[1.02, 1.32], [0.66, 1.25], [0.94, 1.36], [0.72, 1.28], [1.06, 1.34], [0.6, 1.24], [0.74, 1.3], [0.54, 1.26]]) { const b = a + w; v.push(P(a, 1.13) + '!', P(a + w * 0.24, k * 0.985), P(a + w * 0.52, k), P(a + w * 0.8, k * 0.97)); f.push(`${P(a, 1.14)}:2 ${P(a + 0.05, 0.96)}:1.2`, `${P(a + w * 0.46, k * 0.93)}:0.5 ${P(a + w * 0.42, 1.08)}:1.5`); a = b; }
  d.form(v.join(' '), { fill: c.base, line: BK, lw: 2.5, inside: () => { d.fill(`${-r * 1.4},${r * 0.2}! 0,${r * 0.7} ${r * 1.4},${-r * 0.5}! ${r * 1.4},${r * 1.4}! ${-r * 1.4},${r * 1.4}!`, c.shade); d.inks(f, c.line); d.ink(`${-r * 1.06},${-r * 0.5}:0.5 ${-r * 0.78},${-r * 0.86}:2.2 ${-r * 0.36},${-r * 1.08}:0.5`, c.light); } }); };
item({ kind: 'head', id: 'lowbun', name: '低髮髻', ...HAIR, colours: ['#d9566f'], names: ['髮帶'], under(d) { d.put(255, 180, { rot: 0.5 }, () => { gathered(d, d.c[1], 25); bun(d, d.c[0], { r: 25, end: false }); }); },
  rearIn: { hat: (d) => { const h = T(d); seat(d, h, 167, 182, 37); rays(d, h, 166, 178, [[-1.62, 33, 70, 2], [-2.12, 33, 74, 4], [-2.66, 33, 66, 5], [-1.1, 33, 74, -4], [-0.6, 33, 62, -5]]); d.put(166, 178, { rot: 0 }, () => { gathered(d, d.c[1], 28); bun(d, h, { r: 28, end: false }); }); } } });

// ---------- a tail at the side ----------
// Written round the tie (0,0): the hair leaves it to the right, bows over and falls beside the head to y 116, where it parts into three ends.
const TAIL = '-1,-9! 9,-17.6 22,-20 34.4,-14.6 43,-2.6 47.6,14 50.4,34 54,54 60.4,71 72,84! 63.4,84.6 55.6,80.6! 56,92 52,104 43,115.4! 40.6,105 36.6,96 31,88.4! 29.4,96 25,103 17,108.6! 19.4,95 18.4,79 15.6,62 13.6,44 11.6,27 6.6,14 -1,9!';
const sideTail = (d, h, ribbon) => { d.form(TAIL, { fill: h.base, line: BK, lw: 2.6, live: 0.12, join: 'round', inside: () => {
    // the dark side: where the hair comes out of the tie, down the side of the head, and between the ends
    d.fill('-3,-3! 7,-2 16,5 22,17 25,33 26.4,52 28,70 31,88.4! 29,98 17,110! 8,100! 8,40! -4,12!', h.shade); d.fill('13,20! 19,34 21,52 22.4,72 24.6,86! 21,98 17,108.6! 19.4,95 18.4,79 15.6,62 13.6,44!', h.base);
    d.fill('31,88.4! 32.6,72 32,54 30,38! 36.6,54 40,72 41.4,88 43,115.4! 40.6,105 36.6,96!', h.shade); d.fill('55.6,80.6! 50.4,68 47,52 45,36! 50.4,50 55.4,64 72,84! 63.4,84.6!', h.shade);
    d.ink('16,-11.4:0.6 26,-10.6:3.4 34.6,-2:3.6 39,11:0.7', h.light); d.ink('40.4,17:0.5 41.8,24:2.4 42.8,31:0.5', h.light); } });
  d.inks(['4,-6:0.5 15,-6:1.6 25,2:1.8 31,18:1.7 34.4,36:1.4 36.4,52:0.4', '4,0.6:0.5 11.6,4:1.5 17.6,14:1.6 21,28:1.4 22.6,42:0.4', '31,88.4:1.9 32.4,76:1.7 31.6,60:0.5', '55.6,80.6:1.9 51.4,69:1.7 48.4,56:1.3 46.6,44:0.4', '45.6,102:0.4 46.4,90:1.3 45,76:1.4 42,60:0.4'], h.line);
  d.form('-6.4,-12.6! -1,-15 4.6,-13.4! 7.6,-7.6 6.6,-4 8,0 6.8,4.4 7.8,8.4 4.4,13! -1,14.6 -6.4,12.4! -8.8,7.6 -7.4,3.8 -8.8,-0.2 -7.4,-4.4 -8.8,-8.4', { fill: ribbon.base, line: BK, lw: 2.5, inside: () => { d.fill('4,-16! 2.6,-6 3.4,4 1,16! 14,16! 14,-16!', ribbon.shade); d.inks(['-7,-4.4:0.6 -1,-5.4:1.6 5,-3.8:0.5', '-7,4:0.6 -1,3.6:1.6 5,4.6:0.5'], ribbon.line); d.ink('-4.8,-9.6:0.6 -4,-8.4:2.2 -4.4,-6.8:0.6', ribbon.light); d.ink('-4.8,-1.6:0.6 -4,0:2.2 -4.4,1.6:0.6', ribbon.light); } }); };
const tailTone = (d, h) => (d.look.hair.tip ? hairOf(d, 34, 104) : h);
item({ kind: 'head', id: 'sidetail', name: '側邊小馬尾', ...HAIR, side: true, at: [262, 84], colours: ['#4a4a72'], names: ['髮圈'],
  under(d) { if (hatOf(d)) d.g.translate(0, 50); d.put(262, 74, { rot: -0.04 }, () => { d.form('-22,-15! -12,-13.6 -2,-9.6! -2,10! -12,15 -22,19!', { fill: d.c[0].shade, line: BK, lw: 2.4 }); sideTail(d, tailTone(d, d.c[0]), d.c[1]); }); },
  // on the far side it looks out behind the head
  front(d) { if (d.near !== false) { if (hatOf(d)) return; d.inks(['251.4,68:1.6 245,62:1.5 237,51:0.4', '251.6,75.4:1.7 244,75.4:1.5 235,72:0.4', '251.8,83:1.6 246.6,89:1.5 241.6,100:0.4'], d.c[0].soft); return; } if (hatOf(d)) d.g.translate(0, 50); d.put(260, 78, { rot: -0.12 }, () => sideTail(d, tailTone(d, d.c[0]), d.c[1])); },
  rearIn: { hat: (d) => { const hat = hatOf(d); if (hat) d.g.translate(0, 46); const h = T(d), X = 101, Y = 76;
    // the strands of the head run to the tie, each with a little dark beside it
    const to = [[-0.66, 14, 46, -2.4], [-1.2, 13, 44, -2.4], [-1.74, 13, 40, 2], [-2.3, 11, 32, 2], [0.02, 58, 82, -2.4], [0.36, 62, 88, 2]]; if (!hat) { for (const [a, r0, r1, b] of to) { const c = Math.cos(a), s = Math.sin(a), at = (r, k) => (X + c * r - s * b * k).toFixed(1) + ',' + (Y + s * r + c * b * k).toFixed(1), m = r0 + (r1 - r0) * 0.4; d.ink(at(r0, 0) + ':2 ' + at(m, 1) + ':2.3 ' + at(r1, 0) + ':0.4', between(h.soft, h.line, 0.4)); } }
    // its shadow on the hair below; where the hair is short it ends with it
    const dim = d.look.hair.tip ? '#cdbfdc' : h.shade; d.g.save(); if (d.look.hair.tip) d.g.globalCompositeOperation = 'multiply'; // over coloured tips the shadow lets their colour through
    if (!hat && !/^(up|bob|short)$/.test(d.look.hair.back?.id || '')) d.put(X, Y, { rot: 0.02 }, () => { d.g.translate(5, 7); d.fill(TAIL, dim); }); else { d.g.beginPath(); d.g.rect(60, 0, 200, 184); d.g.clip(); d.put(X, Y, {}, () => { d.g.translate(4, 5); d.fill(TAIL, dim); }); } d.g.restore();
    d.put(X, Y, { rot: 0.02 }, () => sideTail(d, tailTone(d, h), d.c[1])); } } });

// ---------- one lock of another colour ----------
// where it runs on each fringe: [on the side of the left hand, on the other side], each [broad lock, thin one beside it], as the fringe is written; without a second one it is turned over
const STREAK = { all: [['148,20:0 160,34:8 168.6,56:14.6 170,82:13.6 164.6,113:0', '157,24:0 171,40:4 178,60:6.6 179,82:5 175.6,102:0']],
  swept: [['175,28:0 186,46:7 198,68:11 209,92:9 219,121:0'], ['166,24:0 160,46:9 146,70:14 128,92:11 108,114:0', '160,22:0 148,42:4 130,64:6.6 112,83:5 92,103:0']],
  long: [['162,26:0 172,46:7 186,68:12 201,92:10 216,120:0'], ['152,22:0 145,44:9 131,68:14 112,91:11 88,115:0', '144,22:0 132,42:4 115,62:6.6 97,82:5 78,104:0']],
  middle: [['146,24:0 159,44:8 174,67:13 189,89:10 206,118:0', '153,24:0 169,42:4 184,62:6 197,82:4.6 206,102:0'], ['131,24:0 118,45:8 103,68:13 88,90:10 70,117:0', '124,24:0 108,42:4 93,62:6 80,82:4.6 73,103:0']],
  hime: [['158,22:0 172,38:7 187,58:12 202,82:11 217,118:0']], baby: [['148,18:0 156,31:8 161,48:12 162.4,68:11 161,87:6']], feather: [['143,38:0 133.6,58:10 134.4,82:14.4 142.4,105:11 154.6,128:0'], ['130,24:0 110,42:10 99,64:18 92.6,88:15 91.4,114:0']], back: [['160,17:0 174,26:7 181.6,40:11 183,55:11 179,71:7.4']],
  airy: [['150,20:0 162,34:8 171,56:12.6 176,82:11 178,115:0', '160,22:0 176,38:4 186,58:6 192,80:4.6 197,105:0'], ['136,20:0 122,34:8 113,56:12.6 113,82:13 123,123:0', '128,22:0 112,38:4 101,56:6 96,78:5 92.4,106:0']],
  curly: [['146,20:0 154,34:7 160,52:11.6 161,74:13 155.6,95:11 145,104:6.4 138,98:2.6 142,91.6:0'], ['136,20:0 126,34:7 118,48:10.6 118,66:10 114,79:7.6 106,83:4 102.6,77:0']] };
// on the other fringes it follows one lock of the fringe down to its tip
const toTip = (d, right) => { const e = K.parse(get('front', d.look.hair.front?.id)?.edge || '').filter((q) => q.corner), at = right ? 112 : 166, t = e.filter((q, i) => i && i < e.length - 1 && q.y > e[i - 1].y - 1 && q.y > e[i + 1].y - 1 && q.y > 98).sort((a, b) => Math.abs(a.x - at) - Math.abs(b.x - at))[0]; if (!t) return STREAK.all; const s = right ? -1 : 1, x0 = 139 + s * 9, X = (k, b) => (x0 + (t.x - x0) * k + s * b).toFixed(1); return right ? [null, [`${X(0, 0)},20:0 ${X(0.5, 3)},36:8 ${X(0.86, 5)},60:13.6 ${X(1.02, 3)},86:12.6 ${t.x},${t.y - 1}:0`]] : [[`${X(0, 0)},20:0 ${X(0.5, 3)},36:8 ${X(0.86, 5)},60:13.6 ${X(1.02, 3)},86:12.6 ${t.x},${t.y - 1}:0`]]; };
// One whole lock of the fringe in the other colour: from the crown down between the two gaps on either side of a tip. null where the fringe has no such tip.
const lockOf = (d, right) => { const f = d.look.hair.front?.id; if (!['airy', 'strand', 'ruffled', 'long', 'messy'].includes(f)) return null; const src = get('front', f)?.edge; if (!src) return null; const w = K.walk(src, 10), at = right ? 108 : 168, tips = w.map((q, i) => i).filter((i) => i > 2 && i < w.length - 3 && w[i].y > 98 && w[i].y >= w[i - 1].y - (f === 'messy' ? 0.05 : 0) && w[i].y > w[i + 1].y + 0.01 && w[i].x > 74 && w[i].x < 204); if (!tips.length) return null;
  const up = (i, s) => { let j = i, best = i; while (w[j + s] && w[j + s].y < w[best].y + 3 && Math.abs(w[j + s].x - w[i].x) < (f === 'messy' && !right ? 24 : 15)) { j += s; if (w[j].y < w[best].y) best = j; } return best; };
  const list = tips.map((i) => ({ i, a: up(i, -1), b: up(i, 1) })).filter(({ i, a, b }) => w[b].x - w[a].x > 9 && w[i].y - Math.max(w[a].y, w[b].y) > 5); if (!list.length) return null; const { i, a, b } = list.sort((p, q) => Math.abs(w[p.i].x - at) - Math.abs(w[q.i].x - at))[0];
  const root = 139 + (w[i].x < 139 ? -7 : 7), side = (q, o) => { const X = (k) => root + o + (q.x - root - o) * k, h = q.y - 21; return [[X(0), 21], [X(0.44), 21 + h * 0.2], [X(0.78), 21 + h * 0.48], [X(0.95), 21 + h * 0.76], [q.x, q.y]]; }; return { l: side(w[a], -1.4), r: side(w[b], 1.4), low: w.slice(a, b + 1).map((q) => [q.x, q.y]) }; };
const lockBehind = (f) => { const path = get('front', f)?.rearIn?.fringe?.path; if (!path) return null; const w = K.walk(path, 10), top = (i, s) => { let j = i; while (w[j + s] && w[j + s].y < w[j].y + 0.01) j += s; return j; };
  const list = w.map((q, i) => i).filter((i) => i > 1 && i < w.length - 2 && w[i].x > 11 && w[i].x < 40 && w[i].y > w[i - 1].y && w[i].y > w[i + 1].y).map((i) => ({ i, a: top(i, -1), b: top(i, 1) })).filter(({ i, a, b }) => w[b].x - w[a].x > 7 && w[i].y - Math.max(w[a].y, w[b].y) > 6); if (!list.length) return null;
  const { i, a, b } = list.sort((p, q) => Math.abs(w[p.i].x - 30) - Math.abs(w[q.i].x - 30))[0], side = (q, o) => { const h = q.y - 27, X = (k) => 46 + o + (q.x - 46 - o) * k; return [[X(0), 27], [X(0.5), 27 + h * 0.24], [X(0.82), 27 + h * 0.52], [X(0.96), 27 + h * 0.78], [q.x, q.y]]; }; return { l: side(w[a], -1.2), r: side(w[b], 1.2), low: w.slice(a, b + 1).map((q) => [q.x, q.y]) }; };
const wholeLock = (d, c, L, m) => { const S = (v) => m(v.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')), P = (v) => K.walk(S(v), 8).map((q) => [q.x, q.y]), l = P(L.l), r = P(L.r), low = K.walk(S(L.low), 2).map((q) => [q.x, q.y]), all = K.area([...l, ...low, ...r.slice().reverse()]), mid = (k, v = l, w = r) => v.map((p, i) => [p[0] + (w[i][0] - p[0]) * k, p[1] + (w[i][1] - p[1]) * k]), { g } = d, dark = S([[0, 0], [1, 0]]).startsWith('0') ? r : l, light = dark === r ? l : r, n = l.length - 1;
  g.save(); g.clip(all); g.fillStyle = c.base; g.fill(all); g.fillStyle = c.shade; g.fill(K.area([...mid(0.62, light, dark), ...low.slice(low.reduce((b, q, i) => q[1] > low[b][1] ? i : b, 0)).slice(0, 1), ...dark.slice().reverse()]));
  K.ink(g, mid(0.3, light, dark).slice(Math.round(n * 0.28), Math.round(n * 0.62)).map(([x, y], i, v) => ({ x, y, w: 0.4 + 3 * Math.sin(Math.PI * i / (v.length - 1)) })), c.light); K.ink(g, mid(0.52, light, dark).slice(Math.round(n * 0.5), Math.round(n * 0.96)).map(([x, y], i, v) => ({ x, y, w: 0.4 + 1.3 * Math.sin(Math.PI * i / (v.length - 1)) })), c.line); g.restore();
  for (const v of [l, r]) K.ink(g, v.map(([x, y], i) => ({ x, y, w: 0.4 + 1.9 * Math.min(1, i / (n * 0.5)) })), toBlack(d, 62, 108, c)); d.line(low, BK, 2.7); };
item({ kind: 'head', id: 'streak', name: '挑染髮束', ...HAIR, side: true, onFringe: true, at: [165, 80], colours: ['#e25d8c'], names: ['髮束'],
  front(d) { const c = d.c[1], o = { h: c, line: toBlack(d, 58, 108, c), lw: 2.3, open: [0.06, 0.06] }, right = (d.look.head.find((x) => x.id === 'streak')?.side) === 'right', w = (!['middle', 'swept'].includes(d.look.hair.front?.id) && STREAK[d.look.hair.front?.id]) || toTip(d, right), s = right ? w[1] : w[0], m = (q) => q.replace(/(-?[\d.]+),/g, (z, a) => `${+(276.6 - a).toFixed(1)},`), whole = lockOf(d, right); if (whole) return wholeLock(d, c, whole, right ? m : (q) => q);
    // for the right side it is written as it lies on the fringe, and turned over once more, because the engine turns the whole over
    const lay = right && w[1] ? m : (q) => q, one = s || w[0]; if (one[1]) lock(d, lay(one[1]), { ...o, shade: [] }); lock(d, lay(one[0]), { ...o, shade: [[right ? -1 : 1, 0.36, 0.1, 0.5]], gleam: [[-0.34, 0.3, 0.54, 3]], hair: [[0.12, 0.42, 0.86, 1.3]] }); },
  // from behind it is one whole lock of the piece beside the face, down to its tip, where that piece has locks
  rearIn: { hat: (d) => { const c = d.c[1], f = d.look.hair.front?.id, whole = lockBehind(f); if (whole) return wholeLock(d, c, whole, (q) => q); lock(d, f === 'back' ? '45,27:0 36,38:7 30.6,51:9.6 29,64:8.6 30.4,85:5' : f === 'baby' ? '40,30:0 33,46:8 27,62:11 25.6,80:9.6 27,97:4.6' : f === 'curly' ? '34,32:0 24,52:8 15,76:13 11.4,98:12.4 16,113:8 23,111:3.6 22,106:0' : '40,30:0 33,46:8 27,66:11 26,86:9.6 30.6,108:0', { h: c, line: c.line, lw: 1.9, open: [0.08, 0.08], shade: [[1, 0.36, 0.1, 0.5]], gleam: [[-0.3, 0.34, 0.56, 2.4]] }); } } });

// The plait along the head was drawn together with the long curls of the first back hair: only with those and the bows does it end in curls of its own; without the bows a small tie holds it.
{ const it = get('head', 'plait'), was = it.rearIn, bows = (d) => d.look.head.some((x) => x.id === 'bows'), curls = (d) => bows(d) && (d.look.hair.back?.id || 'wavy') === 'wavy', hold = (d, x, y, rot) => { const c = K.hair(d.look.hair.colour); tie(d, x, y, rot, 15, { ...c, base: c.shade, shade: c.deep, light: c.base }, 9); };
  it.rearIn = { hairFar: (d) => { if (curls(d)) was.hairFar(d); else tails(d.hair).far[0](d); }, hairNear: (d) => { if (curls(d)) was.hairNear(d); else tails(d.hair).near[0](d); if (!bows(d)) hold(d, 115, 113, 0); } }; }
