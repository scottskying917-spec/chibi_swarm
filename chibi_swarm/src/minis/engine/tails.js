// What hangs from the two sides of the head: a part of its own on each side, so that it can swing. Written at the places of dl (left and right in the picture).
import { pen, K, BK, LW, MID, flip, map } from './pen.js';
const L = { // 8.jpeg, left
  root: [600, 1032], out: '548,1016 520,1018 480,1032 450,1072 440,1105 443,1118! 480,1106! 472,1145 478,1175 500,1206 530,1221! 545,1200 562,1185 591,1168! 594,1188! 625,1165 643,1122 644,1095 638,1064',
  shade: '563,1073! 571,1118 556,1148 536,1180 523,1222! 660,1222! 660,1040! 600,1040!', leaf: '525,1098! 530,1075 548,1052 566,1040! 600,1060! 562,1073', glow: '450,1100! 460,1040 520,1010 560,1022! 500,1055 475,1083', rims: ['494,1128:4 500,1168:16 526,1196:4', '590,1086:4 616,1122:16 604,1160:4'],
  tie: '566,1012! 575,1035 600,1052 625,1057 648,1050! 600,1020!', band: '556,1006 565,1035 590,1060 615,1067 640,1064 654,1056',
};
const R = { // 8.jpeg, right
  root: [1368, 1030], out: '1412,1012 1455,1018 1500,1045 1523,1085 1526,1115! 1490,1104! 1496,1145 1488,1178 1464,1210 1437,1222! 1425,1198 1400,1180 1374,1165! 1370,1190! 1345,1180 1322,1145 1316,1110 1323,1064',
  shade: '1385,1055! 1383,1100 1400,1140 1430,1180 1446,1222! 1300,1222! 1300,1040!', leaf: '1384,1062! 1410,1068 1430,1088 1442,1096! 1438,1078 1420,1055 1400,1040!', glow: null, gleam: '1520,1104! 1512,1046 1458,1018 1412,1026! 1470,1052 1498,1082', rims: ['1428,1128:4 1436,1164:15 1430,1194:4', '1340,1082:4 1332,1122:15 1346,1158:4'],
  tie: '1403,1008! 1395,1030 1375,1047 1350,1054 1322,1049! 1360,1020!', band: '1418,1004 1410,1030 1385,1055 1350,1063 1318,1055',
};
const swapped = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? flip(v) : k === 'rims' ? v.map(flip) : Array.isArray(v) ? [2 * MID - v[0], v[1]] : v]));
const SIDES = { dl: { l: L, r: R }, dr: { l: swapped(R), r: swapped(L) } };
// where they are tied, per view and side. From behind they are tied at the neck, the near one further in
export const ROOTS = { dl: { l: [600, 1032], r: [1368, 1030] }, dr: { l: [550, 1030], r: [1318, 1032] }, ul: { l: [742, 1050], r: [1362, 1022] }, ur: { l: [556, 1022], r: [1176, 1050] } };

