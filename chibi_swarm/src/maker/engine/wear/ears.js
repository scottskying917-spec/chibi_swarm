// Ears of a pair. Fur takes the colour of the hair until the person picks another one (colour 0; follow: ['hair'] tells the page so).
import { K, BK } from '../kit.js';
import { item, get } from '../figure.js';
import { hatOf, lock, longEar } from './hair-tools.js';
import './first.js';
import { ear as earBehind } from './first-rear.js';

const fur = (d) => (d.look?.ears?.c?.[0] ? d.c[0] : hairTones(d));
const num = (n) => +n.toFixed(2);
/** A curve moved point by point. */
const move = (s, f) => s.trim().split(/\s+/).map((t) => { const m = /^(-?[\d.]+),(-?[\d.]+)(.*)$/.exec(t), [x, y] = f(+m[1], +m[2]); return `${num(x)},${num(y)}${m[3]}`; }).join(' ');
/** The other ear of the pair: turned over about the line x. */
const over = (x) => (s) => move(s, (a, b) => [2 * x - a, b]);
const same = (s) => s;
const CX = 147; // the middle of the head from the front
// soft tufts that stand out of an ear: whitish, but a little of the fur
const fluff = (f) => K.mixHex('#ffffff', K.lch(f.base)[0] > 0.45 ? f.light : f.base, K.lch(f.base)[0] > 0.45 ? 0.3 : 0.12);

// strands of the hair that lie over the foot of an ear, so that it grows out of the hair in any colour
const hairTones = (d) => (K.hair || K.tones)(d.look?.hair?.colour || '#c4d8e6');
const roots = (d, form, lines) => { const h = hairTones(d); d.form(form, { fill: h.base }); d.inks(lines, h.line); };
const rootsFront = (d, m) => roots(d, m('46,104! 40.6,86 43.4,72! 44,75! 46,63 51,54! 51,59! 58,47 68,38! 66,43.6! 76,33 88,26! 85,31! 94,22 108,13.4! 112,24! 90,38 66,58 50,84 42,104!'),
  [m('40.6,84:1 41,77:1.8 43.6,71.4:0.5!'), m('43.6,71.4:0.5 44,75:1.4! 46,63:1.8 51.4,53.6:0.5!'), m('51.4,53.6:0.5 51,59:1.5! 58,47:1.8 68.4,37.6:0.5!'), m('68.4,37.6:0.5 66,43.6:1.4! 76,33:1.7 88.4,25.6:0.5!'), m('88.4,25.6:0.5 85,31:1.3! 94,22:1.7 108,12.6:2.4')]);

const rootsNear = (d) => roots(d, '116,14! 104,9.6 96,6! 90,16! 89,11.6! 85,25 77,35.4! 77.4,30! 70,42 59,49.6! 61,44! 54,53 45,58.4! 50,64! 64,60 90,44 112,28!',
  ['97,7:2.4 93,12:2 90,16.4:0.5!', '90,16.4:0.5 89,11.6:1.4! 85,25:1.8 76.6,35.8:0.5!', '76.6,35.8:0.5 77.4,30:1.4! 70,42:1.8 58.6,50:0.5!', '58.6,50:0.5 61,44:1.4! 54,53:1.7 44.6,58.8:0.5', '97,7:2 104,11:1.6 112,18:0.4']);
const rootsFar = (d) => roots(d, '150,16! 160,11 167,7.4! 172,17! 174,12.6! 180,25 190,34! 190,29! 197,40 208,47.6! 206.4,42! 214,51 229,58! 232,66! 212,64 184,48 160,30!',
  ['167,7:2.4 169.6,12:2 172,17.4:0.5!', '172,17.4:0.5 174,12.6:1.4! 180,25:1.8 190.4,34.4:0.5!', '190.4,34.4:0.5 190,29:1.4! 197,40:1.8 208.4,48:0.5!', '208.4,48:0.5 206.4,42:1.4! 214,51:1.7 229,58.6:1', '167,7:2 160,11:1.6 152,18:0.4']);

/** From behind: the dark line of the head over what stands behind it. Only there: nothing is drawn on the empty ground. */
export const headLine = (d) => { d.g.save(); d.g.globalCompositeOperation = 'source-atop'; d.edge('0.4,112 0.6,97 2.4,75 6.6,58 15.6,42.6 28.6,30.6 45,22.6! 59,17.8! 76,9.8 100,3.4 120,0.6 134,1.6 138,2.4! 150,1.4 172,4.6 188,10.6 204,20 222.4,40 232.6,60 239,80 242.4,100 243.6,120 243.6,150', BK, 6.2, { live: 0 }); d.g.restore(); };

