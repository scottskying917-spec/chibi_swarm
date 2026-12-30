// The body: the skin of trunk, arms and legs, the hands, and how sleeves, tops, skirts, trousers, socks and shoes are laid on it.
// An object says numbers and draws its own details; where it goes in a pose is worked out here, once for all objects.
import { K, BK } from './kit.js';
import { HANDS } from './hands.js';
export { HANDS };

// A bare wrist: the hands were written to come out of a sleeve and begin wide. Where no sleeve ends at the wrist, the same hand runs in to the width of the arm (r: half of it),
// and its shade goes on from the arm's instead of being the shadow of a cuff. axis: how far the arm lies beside the middle of the hand; light: where the light side is moved, in the hand's own turn.
const ends = new Map();
const along = (h) => { const [x, y, a] = h.at, c = Math.cos(a), s = Math.sin(a); return { to: (X, Y) => [(X - x) * c + (Y - y) * s, (Y - y) * c - (X - x) * s], from: (t, n) => [x + t * c - n * s, y + t * s + n * c] }; };
const wristOf = (h) => { if (ends.has(h)) return ends.get(h); let form; h.draw(null, {}, { form: (g, p) => { form ??= p; }, fill() {}, inks() {} }); const A = along(h), e = [0, 0]; for (const [a, , , b] of K.segs(form, true)) for (let i = 0; i <= 12; i++) { const [t, n] = A.to(a.x + (b.x - a.x) * i / 12, a.y + (b.y - a.y) * i / 12); if (t > -1.5 && t < 3.5) { e[0] = Math.min(e[0], n); e[1] = Math.max(e[1], n); } } ends.set(h, e); return e; };
function bareHand(g, h, tone, { r, axis = 0, light = [0, 0], edge }) {
  const A = along(h), [lo, hi] = wristOf(h), bend = (x, y) => { const [t, n] = A.to(x, y), k = 1 - K.smooth(0, 15, t), want = axis + (n < 0 ? n * r / Math.max(4, -lo) : n * r / Math.max(4, hi)); return A.from(t, n + (want - n) * k); };
  const move = (str) => K.parse(str).map((q) => { const [x, y] = bend(q.x, q.y); return { ...q, x, y }; }), shut = (str) => { const all = K.parse(str), far = all.map((q) => A.to(q.x, q.y)[0] > 2.4), cut = far.findIndex((f, i) => !f && far[(i + 1) % far.length]) + 1, v = [...all.slice(cut), ...all.slice(0, cut)].filter((q) => A.to(q.x, q.y)[0] > 2.4), m = v.map((q) => { const [x, y] = bend(q.x, q.y); return { ...q, x, y }; }), low = A.to(v[0].x, v[0].y)[1] < A.to(v[v.length - 1].x, v[v.length - 1].y)[1], on = (q, i) => { const [x, y] = A.from(...edge[(q === v[0]) === low ? 0 : 1][i]); return { x, y, corner: !!i }; }, a = v[0], b = v[v.length - 1]; m[0].corner = m[m.length - 1].corner = false; return [on(a, 1), on(a, 0), ...m, on(b, 0), on(b, 1)]; }, near = (str) => K.parse(str).some((q) => A.to(q.x, q.y)[0] < 5);
  const kit = { form: (g, str, o) => { const p = shut(str), q = K.path(p); K.form(g, q, { fill: tone.base, inside: () => { g.fillStyle = tone.shade; g.fill(q); g.save(); g.translate(...light); g.fillStyle = tone.base; g.fill(q); g.restore(); if (o.inside) o.inside(g); } }); K.edge(g, p, o.line, 2.8, { closed: true, live: 0.12 }); return q; }, fill: (g, str, c) => { if (!near(str)) K.fill(g, K.path(move(str)), c); }, inks: (g, l, c) => { for (const v of l) K.ink(g, move(v), c); } };
  h.draw(g, tone, kit);
}

const CHIN_SHADE = '62,150! 240,180! 240,203! 200,207.4 170,213 138,214.6 104,211 84,205 62,194.6 47.6,181 45,166!';

