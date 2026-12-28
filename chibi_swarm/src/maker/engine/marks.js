// The marks that tell a feeling from afar: on the head (drops, tears, a vein) and beside it (a question, sparkles, notes, sleep). Written for dl; letters are never the wrong way round.
import { K, BK } from './kit.js';

export const MARKS = ['sweat', 'drip', 'zzz', 'bubble', 'heart', 'sparkle', 'question', 'alert', 'dots', 'vein', 'z', 'note', 'tangle', 'glint', 'cloud', 'voice', 'thought', 'ping', 'huff', 'onetear', 'pools', 'glaze', 'brim', 'tear', 'yawntear'];
const ON = new Set(['sweat', 'drip', 'bubble', 'onetear', 'pools', 'glaze', 'brim', 'tear', 'yawntear']);
export const listOf = (m) => (!m ? [] : Array.isArray(m) ? m.flatMap(listOf) : String(m).split(' ').filter(Boolean));

/** Is there any among them that lies beside the head? */
export const apart = (m) => listOf(m).some((x) => !ON.has(x));

// a drop of sweat, as the four have it: slim, pale, its line slate and thin
const drop = (d, x, y, k, rot = 0) => d.put(x, y, { size: k, rot }, () => d.form('0,-15.6! 1.5,-7.6 4,-0.8 5.4,4.8 3.9,10 0,11.8 -3.9,10 -5.4,4.8 -4,-0.8 -1.5,-7.6', { fill: '#cfeaf7', line: '#476d95', lw: 1.9 / Math.max(0.8, k ** 0.6), inside: () => { d.fill('0,-15! 7,4 5,10.4 -1,13 -5,10! 0.6,8 3,3 1.8,-4!', '#93c4ea'); d.dots([[-2.2, 4, 1.7, 3.4, 0.2]], '#ffffff'); } }));
// Tears are water: nearly clear, so that lid and blush are seen through them, with a thin grey-violet line and one gleam.
const TEAR = { fill: 'rgba(247,248,255,.66)', line: 'rgba(104,108,146,.9)', shade: 'rgba(176,192,232,.5)', lw: 1.1 };
// water that stands at the outer corner of an eye
const well = (d, x, s, k = 1, lean = 0) => d.put(x, 155.6 + 5 * lean, { rot: -lean * Math.sign(s), sx: s * k, sy: k }, () => d.form('-10.6,1.6 -8.8,-3.4 -3.8,-5 1.4,-3.4 6.4,-1.6 11.6,-1.4 13,0.6 10.6,2.2 5,2.8 0.6,5 -4.4,6.4 -8.8,5.2', { fill: TEAR.fill, line: TEAR.line, lw: TEAR.lw, inside: () => { d.dots([[-2.6, 5.4, 6.4, 2.8]], TEAR.shade); d.dots([[-5.4, -1, 2.7, 1.9, -0.4], [-1.4, 3.4, 1, 0.8]], '#ffffff'); } }));