// ---------- cat ----------
// written for the ear on the left of the picture (dl); the opening looks outwards
function catEar(d, m, right) { const f = fur(d), p = d.c[1], w = fluff(f), wd = K.mixHex(w, f.shade, 0.6);
  d.form(m('39,72! 34.6,50 34,24 38.6,-4 42.6,-22 45,-26.4 49,-26 60,-20.6 80,-8 98,6.4 110,13! 100,21 84,29.6 67,45 54,64! 48,74!'), { fill: f.base, line: BK, lw: 3.4, edge: m('39,72 34.6,50 34,24 38.6,-4 42.6,-22 45,-26.4 49,-26 60,-20.6 80,-8 98,6.4 108,12'), inside: () => {
    if (right) d.fill(m('47,-28! 56,-10 64,16 66,44! 50,80! 100,40! 118,12! 80,-12!'), f.base);
    d.fill(m('49,-22! 60,-14 82,2 104,18! 92,24 78,16 62,-2!'), f.light);
    d.fill(m('49.6,-19! 60,-10.6 82,5.4 103,20! 86,28! 74,16 60,0!'), f.base);
    d.form(m('44.6,-13! 41,6 40.4,28 42.6,46 46.4,62! 54,58 63,46 71,37! 68.4,24 60,4 50,-9!'), { fill: p.base, inside: () => { d.fill(m('44.6,-15! 53,-4 62,14 68,34! 74,30! 60,-8!'), p.shade); if (right) d.fill(m('30,-14! 45,-14! 42,8 42.6,30 47,64! 30,60!'), p.shade); } });
    d.ink(m('45,-14:0.6 53,-5:1.7 62.4,9:1.9 68.4,24:1.8 71,36:0.6'), p.line);
    d.ink(m('45,-14:0.6 41,6:1.7 40.4,28:1.8 42.6,46:1.7 46.4,60:0.6'), p.line);
    d.form(m('67.4,21! 61,20.4 55.4,24.6! 58.6,26! 51.6,29 47.8,35.4! 52,35.4! 46.6,41.6 45.2,49! 49,47.6! 47.6,55 49.4,63! 56,60 66,48 74,38! 72,28!'), { fill: w, line: p.line, lw: 1.5, inside: () => { d.fill(m('70,24! 62,33 57,44 53,64! 78,60! 78,30!'), wd); d.inks([m('66,25:0.5 60,31:1.4 55.6,39:0.5'), m('67,33:0.5 61,40:1.4 56.6,49:0.5')], wd); } }); } });
  rootsFront(d, m); }
// one who wears ears of fur keeps the own ear, as the app's cat does
const own = (d) => get('ears', 'human').under(d);
const ownBehind = (d) => earBehind(d.skin)(d);
item({ kind: 'ears', id: 'cat', name: '貓耳', colours: ['#c4d8e6', '#ffb3bd'], names: ['毛色', '耳內'], follow: ['hair'], under: own,
  front(d) { catEar(d, same, false); catEar(d, over(CX + 0.6), true); },
  rearIn: { ear: ownBehind, hat(d) { const f = fur(d);
    // near: at the left, towards the face; a tuft at its foot
    d.form('28,62! 29,38 32.4,8 38,-16.6 40,-21 44,-20.6 58,-14.6 78,-4 98,7.6! 92,22 80,38 64,50 50,58! 47,66 41,72! 40.4,65! 36,69.6 31,71.6! 32.6,66! 27.6,67.6!', { fill: f.base, line: BK, lw: 3.4, edge: '29,56 29,38 32.4,8 38,-16.6 40,-21 44,-20.6 58,-14.6 78,-4 97,7', inside: () => { d.fill('24,74! 26,20! 38,-20! 39.6,-2 40,20 43,38 50,52! 44,76!', f.shade); d.ink('45,-15:0.6 60,-8.6:2.6 78,1:2.8 92,9.4:0.6', f.light); } });
    rootsNear(d); d.inks(['29,56:2.8 27.6,67.6:1.8! 32.6,66:1.5! 31,71.6:1.8! 36,69.6:1.6 40.4,65:1.5! 41,72:1.9! 47,66:1.6 50,58:0.5', '37,-6:0.4 36.6,10:1.5 40,28:0.4'], f.line);
    // far
    d.form('166,7! 182,-3.4 200,-12.4 214.6,-18.8 218.6,-18.8 220.6,-15 225.4,2 228.6,26 228.4,50! 224,58 214,60 194,40 176,24!', { fill: f.base, line: BK, lw: 3.4, edge: '167,6.4 182,-3.4 200,-12.4 214.6,-18.8 218.6,-18.8 220.6,-15 225.4,2 228.6,26 228.6,48', inside: () => { d.fill('216,-22! 218,0 217,22 213,38 220,58! 236,60! 232,0!', f.shade); d.ink('176,5.4:0.6 190,-3:2.6 206,-10.6:2.8 214,-13.4:0.6', f.light); } });
    rootsFar(d); } } });