// ---------- the trunk ----------
const YS = [199, 203, 210, 220, 232, 246, 260, 274, 288, 300, 314, 330];
const LEFT = [[107, 97.6, 91, 89.8, 88.8, 90.4, 94.6, 91, 85, 81.6, 79.6, 78], [107, 98, 88.8, 87.2, 86, 85, 88, 84.4, 79, 75, 71, 67]];
const RIGHT = [[196, 201, 203, 199, 194.6, 191.6, 188.4, 193, 199.6, 203, 205, 206], [196, 206, 204, 198, 193.8, 194, 196.6, 200, 205.4, 210, 214, 219]];
const pick = (t, y) => { if (y <= YS[0]) return t[0]; for (let i = 1; i < YS.length; i++) if (y <= YS[i]) return t[i - 1] + (t[i] - t[i - 1]) * (y - YS[i - 1]) / (YS[i] - YS[i - 1]); return t[t.length - 1]; };
// how far left and right a cloth of this fit reaches at a height (0: on the skin, 1: a jacket)
export const reach = (y, fit = 0) => [pick(LEFT[0], y) + (pick(LEFT[1], y) - pick(LEFT[0], y)) * fit, pick(RIGHT[0], y) + (pick(RIGHT[1], y) - pick(RIGHT[0], y)) * fit];
const n1 = (v) => +v.toFixed(1), pt = (x, y, c = '') => `${n1(x)},${n1(y)}${c}`;
// the outline of a top. shoulders: whole | strap | off; hem: height of its lowest point in the middle
export function trunkPath({ fit = 0.3, hem = 298, shoulders = 'whole', sag = 10 } = {}) {
  const yl = hem - sag, yr = hem - sag * 1.1, L = (y) => reach(y, fit)[0], R = (y) => reach(y, fit)[1], rows = YS.slice(3).filter((y) => y < Math.min(yl, yr) - 6), up = [], down = [];
  const top = shoulders === 'whole' ? { a: [pt(107, 199, '!'), pt(L(203), 203), pt(L(210), 210)], b: [pt(R(210), 210), pt(R(203), 203), pt(196, 197, '!')] } : shoulders === 'strap' ? { a: [pt(113, 199, '!'), pt(107.4, 206), pt(101, 214), pt(92, 221.6, '!')], b: [pt(196, 221.6, '!'), pt(188, 214), pt(182.6, 206), pt(178, 198, '!')] } : { a: [pt(L(226) + 1, 225, '!')], b: [pt(R(226) - 1, 224, '!'), pt(182, 220), pt(166, 217.6), pt(150, 220.6), pt(133, 229, '!'), pt(120, 221), pt(106, 219.4), pt(97, 221)] };
  for (const y of rows) { if (shoulders !== 'whole' && y < 232) continue; up.push(pt(L(y), y)); down.unshift(pt(R(y), y)); }
  const mid = 129, a = L(yl), b = R(yr), hemPts = [pt(a, yl, '!'), pt(a + (mid - a) * 0.5, yl + (hem - yl) * 0.72), pt(mid + 8, hem), pt(mid + 8 + (b - mid - 8) * 0.55, yr + (hem - yr) * 0.68), pt(b, yr, '!')];
  return [...top.a, ...up, ...hemPts, ...down, ...top.b].join(' ');
}
// Beside the hem of a shirt: the two corners of the hem are looked for in its outline; what is worn below is cut off from there outwards and the cut gets a line.
// full: trousers that puff out come from below the hem in a round, a straight cut left them with a corner
export function underHem(test, path, dx = 0, full = false) {
  let l = [0, 0, -1e9], r = [0, 0, -1e9]; for (let y = 262; y < 320; y++) { let a = 40, b = 250; while (a < 250 && !test.isPointInPath(path, a + dx, y)) a += 0.5; if (a >= 250) break; while (!test.isPointInPath(path, b + dx, y)) b -= 0.5; if (y * 0.6 - a > l[2]) l = [a, y, y * 0.6 - a]; if (y * 0.6 + b > r[2]) r = [b, y, y * 0.6 + b]; }
  const out = full ? [[2, 0.9], [6.4, 3.4], [10.4, 7.6], [13.6, 13], [16, 20], [30, 80]] : [[2, 1.6], [5, 6.4], [9, 12.6], [60, 66]], edge = [...out.map(([x, y]) => [l[0] - x, l[1] + y]).reverse(), [l[0] + 1, l[1] - 0.4], [r[0] - 1, r[1] - 0.4], ...out.map(([x, y]) => [r[0] + x, r[1] + y])].map(([x, y]) => [x + dx, y]), side = (v, y) => K.area([...v, [v.at(-1)[0], y], [v[0][0], y]]);
  const area = side(edge, 700), above = side(edge, -300);
  return { area, trim(g) { g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = BK; g.fill(above); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = BK; g.lineWidth = 5.2; g.lineJoin = 'round'; for (const v of [edge.slice(0, edge.length / 2), edge.slice(edge.length / 2)]) { g.beginPath(); v.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } g.restore(); } };
}
export const NECKS = { round: '116,190! 118,204 126,211.6 137,214.4 148,212 157,205 161,190!', wide: '104,190! 108,206 120,216 136,219.6 152,217.4 168,208 175,190!', v: '116,190! 119,206 126,220 133,232! 143,220 154,206 160,190!', deep: '114,190! 116,210 122,228 130,243! 142,228 155,210 162,190!', square: '112,190! 111,219! 164,219.6! 167,190!', high: null };
export const SKIN_TRUNK = trunkPath({ fit: 0, hem: 312, sag: 6 });
export function bareTrunk(d) { const s = d.skin; d.form(SKIN_TRUNK, { fill: s.base, line: BK, lw: 2.6, inside: () => { d.fill(CHIN_SHADE, s.shade); d.fill('186,214! 188,240 182,262 190,290! 214,290! 210,210!', s.shade); d.inks(['119,214.4:0.4 113,217.4:1.3 107,217:0.4', '150,215.6:0.4 158,218.4:1.3 168,217:0.4', '129.6,270:0.6 129.2,275:1.6'], s.soft); } }); }
const hemOf = (it) => it.hem ?? 298;
// The cloth of a top over it: form, shadow under the chin and the breast, its own drawing, its edge
export function topForm(d, it) {
  const c = d.c[0], path = it.trunk ? (typeof it.trunk === 'function' ? it.trunk(d) : it.trunk) : trunkPath(it), neck = it.neck === undefined ? NECKS.round : NECKS[it.neck] !== undefined ? NECKS[it.neck] : it.neck, { g } = d;
  g.save(); if (neck) { const hole = new Path2D(); hole.rect(-400, -400, 1200, 1200); hole.addPath(K.path(neck)); g.clip(hole, 'evenodd'); }
  d.form(path, { fill: c.base, inside: () => {
    if (it.shade !== false) { d.fill(CHIN_SHADE, c.shade); if (it.bust === 1) { d.fill('84,249! 90,245.4 98,244.4 108,246.6 119,253 128.6,261! 118,263.4 106,264 96,261.4 89.6,257.6! 86,258!', c.shade); d.fill('130.6,259! 143,252 156,249 168,248.6 178,250.4 189,254! 189,264! 176,266 164,266.2 150,265 138,262!', c.shade); } else if (it.bust !== false && hemOf(it) > 262) d.alpha(0.62, () => d.fill('80,251! 92,251.6 104,250.6 116,254.6 127,261.4! 131,261.4! 143,254.6 158,251.8 174,252.4 194,250! 194,262! 176,262.4 160,261.4 146,263 130,269.6! 116,263.6 103,260.4 92,261.4 80,263!', c.shade)); d.fill('200,236! 193,246 187,264! 190,280 193,300! 230,300! 220,210!', c.shade); }
    if (it.inside) it.inside(d); } });
  if (it.line !== false) d.edge(path, BK, 2.8, { closed: true });
  g.restore();
  if (neck) { d.clip(path, () => d.edge(neck, BK, 2.4, { closed: true })); }
  if (it.front) it.front(d);
}