const KINDS = {
  tails(p, side, t, view) { const o = SIDES[view[1] === 'l' ? 'dl' : 'dr'][side], back = view[0] === 'u';
    p.fill(o.out, t.base); p.clip(o.out, () => { p.fill(o.shade, t.shade); p.fill(o.leaf, t.shade); if (o.glow) p.fill(o.glow, t.glow); if (t.rim) { if (!o.glow) p.fill(o.gleam, t.glow); p.inks(o.rims, t.rim); } }); p.line(o.out); tie(p, o, back); },
  // plump and close to the head: hair rolled up, two strands over it
  buns(p, side, t, view) { const o = SIDES[view[1] === 'l' ? 'dl' : 'dr'][side], [x, y] = o.root, s = side === 'l' ? -1 : 1, X = (str) => map(str, (a, b) => [x + s * a, y + b]), inner = t.dark > 0.5 ? K.mixHex(t.base, BK, 0.7) : t.line;
    p.form(X('-44,30 -20,-26 36,-52 96,-44 138,0 142,58 108,104 48,122 -12,106 -42,72'), { fill: t.base, inside: () => { p.fill(X('-60,70! -10,96 50,96 104,66 150,10! 170,150! -60,150!'), t.shade); p.dots(s < 0 ? [[x - 92, y - 4, 21, 13, -0.7], [x - 58, y - 22, 8, 6]] : [[x + 40, y - 14, 21, 12, -0.25], [x + 72, y - 14, 8, 6]], t.glow); } });
    p.ink(X('-4,22:20 40,20:18 74,44:14 86,82:5'), inner); if (t.rim) p.ink(X('4,90:4 56,96:18 106,70:16 122,34:4'), t.rim); tie(p, o, view[0] === 'u'); },
  braids(p, side, t, view) { const o = SIDES[view[1] === 'l' ? 'dl' : 'dr'][side], [x, y] = o.root, s = side === 'l' ? -1 : 1, X = (str) => map(str, (a, b) => [x + s * a, y + b]), inner = t.dark > 0.5 ? '#0c0c0c' : t.line;
    p.form(X('44,226! 12,250 4,290 14,322! 38,308 48,300! 60,340 92,344! 108,316 104,270 76,226!'), { fill: t.base, inside: () => p.fill(X('64,226! 66,290 96,350! 0,350! 20,300 44,280!'), t.shade) });
    // three plaits, the upper over the lower: each two swellings that meet in a point
    for (const [a, b, r] of [[48, 194, 47], [32, 126, 54], [12, 54, 58]]) p.form(X(`${a - r * 0.5},${b - r * 0.86} ${a + r * 0.5},${b - r * 0.86} ${a + r},${b - r * 0.1} ${a + r * 0.72},${b + r * 0.62} ${a + 3},${b + r * 0.86}! ${a - r * 0.72},${b + r * 0.62} ${a - r},${b - r * 0.1}`), { fill: t.base, inside: () => {
      p.fill(X(`${a - r},${b + r * 0.18}! ${a},${b + r * 0.5} ${a + r},${b + r * 0.18}! ${a + r},${b + r * 2}! ${a - r},${b + r * 2}!`), t.shade); p.dots([[x + s * a - r * 0.52, y + b - r * 0.2, r * 0.2, r * 0.13, -0.6]], t.glow); if (t.rim) p.inks([X(`${a - r * 0.72},${b - r * 0.3}:4 ${a - r * 0.6},${b + r * 0.2}:15 ${a - r * 0.24},${b + r * 0.5}:4`), X(`${a + r * 0.72},${b - r * 0.3}:4 ${a + r * 0.62},${b + r * 0.2}:15 ${a + r * 0.28},${b + r * 0.5}:4`)], t.rim); p.line(X(`${a - r * 0.1},${b - r} ${a - r * 0.02},${b - r * 0.1} ${a + 3},${b + r}`), inner, 15); p.lines([X(`${a - r * 0.62},${b - r * 0.46} ${a - r * 0.3},${b - r * 0.05} ${a - r * 0.1},${b + r * 0.28}`), X(`${a + r * 0.62},${b - r * 0.46} ${a + r * 0.32},${b - r * 0.05} ${a + r * 0.12},${b + r * 0.28}`)], inner, 9); } });
    p.form(X('30,222! 60,232 88,218! 92,244! 62,256 34,248!'), { fill: t.tie, w: 24 }); tie(p, o, view[0] === 'u'); },
  // the one long tail of the fourth figure of 5.jpeg: only on the near side
  side(p, side, t, view) { const o = SIDES[view[1] === 'l' ? 'dl' : 'dr'][side], [x, y] = o.root, s = side === 'l' ? -1 : 1, X = (str) => map(str, (a, b) => [x + s * a * 1.15, y + b * 1.15]);
    const out = X('38,-22 92,-6 128,40 172,62! 142,86! 168,132 170,180! 140,166! 150,216 128,272! 112,236 96,214! 88,240 64,258! 62,220 30,176 -6,140 -30,92 -34,30');
    p.fill(out, t.base); p.clip(out, () => { p.fill(X('10,20! 22,90 62,150 96,214 100,280! -60,280! -60,20!'), t.shade); p.fill(X('60,0! 100,30 118,80 122,130! 104,84 82,44'), t.glow); }); p.lines([X('62,60 84,110 112,166')], t.dark > 0.5 ? BK : t.line, 16); if (t.rim) p.inks([X('4,40:4 20,104:16 60,166:4'), X('150,160:4 148,206:14 130,246:4')], t.rim); p.line(out); tie(p, o, view[0] === 'u'); },
};
function tie(p, o, back) { if (back) { const [x, y] = o.root; p.form(map('-46,-8 0,-24 46,-8 40,18 0,28 -40,18', (a, b) => [x + a, y + b]), { fill: '#38334f', w: 26 }); return; } p.fill(o.tie, '#38334f'); p.line(o.band); }
/** Which sides have one. The single tail hangs on the figure's own left, whichever way it looks. */
export const tailSides = (kind, view) => (kind === 'side' ? [view[0] === 'd' ? 'r' : 'l'] : KINDS[kind] ? ['l', 'r'] : []);
/** Drawn round its own root: 0,0 is where it is tied. */
export function drawTail(g, kind, side, t, view) { const p = pen(g), o = SIDES[view[1] === 'l' ? 'dl' : 'dr'][side]; p.at(-o.root[0], -o.root[1], 0, 1, 1, () => KINDS[kind](p, side, t, view)); }