// ---------- long and pointed ----------
item({ kind: 'ears', id: 'elf', name: '尖耳朵',
  under(d) { longEar(d, same, true); longEar(d, (s) => move(s, (x, y) => [288 - x * 0.955, y + 1]), false); },
  front(d) { d.inks(['31.4,118:3.4 31.6,134:3.4 32.8,150:2.6', '261.6,124:3.4 259,136:3 252,150:1.6 246,160:0.6'], BK); },
  rearIn: { ear(d) { d.fill('80,120! 100,120! 100,160! 84,158!', hairTones(d).base); }, hat(d) { const s = d.skin;
    d.form('97,134! 86,132.6 72,128.6 58,123.4 45,118! 42,118.4 41.8,121.6! 47,134 56,146.4 67,157.6 79,166.4 91,171.4! 95.6,162 98,150!', { fill: s.base, line: BK, lw: 3.2, inside: () => {
      /* the back of an ear is smooth: only its lower edge turns away from the light */ d.fill('39,117! 49,131 62,144 76,154.6 98,163! 96,180! 60,170! 34,136!', K.mixHex(s.base, s.shade, 0.55)); d.ink('52,124.6:0.5 64,129.4:2.2 78,134.6:2.2 88,137:0.5', s.light); d.ink('84,134:0.4 87.6,143:1.3 88.4,153:0.4', K.mixHex(s.base, s.line, 0.4)); } });
    if (d.look.hair.side?.id === 'tucked') return; const h = hairTones(d); lock(d, '97,96:0 94,112:9 93.6,132:18 93.6,156:18 97,192:0', { h, line: h.line, lw: 1.9, open: [0.3, 0.3], shade: [[1, 0.4, 0.1, 0.5]] }); } } });

// ---------- rabbit: one stands, one is folded over ----------
const pairOf = (d, x, swap, f) => { d.g.save(); if (swap) { d.g.translate(2 * x, 0); d.g.scale(-1, 1); } f(); d.g.restore(); };
const rabbitUp = (d, w, back) => { const f = d.c[0], p = d.c[1];
  d.form('78,44! 73,20 66,-4 64,-28 70,-48 80,-57.6 91,-55 101,-42 108,-22 111,0 114,44!', { fill: f.base, line: BK, lw: 3.4, inside: () => { d.fill(back ? '84,-62! 95,-40 100,-16 101,8 100,50! 120,50! 118,-30! 104,-62!' : '88,-60! 98,-40 103,-16 104,8 102,50! 120,50! 118,-30! 100,-60!', f.shade);
    if (!back) d.form('84,46! 78,16 74.6,-10 74.6,-28 79.6,-42 85.4,-44.6 91,-40 97.4,-26 101,-6 102.4,46!', { fill: p.base, line: p.line, lw: 1.7, inside: () => d.fill('70,-46! 84,-46! 80,-28 81,-6 88,50! 70,50!', p.shade) });
    d.ink('70,-32:0.5 69.4,-14:2.4 72,6:0.5', f.light); } }); };