// ---------- arms ----------
const BARE = [21.5, 23, 22, 20, 17.4];
/** A sleeve follows the forearm and the hand turns in its opening: a cuff turned as far as the hand would run into its own elbow (0.42: as far as the cloth goes along). */
const straight = (A, S) => { if (!((S?.to ?? 0) >= 1.95) || A.endA === undefined) return A; if (A.sleeved) A = { ...A, p: A.p.map(([x, y, u]) => (u >= 2 ? [x + A.sleeved[0], y + A.sleeved[1], u] : [x, y, u])) }; const [a, b] = A.p.slice(-2), d = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(Math.sin(A.endA - d), Math.cos(A.endA - d)), w = Math.max(-0.42, Math.min(0.42, v)); return w === v ? A : { ...A, endA: A.endA - v + w, turn: (A.turn ?? 0) + v - w }; };
// all there is to know of one arm in this pose with this sleeve on it. An arm that is folded tightly is two pieces, the forearm lying on the upper arm.
export function armOf(A, S, near) {
  A = straight(A, S);
  // with a bare wrist the arm itself runs out into the direction of its hand, so that nothing breaks off there
  const bareEnd = Math.min(2, S?.to ?? 0) < 1.95 && A.hand && A.endA !== undefined, runs = (pts) => { if (!bareEnd) return K.way(pts, A.endA); const [x, y] = pts[pts.length - 1], w = K.way([...pts, [x + 11 * Math.cos(A.endA), y + 11 * Math.sin(A.endA), 2.4]]); return w.filter((q) => q.u <= 2 + 1e-6); };
  const way = runs(A.p), at = (u) => A.p.reduce((a, b) => Math.abs(b[2] - u) < Math.abs(a[2] - u) ? b : a), E = at(1), P0 = A.p[0], P2 = A.p[A.p.length - 1], a1 = Math.atan2(E[1] - P0[1], E[0] - P0[0]), a2 = Math.atan2(P2[1] - E[1], P2[0] - E[0]);
  let turn = Math.abs(a2 - a1); if (turn > Math.PI) turn = 2 * Math.PI - turn; const wide = (S?.to ?? 0) >= 1.95 && S.w[S.w.length - 1] > 46, folded = A.fold ?? turn > (wide ? 1.59 : 2.05), k = folded ? 0 : 0.07 * Math.sin(turn / 2) ** 2, bend = (u) => 1 + k * Math.exp(-(((u - 1) / 0.42) ** 2)), fat = A.fat ?? 1;
  const from = S?.from ?? 0, to = Math.min(2, S?.to ?? 0), wb = (u) => K.mix(BARE, u / 2) * bend(u) * fat, wc = (u) => K.mix(S.w, (u - from) / (to - from)) * bend(u) * fat, bulge = A.bulge ?? 3, cl = to > from, up = K.way([[P0[0], P0[1], 0], [E[0], E[1], 1]]), low = runs([[E[0], E[1], 1], [P2[0], P2[1], 2]]);
  // a bare arm ends where the wrist of its hand begins
  const back = to >= 1.95 || !A.hand ? 0 : Math.min(0, -3.4 + (A.off ?? 0)), tail = (w) => { const L = w[w.length - 1].l + back; if (!back) return 2; const i = w.findIndex((q) => q.l >= L), b = w[i], a = w[i - 1]; /* exactly there: on a long forearm the points of the way lie further apart than the hand is let in, and the hand would join on to itself */ return a ? a.u + (b.u - a.u) * (L - a.l) / (b.l - a.l || 1) : b.u; };
  const segs = folded ? [{ way: up, bare: K.tube(up, wb, { u0: 0, u1: 1, bulge: A.fold ? 15 : 0 }), cloth: cl ? K.tube(up, wc, { u0: from, u1: Math.min(1, to), bulge: A.fold ? 17 : to > 1 ? 0 : Math.max(0, bulge), cap: from === 0 }) : null, goesOn: to > 1 }, { way: low, bare: K.tube(low, wb, { u0: 1, u1: tail(low), bulge: 0, cap: to <= 1 || 'flat' }), /* under a sleeve that goes on, the elbow is of cloth */ cloth: to > 1 ? K.tube(low, wc, { u0: 1, u1: to, bulge }) : null }]
    : [{ way, bare: K.tube(way, wb, { u0: 0, u1: tail(way), bulge: 0 }), cloth: cl ? K.tube(way, wc, { u0: from, u1: to, bulge, cap: from === 0 }) : null }];
  return { A, S, way, near, from, to, segs, bend: turn, start: way[0], elbow: { x: E[0], y: E[1] }, folded };
}
/** A hand by itself: fingers that look out from under an arm. q: { hand, near, x, y, a, size } */
export function oneHand(d, S, q) { const h = HANDS[q.hand], glove = S?.glove !== undefined ? K.tones(d.colours[S.glove]) : null, s = { ...d.skin, ...(glove ? { base: glove.base, shade: glove.shade, line: glove.line } : {}), open: !((S?.to ?? 0) >= 1.95) }; const [bx, by] = s.open && q.bare || [0, 0]; K.place(d.g, h.at, [q.x + bx, q.y + by, q.a], (g) => h.draw(g, s), turnOf(h, q.near), q.size ?? 1); }
const LW = 2.8;
// black under everything, so that arm and trunk become one form with one line round it
export function armUnder(d, m) { d.g.fillStyle = BK; for (const q of m.segs) { if (q.cloth) { const s = q.cloth.shape(LW / 2, LW / 2, q.cloth.bulge < 0 ? 0 : m.S.cuff && !q.goesOn ? -2.4 : LW / 2); q.cloth.fillShape(d.g, s, BK); } if (!q.cloth || m.from > 0) d.g.fill(q.bare.shape(LW / 2).q); } }
// a bare shoulder stays under the head, wherever its hand goes: the piece of the head that is over it
const OVER_SHOULDER = ['84,198.6! 97,200.4 110,201.4 134,202.4! 134,180! 84,180!', '172,201.4! 190,198.4 212,192.4! 214,174! 172,174!'], overShoulder = []; // (made into paths at the first drawing: the file is also read where there is no canvas)
function limbForm(d, m, tube, tone, { inTrunk, sleeve, S = m.start, shut }) {
  const bareShoulder = m.A.over && !sleeve && m.from > 0 && S === m.start; if (!bareShoulder) return limb(d, m, tube, tone, { inTrunk, sleeve, S, shut });
  d.g.save(); const q = new Path2D(); q.rect(-100, -100, 700, 700); const side = m.near ? 1 : 0; q.addPath(overShoulder[side] ??= K.path(OVER_SHOULDER[side])); d.g.clip(q, 'evenodd'); const inner = limb(d, m, tube, tone, { inTrunk, sleeve, S, shut, bareShoulder }); d.g.restore(); return inner;
}
function limb(d, m, tube, tone, { inTrunk, sleeve, S, shut, bareShoulder }) {
  const { g } = d, [a0, a1] = sleeve ? [12, 27] : [9, 24], vis = (u, s, x, y) => (inTrunk && inTrunk(x, y) ? K.smooth(a0, a1, Math.hypot(x - S.x, y - S.y) - (sleeve ? 0 : 2)) : 1);
  const end = shut || (sleeve && (!m.S.cuff || tube.bulge < 0)) ? LW / 2 : sleeve ? 0 : -LW, [l, r] = tube.seen(vis), wide = (v) => v.map((k) => -LW / 2 + LW * k * 1.02), inner = tube.shape(-LW / 2, -LW / 2, sleeve ? (m.S.cuff ? 0 : -end) : 0.6), outer = tube.shape(wide(l), wide(r), end);
  tube.fillShape(g, outer, BK); tube.fillShape(g, inner, tone.base);
  // the shadow lies on the side away from the light
  const sh = m.A.sh ?? (m.near ? [7, -5] : [-6, -5]), k = sleeve ? 1 : 0.62;
  // (none at the shoulder, where the arm runs into the trunk)
  const inset = [1, -1].map((s) => tube.p.map((q) => { const h = q.a - Math.PI / 2, x = (Math.cos(h) * sh[0] + Math.sin(h) * sh[1]) * s * k; return x < 0 ? x * (S === m.start ? K.smooth(0.1, 0.62, q.u) : 1) : 2; }));
  g.save(); g.clip(inner.q); tube.fillShape(g, tube.shape(0), tone.shade); tube.fillShape(g, tube.shape(inset[0], inset[1], tube.bulge < 0 ? 0 : 3), tone.base);
  if (m.A.dim && S !== m.start) { g.save(); g.clip(inner.q); g.translate(0, m.A.dim); tube.fillShape(g, tube.shape(0), tone.base); g.restore(); } // (dim: the other forearm lies over this one, and its shadow is so deep)
  if (!m.A.over) d.fill(m.A.lit ? CHIN_SHADE.replace('240,180! 240,203!', '212,180! 206,203!') : CHIN_SHADE, tone.shade); // (lit: an arm beside the head, not under it)
  else if (bareShoulder || (sleeve && S === m.start)) { g.beginPath(); g.arc(S.x, S.y, bareShoulder ? 34 : 24, 0, 7); g.clip(); g.translate(0, S.y - 213); d.fill(sleeve ? CHIN_SHADE.replace('240,180! 240,203!', '214,180! 207,203!') : CHIN_SHADE, tone.shade); } // the shoulder is under the head, wherever the hand goes
  g.restore(); return inner;
}
const HOLDS = new Set(['wrap', 'pad', 'over', 'stick']); // the other hands hold nothing: they come out further where the cuff has lace
/** Turned over (-1) where the arm is not the one the hand was written for, so that the thumb is always at the right side. */
export const turnOf = (h, near) => ((h.of === 'near') === !!near ? 1 : -1);
export function drawArm(d, m, { inTrunk, only } = {}) {
  const { g, skin } = d, { A, S, near } = m, last = m.segs[m.segs.length - 1], e = last.bare.end, h = A.hand && HANDS[A.hand], glove = S?.glove !== undefined ? K.tones(d.colours[S.glove]) : null, long = m.to >= 1.95, off = (long ? 4 + (HOLDS.has(A.hand) ? 0 : Math.min(5, (S.cuff?.frill || 0) * 0.5)) : -3.4) + (A.off ?? 0), si = A.side ?? 0;
  const hs = glove ? { ...skin, base: glove.base, shade: glove.shade, line: glove.line } : skin, c = Math.cos(e.a), s = Math.sin(e.a), e0 = last.way[last.way.length - 1].a, c0 = Math.cos(e0), s0 = Math.sin(e0);
  const E0 = last.way[last.way.length - 1], z = A.handSize ?? 1, fl = h ? turnOf(h, near) : 1, at = [E0.x + c0 * off + s0 * si, E0.y + s0 * off - c0 * si, E0.a + (A.turn ?? 0)], C = Math.cos(at[2]), Z = Math.sin(at[2]);
  const bareEnd = h && !long && { r: e.w / 2 / z, axis: ((e.y - at[1]) * C - (e.x - at[0]) * Z) * fl / z, edge: (() => { const v = [-1, 1].map((q) => [0, 9].map((b) => { const x = e.x - s * e.w / 2 * q - c * b - at[0], y = e.y + c * e.w / 2 * q - s * b - at[1]; return [(x * C + y * Z) / z, (y * C - x * Z) * fl / z]; })); return fl < 0 ? v.reverse() : v; })(), light: (() => { const L = A.sh ?? (near ? [7, -5] : [-6, -5]), b = h.at[2], x = (L[0] * C + L[1] * Z) * 0.62, y = (L[1] * C - L[0] * Z) * 0.62 * fl; return [x * Math.cos(b) - y * Math.sin(b), x * Math.sin(b) + y * Math.cos(b)]; })() };
  const hand = () => h && K.place(g, h.at, at, (g) => bareEnd ? bareHand(g, h, hs, bareEnd) : h.draw(g, hs), fl, z);
  // places on the arm for the drawing of an object; what is not on this piece of a folded arm is far outside the picture
  const away = [-999, -999, 0, 1], cloths = m.segs.filter((q) => q.cloth), total = cloths.reduce((n, q) => n + q.cloth.end.l - q.cloth.p[0].l, 0), side = (q) => (near ? q : -q) * (A.out ?? 1);
  const helper = (t) => { const has = (u) => u > t.u0 - 0.03 && u < t.u1 + 0.03; return { at: (u, q = 0) => has(u) ? t.at(u, side(q)) : away, across: (u, q0 = -1, q1 = 1) => has(u) ? t.across(u, t.bulge, side(q0), side(q1)) : [[-999, -999], [-999, -998]], fromEnd: (px) => { let L = total - px; for (const q of cloths) { const w = q.cloth.end.l - q.cloth.p[0].l; if (L <= w) return (q.cloth.p.find((z) => z.l - q.cloth.p[0].l >= L) || q.cloth.end).u; L -= w; } return m.to; }, u0: t.u0, u1: t.u1, near, bulge: t.bulge, bend: A.fold ? 0 : m.bend }; }; // (an arm that is folded before the breast is round by itself: no crook is drawn into it)
  m.segs.forEach((q, i) => { if (m.folded && only !== undefined && only !== i) return;
    const { bare, cloth } = q, end = q === last, on = i ? m.segs[0] : null, lie = on ? (() => { const f = (on.cloth || on.bare).shape(0).q, f2 = on.bare.shape(0).q, t = document.createElement('canvas').getContext('2d'); return (x, y) => t.isPointInPath(f, x, y) || t.isPointInPath(f2, x, y); })() : null, o = on ? { inTrunk: lie, S: m.elbow } : { inTrunk };
    const mm = { ...m, way: q.way };
    if (!long) { // the opening of the sleeve, the bare arm out of it, the hand at its end
      if (cloth && cloth.bulge < 0) { const E = cloth.end, z = new Path2D(); z.ellipse(E.x, E.y, Math.abs(cloth.bulge) + 1, E.w / 2, E.a, 0, 7); K.form(g, z, { fill: d.c[S.c ?? 0].deep, line: BK, lw: 2.6 }); }
      if (end) hand(); limbForm(d, mm, bare, glove || skin, { ...o, sleeve: false, shut: !end && A.fold }); if (end && h) { g.save(); g.translate(e.x - 0.8 * c, e.y - 0.8 * s); g.rotate(e.a); g.beginPath(); g.rect(0, -60, 90, 120); g.rotate(-e.a); g.translate(-e.x + 0.8 * c, -e.y + 0.8 * s); g.clip(); hand(); g.restore(); } if (S?.bare) { d.arm = helper(bare); S.bare(d); }
    }
    if (cloth) sleeve(cloth, q, mm, o, end); else if (long && end) hand(); });
  function sleeve(cloth, q, mm, o, end) {
    const tone = d.c[S.c ?? 0], E = cloth.end, C = Math.cos(E.a), Z = Math.sin(E.a), bulge = cloth.bulge, cuff = q.goesOn ? null : S.cuff;
    const cl = cuff?.len ?? 0, cw = E.w / 2 + (cuff?.w ?? -2.2), nx = Math.cos(E.a - Math.PI / 2), ny = Math.sin(E.a - Math.PI / 2), p = (k, u, b = bulge) => { const r = k + b * Math.sqrt(Math.max(0, 1 - u * u)); return [E.x + nx * cw * u + C * r, E.y + ny * cw * u + Z * r]; };
    const row = (k, sc = 1, b = bulge, fr = 0, n = 24) => { const v = []; for (let i = -n / 2; i <= n / 2; i++) { const u = i / (n / 2); v.push(p(k + (fr ? fr * Math.abs(Math.sin(u * Math.PI * (cuff?.waves ?? 2.5))) : 0), u * sc, b)); } return v; };
    if (long && end && bulge >= 0) hand();
    const inner = limbForm(d, mm, cloth, tone, { ...o, sleeve: true, shut: q.goesOn && A.fold });
    g.save(); cloth.clipTo(g, inner); d.arm = helper(cloth); if (S.inside) S.inside(d); g.restore();
    if (q.goesOn) { if (S.front && !A.plain) S.front(d); d.arm = null; return; }
    if (cuff) { K.lineThrough(g, cloth.across(m.to), BK, 2.6);
      const ct = d.c[cuff.c ?? 0], sc = cuff.taper ?? 0.96, fr = cuff.frill || 0;
      if (long && bulge < 0) { K.form(g, K.area([...row(cl, sc, -bulge * 0.4), ...row(0).reverse()]), { fill: ct.shade, line: BK, lw: 2.2 }); const far = row(0), A2 = p(0, -3.6, 0), B2 = p(0, 3.6, 0), C2 = p(90, 3.6, 0), D2 = p(90, -3.6, 0); g.save(); g.clip(K.area([A2, ...far, B2, C2, D2])); hand(); g.restore(); }
      const n = fr ? 48 : 24, band = K.area([...row(cl, sc, bulge, fr, n), ...row(0).reverse()]);
      K.form(g, band, { fill: ct.base, line: BK, lw: 2.4, inside: () => { if (cuff.rib || fr) { const m2 = cuff.rib ? 4 : Math.round((cuff.waves ?? 2.5) * 2); for (let i = -m2; i <= m2; i++) { const a = p(0, i / (m2 + 1)), b = p(cl + fr, i / (m2 + 1) * sc); d.ink(`${n1(a[0])},${n1(a[1])}:${cuff.rib ? 0.9 : 1.5} ${n1(b[0])},${n1(b[1])}:${cuff.rib ? 0.9 : 0.4}`, ct.shade); } } if (cuff.inside) cuff.inside(d); } });
    } else {
      d.line(cloth.across(m.to), BK, 2.6);
      if (long && bulge < 0) { const z = new Path2D(); z.ellipse(E.x, E.y, Math.abs(bulge) * 0.9, E.w / 2 - 1, E.a, 0, 7); K.form(g, z, { fill: tone.deep, line: BK, lw: 2.2 }); hand(); }
    }
    if (S.front && !A.plain) S.front(d); d.arm = null;
  }
}

