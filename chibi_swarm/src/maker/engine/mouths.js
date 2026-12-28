// The mouths. Each is written round (0,0): the middle of its upper lip, in the size the four characters have them (a laugh is 42 wide and 32 high, a grin 40 x 20, a small open one 27 x 20).
// An open mouth: the upper lip, the rest of its edge from the right corner round to the left one, a big tongue, fangs that hang from the lip. Its line stops below, where the lower lip is.
import { K } from './kit.js';

const RIM = '#54202a', DEEP = '#b9465a', TONGUE = '#f88e93', LICK = '#f47f88', MIDDLE = 139.4, TOP = 164;
const LINE = 2.7;
const scale = (str, kx, ky) => K.parse(str).map((p) => ({ ...p, x: p.x * kx, y: p.y * ky }));
const text = (v) => v.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}${p.corner ? '!' : ''}`).join(' ');
// points along a curve, or along some of its pieces, with the way gone so far
const bez = ([a, b, c, e], t) => { const u = 1 - t; return { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * e.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * e.y }; };
const points = (segs) => { const v = []; segs.forEach((s, i) => { for (let j = i ? 1 : 0; j <= 14; j++) v.push(bez(s, j / 14)); }); let l = 0; v.forEach((q, i) => { if (i) l += Math.hypot(q.x - v[i - 1].x, q.y - v[i - 1].y); q.l = l; }); for (const q of v) q.t = q.l / (l || 1); return v; };
const walk = (s) => points(K.segs(typeof s === 'string' ? K.parse(s) : s, false));
// ink along them, from t0 to t1 of the length, running out thin over so many px at the ends that are told
function along(d, all, colour, w, [t0, t1] = [0, 1], [a, b] = [0, 0], least = 0.3) {
  const v = all.filter((q) => q.t >= t0 - 1e-6 && q.t <= t1 + 1e-6), n = v.length - 1, L0 = v[0].l, L1 = v[n].l, W = (q) => w * (a ? Math.min(1, least + (1 - least) * (q.l - L0) / a) : 1) * (b ? Math.min(1, least + (1 - least) * (L1 - q.l) / b) : 1), p = new Path2D();
  v.forEach((q, i) => { const r = W(q) / 2; p.moveTo(q.x + r, q.y); p.arc(q.x, q.y, r, 0, 7); if (i) { const o = v[i - 1], h = Math.atan2(q.y - o.y, q.x - o.x) + Math.PI / 2, c = Math.cos(h), s = Math.sin(h), s0 = W(o) / 2; if (q.x !== o.x || q.y !== o.y) K.poly(p, [[o.x + c * s0, o.y + s * s0], [q.x + c * r, q.y + s * r], [q.x - c * r, q.y - s * r], [o.x - c * s0, o.y - s * s0]]); } });
  d.g.fillStyle = colour; d.g.fill(p);
}
// how high such a line of points lies at x: the lip (its first crossing) or the edge below (its lowest one)
const cross = (v, x, low) => { let y; for (let i = 1; i < v.length; i++) { const a = v[i - 1], b = v[i]; if ((a.x - x) * (b.x - x) > 0 || a.x === b.x) continue; const k = a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x); if (y === undefined) y = k; else if (low) y = Math.max(y, k); } return y; };
// A fang, as the four have them: small, upright, a little blunt. It grows out of the lip: its base is the line of the lip itself (draw that line after it), only its two sides have one of their own, thinner than the mouth's.
// lip, floor: points along the lip and along the edge below. It never reaches further down than six tenths of what is open there; where so little is open that nothing white would be seen there is none.
function fang(d, lip, floor, [x, w = 6, h = 5.8], { share = 0.6, lw = 1.3, colour = RIM } = {}) {
  const y = cross(lip, x), end = floor && cross(floor, x, true); if (y === undefined) return; const room = floor ? (end - y) * share : h; if (!(room > 4.1)) return;
  // both sides stand at the same angle and go up until they meet the lip, wherever that is: so it hangs straight down from a lip that slants, too
  const tall = Math.min(h, room), r = Math.min(w, tall * 1.16) / 2, tip = y + tall, on = (s, t) => [x + s * (0.25 + (r - 0.25) * (t < 0 ? 0 : t) ** 0.86), tip - tall * t], up = (s) => { let t = 0.4; for (; t < 1.7; t += 0.02) { const [px, py] = on(s, t), k = cross(lip, px); if (k === undefined || py <= k) break; } return t; }, a = up(-1), b = up(1), say = (s, t, c = '') => on(s, t).map((n) => n.toFixed(2)).join(',') + c, side = `${say(-1, a, '!')} ${say(-1, a * 0.5)} ${say(-1, 0.04, '!')} ${say(1, 0.04, '!')} ${say(1, b * 0.5)} ${say(1, b, '!')}`;
  d.fill(side, '#ffffff'); along(d, walk(side), colour, lw);
}

// lip: from the left corner to the right one; rest: on from there round below. hooks: the ends of the lip that run past the corners. tongue: x, y, rx, ry. bite: x, w, h of the fangs, the far one and the near one. gap: how much of the lower edge has no line
const OPEN = {
  // the small one with a cat's upper lip
  kitten: { lip: '-12,0.4! -9.4,2.8 -5.8,3 -2.4,1 0,-1.2 2.4,1 5.8,3 9.4,2.8 12,0.4!', rest: '12,0.4! 11.8,7 8.8,14.4 4.4,18.6 0,19.6 -4.4,18.6 -8.8,14.4 -11.8,7 -12,0.4!', hooks: ['-15,-2.8 -14,-0.6 -12,0.6', '15,-2.8 14,-0.6 12,0.6'], tongue: [1, 20.6, 12.6, 12.4], bite: [[-7.2, 5, 5], [7.2, 5, 5]], gap: 0.2 },
  // the same, laughing
  cheer: { lip: '-15.4,1! -12,3.6 -7.4,3.4 -3,0.8 0,-1.8 3,0.8 7.4,3.4 12,3.6 15.4,1!', rest: '15.4,1! 15.6,10 12,20.4 6,27 0,28.4 -6,27 -12,20.4 -15.6,10 -15.4,1!', hooks: ['-18.8,-3 -17.6,-0.4 -15.4,1.2', '18.8,-3 17.6,-0.4 15.4,1.2'], tongue: [1.4, 29.4, 17, 18], bite: [[-9.4, 6.2, 6.2], [9.4, 6.2, 6.2]], gap: 0.17 },
  // plain and open, for speaking
  open: { lip: '-15.4,-0.4! -9,1.8 -3.4,1.2 0,0.2 3.4,1.2 9,1.8 15.4,-0.4!', rest: '15.4,-0.4! 15.6,6.6 12.4,14.8 6.4,20.4 0,21.8 -6.4,20.4 -12.4,14.8 -15.6,6.6 -15.4,-0.4!', tongue: [1.6, 23, 16, 14.6], bite: [[-9.4, 6, 5.8], [9.4, 6, 5.8]], gap: 0.18 },
  // small, round below: speaking with care
  gentle: { lip: '-12.6,1.8 -11.6,0 -6,-0.8 0,-1 6,-0.8 11.6,0 12.6,1.8', rest: '12.6,1.8 11.6,7.6 7.4,13 0,15.4 -7.4,13 -11.6,7.6 -12.6,1.8', tongue: [1, 17.6, 11.4, 9], bite: [[-6.4, 5, 4.8], [6.4, 5, 4.8]], gap: 0.22, soft: true },
  // from the belly
  laugh: { lip: '-20,-1.6! -14.6,1.2 -8.6,0.4 -3,-1.4 2.4,-0.4 7.4,1.8 13,1 20,-2.6!', rest: '20,-2.6! 21.8,8 19,20 11,28.6 0,31.2 -11,29 -19,20.4 -21.8,9 -20,-1.6!', tongue: [2, 34, 23, 21.6], bite: [[-13, 6.6, 6.6], [12.4, 6.6, 6.6]], gap: 0.17 },
  // a shout: wide, flat above, wider below
  shout: { lip: '-16.6,1.4! -11.6,-1.4 -5.6,-3 0,-3.4 5.6,-3.2 11.6,-1.8 16.6,0.8!', rest: '16.6,0.8! 21,9 23,17.6 18,22.4 8,20.8 0,20.4 -8,20.8 -18,22.4 -23,17.6 -21,9 -16.6,1.4!', tongue: [3, 25, 24, 16], bite: [[-9.6, 6, 6], [9.6, 6, 6]], gap: 0.2 },
  // the same, slanting: scolding
  scold: { lip: '-18.2,7.6 -16.8,2.4 -12.2,-0.8 -5.8,-2.8 1,-4 7.4,-4.3 13,-2.4 16.6,2', rest: '16.6,2 18.9,8.4 18.8,15.4 16,21.4 9.4,24 0,23.4 -9,23.8 -15.6,21.2 -18.4,14.6 -18.2,7.4', tongue: [3, 28, 22, 18], bite: [[-10.8, 5.6, 5.6], [8.6, 6.2, 6.2]], gap: 0.2, soft: true },
  // crying aloud: the lip trembles, the corners hang
  wail: { lip: '-22.6,13 -20,4 -14.6,-0.4 -9,0.6 -4.4,2.4 0,0.4 4.4,2.2 9,-0.6 14.6,-0.6 20,4 22.6,13', rest: '22.6,13 22.4,20.6 18,24.8 11,24.4 0,22.6 -11,24.4 -18,24.8 -22.4,20.6 -22.6,13', tongue: [2, 27.4, 24, 16.4], bite: [[-11.6, 5.8, 5.8], [11.6, 5.8, 5.8]], gap: 0.28, soft: true },
  // a yawn
  yawn: { lip: '-17,14 -15.6,6 -10.6,0.6 -4,-1.4 3,-1.6 10,0.2 15.4,5.4 17,14', rest: '17,14 16.4,22.6 12.2,29.8 6.4,33.6 0,34.8 -6.4,33.6 -12.2,29.8 -16.4,22.6 -17,14', tongue: [1.6, 34, 18, 18], bite: [[-7, 5.6, 5.6], [7, 5.6, 5.6]], gap: 0.24, soft: true },
  // unsteady: a trembling band
  wavy: { lip: '-19,7 -16.8,1.4 -11.4,0 -4.4,2.6 2.6,2.4 9.6,-0.4 16.2,0.6 19,6', rest: '19,6 17.6,11.4 12.4,12.4 6.4,10 0,10.8 -6.4,10 -12.4,12.8 -17.6,12 -19,7', tongue: [1, 13.6, 20, 9.4], bite: [[-11, 5.4, 5], [11, 5.4, 5]], gap: 0.16, soft: true },
  // the same and larger, slack: dizzy, or asleep
  slack: { lip: '-22,11 -20,3.8 -14,0.4 -7.6,2 0,3.4 7.6,1.4 14,-0.4 20,3.4 22,10.4', rest: '22,10.4 20.6,17 15,19.4 7.4,17.4 0,18.6 -7.4,17.6 -15,20 -20.6,17.6 -22,11', tongue: [2, 21.4, 23, 13], bite: [[-13, 5.8, 5.4], [13, 5.8, 5.4]], gap: 0.2, soft: true },
  // breathing through it, asleep
  breath: { lip: '-12,7 -10.6,2.8 -6.4,0.2 -0.8,-0.8 5.2,-0.2 10,2.6 12,7.2', rest: '12,7.2 10.4,11.6 5.4,13.2 0,13.4 -5.4,13.2 -10.4,11.6 -12,7', tongue: [1.4, 14.2, 12.4, 8.4], bite: [[-5.6, 4.6, 4.2], [5.8, 4.6, 4.2]], gap: 0.3, soft: true },
  // oh
  oh: { lip: '-8.4,9.4 -7,3 -1.4,-1.6 4.6,0.6 8.2,8', rest: '8.2,8 8.6,15 4.4,20.8 -1,21.4 -6.6,17 -8.4,9.4', tongue: [1.6, 21.6, 9.4, 11.6], gap: 0.26, soft: true },
  // begging: a small one, hopeful
  beg: { lip: '-9,0.4! -6.2,2.4 -3,2.3 0,1.2 3,2.3 6.2,2.4 9,0.4!', rest: '9,0.4! 8.8,6.4 5.8,11.8 0,13.6 -5.8,11.8 -8.8,6.4 -9,0.4!', tongue: [0.4, 15, 9, 7.6], gap: 0.22 },
  // pleased with itself: one corner drawn up, a fang below it
  smirk: { lip: '-14.4,1.6! -9,2 -4,0.8 1.6,0.6 7,0.6 13,-1.4 18.6,-4.8!', rest: '18.6,-4.8! 19.4,2 16.6,9.6 10.4,15 2.4,16.6 -5.4,14.4 -11.4,8.8 -14.4,1.6!', tongue: [3, 20.6, 15, 13], bite: [[-7.6, 5.6, 5.4], [10, 6.2, 6]], gap: 0.2, hooks: ['-19.2,-2.6 -17,0.4 -14.4,1.6', '20.8,-8.4 19.8,-6.4 18.6,-4.8'] },
  // up to something: a small one that curls up at one corner, a fang under it. (No row of teeth, here or in the next one: a white bar in the face goes with nobody.)
  snide: { lip: '-12.4,2.4! -8,4 -3.6,3.2 0,1.6 4.4,2 9.4,0.8 15.6,-3.4!', rest: '15.6,-3.4! 16.4,3 13.6,10 8,14.4 1.6,15.4 -5,13.4 -10,8.8 -12.4,2.4!', tongue: [3, 19.4, 13, 11], bite: [[-6.6, 5.8, 5.4], [9.2, 7, 6.8]], gap: 0.2, hooks: ['-16.6,-1.2 -14.8,1.2 -12.4,2.4', '19,-8.4 17.6,-5.6 15.6,-3.4'] },
  // from ear to ear: wide, not high
  grin: { lip: '-20,-2.4! -14,2 -7,3.6 0,3.8 7,3.4 14,1.6 20,-3!', rest: '20,-3! 19.8,5.6 15.6,13.4 8.4,18 0,19.2 -8.4,18 -15.6,13.4 -19.8,6 -20,-2.4!', tongue: [1.6, 22.6, 18, 12], bite: [[-12, 5.8, 5.4], [12, 6.2, 5.8]], gap: 0.18, hooks: ['-23.4,-6.8 -22,-4.4 -20,-2.4', '23.4,-7.4 22,-5 20,-3'] },
  // a laugh at somebody: one corner far up
  jeer: { lip: '-17.4,3.4! -12.4,4.6 -6,3.8 0,2.8 6,1.6 12.6,-0.6 19.4,-4.2!', rest: '19.4,-4.2! 21.4,3.6 19.6,13 13.4,22 3,26 -7,24.2 -14,17.4 -17.4,3.4!', tongue: [4.6, 30, 18.6, 17.6], bite: [[-9.8, 5.8, 5.4], [10.6, 6.2, 5.8]], gap: 0.18, hooks: ['-21,-0.6 -19.6,2 -17.4,3.4', '21.4,-8 20.6,-6 19.4,-4.2'] },
  // a little one, asking
  ask: { lip: '-11.6,8 -10.6,3.4 -5.8,1.2 0,2.2 5.8,1.2 10.6,3.4 11.6,8', rest: '11.6,8 10.4,13.6 6,17.4 0,18.8 -6,17.4 -10.4,13.6 -11.6,8', tongue: [0.4, 20, 9.4, 7.6], gap: 0.4, soft: true },
};
// from closed to open when one with a closed mouth speaks
const SPEAKS = { small: 'gentle', smile: 'gentle', firm: 'gentle', keen: 'gentle', cat: 'kitten', pout: 'ask', huff: 'ask', lick: 'kitten', blep: 'kitten', frown: 'ask', tremble: 'wavy', skew: 'oh' };

// the lip and its two ends that run past the corners, in one line
const hooked = (a, lip, b) => [...a.slice(0, -1), ...lip, ...b.slice(0, -1).reverse()].map((p) => ({ ...p, corner: false }));

function maw(d, id, { kx = 1, ky = 1, fangs = 0, drool = 0 } = {}) {
  const m = OPEN[id], lip = scale(m.lip, kx, ky < 1 ? 0.5 + 0.5 * ky : 1), rest = scale(m.rest, kx, ky), v = [...lip.slice(0, -1), { ...rest[0], y: lip[lip.length - 1].y }, ...rest.slice(1, -1)], all = text(v), segs = K.segs(v, true), top = points(segs.slice(0, lip.length - 1)), low = points(segs.slice(lip.length - 1)), [tx, ty, rx, ry] = m.tongue, g = m.gap / 2;
  d.form(all, { fill: DEEP, inside: () => { d.dots([[tx * kx, ty * ky + 1, rx * kx, ry * Math.max(0.35, ky)]], TONGUE); if (fangs && m.bite) for (const [x, w, h] of m.bite.slice(fangs > 1 ? 0 : 1)) fang(d, top, low, [x * kx, w * Math.min(1.1, kx), h]); } });
  along(d, low, RIM, LINE, [0, 0.5 - g], [0, 6], 0.5); along(d, low, RIM, LINE, [0.5 + g, 1], [6, 0], 0.5);
  const [h0, h1] = (m.hooks || []).map((h) => scale(h, kx, ky < 1 ? 0.5 + 0.5 * ky : 1)); if (h0) along(d, walk(hooked(h0, lip, h1)), RIM, LINE, [0, 1], [4, 4], 0.66); else along(d, top, RIM, LINE);
  // drool: a small round drop that hangs over the lower lip at one corner, nearly clear
  if (drool) { const x = (id === 'breath' ? 7.6 : 11) * kx, y = low.reduce((a, q) => (Math.abs(q.x - x) < Math.abs(a.x - x) && q.y > 6 ? q : a)).y - 1, h = 3.6 + 4.6 * drool, edge = `${x - 2.7},${y}! ${x - 2.8},${y + h * 0.4} ${x - 3.2},${y + h * 0.7} ${x},${y + h} ${x + 3.2},${y + h * 0.7} ${x + 2.8},${y + h * 0.4} ${x + 2.7},${y}!`; d.form(edge, { fill: 'rgba(250,251,255,.9)', inside: () => d.fill(`${x + 1.2},${y}! ${x + 1.2},${y + h * 0.5} ${x + 0.4},${y + h * 0.78} ${x - 3},${y + h * 0.9}! ${x - 3},${y + h + 2}! ${x + 6},${y + h + 2}! ${x + 6},${y}!`, '#d3dcf0') }); along(d, walk(edge), '#857d97', 1.2); }
}

const THIN = '#3f141e'; // a shut mouth is only a line: darker and a little heavier, or it is gone at the size in the room
const line = (d, s, k = 1.14) => d.ink(s, THIN, k), lines = (d, l, k) => l.forEach((s) => line(d, s, k));
// two short strokes below a mouth that is pressed together: the chin trembles
const SHUT = {
  small: (d) => line(d, '-6.4,1.6:2.3 -3.4,3.6:2.6 0,4.2:2.7 3.4,3.6:2.6 6.4,1.6:2.3'),
  // level, the lips closed: earnest
  firm: (d) => line(d, '-8,2.8:2.4 -4.2,3.1:2.7 0,3.2:2.8 4.2,3.1:2.7 8,2.8:2.4'),
  // busy with something: a short line, its ends a little up
  keen: (d) => line(d, '-10.4,3.5:2.6 -6,3.9:2.8 0,4:2.9 6,3.6:2.8 10.4,2.7:2.6'),
  smile: (d) => { line(d, '-14,-1:2.4 -10,3.7:2.8 -5,6.5:2.9 0,7.2:2.9 5,6.5:2.9 10,3.7:2.8 14,-1:2.4'); },
  cat: (d) => line(d, '-15,0:2.4 -12.6,4.8:2.7 -8,7:2.9 -3.6,5.4:2.8 0,0.6:2.7 3.6,5.4:2.8 8,7:2.9 12.6,4.8:2.7 15,0:2.4'),
  frown: (d) => { line(d, '-12.4,8.4:2.4 -8,4.4:2.8 -3.2,2.4:3 1.6,2.4:3 6.6,4.6:2.8 11,8.8:2.4'); },
  // pressed together and trembling, a small arch at each end; the fangs may show, tucked under these. Below it the chin is drawn together
  tremble: (d, { fangs }) => { const s = '-18.6,6.4:1.6 -16,3.1:1.9 -12,2.1:2 -6.4,4.5:2 0,2.8:2 6.4,4.5:2 12,2.1:2 16,3.1:1.9 18.6,6.4:1.6', lip = walk(s); if (fangs) for (const x of fangs > 1 ? [-12.4, 12.4] : [12.4]) fang(d, lip, null, [x, 5.2, 5.4], { lw: 1.1, colour: THIN }); line(d, s); d.alpha(0.6, () => d.inks(['-2.8,10.6:1 -3.5,13.6:1.4', '1.8,10.6:1 3.4,13.6:1.4'], d.skin.soft)); },
  // to one side, the corner turned in
  pout: (d) => lines(d, ['-10.4,4.2:2.2 -6.4,2.7:2.7 -2,2.6:2.8 2.6,3.7:2.8 6.4,3.8:2.6', '11,-3.4:2.1 7.8,0.2:2.7 6.6,4:2.9 7.6,7.8:2.7 10.2,10.8:2.1']),
  // the same with full cheeks: a flat wavy lip that ends at the short stroke of the cheek. With a fang the stroke is the outer edge of that one tooth and ends at its tip
  huff: (d, { fangs }) => { const s = '-9.6,5.6:1.6 -6,3.8:1.9 -2.4,2.5:2 1.4,3.6:2 4.6,4:2 7.4,3.7:1.9'; if (fangs) { d.fill('1.6,3! 3.2,6.2 5.8,9.8! 6.8,9.8! 7.3,6.6 7.4,3!', '#ffffff'); d.ink('1.7,3.6:1.2 3.4,6.8:1.2 6.1,9.9:1.2', THIN); } lines(d, [s, fangs ? '10.8,-2.8:1.5 8.4,0.5:1.9 7.5,3.8:2 7.3,7:1.7 6.5,9.9:1.2' : '10.6,-2.4:1.5 8.3,0.6:1.9 7.4,3.8:2.1 7.7,7.2:1.9 9,10.2:1.5']); },
  skew: (d) => line(d, '-15.6,8:2.5 -11.4,3.6:2.9 -6,4.2:3.1 -0.8,7.2:3.1 4.6,6.2:3.1 9.2,1.4:2.9 15,0.8:2.5'),
  // the tongue at the corner: something has to work out. It comes out over the lip, whose line is its lower end
  lick: (d) => { const s = '-17,1.4 -12.4,4.8 -6,6.4 1,6.2 8,4.9 13.8,1.8 17.8,-2.4', arc = '18.8,-6 15.8,-9 10.8,-8.6 6,-4.4 3.6,1 3,6!', tip = '3,6! 8,4.9 13.8,1.8 17.8,-2.4 ' + arc.slice(0, -5); d.fill(tip, LICK); d.clip(tip, () => { d.fill('11.6,6! 15,1 16,-4.6 13.4,-11! 26,-11! 26,8!', '#e26b78'); d.ink('8,3.4:0.9 9.8,-0.4:1.7 12.4,-3.8:0.5', '#c4505f'); }); along(d, walk(`${s} ${arc}`), THIN, 2.7, [0, 1], [4, 0], 0.7); },
  // it hangs out below the lip: oops
  blep: (d) => { const arc = '-8,5.4! -9,11.8 -6,18.6 0.2,20.8 6.6,18.4 9.2,11.8 8.2,5.4!', all = arc + ' 3.6,4.4 0,1 -3.6,4.4'; d.fill(all, LICK); d.clip(all, () => { d.fill('-10.4,14! 0,18.2 10.4,13! 10.4,25! -10.4,25!', '#e26b78'); d.ink('0.2,5:0.8 0.4,9.4:1.8 0.3,14:0.5', '#c4505f'); }); along(d, walk(arc), RIM, 2.6); line(d, '-15,-0.6:2.3 -12.6,3.8:2.6 -8,5.6:2.7 -3.6,4.4:2.7 0,1:2.6 3.6,4.4:2.7 8,5.6:2.7 12.6,3.8:2.6 15,-0.6:2.3'); },
  // lips on a straw or on the rim of a cup
  sip: (d) => { line(d, '-6.4,3:1.4 -3,1:2.7 0,2.6:3 3,1:2.7 6.4,3:1.4'); },
};
export const MOUTHS = [...Object.keys(SHUT), ...Object.keys(OPEN)];

/** e: the face ({ mouth, fang, at: [dx, dy], wide, drool }); o.talk 0..1: 0 the mouth as the face has it, a half closed for a moment, 1 wide open. */
export function mouth(d, look, e, o = {}) {
  const t = Math.max(0, Math.min(1, o.talk || 0)), fangs = Math.max(e.fang || 0, look.fang || 0), [dx, dy] = e.at || [0, 0]; let id = e.mouth, kx = e.wide || 1, ky = e.tall || 1;
  if (id === 'none') return; const speaks = t > 0.04;
  if (speaks && !OPEN[id]) { id = SPEAKS[id] || 'gentle'; const k = K.smooth(0, 1, t); kx *= 0.72 + 0.28 * k; const low = id === 'ask' ? 0.6 : 0.34; ky *= low + (1 - low) * k; }
  else if (speaks) { const k = t < 0.5 ? 1 - 0.92 * t : 0.54 + (id === 'kitten' ? 1.5 : id === 'cheer' ? 1.14 : 1.04) * (t - 0.5); ky *= k; kx *= 1 - 0.14 * Math.sin(Math.PI * t) + (id === 'laugh' ? 0.07 * K.smooth(0.5, 1, t) : 0); }
  const grow = e.mouth === 'breath' || e.mouth === 'slack' ? 1 + 0.1 * (o.breath || 0) : 1;
  d.put(MIDDLE + dx, TOP + dy + (e.y || 0), { rot: e.tilt || 0, size: OPEN[id] ? 1 : e.size || 1 }, () => { if (OPEN[id]) maw(d, id, { kx, ky: ky * grow, fangs, drool: speaks ? 0 : e.drool ? e.drool * (0.9 + 0.3 * (o.breath || 0)) : 0 }); else SHUT[id](d, { fangs }); });
}