const rabbitDown = (d, back) => { const f = d.c[0], p = d.c[1];
  d.form('174,44! 177,8 184,-14 194,-30 206,-38 219,-36 227,-24 227,-8 224,16 222,50!', { fill: f.base, line: BK, lw: 3.4, inside: () => { d.fill('219,-20! 216,4 212,50! 232,50! 232,-20!', f.shade); if (!back) d.form('186,50! 188.6,8 194,-10 202,-22! 214,-20! 212,-2 206,50!', { fill: p.base, line: p.line, lw: 1.7, inside: () => d.fill('186,-30! 222,-30! 222,-8! 208,-6 190,2!', p.shade) }); else d.fill('186,-20! 222,-34! 228,-4! 214,-8 200,-14!', f.shade); } });
  // from behind the ear is one piece that bends over: only a soft fold runs across it there
  d.form('193,-29! 203,-39 216,-40 229,-33 242,-20 251,-3 254,14 250,22 241,22.6 230,13 218,-2 206,-13!', { fill: f.base, line: BK, lw: 3.4, ...(back ? { edge: '196,-32.6 203,-39 216,-40 229,-33 242,-20 251,-3 254,14 250,22 241,22.6 230,13 224.6,5.6' } : {}), inside: () => { d.fill('200,-12! 216,-2 230,12 244,18 256,6! 262,30! 230,30!', f.shade); d.ink('206,-33:0.6 220,-33:2.8 234,-22:3 244,-7:0.6', f.light); } }); if (back) d.ink('203,-17.4:0.4 209.6,-9.8:1.7 217,-2.6:1.8 223,4:0.8', f.line); };
item({ kind: 'ears', id: 'rabbit', name: '兔耳', colours: ['#ffffff', '#ffb9c6'], names: ['毛色', '耳內'],
  // the folded ear is the character's own left one: at the right of dl and dr, at the left of ul and ur
  under(d) { pairOf(d, CX, d.turned, () => { rabbitUp(d); rabbitDown(d); }); own(d); },
  rearIn: { ear: ownBehind, hairFar(d) { d.put(-16, 1, {}, () => pairOf(d, 138, d.near === 'left', () => { rabbitUp(d, 0, true); rabbitDown(d, true); })); headLine(d); } } });

// ---------- fox: large, wide apart, dark at the tips ----------
function foxEar(d, m, right) { const f = fur(d), p = d.c[1], w = d.c[2], wd = w.shade;
  d.form(m('35,84! 26,58 20.4,30 20,2 25,-24 31.2,-41 33.6,-44.8 37.8,-44.2 52,-36 72,-21 90,-4 104,14! 94,24 78,34 62,50 50,68! 44,82!'), { fill: f.base, line: BK, lw: 3.4, edge: m('35,82 26,58 20.4,30 20,2 25,-24 31.2,-41 33.6,-44.8 37.8,-44.2 52,-36 72,-21 90,-4 103,12'), inside: () => {
    d.fill(m('38,-44! 54,-32 74,-16 98,12! 88,22 66,2 48,-20!'), f.light); d.fill(m('38,-40! 54,-28 74,-11 98,16! 80,30 60,6 46,-16!'), f.base);
    d.form(m('14,-60! 60,-40! 58,-30! 51,-29! 50,-23! 43,-22.4! 41,-16! 34,-17! 30,-11! 26,-15! 16,-12!'), { fill: p.base, line: p.line, lw: 1.5, inside: () => d.ink(m('39,-40:0.6 46,-35.6:2.4 54,-30:0.6'), p.light) });
    d.form(m('32.4,-20! 28.4,0 28.6,26 33.6,50 42,74! 50,64 62,46 72,35! 66,16 54,-4 42,-18!'), { fill: K.mixHex(f.shade, f.deep, 0.35), line: f.line, lw: 1.7, inside: () => { if (right) d.fill(m('10,-24! 33,-24! 33,10 38,46 46,78! 10,70!'), f.deep); else d.fill(m('34,-24! 48,-8 60,14 68,38! 80,30! 60,-20!'), f.deep); } });
    d.form(m('66,22! 59,20 52,23.6! 55.4,26.4! 46.6,28.6 41,35! 46,36! 39.4,42.6 37,51! 41.4,50! 39.4,60 43,74! 52,68 62,52 74,38! 71,28!'), { fill: w.base, line: f.line, lw: 1.5, inside: () => { d.fill(m('70,26! 60,38 53,52 48,74! 76,64! 78,32!'), wd); d.inks([m('62,26:0.5 55,32:1.4 50,41:0.5'), m('64,34:0.5 56,43:1.4 50,55:0.5')], wd); } }); } });
  rootsFront(d, m); }