/** Where a ring round the wrist sits (kind 'wrist'): x, y, a (towards the hand), w (width of the arm there), bow (+ the ring bows towards the hand, - away from it), long (it looks out below a long sleeve). */
export function wristAt(m) { const q = m.segs[m.segs.length - 1]; if (m.to >= 1.95) { const E = q.cloth.end, cu = m.S.cuff, k = (cu?.len ?? 0) + Math.max(0, q.cloth.bulge) * 0.6 + (cu?.frill ?? 0) + 1.6; return { x: E.x + Math.cos(E.a) * k, y: E.y + Math.sin(E.a) * k, a: E.a, w: 18, bow: q.cloth.bulge >= 0 ? 3 : -3, long: true }; }
  const t = q.bare, [x, y, a, w] = t.at(Math.max(t.u0, t.u1 - 0.2), 0); return { x, y, a, w, bow: (m.A.bulge ?? 3) >= 0 ? 3.2 : -3.2, long: false }; }

// ---------- legs, socks, shoes, trousers ----------
export function legOf(l) { const way = K.way(l.p), m = { l, way }; if (l.sit) { m.up = K.way(l.p.slice(0, 2)); m.low = K.way(l.p.slice(1)); m.knee = l.p[1][2]; } m.bare = legTube(m, (u, q) => q.w, { bulge: 2 }); return m; }
// a tube on a leg; on one that sits the thigh is a piece of its own, so that the bend of the knee stays closed
function legTube(m, width, o = {}) { const { u0 = 0, u1 = 2 } = o, k = m.knee; if (!m.up) return K.tube(m.way, width, o); if (u0 >= k) return K.tube(m.low, width, o); if (u1 <= k) return K.tube(m.up, width, o);
  const A = K.tube(m.up, width, { ...o, u1: k, bulge: 0 }), B = K.tube(m.low, width, { ...o, u0: k, cap: true }); return { ...B, u0, p: [...A.p, ...B.p], shape: (a, b = a, c = 0) => { const q = new Path2D(); q.addPath(A.shape(a, b, 0).q); q.addPath(B.shape(a, b, c).q); return { q }; }, at: (u, s, out) => (u < k ? A : B).at(u, s, out), across: (u, b, s0, s1, n) => (u < k ? A : B).across(u, b, s0, s1, n) }; }