// ---------- what hangs in one piece: high tails, the one high tail, the long hair down the back, the braid before the shoulder ----------
// where each turns, per view (for dl and ul; the other two are the other side of the same head)
const other = ([x, y]) => [2 * MID - x, y], hung = (o) => ({ ...o, highL: other(o.highR), highR: other(o.highL), pony: other(o.pony), mane: other(o.mane) });
const HUNG_D = { highL: [492, 476], highR: [1452, 470], pony: [1060, 250], mane: [959, 1060], plait: [1296, 1024] }, HUNG_U = { highL: [494, 470], highR: [1454, 476], pony: [1000, 398], mane: [985, 1060], plait: [716, 1072] };
export const HUNG = { dl: HUNG_D, dr: { ...hung(HUNG_D), plait: [1284, 1034] }, ul: HUNG_U, ur: { ...hung(HUNG_U), plait: [690, 1080] } };
const strand = (t) => (t.dark > 0.5 ? BK : t.line);
/** Written from the point it turns about: a to the right, b down. `low`: a hat sits on the head, so it comes out from under its brim. */
const HANG = {
  high(p, side, t, view, low) { const s = side === 'l' ? -1 : 1, X = (str) => map(str, (a, b) => [s * a * 1.1 + (low ? s * 34 : 0), b * 1.1 + (low ? 176 : 0)]);
    const out = X(side === 'l' ? '-26,26! -8,-44 60,-96 136,-84 194,-20 220,82 222,190 204,296 160,386! 148,346 128,318! 102,382 46,430! 48,362 30,300 8,220 -4,130 -10,60!' : '-26,26! -6,-48 64,-98 140,-82 196,-14 224,90 222,200 198,306 148,400! 140,356 122,326! 92,378 40,416! 44,352 28,290 8,214 -4,130 -10,60!');
    p.fill(out, t.base); p.clip(out, () => { p.fill(X('-60,60! 24,90 52,190 78,300 90,460! -60,460!'), t.shade); p.fill(X('60,-58! 124,-62 176,6 196,96! 160,40 120,-10 70,-24!'), t.glow); p.dots([[...X('178,150').split(',').map(Number), 13, 24, -s * 0.1]], t.glow); if (t.rim) p.inks([X('30,120:4 48,210:18 74,300:4'), X('196,200:4 188,280:16 166,344:4')], t.rim); });
    p.lines([X('92,20 122,120 126,236'), X('48,70 74,160 86,250')], strand(t), 17); p.line(out); p.form(X('-34,-22 -4,-52 34,-38 42,2 14,34 -30,24'), { fill: '#e8607a', w: 26 }); },
  // seen from the front it goes up behind the head and falls on the far side of it; from behind it hangs down the middle
  pony(p, side, t, view, low) { const F = view[1] === 'l' ? (s) => s : (s) => map(s, (x, y) => [-x, y]);
    if (view[0] === 'd') { if (low) { const o = F('330,560! 440,560 540,640 572,760 556,880 500,990! 486,930 462,890! 424,950 366,976! 380,880 340,780!'); p.fill(o, t.base); p.clip(o, () => { p.fill(F('300,560! 400,640 440,780 420,1000! 300,1000!'), t.shade); p.fill(F('450,590! 520,650 548,740! 500,690!'), t.glow); if (t.rim) p.ink(F('540,800:4 524,880:16 494,940:4'), t.rim); }); p.line(F('440,660 480,760 474,860'), strand(t), 16); return p.line(o); }
      const o = F('-58,60! -54,-36 -74,-108 -44,-182 60,-236 200,-232 346,-164 464,-40 536,108 562,268 548,420 498,556! 478,496 446,452! 420,340 330,210 230,120 130,60 78,70!'); p.fill(o, t.base);
      p.clip(o, () => { p.fill(F('80,-40! 200,-10 340,90 424,240 440,470! 300,470! 60,80!'), t.shade); p.fill(F('90,-206! 220,-204 330,-150 420,-60! 320,-110 210,-150 100,-160!'), t.glow); p.dots([F('474,34').split(',').map(Number).concat([15, 27, F('1,0')[0] === '-' ? 0.6 : -0.6])], t.glow); if (t.rim) p.ink(F('530,240:4 532,350:18 508,450:4'), t.rim); });
      p.lines([F('10,-130 150,-138 300,-60'), F('330,-10 430,110 480,270')], strand(t), 17); p.line(o); return p.form(F('-76,-44! 6,-66 98,-40! 90,10! 4,-14 -66,6!'), { fill: '#4a9fb8', w: 26 }); }
    const k = low ? 0.78 : 1, y0 = low ? 268 : 0; p.at(0, y0, 0, k, k, () => { const o = F('-52,-6! -106,40 -160,130 -184,256 -174,390 -132,526 -54,646 50,730! 58,676 88,638! 114,668 176,682! 166,596 188,470 186,320 154,170 104,50 52,-6!'); p.fill(o, t.base);
      p.clip(o, () => { p.fill(F('60,-10! 80,160 96,320 84,480 40,560 -20,600! 60,760! 240,700! 240,-10!'), t.shade); p.fill(F('-80,60! -118,160 -130,270 -120,360! -92,270 -76,160!'), t.glow); if (t.sheen) p.fill(F('-20,60! -44,220 -30,420! 0,240!'), t.sheen); if (t.rim) p.inks([F('-136,380:4 -98,500:18 -40,600:4'), F('140,250:4 146,380:16 130,500:4')], t.rim); });
      p.lines([F('-20,50 -58,200 -50,380 -4,540'), F('24,50 60,210 66,380 44,540')], strand(t), 17); p.line(o, BK, LW / k); p.form('-64,-44! 0,-60 64,-44! 60,14! 0,30 -60,14!', { fill: '#4a9fb8', w: 26 / k }); }); },
  // down behind the shoulders from the front, over the back from behind
  mane(p, side, t, view) { const F = view[1] === 'l' ? (s) => s : (s) => map(s, (x, y) => [-x, y]);
    if (view[0] === 'd') { const o = F('-462,-190! -486,-70 -489,24 -468,160 -424,284! -396,262 -380,236! -350,284 -306,322! -280,280! 250,280! 296,318! 344,284 372,236! 392,262 430,278! 506,160 531,24 520,-70 494,-190!'); p.fill(o, t.base);
      p.clip(o, () => { p.fill(F('-400,-190! -398,24 -372,130 -340,330! 330,330! 330,120 325,24 325,-190!'), t.shade); p.fill(F('-462,56! -458,110 -436,196! -432,120!'), t.glow); if (t.rim) p.inks([F('-440,120:4 -416,200:16 -392,240:4'), F('470,60:4 452,150:18 422,230:4')], t.rim); }); p.lines([F('-380,236 -402,160 -412,84'), F('372,236 400,160 418,84'), F('325,30 328,90 322,150')], strand(t), 17); return p.line(o); }
    const o = F('-262,-110! -270,20 -292,140 -304,256! -262,238 -236,214! -196,262 -136,290! -112,262 -98,238! -44,284 30,302! 52,272 62,246! 118,280 184,282! 196,252 200,224! 254,240 306,236! 306,130 296,20 300,-110!'); p.fill(o, t.base);
    p.clip(o, () => { p.fill(F('286,40! 236,130 228,200 190,320! 340,320! 340,40!'), t.shade); if (t.sheen) for (const q of ['-180,60! -196,120 -190,200! -160,120!', '-20,60! -24,120 -10,210! 14,120!']) p.fill(F(q), t.sheen); if (t.rim) p.inks([F('-270,120:4 -262,180:18 -236,206:4'), F('-120,160:4 -108,214:18 -60,262:4'), F('60,170:4 86,232:18 150,262:4')], t.rim); else p.fill(F('-262,60! -272,120 -280,190! -248,130!'), t.glow); });
    p.lines([F('-236,214 -226,150 -224,104'), F('-98,238 -90,150 -92,76'), F('62,246 70,160 66,92'), F('200,224 208,160 204,104')], t.dark > 0.5 ? BK : t.line, 22); p.line(o); },
  // one thick braid. From the front it lies on the figure's own left shoulder; from behind only its beginning is seen beside the neck, the rest is before the body
  plait(p, side, t, view) { const inner = t.dark > 0.5 ? '#0c0c0c' : t.line, knot = (a, b, r, turn) => p.at(a, b, turn, 1, 1, () => p.form(`${-r * 0.5},${-r * 0.8} ${r * 0.5},${-r * 0.8} ${r},${-r * 0.05} ${r * 0.72},${r * 0.62} 3,${r * 0.88}! ${-r * 0.72},${r * 0.62} ${-r},${-r * 0.05}`, { fill: t.base, inside: () => {
      p.fill(`${-r},${r * 0.2}! 0,${r * 0.5} ${r},${r * 0.2}! ${r},${r * 2}! ${-r},${r * 2}!`, t.shade); p.dots([[-r * 0.5, -r * 0.18, r * 0.2, r * 0.13, -0.6]], t.glow); if (t.rim) p.inks([`${-r * 0.72},${-r * 0.3}:4 ${-r * 0.6},${r * 0.2}:17 ${-r * 0.24},${r * 0.5}:4`, `${r * 0.72},${-r * 0.3}:4 ${r * 0.62},${r * 0.2}:17 ${r * 0.28},${r * 0.5}:4`], t.rim);
      p.line(`${-r * 0.1},${-r} ${-r * 0.02},${-r * 0.1} 3,${r}`, inner, 17); p.lines([`${-r * 0.64},${-r * 0.44} ${-r * 0.32},${-r * 0.03} ${-r * 0.1},${r * 0.3}`, `${r * 0.64},${-r * 0.44} ${r * 0.34},${-r * 0.03} ${r * 0.12},${r * 0.3}`], inner, 11); } }));
    if (view[0] === 'u') { knot(-8, 96, 62, 0.2); return knot(0, 14, 66, 0.35); }
    p.form('-104,318! -138,346 -150,392 -136,436! -112,414 -100,400! -84,440 -48,452! -36,414 -40,368 -62,318!', { fill: t.base, inside: () => p.fill('-86,318! -86,380 -60,460! -160,460! -136,390 -112,376!', t.shade) });
    for (const q of [[-80, 252, 54, 0.12], [-58, 172, 62, 0.22], [-28, 88, 68, 0.3], [0, 0, 70, 0.3]]) knot(...q); p.form('-126,292! -84,306 -42,296! -40,328! -84,340 -124,324!', { fill: '#d9505f', w: 24 }); },
};
const PIECES = { high: ['highL', 'highR'], pony: ['pony'], mane: ['mane'], plait: ['plait'] }, NAMES = { tails: 'tail', buns: 'tail', braids: 'braid', side: 'side' };
/** The parts that hang from this hair in this view, by name. Under a hood there are none. */
export const tailParts = (kind, view, wear) => (wear?.hood || !kind ? [] : PIECES[kind] || tailSides(kind, view).map((s) => NAMES[kind] + s.toUpperCase()));
/** The box of such a part: x, y, w, h, and the point it turns about (0,0). */
export const tailBox = (part, kind, view) => { const l = view[1] === 'l';
  switch (part) {
    case 'tailL': case 'tailR': return kind === 'tails' ? [-190, -60, 380, 280, 0, 0] : [-200, -80, 400, 310, 0, 0];
    case 'braidL': case 'braidR': case 'sideL': case 'sideR': return [-230, -60, 460, 440, 0, 0];
    case 'highL': return [-290, -136, 370, 780, 0, 0];
    case 'highR': return [-80, -136, 370, 780, 0, 0];
    case 'pony': return view[0] === 'd' ? (l ? [-100, -260, 700, 1270, 0, 0] : [-600, -260, 700, 1270, 0, 0]) : [-215, -84, 430, 940, 0, 0];
    case 'mane': return [-560, -210, 1120, 560, 0, 0];
    case 'plait': return view[0] === 'd' ? [-180, -100, 280, 580, 0, 0] : [-110, -90, 220, 280, 0, 0];
  }
};
/** One part by its name, drawn round the point it turns about. */
export function drawHang(g, part, kind, t, view, wear) { const f = HANG[kind], side = part.endsWith('L') ? 'l' : 'r'; if (f) f(pen(g), side, t, view, !!wear?.hat); else drawTail(g, kind, side, t, view); }