item({ kind: 'ears', id: 'fox', name: '狐狸耳', colours: ['#c4d8e6', '#4d4358', '#ffffff'], names: ['毛色', '耳尖', '耳毛'], follow: ['hair'], under: own,
  front(d) { foxEar(d, same, false); foxEar(d, over(CX), true); },
  rearIn: { ear: ownBehind, hat(d) { const f = fur(d), p = d.c[1];
    d.form('24,64! 19,40 17,14 20,-12 26.2,-34.4 28.6,-38 32.8,-37.2 48,-28 68,-12 88,6! 84,24 74,40 60,54 46,64! 43,72 37,78! 36.6,71! 32,75.6 26.4,77! 28.4,71.6! 22.6,72.6!', { fill: f.base, line: BK, lw: 3.4, edge: '23.4,60 19,40 17,14 20,-12 26.2,-34.4 28.6,-38 32.8,-37.2 48,-28 68,-12 87,5', inside: () => { d.fill('16,80! 12,10! 27,-38! 28.6,-14 29.6,10 34,34 44,54! 40,82!', f.shade); d.ink('36,-30:0.6 50,-21:2.6 68,-6:2.8 82,7:0.6', f.light); d.form('10,-54! 54,-36! 54,-24! 47,-23! 46,-16! 38,-16.4! 35,-9! 28.4,-11! 24,-5! 12,-6!', { fill: p.base, line: p.line, lw: 1.5, inside: () => d.ink('34,-33:0.6 42,-28:2.2 50,-22:0.6', p.light) }); } });
    rootsNear(d); d.inks(['23.4,60:2.8 22.6,72.6:1.8! 28.4,71.6:1.5! 26.4,77:1.8! 32,75.6:1.6 36.6,71:1.5! 37,78:1.9! 43,72:1.6 46,64:0.5'], f.line);
    d.form('170,8! 188,-10 206,-24 223.6,-35.6 228,-35.6 230.4,-31.4 236,-10 239,16 238.4,42 235,64! 228,64 216,54 198,38 182,24!', { fill: f.base, line: BK, lw: 3.4, edge: '171,7 188,-10 206,-24 223.6,-35.6 228,-35.6 230.4,-31.4 236,-10 239,16 238.4,42 236,60', inside: () => { d.fill('226,-38! 229,-10 227,14 222,36 228,68! 246,70! 244,-20!', f.shade); d.ink('180,5:0.6 194,-9:2.6 210,-21:2.8 219,-27:0.6', f.light); d.form('204,-40! 206,-19! 212,-18! 213,-11! 220,-12.4! 224,-6! 230,-10! 234,-4! 246,-8! 240,-50!', { fill: p.base, line: p.line, lw: 1.5, inside: () => d.fill('226,-40! 228,-20 226,0! 246,0! 246,-40!', p.shade) }); } });
    rootsFar(d); } } });

// ---------- bear: two round ears ----------
function bearEar(d, m, right) { const f = fur(d), p = d.c[1];
  d.form(m('42,64! 32,52 26,36 27,18 36,3 51,-5 68,-5.6 83,1 93,12! 80,24 64,36 52,52!'), { fill: f.base, line: BK, lw: 3.4, edge: m('41,62 32,52 26,36 27,18 36,3 51,-5 68,-5.6 83,1 92,11'), inside: () => { if (right) d.fill(m('20,60! 20,0! 36,0! 33,18 34,38 46,62!'), f.shade); else d.fill(m('70,-10! 82,6 86,20! 100,20! 90,-10!'), f.shade); d.ink(m('35,20:0.6 42,8:2.8 55,1.4:2.8 66,2:0.6'), f.light);
    d.form(m('46,56! 39.6,44 38.4,30 43,18 53,11.6 65,12 76,20! 66,30 55,42!'), { fill: p.base, line: p.line, lw: 1.7, inside: () => d.fill(m('38,14! 66,8! 78,16! 74,20 62,17.6 52,21 45.4,31 45,46! 36,50!'), p.shade) }); } });
  rootsFront(d, m); }