const legForm = (d, t, tone, dark = 5) => { const { g } = d; g.fillStyle = BK; g.fill(t.shape(1.45, 1.45, 3).q); const inner = t.shape(-1.45, -1.45, 5); g.fillStyle = tone.shade; g.fill(inner.q); g.save(); g.clip(inner.q); g.translate(-dark, -1); g.fillStyle = tone.base; g.fill(t.shape(0, 0, 9).q); g.restore(); return inner.q; };
const legHelp = (t) => ({ at: (u, s = 0) => t.at(u, s), across: (u, s0 = -1, s1 = 1) => t.across(u, t.bulge || 4, s0, s1), u0: t.u0, u1: t.u1 });
export function drawLeg(d, m, { sock, shoe, trousers, d2 }) {
  for (const k of ['sock', 'shoe', 'bottom']) if (d2[k]) d2[k].far = !!m.l.foot.far; // which leg it is, for every hook
  const { g, skin } = d, { l, bare } = m, rim = l.rim ?? 4;
  g.fillStyle = BK; g.fill(bare.shape(1.45, 1.45, 3).q); const inner = bare.shape(-1.45, -1.45, 5).q; g.save(); g.clip(inner); g.fillStyle = skin.base; g.fillRect(-60, 0, 500, 430); if (l.knee) d.soft(l.knee[0], l.knee[1], l.knee[2] ?? 14, skin.knee, 1, 0.8); for (const f of l.shades || []) d.fill(f, skin.shade); g.restore();
  if (sock?.bare) { const k = d2.sock; k.g = g; k.leg = legHelp(bare); sock.front?.(k); } // no cloth: rings and chains on the bare leg
  else if (sock) { const rim = sock.rim ?? l.rim ?? 4, k = d2.sock, to = sock.to ?? 1.2, ex = sock.w ?? 0, loose = sock.loose ?? 0; k.g = g; g.save();
    // everything below its rim, which bows as the leg does
    const rimV = legTube(m, (u, q) => q.w + 0.4 + ex, { u0: 0, u1: 2, bulge: rim }).across(to, rim, -1.12, 1.12), a = bare.at(to)[2], c = Math.cos(a) * 130, s = Math.sin(a) * 130; g.clip(K.area([...rimV, [rimV[16][0] + c, rimV[16][1] + s], [rimV[0][0] + c, rimV[0][1] + s]])); const t2 = legTube(m, (u, q) => q.w + 0.4 + ex + loose * Math.sin(Math.PI * K.smooth(0, 1, Math.max(0, (u - to) / (2 - to)))), { u0: Math.max(0, to - 0.3), u1: 2, bulge: 2, cap: false }); const q = legForm(k, t2, k.c[sock.c ?? 0], l.dark ?? 5); g.save(); g.clip(q); if (sock.inside) { k.leg = { ...legHelp(t2), u0: to, rim: (px = 0) => rimV.map(([x, y]) => [x + Math.cos(a) * px, y + Math.sin(a) * px]) }; sock.inside(k); } g.restore(); g.restore();
    d.line(legTube(m, (u, q) => q.w + 0.4 + ex, { u0: 0, u1: 2, bulge: rim }).across(to, rim), ex + loose > 1.4 ? BK : k.c[sock.c ?? 0].line, ex + loose > 1.4 ? 2.6 : 2); if (sock.front) { k.leg = { ...legHelp(t2), u0: to, rim: (px = 0) => rimV.map(([x, y]) => [x + Math.cos(a) * px, y + Math.sin(a) * px]) }; sock.front(k); } }
  if (shoe) { const k = d2.shoe; if (shoe.shaft) { const h = shoe.shaft, L = bare.end.l - h.h, u0 = (bare.p.find((q) => q.l >= L) || bare.p[0]).u, t = legTube(m, (u, q) => q.w + (h.w ?? 3), { u0, u1: 2, bulge: 3, cap: false }), q = legForm(k, t, k.c[h.c ?? 0], l.dark ?? 5); g.save(); g.clip(q); if (h.inside) { k.leg = legHelp(t); h.inside(k); } g.restore(); K.lineThrough(g, t.across(u0 + 0.001, rim), BK, 2.6); if (h.front) { k.leg = legHelp(t); h.front(k); } }
    const f = l.foot; g.save(); g.translate(f.x, f.y); g.rotate(f.turn ?? 0); g.scale((f.size ?? 1) * (f.sx ?? 1), f.size ?? 1); k.far = !!f.far; shoe.front(k); g.restore(); }
  else { const f = l.foot, sk = sock && !sock.bare ? d2.sock.c[sock.c ?? 0] : skin; g.save(); g.translate(f.x, f.y); g.rotate(f.turn ?? 0); g.scale((f.size ?? 1) * (f.sx ?? 1), f.size ?? 1); d.form('-13,-8! -16,2 -20.6,9 -20,15.4 -13,18.8 -2,19.4 9,18 14.6,12 14.6,2 14,-8!', { fill: sk.base, line: BK, lw: 2.6, edge: '-13.4,-3! -16,2 -20.6,9 -20,15.4 -13,18.8 -2,19.4 9,18 14.6,12 14.4,-3!', inside: () => d.fill('-24,14! -8,16 6,13 12,2! 20,2! 20,24! -24,24!', sk.shade) }); if (!sock || sock.bare) d.inks(['-17.6,16.6:1.4 -16.4,12.6:0.5', '-12.6,18.2:1.4 -11.6,14:0.5', '-7,19:1.4 -6.4,15:0.5'], skin.line); g.restore(); }
  if (trousers) { const rim = trousers.rim ?? l.rim ?? 4, k = d2.bottom, T = trousers, knee = m.knee; let to = T.to ?? 1.9; if (l.sit && to < 1) to = knee + 0.1 + Math.max(0, to - 0.55) * 0.45; const w0 = T.to ?? 1.9;
    const t = legTube(m, (u, q) => q.w + K.mix(T.w, u / Math.max(to, w0)), { u0: 0, u1: 2, bulge: rim }), hem = t.across(to, rim, -1.1, 1.1, 48), drop = l.sit ? 60 : 0;
    // short ones on a leg that sits: the cloth goes on under the thigh, so the hem runs down to its lower edge there
    const short = l.sit && to < 1.05, thigh = short ? legTube(m, (u, q) => q.w + K.mix(T.w, u / Math.max(to, w0)), { u0: 0, u1: knee - 1e-4, bulge: 0 }) : null, low = (x) => thigh.p.reduce((a, q) => { const [X, Y] = thigh.side(q, q.w / 2, Math.cos(q.a) < 0 ? 1 : -1); return Math.abs(X - x) < Math.abs(a[0] - x) ? [X, Y] : a; }, [999, 0])[1];
    const hang = (v) => { const w = v[0][0] < v[v.length - 1][0] ? v : v.slice().reverse(); if (!short) return w; const n = w.length - 1, e = w[n], by = Math.max(0, low(e[0] - 2) - e[1]); return w.map(([x, y], i) => { const z = Math.max(0, (i / n - 0.45) / 0.55), k = 1 - Math.sqrt(1 - z * z); return [x - 1.2 * k, y + by * k]; }); };
    const row = hang(hem), L0 = row[0], R0 = row[row.length - 1];
    if (short) { g.save(); g.clip(inner); g.fillStyle = sock && !sock.bare && (sock.to ?? 1.2) < to ? d2.sock.c[sock.c ?? 0].shade : skin.shade; g.fill(K.area([...row, ...row.slice().reverse().map(([x, y]) => [x, y + 5.4])])); g.restore(); }
    if (short) { const x = R0[0] - 1.2; g.save(); g.beginPath(); g.rect(x, 200, 200, 230); g.clip(); legForm(k, thigh, k.c[0], l.dark ?? 5); g.restore(); }
    g.save(); g.clip(K.area([[L0[0] - 80, L0[1]], ...row, ...(short ? [[R0[0], 200]] : [...(drop ? [[R0[0] + 0.6, R0[1] + drop]] : []), [R0[0] + 90, R0[1] + drop], [R0[0] + 90, 200]]), [L0[0] - 80, 200]])); const q = legForm(k, t, k.c[0], l.dark ?? 5); g.save(); g.clip(q); k.leg = { ...legHelp(t), u1: to }; if (T.inside) T.inside(k); g.restore(); g.restore(); K.lineThrough(g, short ? row.slice(2, l.foot.far ? -2 : undefined) : t.across(to, rim), BK, 2.6);
    if (T.cuff) { const h = T.cuff.h, r = hang(t.across(to, rim, -1.05, 1.05, 48)), an = t.at(to)[2], up = r.map(([x, y]) => [x - Math.cos(an) * h, y - Math.sin(an) * h]); K.form(g, K.area([...up, ...r.slice().reverse()]), { fill: k.c[T.cuff.c ?? 0].base, line: BK, lw: 2.4 }); } k.leg = { ...legHelp(t), u1: to }; if (T.front) T.front(k); }
}