/** On the head: they belong to the figure and get its outline. */
export const onHead = (d, marks, o = {}) => { for (const mark of listOf(marks)) {
  if (mark === 'sweat') drop(d, 50.2, 105, 1.1, 0.1);
  if (mark === 'drip') drop(d, 214, 178, 0.86, -0.06);
  // water that stands in both eyes
  if (mark === 'pools') { well(d, 76.6, 1, 1.03, 0.1); well(d, 202, -1, 1.03, 0.1); }
  // eyes that swim, no more
  if (mark === 'glaze') { well(d, 74.4, 1, 0.86, 0.06); well(d, 204.2, -1, 0.86, 0.06); }
  // water that stands along the lower lid of both eyes, and does not fall
  if (mark === 'brim') { well(d, 76.6, 1, 0.98, 0.1); well(d, 202, -1, 0.98, 0.1); }
  // a single one, and it has run down the cheek already
  if (mark === 'onetear') { well(d, 74.4, 1, 0.92, 0.08); d.put(68.6, 174, { size: 0.8 }, () => d.form('0,-13! 1.6,-6 4.6,0.6 5.4,5.6 3.4,9.8 0,11 -3.4,9.8 -5.4,5.6 -4.6,0.6 -1.6,-6', { fill: TEAR.fill, line: TEAR.line, lw: 1.5, inside: () => { d.fill('0,-13! 7,4 5,10 -2,12 3,3!', TEAR.shade); d.dots([[-1.8, 4.6, 1.5, 2.5]], '#ffffff'); } })); }
  // running down both cheeks to the chin
  if (mark === 'tear') for (const [x, s] of [[75, 1], [203.6, -1]]) d.put(x, 157, { sx: 1.1 * s, sy: 0.92 }, () => { const l = '-8.2,-1.6! -6.4,2.6 -5.4,8 -5.2,15 -5.8,22 -6.6,28', r = '5.8,28 4.6,22 4,15 4.4,8 6.6,3.8 10.6,1.4!', low = '-6.6,28 -5,33.4 -0.4,35.6 4.2,33.4 5.8,28'; d.form(`${l} ${low.split(' ').slice(1).join(' ')} ${r.split(' ').slice(1).join(' ')} 3,-0.6`, { fill: 'rgba(238,246,255,.74)', inside: () => { d.fill('2.4,-3! 0.8,8 0.8,16 2.2,25 0.6,30.6 -5,34! 9,38! 13,28! 13,-3!', 'rgba(158,190,236,.5)'); d.dots([[-3.4, 26.4, 1.7, 3.8], [-3, 8.4, 1.1, 4]], '#ffffff'); } }); d.edge(`${l} ${low.split(' ').slice(1).join(' ')} ${r.split(' ').slice(1).join(' ')}`, TEAR.line, 1.25, { taper: 9 }); });
  if (mark === 'yawntear') d.put(209.6, 152.6, { size: 0.92 }, () => d.form('-8.6,-2.8! -3.4,-4 2.4,-3 6,1 6,5.8 2,8.8 -2.8,7.8 -5,3.6 -6.4,-0.4', { fill: 'rgba(243,248,255,.86)', line: TEAR.line, lw: 1.3, inside: () => { d.fill('-9,-3! 2,0 4.4,4 0.6,6.4 -4,6! -4,12! 10,12! 10,-5!', TEAR.shade); d.dots([[-0.8, 2, 1.7, 2]], '#ffffff'); } }));
  // a bubble from the nose, as large as the breath
  if (mark === 'bubble') { const r = 8.6 + 3.6 * (o.breath ?? 0.6), a = -0.12; d.put(141.4, 159, { rot: a }, () => { const x = r * 1.24, round = [212, 244, 278, 314, 350, 26, 62, 96, 122, 148].map((v) => `${(x + Math.cos(v * Math.PI / 180) * r).toFixed(2)},${(Math.sin(v * Math.PI / 180) * r).toFixed(2)}`).join(' '); d.form(`0,0! ${round}`, { fill: 'rgba(226,240,253,.72)', line: 'rgba(92,108,152,.9)', lw: 1.35, inside: () => { d.dots([[x + r * 0.2, r * 0.7, r * 0.86, r * 0.42]], 'rgba(160,196,236,.6)'); d.dots([[x - r * 0.34, -r * 0.42, r * 0.24, r * 0.32, 0.6], [x + r * 0.44, r * 0.4, r * 0.1]], '#ffffff'); } }); }); }
} };