const rootsBear = (d, far) => far ? roots(d, '156,14! 163,12 169,11! 168.6,22! 171,17.6! 175,31 185,40! 185.6,34! 194,45 206,51.4! 204.4,46! 212,54 222,56.6! 214,66! 184,54 160,34!', ['169,11:2.4 167.4,17:2 168.4,22.6:0.5!', '168.4,22.6:0.5 171,17.6:1.4! 175,31:1.8 185.2,40.6:0.5!', '185.2,40.6:0.5 185.6,34:1.4! 194,45:1.8 206.4,51.8:0.5!', '206.4,51.8:0.5 204.4,46:1.4! 212,54:1.7 222,57:2'])
  : roots(d, '98,14! 92,12.6 85.6,11! 87,22! 84,17! 80,31 71,41! 71,35! 63,46 51,53! 53,47.6! 45,55.6 34,57! 44,66! 72,58 96,34!', ['85.6,11:2.4 88,17:2 87.2,22.6:0.5!', '87.2,22.6:0.5 84,17:1.4! 80,31:1.8 70.6,41.4:0.5!', '70.6,41.4:0.5 71,35:1.4! 63,46:1.8 50.6,53.4:0.5!', '50.6,53.4:0.5 53,47.6:1.4! 45,55.6:1.7 34,57:2.2']);
const bearBack = (d, s, dark, hi, ends) => { const f = fur(d); d.form(s[0], { fill: f.base, line: BK, lw: 3.4, edge: s[1], inside: () => { d.fill(dark, f.shade); d.ink(hi, f.light); } }); d.inks(ends, f.line); };
item({ kind: 'ears', id: 'bear', name: '熊耳', colours: ['#c4d8e6', '#f7d9c4'], names: ['毛色', '耳內'], follow: ['hair'], under(d) { own(d); const b = hairTones(d).base; for (const m of [same, over(CX)]) d.fill(m('40,64! 47,50! 60,40! 74,60! 56,84!'), b); }, // hair behind the feet of the ears: no slit between ear and head
  front(d) { bearEar(d, same, false); bearEar(d, over(CX), true); },
  rearIn: { ear: ownBehind, hat(d) {
    bearBack(d, ['36,58! 27,46 22.4,31 24,14 33,1 47,-6 62,-6 76,0.6 86,12! 78,30 66,44 52,54!', '34,56 27,46 22.4,31 24,14 33,1 47,-6 62,-6 76,0.6 85,11'], '16,60! 16,0! 34,0! 29.6,14 30,32 42,50 54,56! 40,66!', '40,5:0.6 51,0:2.8 63,1:2.8 74,7:0.6', []); rootsBear(d, false);
    bearBack(d, ['168,12! 178,1 192,-5.6 207,-5.6 221,1.6 230,14 232.4,31 228,46 220,57! 206,52 190,40 176,26!', '169,11 178,1 192,-5.6 207,-5.6 221,1.6 230,14 232.4,31 228,46 221,56'], '212,-8! 222,10 222,30 212,50! 222,64! 244,40! 236,0!', '178,8:0.6 190,0.6:2.8 203,0:2.8 212,3:0.6', []); rootsBear(d, true); } } });