// ---------- skirts: a surface pt(u, v), u from left to right, v from the waist down, laid for each way of standing or sitting ----------
// each ruling line: at the waist, at the hem of a short skirt (length 1), on the floor (length 2)
// room: how far a skirt reaches to the left and right of the middle when one sits; what is wider bends there, over the thigh and the edge of the seat, and falls
const CLOTH = {
  stand: { mid: 141, lines: [[79, 288, 67.6, 320.6, 48, 373], [94, 292, 87.4, 330.6, 76, 385], [116.4, 297, 113.4, 336.4, 108, 392], [142.4, 298, 143.6, 338.4, 143, 394], [168.4, 296, 173.2, 335.6, 178, 391], [190.4, 292, 198.4, 331, 210, 384], [204.4, 292, 218.6, 320, 238, 372]], sag: [0.6, 1.2, 1.4, 1.4, 1.2, 0.6], step: 2.2 },
  sofa: { mid: 120, lines: [[80, 290, 55, 320, 44, 362, -3, -3], [86, 292, 67, 314.4, 54, 379, 0, -2], [106, 294, 91, 314.6, 80, 388, 0, -1], [128, 294, 115.4, 319, 108, 391, 0, -1], [154, 294, 139, 321.4, 136, 391, 0, -2], [178, 296, 164.6, 339.6, 166, 390, 4, -3], [193, 294, 196.4, 349, 200, 387, 3, 0], [202, 292, 222, 340.6, 230, 378], [206, 291, 235.6, 322.6, 246, 360]], sag: [-0.4, -2.6, 1.6, -2.4, 0.6, 1.4, 1.4, 1.2], step: 1.6, room: [78, 112], inner: '55.4,319! 56.6,325 55.4,330 61,334.6 68,336.6! 73,311!' },
  seat: { mid: 128, lines: [[82, 281, 53.6, 316, 48, 362, -3, -3], [96, 284, 83, 309.4, 74, 380, 0, -1], [118, 288, 109.4, 316.6, 102, 390, 0, -1], [144, 288, 130.6, 311.6, 134, 392, 0, -2], [168, 286, 158, 322.6, 166, 390, 3, -3], [185, 285, 180, 336.6, 190, 387, 4, -4], [198, 283, 203, 337.4, 214, 377, 5, -5], [206.6, 280, 219.6, 325, 232, 362, 6, -5]], sag: [-1.4, 0.6, -2, 1.4, 1.8, 1.6, 1.4], step: 1.6, room: [87, 101], inner: '54.6,315! 58,321 62,326.6 68,328! 74,308!' },
};
export function skirtOf(spec, stance, sway = 0) {
  const C = CLOTH[stance], N = C.lines.length - 1, n = Math.max(1, (spec.folds ?? 6) + ({ sofa: 2, seat: 1 }[stance] || 0)), len = spec.length ?? 1, wide = spec.wide ?? 1, kind = spec.kind ?? 'pleats', amp = spec.wave ?? 2.4;
  const one = (i, t) => { const [a, b, c, e, f, h, kx = 0, ky = 0] = C.lines[i]; let x, y; if (t <= 1) { const s = 1 - t, mx = (a + c) / 2 + kx, my = (b + e) / 2 + ky; x = s * s * a + 2 * s * t * mx + t * t * c; y = s * s * b + 2 * s * t * my + t * t * e; } else { const s = Math.min(1.15, t - 1), tx = (c - (a + c) / 2 - kx) * 1.1, ty = (e - (b + e) / 2 - ky) * 1.1, u = 1 - s; const ox = f - c, oy = h - e; x = c + (tx * u * u * s) + ox * (s * s * (3 - 2 * s) * 0.4 + s * 0.6); y = e + ty * u * u * s * 0.6 + oy * s; } x += (x - C.mid) * (wide - 1) * Math.min(1.2, t) ** 0.8; if (C.room) { const s = x < C.mid ? 0 : 1, far = Math.abs(x - C.mid), most = C.room[s], from = most * 0.6, over = far - from; if (over > 0) { const w = most - from, in_ = w * Math.tanh(over / w) * 0.7 + over * 0.3, lost = over - in_; x = C.mid + (s ? 1 : -1) * (from + in_); y += (s ? -1 : 5) * Math.tanh(lost * 0.5 / 6); } } x += sway * t * t * 5; return [x, y]; };
  const line = (u, t) => { const q = Math.max(0, Math.min(1, u)) * N, i = Math.min(N - 1, Math.floor(q)), f = q - i; if (f < 1e-6) return one(i, t); const P = [Math.max(0, i - 1), i, i + 1, Math.min(N, i + 2)].map((k) => one(k, t)); return [0, 1].map((k) => { const [a, b, c, e] = P.map((z) => z[k]); return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - e) * f * f + (3 * b - a - 3 * c + e) * f * f * f); }); };
  const sagAt = (u) => C.sag[Math.max(0, Math.min(C.sag.length - 1, Math.floor(u * C.sag.length)))];
  const pt = (u, v, fold) => { const t = v * len, x = Math.max(0, Math.min(1, u)) * n, i = fold ?? Math.min(n - 1, Math.floor(x + 1e-9)), f = Math.max(0, Math.min(1, x - i)); if (kind === 'pleats') { const A = line(i / n, t), B = line((i + 1) / n, t), k = Math.min(1.4, t), s = sagAt((i + 0.5) / n) * k * 4 * f * (1 - f), lift = C.step * k * k * (1 - f); return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f + s - lift]; } const [a, b] = line(u, t); if (kind === 'plain') return [a, b]; const calm = C.room ? K.smooth(-0.02, 0.17, u) * K.smooth(-0.02, 0.15, 1 - u) : 1, k = Math.min(1.5, t) ** 1.6 * calm; return [a + Math.sin(2 * Math.PI * u * n) * amp * 0.5 * k, b + Math.cos(2 * Math.PI * u * n + Math.PI) * amp * k]; };
  const strip = (u0, u1, v0, v1, fold) => { const m = Math.max(4, Math.ceil((u1 - u0) * n * 10)), h = Math.max(1, Math.ceil((v1 - v0) * len * 8)), v = []; for (let k = 0; k <= m; k++) v.push(pt(u0 + (u1 - u0) * k / m, v0, fold)); for (let k = 1; k <= h; k++) v.push(pt(u1, v0 + (v1 - v0) * k / h, fold)); for (let k = m; k >= 0; k--) v.push(pt(u0 + (u1 - u0) * k / m, v1, fold)); for (let k = h - 1; k > 0; k--) v.push(pt(u0, v0 + (v1 - v0) * k / h, fold)); return K.area(v); };
  const run = (f, m = 14) => { const v = []; for (let k = 0; k <= m; k++) { const [u, w, fo] = f(k / m); v.push(pt(u, w, fo)); } return v; };
  return { pt, strip, run, n, len, kind, stance, sits: stance !== 'stand', inner: C.inner };
}
export function skirtBehind(d, S) { if (S.inner && S.len < 1.3 && S.len > 0.8) d.form(S.inner, { fill: d.c[0].deep, line: BK, lw: 3 }); }
export function drawSkirt(d, S, spec) {
  const { g } = d, c = d.c[0], { n, pt, strip, run } = S; d.skirt = S;
  if (!d.tucked) /* a band of its own comes over it, and above a shirt that is tucked in this one looked out behind it */ { const w = run((t) => [t, 0]), up = w.map(([x, y], i) => [x + (141 - x) * 0.02, y - 9 + (i ? 0 : 0)]); K.form(g, K.area([...up, ...w.slice().reverse().map(([x, y]) => [x, y + 3])]), { fill: c.shade, line: BK, lw: 2.6 }); }
  const dim = (u) => u > 0.84 ? (S.sits ? 0.5 : 0.42) : u < 0.1 && S.sits ? 0.25 : 0;
  if (spec.frill) { const f = spec.frill, ft = d.c[f.c ?? 0], w = f.waves ?? n * 3, h = f.h / (46 * S.len), v = [], top = []; for (let i = 0; i <= w * 8; i++) { const u = i / (w * 8), p0 = pt(u, 1), p1 = pt(u, 1 + h * (0.82 + 0.2 * Math.cos(2 * Math.PI * u * w))); v.push(p1); top.push(pt(u, 0.96)); void p0; } K.form(g, K.area([...top, ...v.slice().reverse()]), { fill: ft.base, line: BK, lw: 2.6, inside: () => { for (let i = 0; i < w; i++) { const a = pt((i + 0.5) / w, 0.98), b = pt((i + 0.5) / w, 1 + h * 0.6); d.ink(`${n1(a[0])},${n1(a[1])}:2 ${n1(b[0])},${n1(b[1])}:0.4`, ft.shade); } K.lineThrough(g, run((t) => [t, 1 + h * 0.12], n * 10), ft.shade, 2.4); } }); }
  if (S.kind === 'pleats') {
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, all = strip(a, b, 0, 1, i); g.fillStyle = c.base; g.fill(all); g.strokeStyle = c.base; g.lineWidth = 0.8; g.stroke(all); g.save(); g.clip(all); d.fold = { i, u0: a, u1: b, strip: (f0, f1, v0, v1) => strip(a + (b - a) * f0, a + (b - a) * f1, v0, v1, i), row: (v) => run((t) => [a + (b - a) * t, v, i], 10), col: (f) => run((t) => [a + (b - a) * f, t, i], 10) }; if (spec.inside) spec.inside(d);
      d.alpha(0.42, () => { g.fillStyle = c.deep; g.fill(d.fold.strip(0, 0.17, 0, 1)); }); const k = dim((a + b) / 2); if (k) d.alpha(k, () => { g.fillStyle = c.deep; g.fill(all); }); d.alpha(0.5, () => { g.fillStyle = c.deep; g.fill(d.fold.strip(0, 1, 0, 0.12 / S.len)); }); g.restore(); }
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; K.lineThrough(g, run((t) => [a + (b - a) * t, 1, i], 10), BK, 2.6); if (i) { K.ink(g, run((t) => [a, t, i], 10).map(([x, y], k) => ({ x, y, w: 1 + 1 * k / 10 })), c.line); K.lineThrough(g, [pt(a, 1, i - 1), pt(a, 1, i)], BK, 2.6); } }
  } else {
    const all = strip(0, 1, 0, 1); d.form(all, { fill: c.base, inside: () => { for (let i = 0; i < n; i++) { const m = (i + 0.02) / n; if (S.kind === 'soft') { const v = []; for (let k = 0; k <= 10; k++) v.push(pt(m, 0.2 + 0.84 * k / 10)); for (let k = 10; k >= 0; k--) { const q = k / 10; v.push(pt(m + (0.24 * q + 0.03) / n, 0.2 + 0.84 * q)); } d.fill(K.area(v), c.shade); } } d.fill(strip(0.86, 1, 0, 1.02), c.shade); d.fill(strip(0, 1, 0, 0.14 / S.len), c.shade); d.fold = null; if (spec.inside) spec.inside(d); } });
    if (S.kind === 'soft') for (let i = 0; i < n; i++) { const m = (i + 0.02) / n; if (m > 0.03) K.ink(g, run((t) => [m, 1 - 0.72 * t], 10).map(([x, y], k) => ({ x, y, w: 2.2 * (1 - k / 11) })), c.line); if (i % 2) K.ink(g, run((t) => [m + 0.45 / n, 0.1 + 0.34 * t], 8).map(([x, y], k) => ({ x, y, w: 1.6 * Math.sin(Math.PI * (k + 0.6) / 9.2) })), c.soft); }
    K.lineThrough(g, run((t) => [t, 1], n * 12), BK, 2.7);
  }
  K.lineThrough(g, run((t) => [0, t, 0]), BK, 2.6); K.lineThrough(g, run((t) => [1, t, n - 1]), BK, 2.6);
  if (spec.front) spec.front(d); d.fold = null;
}
// the band round the waist, for what is worn over the top or below a short one
// Where a band lies, for what holds on to it from above (the clips of braces). at(f, k): a place on it, f 0..1 along, k 0 its upper edge .. 1 its lower; belt(x) -> { y of its upper edge at x, a its slope, h its height }
export const beltAt = (at, dx = 0) => (x) => { let a = 0, b = 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (at(m, 0)[0] + dx < x) a = m; else b = m; } const p = at(a - 0.02, 0), q = at(a + 0.02, 0), y = at(a, 0)[1]; return { y, a: Math.atan2(q[1] - p[1], q[0] - p[0]), h: at(a, 1)[1] - y }; };
/** The plain band a skirt gets from drawSkirt, where the skirt has none of its own. */
export const skirtBand = (S) => (f, k) => { const [x, y] = S.pt(f, 0); return [x + (141 - x) * 0.02 * (1 - k), y - 9 + 12 * k]; };
export function waistBand(d, band, stance) { const L = CLOTH[stance].lines, W = L[0], Z = L[L.length - 1], h = band.h ?? 12, y = 291 + (W[1] - 288) * 0.8, a = reach(y - h, 0.5), b = [W[0] - 0.4, Z[0] + 0.6], c = d.c[band.c ?? 0]; d.form(`${pt(a[0], y - h - 1, '!')} ${pt(129, y - h + 7)} ${pt(a[1], y - h - 2, '!')} ${pt(b[1] + 0.6, y + 2, '!')} ${pt(140, y + 9)} ${pt(b[0] - 0.6, y + 1, '!')}`, { fill: c.base, line: BK, lw: 2.6, inside: () => { d.fill(`${pt(170, y - h - 6, '!')} ${pt(230, y - h - 6, '!')} ${pt(230, y + 12, '!')} ${pt(178, y + 12, '!')}`, c.shade); if (band.inside) band.inside(d); } }); const bow = (p, q, r, f) => p + (r - p) * f + 4 * (q - (p + r) / 2) * f * (1 - f); d.onBand?.((f, k) => { const u = bow(y - h - 1, y - h + 7, y - h - 2, f), l = bow(y + 1, y + 9, y + 2, f); return [a[0] + (a[1] - a[0]) * f, u + (l - u) * k]; }); }
// ---------- trousers and shorts: a piece round the hips, and a tube on each leg ----------
// standing and walking they run over into the outer edge of either leg
const HIPS = { fill: (a, b, y, A, B) => `83,282! ${pt(A, 298)} ${pt(a + 0.4, 312)} ${pt(a + 3, y, '!')} ${pt(141, y + 1, '!')} ${pt(b - 3, y, '!')} ${pt(b - 0.4, 312)} ${pt(B, 300)} 203.6,282! 140,298!`, left: (a, A) => `83,282:2.6 ${pt(A - 0.2, 296)}:2.7 ${pt(a, 312)}:2.2 ${pt(a + 1.6, 320)}:0.8`, right: (b, B) => `203.6,282:2.6 ${pt(B, 297)}:2.8 ${pt(b, 312)}:2.2 ${pt(b - 1.4, 320)}:0.8`, crotch: (y) => `${pt(141, y)}:0.6 ${pt(141, y - 8)}:2 ${pt(139, y - 16)}:0.5`, shade: (b) => `192,276 230,270! 230,340! ${pt(b - 8, 340, '!')} ${pt(b - 5.4, 314)} 198.6,298` };
const outer = (legs, w, s, at = 312) => legs.reduce((far, l) => { const i = Math.max(1, l.p.findIndex((q) => q[1] >= at)), [x, y, , a] = l.p[i - 1], [X, Y, , b] = l.p[i], t = Math.max(0, Math.min(1, (at - y) / (Y - y))), v = x + (X - x) * t + s * ((a + (b - a) * t + w) / 2 - 0.4) * Math.hypot(X - x, Y - y) / (Y - y); return s < 0 ? Math.min(far, v) : Math.max(far, v); }, s < 0 ? 999 : 0);
// seated they run over into the thigh of the near leg, wherever that ends with a cloth so wide: x, y and width of its beginning
const SEATED = { seat: [178, 307, 46, 280], sofa: [180, 319, 48, 291] };
const hipsOf = (stance, T, legs) => { const w = T.w?.[0] ?? 8; if (stance === 'stand') { const wm = K.mix(T.w || [8], 0.4 / Math.max(0.6, T.to ?? 1.9)), a = outer(legs, wm, -1), b = outer(legs, wm, 1), y = (T.to ?? 1.9) < 0.9 ? 313 + 20 * Math.max(0, (T.to ?? 1.9) - 0.55) : 322; const A = Math.min(80.6, outer(legs, wm, -1, 298)), B = Math.max(205.4, outer(legs, wm, 1, 298)); return { crotch: HIPS.crotch(y), fill: HIPS.fill(a, b, y, A, B), left: HIPS.left(a, A), right: HIPS.right(b, B), shade: HIPS.shade(b) }; } const [x, y, b, z] = SEATED[stance], r = (b + w) / 2, X = x + r, e = Math.max(X, 206), last = [legs.reduce((a, l) => (l.foot.x > a.foot.x ? l : a))], wt = (yy) => K.mix(T.w || [8], 0.55 / Math.max(0.6, T.to ?? 1.9)) + yy * 0, E = (yy) => outer(last, wt(yy), -1, yy), e1 = E(334), e2 = E(324), from = [pt(e1, 334), pt(e2, 324), pt(e2 + (stance === 'seat' ? 3 : 4.6), 312), pt(e2 + 12, 303)], tip = stance === 'seat' ? [126, 297] : [130, 299]; return { left: '83,278:2.6 81,293:2.8 75.4,301.4:0.9', right: `${pt(206, z)}:2.4 ${pt(e + 1.2, z + 7)}:2.7 ${pt(X + 1.6, y - 13)}:2.8 ${pt(X + 0.3, y - 5)}:2.4 ${pt(X - 0.6, y + 4)}:1`,
  fill: `${pt(83, z - 2, '!')} 82,292 76,306! 100,322! 124,320! 150,324! ${pt(x, y + r - 4)} ${pt(x + r * 0.7, y + r * 0.62)} ${pt(X - 0.8, y + 2, '!')} ${pt(X + 0.7, y - 5)} ${pt(X + 2, y - 13)} ${pt(e + 1.2, z + 7)} ${pt(205.6, z)} ${pt(200, z - 4, '!')} 140,292!`, shade: `${pt(e - 8, 268, '!')} 240,268! 240,360! ${pt(x + r * 0.4, y + r + 6, '!')} ${pt(x + r * 0.66, y + r * 0.62)} ${pt(X - 5.4, y)} ${pt(X - 5, y - 13)}`, part: `${from[0]}:2.7 ${from[1]}:2.7 ${from[2]}:2.5 ${from[3]}:2 ${pt(...tip)}:0.5`, hollow: `${pt(e1, 334, '!')} ${from[1]} ${from[2]} ${from[3]} ${pt(...tip, '!')} ${pt(tip[0] - 17, tip[1] + 0.8)} ${pt(e2 - 2, 307)} ${pt(e2 - 4.6, 318)}`, bend: stance === 'seat' ? ['196,285:0.5 184,293:2 168,297.4:0.5', '190,281:0.4 180,286.6:1.3 171,288.6:0.4'] : ['197,296:0.5 185,304:2 168,307.6:0.5', '191,292:0.4 181,297.4:1.3 172,299:0.4'] }; };
/** How far out the engine's line of the hips lies at y 312, standing: s -1 left, 1 right. */
export const hipOut = (legs, T, s) => outer(legs, K.mix(T.w || [8], 0.4 / Math.max(0.6, T.to ?? 1.9)), s);
export function hipsUnder(d, stance, T, legs) { const h = hipsOf(stance, T, legs); d.inks([h.left, h.right], BK, 1.15); }
export function drawHips(d, stance, spec, legs) { const h = hipsOf(stance, spec, legs), c = d.c[0]; d.form(h.fill, { fill: c.base, inside: () => { d.fill(h.shade, c.shade); if (h.hollow) d.fill(h.hollow, c.shade); if (spec.hips) spec.hips(d); } }); d.inks([h.left, h.right], BK); if (h.part) { d.ink(h.part, BK); d.inks(h.bend, c.line); } else d.ink(h.crotch, c.line); }