// a letter: black below, colour on it
const letter = (d, s, c, x, y, k, rot = 0) => d.put(x, y, { size: k, rot: d.turned ? -rot : rot, sx: d.turned ? -1 : 1 }, () => { d.inks([].concat(s), BK, 2.3); d.inks([].concat(s), c, 1); });
/** Beside the head, with a line of their own. o.t 0..1 lets the zzz rise; o.taken: there is something on top of the head. */
export const beside = (d, marks, o = {}) => { const t = o.t || 0; for (const mark of listOf(marks)) {
  if (mark === 'zzz') { const z = '-5,-5:2.8 5,-5:2.8! -5,5:2.8! 5,5:2.8'; letter(d, z, '#a9c9ff', 254, 39 - 2 * t, 1); letter(d, z, '#a9c9ff', 271, 20 - 3 * t, 1.36, 0.1); letter(d, z, '#a9c9ff', 293, -3 - 4 * t, 1.76, 0.16); }
  if (mark === 'z') letter(d, '-5,-5:2.8 5,-5:2.8! -5,5:2.8! 5,5:2.8', '#b4d2ff', 267, 25 - 3 * t, 2.26, 0.14);
  if (mark === 'question') { d.put(278, 14, { size: 1.86, rot: d.turned ? -0.14 : 0.14, sx: d.turned ? -1 : 1 }, () => { const s = '-5,-6:3 -2.6,-10.6:3.2 3,-11:3.2 6,-6.6:3.2 3.4,-2:3.2 0.4,1:3.2 0.2,3.6:3'; d.ink(s, BK, 1.9); d.dots([[0.2, 9.4, 3.4]], BK); d.ink(s, '#ffd75e', 1); d.dots([[0.2, 9.4, 1.9]], '#ffd75e'); }); }
  // "!": something has happened
  if (mark === 'alert') for (const [x, y, k, r] of [[270, 5, 1.62, 0.24], [294, 17, 1.4, 0.46]]) d.put(x, y, { size: k, rot: r }, () => { d.form('-4.4,-15! 4.4,-15! 2,3! -2,3!', { fill: '#ff6b5e', line: BK, lw: 2.6 }); d.dots([[0, 10, 4.2]], BK); d.dots([[0, 10, 2.7]], '#ff6b5e'); });
  // "...": still thinking
  if (mark === 'dots') { d.form('250,-8 256,-25 278,-32 304,-30 324,-18 326,-1 310,11 284,15 270,13.4! 258,24! 259,8!', { fill: '#ffffff', line: BK, lw: 3, inside: () => d.fill('248,4! 278,10 308,4 330,-12! 340,24! 248,28!', '#e2dcef') }); d.dots([[268, -8, 4.4], [287.6, -9, 4.4], [307, -10, 4.4]], '#4a3f66'); }
  // a cloud with two small ones that lead to it from the head: a thought
  if (mark === 'thought') { d.g.save(); d.g.translate(-6, 12); d.form('262,-6 258,-17 266,-26 277,-26 284,-34 299,-34 306,-26 318,-22 321,-11 314,-2 303,0 294,6 281,4 272,1', { fill: '#ffffff', line: BK, lw: 2.8, inside: () => d.fill('256,-6! 272,-4 284,0 298,-4 312,-8 326,-18! 330,14! 256,14!', '#e2dcef') }); d.dots([[276, -13.4, 3.7], [290.6, -14.4, 3.7], [305.2, -15.4, 3.7]], '#4a3f66'); for (const [x, y, r] of [[261, 16, 6.4], [249.6, 29, 4.2]]) { d.dots([[x, y, r + 1.3]], BK); d.dots([[x, y, r - 1.2]], '#ffffff'); } d.g.restore(); }
  // a small rain cloud: a day to forget
  if (mark === 'cloud') { d.g.save(); d.g.translate(7, -9); d.inks(['264.6,25:3.4 261,36:3.6', '279,27:3.4 275.4,41:3.6', '293.4,24:3.4 290,35:3.6'], BK, 1.8); d.inks(['264.6,25:3.4 261,36:3.6', '279,27:3.4 275.4,41:3.6', '293.4,24:3.4 290,35:3.6'], '#8fcaf8'); d.form('258,18 249,12 251,2 260,-1 264,-11 276,-14 286,-7 297,-7 304,1 302,12 294,18 276,20', { fill: '#cdc7dd', line: BK, lw: 2.8, inside: () => { d.fill('246,8! 262,12 280,12 296,8 308,0! 308,26! 246,26!', '#a29ac0'); d.ink('262,4:0.8 266,-4:2.4 274,-7:0.8', '#ffffff'); } }); d.g.restore(); }
  // one star at the temple: just as it should be
  if (mark === 'glint') d.put(263, 44, { size: 2.15 }, () => d.form('0,-12! 2.8,-2.8! 10.4,0! 2.8,2.8! 0,12! -2.8,2.8! -10.4,0! -2.8,-2.8!', { fill: '#ffe05e', line: BK, lw: 1.5, inside: () => d.dots([[-0.6, -0.8, 2.8]], '#fffbe6') }));
  // the voice goes out from the mouth
  if (mark === 'voice') { const v = ['242,27:3 247.6,8:6.4 251,-11:2.6', '262,36:3 279,19:6.6 294,4:2.6', '273,55.6:3 292,48:6.4 311,42:2.6']; d.inks(v, BK, 1.8); d.inks(v, '#ff8a62', 1); }
  // the vein: anger
  if (mark === 'vein') d.put(222, 62, { size: 1.12, rot: 0.12 }, () => { const v = ['-4.8,-15:2.8 -4.2,-6.4:3.6 -6.4,-4.2:3.6 -15,-3.8:2.8', '4.8,-15:2.8 4.2,-6.4:3.6 6.4,-4.2:3.6 15,-3.8:2.8', '-4.8,15:2.8 -4.2,6.4:3.6 -6.4,4.2:3.6 -15,3.8:2.8', '4.8,15:2.8 4.2,6.4:3.6 6.4,4.2:3.6 15,3.8:2.8']; d.inks(v, BK, 2.04); d.inks(v, '#ee3f4c', 1.1); });
  if (mark === 'heart') for (const [x, y, k, r] of [[272, 18, 1.62, 0.2], [298, 40, 1.05, 0.34]]) d.put(x, y, { size: k, rot: r }, () => d.form('0,11! -9,3 -12,-4 -8.6,-9.6 -3.4,-9.4 0,-5! 3.4,-9.4 8.6,-9.6 12,-4 9,3', { fill: '#ff7d95', line: BK, lw: 2.4, inside: () => { d.fill('0,11! 9,3 12,-4 9,-9! 7,0 0,7!', '#dd5573'); d.dots([[-6, -4.4, 2.2, 2.8, 0.5]], '#ffe1e6'); } }));
  if (mark === 'sparkle') for (const [x, y, k] of [[272, 16, 1.8], [300, 43, 1.36], [23, 34, 1.5]]) d.put(x, y, { size: k }, () => d.form('0,-12! 2.8,-2.8! 10.4,0! 2.8,2.8! 0,12! -2.8,2.8! -10.4,0! -2.8,-2.8!', { fill: '#ffe05e', line: BK, lw: 1.7, inside: () => d.dots([[-0.6, -0.8, 2.8]], '#fffbe6') }));
  if (mark === 'note') { const n = (x, y, k, r) => d.put(x, y, { size: k, rot: d.turned ? -r : r, sx: d.turned ? -1 : 1 }, () => { for (const [c, m] of [[BK, 1], ['#9cf0d8', 0]]) { d.dots([[-4, 9, 5 + 1.6 * m, 3.9 + 1.6 * m, -0.4]], c); d.ink(`0,8.6:${2.2 + 3 * m} 0.4,-11:${2.4 + 3 * m}! 4,-7.6:${3 + 3 * m} 8.6,-4:${2.4 + 3 * m} 8,1:${1 + 3 * m}`, c); } }); n(276, 1, 1.76, 0.12); n(312, 27, 1.5, 0.28); }
  // thoughts in a tangle: nothing goes right
  if (mark === 'tangle') { const s = '260,14:2 254,-2:2.8 270,-20:3 294,-18:3 303,-2:3 289,10:3 270,4:3 268,-12:3 290,-28:3 312,-20:3 313,2:3 296,17:2.8 280,17:2.4 277,26:1.4'; d.ink(s, BK, 2); d.ink(s, '#8a7bb0', 1); }
  // a puff of breath through the nose: hmph
  if (mark === 'huff') d.put(30, 178, { size: 1.2 }, () => { d.form('15,-3! 7.6,-6 4,-4.4 1.6,-9.6 -5,-11 -9.4,-7 -15.4,-5.6 -17,0.4 -13,4.6 -9,8.8 -2.6,8.4 1.4,5 6,3.4!', { fill: '#ffffff', line: BK, lw: 2.5, inside: () => d.fill('-18,2! -10,3.6 -4,5 2,2 8,0 16,-4! 14,14! -20,14!', '#ddd6ea') }); d.ink('-9.6,-1.6:0.6 -7.4,-4:1.6 -4,-3.4:1.7 -3.4,-0.6:0.7', '#9a8fb0'); });
  // three short rays: all ears, cannot wait; over the head, or at its side where something stands on it (o.taken)
  if (mark === 'ping') for (const [x, y, a, k] of o.taken ? [[262, -8, 0.4, 1.06], [289, 9, 0.76, 1.16], [306, 37, 1.12, 1.06]] : [[125, -18, -0.6, 1.14], [172, -28, 0, 1.26], [219, -18, 0.6, 1.14]]) d.put(x, y, { rot: a, size: k }, () => d.form('0,15! -3,5.4 -5.6,-4 -6,-9.4 -4,-14 0,-16 4,-14 6,-9.4 5.6,-4 3,5.4', { fill: '#ffe05e', line: BK, lw: 2.3, join: 'miter', inside: () => d.fill('1.4,-16! 8,-16! 8,16! 0,16! 2.6,-2', '#ffc23d') }));
} };
/** Short lines beside a hand that moves: [x, y, direction, size]. */
export const flutter = (d, list) => { for (const [x, y, a, k = 1] of list || []) d.put(x, y, { rot: a, size: k }, () => { const s = ['0,-11:1 5,0:3 0,11:1', '9,-15:1 15.6,0:3.2 9,15:1']; d.inks(s, '#ffffff', 1.8); d.inks(s, '#4a3f66', 1); }); };