// ---------- dog: they hang from the top ----------
// they lie on the hair, so in its own colour they would be lost in it: a clear step darker, or lighter on dark hair
const dogFur = (d) => { if (d.look?.ears?.c?.[0]) return d.c[0]; const h = d.look?.hair?.colour || '#c4d8e6', [L, C, H] = K.lch(h); return K.tones(K.hex([L > 0.5 ? L - 0.13 : L + 0.14, Math.min(0.13, C * 0.9 + 0.004), H])); };
function dogEar(d, m, right) { const f = dogFur(d), t = d.c[1];
  if (!hatOf(d)) { const h = hairTones(d), q = m('98,30! 92,56 80,78 68,96 55,113 41,126! 30,118! 40,90! 66,40!'); d.g.save(); d.g.clip(K.path(d.view?.[0] === 'u' ? '1.6,112! 2,98.4 3.2,81 8,62.4 17.7,47 31,34 46,26.4 66,18 100,7.4 134,3.4 170,9.4 199,28 223,60 235.6,92 239,128 239,150! 60,170!' : '33,150! 32.4,120 37.4,92 47.6,65 63,41 81,24 101,12.4 122,6 146,4.6 170,5.8 194,12 215.4,23 234,39 248,59 256,81 260,106 260.6,132! 250,150!')); d.fill(q, h.shade); d.g.restore(); }
  // a soft flap: narrow where it grows out of the hair, folded over there, broad below, hanging beside the head
  d.form(m('100,17! 90,7 74,1.6 56,4.6 40,17 26,38 14,64 6,90 5.6,108 13,120.6 26,124 39,118 52,104 63,87 74,68 84,50! 95,33!'), { fill: f.base, line: BK, lw: 3.4, inside: () => {
    d.form(m('-6,84! 6,88! 9.6,81! 17,90! 24,83! 32,93! 40,86! 45,96! 58,86! 66,92! 60,132! -6,132!'), { fill: t.base, inside: () => d.fill(m(right ? '-8,84! 16,86 14,104 22,115 40,117! 40,136! -8,136!' : '64,76! 48,96 34,111 18,116 0,112! 0,136! 66,136!'), t.shade) }); d.ink(m('-6,84:1.4 6,88:1.6! 9.6,81:1.5! 17,90:1.6! 24,83:1.5! 32,93:1.6! 40,86:1.5! 45,96:1.6! 58,86:1.2'), t.line);
    // the fold at the root and the shadow below it
    d.fill(m('106,14! 90,22 77,36 70,54 66,74! 74,70! 100,40!'), f.shade); d.ink(m('92,15:0.5 80,25:1.9 71,40:1.9 67,56:0.5'), f.line);
    d.ink(m('80,8:0.6 64,9:2.8 47,20:3.2 33,40:0.6'), f.light); d.inks([m('40,48:0.4 32,62:1.7 27,76:0.4'), m('54,54:0.4 48,66:1.5 43,76:0.4')], f.soft); } }); }
const dogRoot = (d, m) => roots(d, m('104,8! 98,11 95.4,15.6! 99,17! 92,23 88.6,31! 92.6,30.6! 87,39 84.6,49! 94,45 104,33 112,20!'), [m('104,7.6:2 98,11:1.8 95,16:0.5!'), m('95,16:0.5 99,17:1.4! 92,23:1.8 88.4,31.4:0.5!'), m('88.4,31.4:0.5 92.6,30.6:1.4! 87,39:1.8 84.4,49.6:0.5!'), m('84.4,49.6:0.5 94,45:1.6 103,34:0.4')]);
const dogBack = (far) => (s) => move(s, (x, y) => { const X = x * 0.97 - 9, Y = y * 0.95 - 3; return [far ? 250 - X * 0.94 : X, Y]; });
item({ kind: 'ears', id: 'dog', name: '垂垂狗耳', colours: ['#c4d8e6', '#a8785a'], names: ['毛色', '耳尖'], follow: ['hair'], under: own,
  front(d) { for (const [m, r] of [[same, false], [over(CX), true]]) { dogEar(d, m, r); dogRoot(d, m); } },
  over(d) { this.front(d); }, // once more over the side hair and its light
  rearIn: { ear: ownBehind, hat(d) { for (const [m, r] of [[dogBack(false), false], [dogBack(true), true]]) { dogEar(d, m, r); dogRoot(d, m); } } } });

// ---------- ears of fur and a hat ----------
// Through a cap, a beret or a knitted hat the ears look out at the top; under a wide brim they are hidden; hanging ears come out below the brim.
{ const UP = { beret: { cat: -20, fox: -8, bear: -22 }, cap: { cat: -12, fox: -4, bear: -16 }, knit: { cat: -12, fox: -4, bear: -16 } }, DOWN = { beret: 30, cap: 26, knit: 30, witch: 30, straw: 32, bucket: 34 };
  for (const id of ['cat', 'fox', 'bear', 'dog']) { const it = get('ears', id), wrap = (f) => (d) => { const hat = hatOf(d); if (!hat) return f(d); d.g.save();
      if (id === 'dog') { /* the hat lies on them and covers their roots */ d.g.translate(0, DOWN[hat]); f(d); } else if (UP[hat]) { d.g.translate(0, UP[hat][id]); f(d); }
      d.g.restore(); }; it.front = wrap(it.front); if (id === 'dog') it.over = (d) => { it.front(d); const hat = hatOf(d), h = hat && get('head', hat); if (h) { const p = d.look.head.find((x) => x.id === hat); d.g.save(); h.front({ ...d, c: h.colours.map((q, i) => K.tones(p.c?.[i] || q)) }); d.g.restore(); } }; it.rearIn = { ...it.rearIn, hat: wrap(it.rearIn.hat) }; } }
