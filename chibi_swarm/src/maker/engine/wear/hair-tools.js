// What all hair is made with: a lock that follows a spine, a plait, a corkscrew curl, a tie, and the crown from behind. No object in here.
// A spine is "x,y:w x,y:w ..." from the root to the tip, w = how wide the lock is there (0 at the tip = a point). s across a lock: -1 left .. 1 right (for one that hangs down).
import { K, BK } from '../kit.js';

/** What of the hats is worn, or null: hair that is tied high has to make room for it. */
const HATS = new Set(['beret', 'cap', 'witch', 'knit', 'straw', 'bucket']);
export const hatOf = (d) => (d.look?.head || []).find((x) => HATS.has(x.id))?.id || null;
/** Tones of the hair from behind, running into the colour of the tips between y0 and y1. The same names as d.c[0] in front. */
export const rearHair = (d, y0 = 172, y1 = 276) => { const h = d.hair, t = K.hair(d.look.hair.colour), plain = { base: t.base, shade: t.shade, deep: t.deep, light: t.light, line: h.line, soft: h.line2, dark: t.dark }; if (!d.look.hair.tip) return plain;
  const q = K.hair(d.look.hair.tip), tip = { ...q, line: K.mixHex(q.line, q.dark, 0.55) }, out = {}; for (const k in plain) out[k] = d.down(y0, y1, plain[k], tip[k]); return out; };
/** Tones for hair on the head (buns, a small tail) that ends in the colour of the tips. */
/** The colour of a line that runs out into black. Hair with coloured tips has tones that run over already, and a run cannot be put into a run: there it begins with the line of the plain hair. */
export const toBlack = (d, y0, y1, t) => d.down(y0, y1, typeof t.line === 'string' ? t.line : K.hair(d.look.hair.colour).line, BK);
export const tipHair = (d, y0, y1) => { const t = K.hair(d.look.hair.colour); if (!d.look.hair.tip) return t; const q = K.hair(d.look.hair.tip), out = {}; for (const k in t) out[k] = d.down(y0, y1, t[k], q[k]); return out; };

const way = (spine, per = 14) => { const w = K.walk(spine, per); for (let r = 0; r < 2; r++) { const a = w.map((q) => q.a); for (let i = 1; i < w.length - 1; i++) { let p = a[i - 1], n = a[i + 1], c = a[i]; while (p - c > Math.PI) p -= 2 * Math.PI; while (p - c < -Math.PI) p += 2 * Math.PI; while (n - c > Math.PI) n -= 2 * Math.PI; while (n - c < -Math.PI) n += 2 * Math.PI; w[i].a = (p + 2 * c + n) / 4; } } return w; };
/** Points of a lock: at(t, s) -> [x, y]. */
export const laid = (spine, per) => { const w = way(spine, per), n = w.length - 1, spot = (t) => { t = Math.max(0, Math.min(1, t)); let i = 1; while (i < n && w[i].t < t) i++; const a = w[i - 1], b = w[i], k = Math.max(0, Math.min(1, (t - a.t) / ((b.t - a.t) || 1))); let da = b.a - a.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, a: a.a + da * k }; };
  const side = (q, s) => { const h = q.a - Math.PI / 2, r = q.w / 2 * s; return [q.x + Math.cos(h) * r, q.y + Math.sin(h) * r]; }; return { w, n, spot, side, at: (t, s = 0) => side(spot(t), s), len: w[n].l }; };
const smooth = K.smooth, area = (v) => K.area(v);
/**
 * One lock of hair.
 * h tones; fill; line (colour of its edge, false: none); lw; open: [left, right] from where on its way the edge line comes in (0..1);
 * shade: [[side, depth, from, to]] the dark side: depth 0..1 of the width; gleam: [[s, t0, t1, w]]; hair: [[s0, t0, t1, w, s1]] fine lines that follow the lock; cap: round root.
 */
export function lock(d, spine, { h = d.c[0], fill = h.base, dark = h.shade, line = h.line, lw = 2.2, open = [0.1, 0.1], shade = [[1, 0.36, 0.1, 0.55]], gleam = [], hair = [], cap = false, inside, tip = 0.7 } = {}) {
  const L = laid(spine), { w, side } = L, l = w.map((q) => side(q, -1)), r = w.map((q) => side(q, 1)), q = new Path2D(); const v = [...l, ...r.slice().reverse()]; v.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.closePath(); if (cap) { const z = new Path2D(); z.arc(w[0].x, w[0].y, w[0].w / 2, 0, 7); q.addPath(z); }
  const { g } = d; g.fillStyle = fill; g.fill(q); g.save(); g.clip(q);
  for (const [s, k, a, b, hue] of shade) { const p = w.filter((_, i) => w[i].t >= a - 0.02); if (p.length < 3) continue; const f = (t) => smooth(a, b, t) * k * 2; g.fillStyle = hue || dark; g.fill(area([...p.map((z) => side(z, s * 1.3)), ...p.slice().reverse().map((z) => side(z, s * (1 - f(z.t))))])); }
  for (const [s, a, b, k] of gleam) { const m = []; for (let i = 0; i <= 6; i++) { const t = a + (b - a) * i / 6, [x, y] = L.at(t, s); m.push({ x, y, w: Math.max(0.4, k * Math.sin(Math.PI * (0.08 + 0.84 * i / 6))) }); } K.ink(g, m, h.light); }
  if (inside) inside(L);
  g.restore();
  for (const [s, a, b, k = 1.4, s2 = s * 0.9, hue] of hair) { const m = []; for (let i = 0; i <= 6; i++) { const j = i / 6, t = a + (b - a) * j, [x, y] = L.at(t, s + (s2 - s) * j); m.push({ x, y, w: Math.max(0.3, k * Math.sin(Math.PI * (0.1 + 0.82 * j)) ** 0.7) }); } K.ink(g, m, hue || h.soft); }
  if (line) for (const [i, e] of [[0, l], [1, r]]) { const m = []; let last = -9; e.forEach(([x, y], j) => { const t = w[j].t; if (t < open[i] - 0.001) return; if (w[j].l - last < 3.2 && j < e.length - 1) return; last = w[j].l; const k = open[i] > 0 ? 0.2 + 0.8 * smooth(open[i], open[i] + 0.16, t) : 1; m.push({ x, y, w: lw * k * (i ? 1.06 : 0.96) * (1 - (1 - tip) * smooth(0.8, 1, t)) }); }); if (m.length > 1) K.ink(g, m, line); }
  return L;
}
export const locks = (d, list, more = {}) => list.map(([s, o]) => lock(d, s, { ...more, ...o }));

/**
 * A tail of hair: one body that swells below its tie, swings with its spine and parts at the end into ragged tips; lines run up into it from the gaps.
 * tips: tip, gap, tip, gap, tip as [t, s] (t along the spine 0..1, s across it -1 left .. 1 right, may lie beyond); side: where its dark side lies; lines: false = none.
 */
// Beside the lines on hair that is nearly black runs a lighter one, else it would be one flat piece. list: words or points
export const glint = (d, h, list, dx = 1.7) => { if (typeof h.base !== 'string' || K.lch(h.base)[0] > 0.4) return; const c = K.mixHex(h.base, h.light, 0.62); for (const q of list) { const v = typeof q === 'string' ? K.parse(q) : q; K.ink(d.g, v.map((z) => ({ ...z, x: z.x + dx, w: Math.max(0.3, (z.w ?? 1.5) * 0.7) })), c); } };
// a line that comes up from a gap between two tips: in the colour of the hair, black only where it leaves the edge, as the four have it
export const rise = (g, v, h) => { K.ink(g, v, h.line); glint({ g }, h, [v]); const n = v.length - 1; K.ink(g, v.slice(0, Math.ceil(n * 0.4) + 1).map((q, i, a) => ({ ...q, w: Math.max(0.3, q.w * (1 - (i / (a.length - 1)) ** 1.4)) })), BK); };
export function tress(d, spine, { h = d.c[0], fill = h.base, dark = h.shade, line = BK, lw = 2.8, side = -1, tips = [[0.84, -1.3], [0.7, -0.42], [1, -0.3], [0.76, 0.36], [0.93, 1.16]], depth = 0.26, gleam = true, lines = true, bulge = 0.13 } = {}) {
  const L = laid(spine, 24), P = ([t, s]) => { const [x, y] = L.at(t, s); return { x, y }; }, C = (q) => ({ ...P(q), corner: true }), n = tips.length, f = [], mid = (a, b, k, j = 0.5) => { const u = [a[0] + (b[0] - a[0]) * j, a[1] + (b[1] - a[1]) * j + k]; return P(u); };
  const l1 = tips[0][0], r1 = tips[n - 1][0]; f.push(C([0, -1])); for (const t of [0.1, 0.24, 0.4, 0.56]) if (t < l1 - 0.16) f.push(P([t, -1])); f.push(P([l1 - 0.12, -1.03 - bulge])); f.push(C(tips[0]));
  for (let i = 1; i < n; i++) { const a = tips[i - 1], b = tips[i], up = i % 2, k = (up ? 1 : -1) * bulge * 0.9; f.push(mid(a, b, k, 0.45)); f.push(C(b)); }
  f.push(P([r1 - 0.12, 1.03 + bulge])); for (const t of [0.56, 0.4, 0.24, 0.1]) if (t < r1 - 0.16) f.push(P([t, 1])); f.push(C([0, 1]));
  const { g } = d, q = K.path(f); g.fillStyle = fill; g.fill(q); g.save(); g.clip(q); g.fillStyle = dark;
  { const v = [], w = [], m = 16; for (let i = 0; i <= m; i++) { const t = i / m, k = depth * 2 * smooth(0, 0.3, t) * (1 - 0.35 * smooth(0.55, 1, t)); v.push(L.at(t, side * 1.6)); w.push(L.at(t, side * (1 - k))); } g.fill(area([...v, ...w.reverse()])); }
  // beside the line that comes up from a gap lies a dark wedge
  for (let i = 1; i < n; i += 2) { const [t, s] = tips[i], to = side < 0 ? tips[i + 1] : tips[i - 1], z = -side; g.fill(K.path([C([t - 0.4, s * 0.55]), P([t - 0.2, s * 0.8]), C([t, s]), P([(t + to[0]) / 2, (s + to[1]) / 2 + z * 0.02]), C([to[0] + 0.02, to[1]]), P([(t + to[0]) / 2 - 0.05, (s + to[1]) / 2 + z * 0.12]), P([t - 0.08, s + z * 0.16]), P([t - 0.24, s * 0.8 + z * 0.08])])); }
  if (gleam) { const z = -side, v = []; for (let i = 0; i <= 8; i++) { const [x, y] = L.at(0.13 + 0.27 * i / 8, z * 0.52); v.push({ x, y, w: Math.max(0.4, 5 * Math.sin(Math.PI * (0.06 + 0.88 * i / 8))) }); } K.ink(g, v, h.light); const [x, y] = L.at(0.47, z * 0.5), a = L.spot(0.47).a; K.dots(g, [[x, y, 1.9, 3.4, a - Math.PI / 2]], h.light); }
  g.restore();
  if (lines) for (let i = 1; i < n; i += 2) { const [t, s] = tips[i], v = []; for (let k = 0; k <= 8; k++) { const j = k / 8, [x, y] = L.at(t - (i === 1 ? 0.5 : 0.34) * j, s * (1 - 0.45 * j)); v.push({ x, y, w: Math.max(0.35, 2.7 * (1 - j) ** 0.7) }); } rise(g, v, h); }
  K.edge(g, f, line, lw, { live: 0.12 }); return L; }

// a closed form whose corners are given as points, not as words
const shape = (g, pts, { fill, line, lw, live, inside }) => { const q = K.path(pts); g.fillStyle = fill; g.fill(q); g.save(); g.clip(q); inside(g); g.restore(); K.edge(g, pts, line, lw, { closed: true, live }); };
/** A plait along a spine, woven: every strand comes in from its edge, runs slanting down over the middle and goes under the next one from the other side. links: how many on both sides together. */
export function plait(d, spine, { h = d.c[0], line = h.line, lw = 2, n = 9, from = 0, to = 1 } = {}) {
  const L = laid(spine), { g } = d, step = (to - from) / n, P = (t, s) => { const [x, y] = L.at(t, s); return { x, y }; };
  g.fillStyle = h.shade; const v = []; for (let i = 0; i <= 20; i++) v.push(L.at(from + (to - from) * i / 20, -0.7)); for (let i = 20; i >= 0; i--) v.push(L.at(from + (to - from) * i / 20, 0.7)); g.fill(area(v));
  for (let i = -1; i < n; i++) { const s = i % 2 ? 1 : -1, a = from + step * (i - 0.1), most = to + step * 0.35, T = (k, z) => P(Math.min(most, a + step * k), s * z), c = (k, z) => ({ ...T(k, z), corner: true }), W = L.spot(a + step).w, w = (q, k) => ({ ...q, w: k });
    const f = [c(-0.5, 0.5), T(0.1, 0.94), T(0.8, 1.07), T(1.5, 0.98), T(2.05, 0.62), T(2.5, 0.1), c(2.86, -0.42), T(2.0, -0.34), T(1.2, -0.12), T(0.3, 0.2)];
    g.fillStyle = h.base; const q = K.path(f); g.fill(q); g.save(); g.clip(q);
    g.fillStyle = h.shade; g.fill(K.path([c(1.25, 1.3), T(1.6, 0.66), T(2.0, 0.2), c(2.7, -0.5), c(3.2, 0.2), c(2.4, 1.4)])); g.fill(K.path([c(0.9, -0.3), T(1.4, -0.02), T(1.9, -0.18), c(2.9, -0.45), c(2.4, -0.7)]));
    K.ink(g, [w(T(0.36, 0.62), 0.5), w(T(0.8, 0.74), Math.min(3.2, W * 0.115)), w(T(1.24, 0.62), 0.5)], h.light); K.ink(g, [w(T(0.6, 0.3), 0.4), w(T(1.3, 0.34), 1.1), w(T(1.9, 0.06), 0.4)], h.soft); g.restore();
    // the outer edge strong, the ones inside soft and running out
    K.ink(g, [w(T(-0.5, 0.5), 0.5), w(T(0.3, 0.2), lw * 0.7), w(T(1.2, -0.12), lw * 0.62), w(T(2.0, -0.34), 0.4)], line);
    K.ink(g, [w(T(-0.3, 0.7), lw * 0.7), w(T(0.1, 0.94), lw), w(T(0.8, 1.07), lw * 1.06), w(T(1.5, 0.98), lw), w(T(2.05, 0.62), lw * 0.8), w(T(2.6, 0), 0.4)], line); }
  return L;
}

/**
 * A ringlet along a spine: one ribbon of hair that turns round a hollow. The turns in front run from the left down to the right and are light, the ones behind go back to the left and show its dark inside; beside them it is open, so the edge goes in and out.
 * n: turns; broad: how much of a turn the ribbon covers; bow: how round it hangs; less: every turn is so much shorter than the one before. root(at): what the first turn grows out of is drawn by the caller; its upper edge and left end have no line.
 */
export function ringlet(d, spine, { h = d.c[0], line = h.dark, lw = 2.3, n = 3, broad = 0.54, bow = 0.42, less = 0.84, round = 0.46, tail = 0.8 } = {}) { // tail: how far the last turn runs on, in half turns
  const L = laid(spine), { g } = d, PI = Math.PI, END = 2 * PI * n - PI, TIP = 2 * PI * n + PI * tail, start = [0]; for (let i = 0; i <= n; i++) start.push(start[i] + less ** i); const far = (turn) => { const k = turn / (2 * PI), i = Math.max(0, Math.min(n, Math.floor(k))); return start[i] + (k - i) * less ** i; }, all = far(TIP), turnAt = (turn) => far(turn) / all, wide = (turn) => broad * less ** (turn / (2 * PI)) / all * (turn > END ? Math.max(0, 1 - ((turn - END) / (TIP - END)) ** 1.7) : 1);
  // a point of the ribbon: turn 0 = at the left edge, over the front to PI = at the right; e 0 its upper edge .. 1 its lower one
  // where it goes round the side it is narrower: its edges run round there and no corner is cut
  const slim = (turn) => 1 - round * Math.abs(Math.cos(turn)) ** 2.4 * smooth(PI * 0.2, PI * 0.6, turn), at = (turn, e0) => { const k = slim(turn), z = 0.46 * smooth(PI * 1.05, PI * 1.7, turn) /* the first turn hangs from the hair above: only its lower edge runs round */, e = z + (e0 - z) * k, t = turnAt(turn) + wide(turn) * e, q = L.spot(Math.max(0, t)), r = q.w / 2, x = -Math.cos(turn), dn = Math.sin(turn) * bow * r, c = Math.cos(q.a), s = Math.sin(q.a), a = q.a - PI / 2; return [q.x + Math.cos(a) * r * x + c * dn, q.y + Math.sin(a) * r * x + s * dn]; };
  const m = 30, row = (a, b, e) => Array.from({ length: m + 1 }, (_, i) => at(a + (b - a) * i / m, typeof e === 'function' ? e(i / m) : e)), band = (a, b, e0 = 0, e1 = 1) => area([...row(a, b, e0), ...row(a, b, e1).reverse()]), pen = (v, k, hue, ends = [1, 1]) => K.ink(g, v.map(([x, y], i) => ({ x, y, w: Math.max(0.3, k * (ends[0] + (1 - ends[0]) * Math.min(1, i / 9)) * (ends[1] + (1 - ends[1]) * Math.min(1, (v.length - 1 - i) / 9))) })), hue);
  for (let i = 0; i < n; i++) { const a = 2 * PI * i + PI, b = a + PI; const from = i ? 0 : (t) => 0.62 * (1 - t); /* the first one comes from under the hair above it */ g.fillStyle = h.shade; g.fill(band(a, b, from)); g.fillStyle = h.deep; g.fill(band(a, b, from, (t) => 0.78 - 0.34 * t)); if (i) pen(row(a, b, 0), lw * 0.9, line); pen(row(a, b, 1), lw * 0.9, line); }
  for (let i = 0; i <= n; i++) { const a = 2 * PI * i, b = i === n ? TIP : a + PI, w = L.spot(turnAt(a)).w, q = band(a, b); g.fillStyle = h.base; g.fill(q); g.save(); g.clip(q);
    g.fillStyle = h.shade; g.fill(area([...row(a + PI * 0.52, b, (t) => 1.02 - 1.04 * smooth(0.05, 0.8, t)), ...row(a + PI * 0.52, b, 1.3).reverse()])); if (i) { g.fill(area([...row(a, a + PI * 0.3, -0.2), ...row(a, a + PI * 0.3, (t) => 0.8 * (1 - smooth(0, 1, t))).reverse()])); }
    pen(row(a + PI * 0.2, a + PI * 0.56, 0.3), Math.min(4, w * 0.13), h.light, [0.15, 0.15]); g.restore(); pen(row(a + PI * 0.12, a + PI * 0.84, 0.66), 1.3, h.soft, [0.2, 0.2]);
    if (i) pen(row(a, b, 0), lw * 0.9, line); pen(row(a, b, 1), lw, line); for (const [z, on] of [[a, i > 0], [b, i < n]]) if (on) pen([0, 0.25, 0.5, 0.75, 1].map((e) => at(z, e)), lw, line); }
  return { ...L, turn: at, row };
}

/** A corkscrew curl along a spine: one ribbon of hair wound round itself. Its outline swells with every turn; the edge of a turn runs from the left slanting down over the front and dies away before the right side, where the next one comes out from behind. n: turns; lean: how steeply they run; dim: how much of a turn lies in shadow. */
export function drill(d, spine, { h = d.c[0], line = h.line, lw = 2.2, n = 5, lean = 0.5, from = 0, dim = 0.34 } = {}) {
  const L = laid(spine, 28), { g } = d, step = (1 - from) / (n + 0.85 + lean * 0.5), P = (t, s) => { const [x, y] = L.at(Math.min(1, t), s); return { x, y }; }, c = (t, s) => ({ ...P(t, s), corner: true }), w = (q, k) => ({ ...q, w: k }), at = (i) => from + step * i, slant = step * (0.42 + lean * 0.5);
  // an edge: across the front, hanging through a little
  const edge = (a, s, k = 0) => { const f = (s + 1) / 2; return P(a + slant * f ** 1.25 + step * 0.24 * Math.sin(Math.PI * f) + k, s * 0.95); };
  const left = [], right = []; for (let i = 0; i <= n; i++) { const a = at(i), last = i === n; left.push(i ? c(a, -0.9) : c(from, -0.96)); if (!last) left.push(P(a + step * 0.28, -1.07), P(a + step * 0.68, -1.1)); right.push(i ? c(a + slant, 0.92) : c(from, 0.96)); if (!last) { if (!i) right.push(P(from + slant * 0.6, 1.02)); right.push(P(a + slant + step * 0.3, 1.09), P(a + slant + step * 0.68, 1.1)); } }
  // the end runs out into a point that turns over once more
  const rest = 1 - at(n), end = { ...P(1, 0), corner: true }, tip = [P(at(n) + rest * 0.4, -1.04), P(at(n) + rest * 0.76, -0.8), end, P(at(n) + slant + (rest - slant) * 0.45, 0.8)], q = K.path([...left, ...tip, ...right.reverse()]);
  g.fillStyle = h.base; g.fill(q); g.save(); g.clip(q);
  for (let i = 0; i <= n; i++) { const a = at(i), up = [], low = []; for (let k = 0; k <= 12; k++) { const s = -1.2 + 2.4 * k / 12, f = k / 12; up.push(edge(a, s)); low.push(edge(a, s, step * dim * (0.18 + 0.95 * f ** 1.5))); } // under each edge the turn below lies in its shadow, more of it on the side away from the light
    if (i) { g.fillStyle = h.shade; g.fill(K.area([...up, ...low.reverse()].map((z) => [z.x, z.y]))); }
    if (i < n) { const W = L.spot(a + step * 0.5).w; K.ink(g, [w(edge(a, -0.72, step * 0.5), 0.4), w(edge(a, -0.4, step * 0.56), W * 0.085), w(edge(a, -0.02, step * 0.62), 0.4)], h.light); if (i % 2 === 0) K.ink(g, [w(edge(a, -0.5, step * 0.82), 0.4), w(edge(a, 0, step * 0.76), 1.4), w(edge(a, 0.52, step * 0.72), 0.4)], h.soft); } }
  // the side away from the light
  { const v = [], u = []; for (let k = 0; k <= 24; k++) { const t = from + (1 - from) * k / 24; v.push(L.at(t, 0.74 - 0.1 * Math.sin(k * 1.9))); u.push(L.at(t, 1.3)); } g.fillStyle = h.shade; g.fill(K.area([...v, ...u.reverse()])); }
  g.restore();
  for (let i = 1; i <= n; i++) { const a = at(i); K.ink(g, [-0.98, -0.6, -0.2, 0.2, 0.52, 0.74].map((s, k) => w(edge(a, s), lw * [0.95, 0.95, 0.86, 0.66, 0.42, 0.14][k])), h.line); K.ink(g, [w(edge(a, 1), lw * 0.9), w(edge(a, 0.88), lw * 0.62), w(edge(a, 0.76), 0.3)], h.line); }
  const run = (v, m) => K.ink(g, v.map((z) => ({ x: z.x, y: z.y, corner: z.corner, w: lw * m })), line); const thin = (v, m) => K.ink(g, v.map((z, k) => ({ x: z.x, y: z.y, corner: z.corner, w: lw * m[k] })), line); run(left, 1); thin([left.at(-1), tip[0], tip[1], end], [1, 1, 0.9, 0.5]); thin([end, tip[3], right[0]], [0.5, 0.9, 1]); run(right, 1);
  return L;
}

/** A ribbon tied to a bow round (0,0): two loops, a knot, two ends. c: tones; ends: how long the ends hang. */
export const bow = (d, x, y, c, { size = 1, rot = 0, ends = 1, lw = 2.4 } = {}) => d.put(x, y, { rot, size }, () => { for (const s of [1, -1]) { const m = (q) => (s > 0 ? q : q.replace(/(-?[\d.]+),/g, (z, a) => (-a) + ','));
    if (ends) d.form(m('1,2! 6,' + 10 * ends + ' 11,' + 20 * ends + ' 19,' + 29 * ends + '! 12,' + 29.6 * ends + ' 7.6,' + 33 * ends + '! 1,' + 22 * ends + ' -2,' + 11 * ends + ' -2,3!'), { fill: c.base, line: BK, lw, inside: () => { d.fill(m('-3,0! 3,10 5.6,' + 22 * ends + ' 7,' + 36 * ends + '! -6,' + 30 * ends + '!'), c.shade); } });
    d.form(m('2,-3! 9,-11.6 17.6,-16.4 25,-15.6! 27.6,-6 27.4,4 23.6,13! 15,11.4 8,7 2,3!'), { fill: c.base, line: BK, lw, inside: () => { d.fill(m('0,1! 10,3.4 18,5.6 28,5! 27,18! 10,14!'), c.shade); d.fill(m('2,-2! 9,-4.6 14,-3.4 16,0.6! 10,2.6 5,2!'), c.deep); d.ink(m('11,-9:0.6 17,-12.6:2.4 22.4,-12.6:0.6'), c.light); } }); }
  d.form('-5.4,-5.6! 0,-6.8 5.4,-5.6! 6.8,0 5.4,6! 0,7.2 -5.4,6! -6.8,0', { fill: c.base, line: BK, lw, inside: () => { d.fill('-7,2.4! 0,4 7,2! 7,9! -7,9!', c.shade); d.ink('-3,-3:0.5 0,-3.6:1.8 3,-3:0.5', c.light); } }); });

/** A round hair tie at a place, turned; the crinkled kind when big. c: tones. */
export const tie = (d, x, y, rot, w, c, thick = 9) => d.put(x, y, { rot }, () => { const a = w / 2, b = thick / 2; d.form(`${-a},${-b * 0.7}! ${-a * 0.5},${-b * 1.05} 0,${-b * 0.85} ${a * 0.5},${-b * 1.05} ${a},${-b * 0.7}! ${a + 2.6},0 ${a},${b * 0.8}! ${a * 0.5},${b * 1.2} 0,${b * 1.3} ${-a * 0.5},${b * 1.2} ${-a},${b * 0.8}! ${-a - 2.6},0`, { fill: c.base, line: BK, lw: 2.2, inside: () => { d.fill(`${-a - 4},${b * 0.2}! 0,${b * 0.7} ${a + 4},${b * 0.1}! ${a + 4},9! ${-a - 4},9!`, c.shade); for (const k of [-0.5, 0.05, 0.55]) d.ink(`${a * k},${-b * 0.8}:0.5 ${a * k + 1},0:1.3 ${a * k + 0.4},${b * 0.9}:0.5`, c.line); d.ink(`${-a * 0.8},${-b * 0.2}:0.6 ${-a * 0.6},${-b * 0.55}:1.6 ${-a * 0.3},${-b * 0.5}:0.5`, c.light); } }); });

/** out: a piece of bare skin that an object paints; hair: what within it is hair again. The light of the hair keeps off it. Closed curves in words. */
export const bareSkin = (d, h, out, hair) => d.bare(out, hair);

/** Small patches of light: on dark hair they would look like dirt, there they are left out. */
export const spots = (d, list, c) => { const a = 1 - K.dark(d.look.hair.colour); if (a <= 0) return; d.g.save(); d.g.globalAlpha *= a; K.dots(d.g, list, c); d.g.restore(); };

// ---------- from behind ----------
/** The line of the back hair begins inside the edge of the head and comes out to it, or it would stand out as a step. */
export const LEAD = '236.4,76 239.2,88';
export const TOP = '58.3,20.3! 71.7,12.2 88.3,5.6 106.7,1.8 121.7,0.6 133.3,1.5 138.3,2.7! 148.3,1.9 166.7,4.2 186.7,11.2 205,22.6 220,37 231,55 238,75 241.6,95';
const BLOBS = [[209.6, 64, 4.6, 7.4], [214.6, 58.6, 7, 10.4], [212.4, 68.6, 5.2, 5.4], [221.6, 66, 9.4, 8.2], [227.4, 58, 6, 8.6], [198, 69.4, 2.1, 5.6, -0.3], [184.6, 71.6, 4, 6.8, -0.18], [176, 73, 2.1, 2.8], [145, 73.6, 2.8, 4.8], [149.8, 74, 1.5, 2.2], [112, 70, 2, 4], [104.6, 69, 3.4, 5.6, 0.16]];
/** The light on the crown: along the edge, the row of highlights, the crease where the hair parts. */
export const crown = (d, h, { rim = 1, crease = true } = {}) => { const { g } = d; K.inks(g, ['60,24.4:1 74,16.4:2.6 90,9.8:3 108,6:3.2 122,4.8:3 134,5.8:2.6 139,7:2', rim ? '139,7:1.4 149,6.2:2.8 166,8.6:3.4 185,15.4:4 202,26:4.4 216,39.6:4.8 227,57:5 233.6,76:4.4 237,96:3.4 238.4,118:2 238.6,142:0.6' : '139,7:1.4 149,6.2:2.8 166,8.6:3.4 185,15.4:4 202,26:4.4 216,39.6:4 226,56:2.4 231,68:0.6'], h.light);
  if (crease) { K.fill(g, '147.6,13.6! 153,11.8 160,14 168,20.4 174,28 180,38! 172.6,30.6 164.6,23 156,17.4', h.shade); K.inks(g, ['148,14.2:0.6 156,17:1.2 165,23:1.4 173,31:1.2 179.6,37.6:0.3'], h.soft); } K.gloss(g, d.look.hair.colour, BLOBS, { x: [92, 226], y: 74, bow: 8, from: [150, 0], bands: [[0, 0.22, 4, 0.9], [0.28, 0.68, 7, 1.1], [0.74, 1, 4, 0.95]] }); };
/** The whole head of hair from behind, closed by `low` (points from the far side at y 95 on round to the near side, up to the ear). in(d, h): what lies on it. */
export const mass = (d, h, low, more, o = {}) => d.form(`${TOP} ${low} 82,150 82,134! 70,130! 62,60! 56,24!`, { fill: h.base, inside: () => { more?.(); crown(d, h, o); } }) && (o.line === false || d.edge(`${LEAD} ${low}`, h.line, 2.5, { live: 0.1 }));
/**
 * Long hair from behind as the four have it: one body of hair that ends in a row of flames, a black edge round them, and between two of them a line that runs up into the hair with a dark band beside it. strand: locks of their own that stand off at the side, under it.
 * right, left: words of the outer edges (from the head down, and from the last tip up to the ear); tips, right to left: [x, y, lean (1: its point turns to the right), belly]; gaps between them: [x, y, x and y where the line ends above, bend, side of the band (-1 left), how wide it is].
 */
export const flames = (d, h, p, { right, left, tips, gaps, more, lw = 2.8, lights = [], fine = [], strand = [], y0 = 190, y1 = 262 }) => { const f = (v) => +v.toFixed(1), half = (a, b, k, j = 0) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return [[0.36, k * (1 - j * 0.3)], [0.7, k * (1 + j * 0.2)]].map(([t, q]) => `${f(a[0] + dx * t - dy * q * Math.sin(Math.PI * t))},${f(a[1] + dy * t + dx * q * Math.sin(Math.PI * t))}`).join(' '); };
  const R = right.trim().split(' ').pop().replace('!', '').split(',').map(Number), L = left.trim().split(' ')[0].replace('!', '').split(',').map(Number), all = [R, ...gaps.map((q) => [q[0], q[1]]), L]; let hem = '';
  // from the gap down to the tip and up to the next gap: hollow on the side it leans to, round on the other
  tips.forEach(([x, y, lean = 1, b = 0.16], i) => { const t = [x, y], a = all[i], z = all[i + 1], k = lean > 0 ? [b * 0.7, -b] : [-b, b * 0.7]; hem += ` ${half(a, t, k[0])} ${f(x)},${f(y)}! ${half(t, z, k[1])}${i < tips.length - 1 ? ` ${f(z[0])},${f(z[1])}!` : ''}`; });
  const low = p(`${right}!${hem} ${left}`);
  for (const [q, o] of strand) lock(d, p(q), { h, line: BK, lw: 2.8, open: [0, 0], shade: [[-1, 0.4, 0.2, 0.6]], ...o });
  mass(d, h, low, () => { for (const [x, y, ux, uy, bend = 0, side = -1, w = 12] of gaps) { const i = gaps.findIndex((q) => q[0] === x && q[1] === y), t = tips[side < 0 ? i + 1 : i], mx = (x + ux) / 2 + bend, my = (y + uy) / 2; if (w) d.fill(p(`${ux},${uy}! ${f(mx)},${f(my)} ${x},${y}! ${f((x + t[0]) / 2)},${f((y + t[1]) / 2 + 3)} ${t[0]},${t[1] + 3}! ${f(t[0] - side * -w * 0.2)},${f((y + t[1]) / 2 - 3)} ${f(x + side * w)},${f(y - (y - uy) * 0.2)} ${f(mx + side * w * 0.5)},${f(my - (y - uy) * 0.06)}`), h.shade); }
    for (const [x, y, ux, uy, bend = 0] of gaps) rise(d.g, K.walk(p(`${x},${y}:2.9 ${f(x + (ux - x) * 0.25 + bend * 0.75)},${f(y + (uy - y) * 0.25)}:2.5 ${f((x + ux) / 2 + bend)},${f((y + uy) / 2)}:2 ${f(x + (ux - x) * 0.78 + bend * 0.65)},${f(y + (uy - y) * 0.78)}:1.4 ${ux},${uy}:0.4`), 6), h);
    for (const q of fine) d.ink(p(q), h.line); for (const q of lights) d.ink(p(q), h.light); more?.(); }, { line: false });
  d.edge(p(`${LEAD} ${right}!${hem} ${left}`), BK, lw, { live: 0.12 }); };
/** Hair pulled up: the head ends at the nape. to: [x, y] where the strands run together. */
export const NAPE = '241.6,112 238,136 229,160 215,178 199,189! 190,193.6 176,196.6! 166,198.6 150,199.4! 138,199.6 124,198! 112,196 100,190.6 91,181 87.8,166!';
/** Strands from the edge of the hair towards a point. list: [[x, y, bend, length 0..1, w, from 0..1, width of the shade beside it]] */
export const pulled = (d, h, to, list) => { for (const [x, y, bend = 0, k = 0.7, w = 1.6, k0 = 0, dim = 0] of list) { const dx = to[0] - x, dy = to[1] - y, m = []; for (let i = 0; i <= 4; i++) { const t = k0 + (k - k0) * i / 4, b = bend * 4 * t * (1 - t), L = Math.hypot(dx, dy); m.push({ x: x + dx * t - dy / L * b, y: y + dy * t + dx / L * b, w: Math.max(0.3, w * [0.25, 1, 1.1, 0.8, 0.2][i]) }); } if (dim) K.ink(d.g, m.map((q, i) => ({ x: q.x + dim * 0.42, y: q.y + 0.6, w: dim * [0.06, 0.9, 1, 0.5, 0.06][i] })), h.shade); K.ink(d.g, m, h.soft); glint(d, h, [m]); } };
/** What of the head is worn that is made of the gathered hair itself. */
/** Hair that is drawn together at a tie: short strokes round it, thick beside it and thin outward. list: [angle in degrees (0 right, 90 down), length, bend] */
export const gather = (d, h, x, y, list, r = 15) => { for (const [a, len, bend = 0] of list) { const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), v = []; for (let i = 0; i <= 5; i++) { const j = i / 5, b = bend * Math.sin(Math.PI * j * 0.5) ** 2; v.push({ x: x + c * (r + len * j) - s * b, y: y + s * (r + len * j) + c * b, w: [1.2, 2.3, 2.1, 1.7, 1.1, 0.3][i] }); } K.ink(d.g, v, h.line); glint(d, h, [v]); } };
/** The long ear of an elf. m: what is done with its words; root: the part next to the cheek is skin without a line. */
export function longEar(d, m, near, root) { const s = d.skin;
  d.form(m('230,124! 243,127 262,125.6 281,120.4 297,113.6! 299.6,114.4 299.4,117.4! 292,131 281,144.6 267,157 252,167.4 238,172!'), { fill: s.base, line: BK, lw: 3.4, inside: () => {
    d.fill(m('236,175! 252,164 270,149 285,132 300,112! 304,130! 280,160! 250,180!'), near ? s.shade : s.base);
    d.fill(m('240,138! 252,136 268,132.6 282,126.6! 272,140 260,150.6 247,158! 238,158!'), s.shade);
    d.ink(m('233,128:0.6 252,129.4:2 272,126.4:2 288,120.6:0.5'), s.light); } });
  d.inks([m('243,137.4:1.4 256,136:1.9 270,132.4:1.7 283,126.4:0.5'), m('249,146:0.5 255,146.6:1.6 257,151.6:1.5 254,157:0.5')], s.line);
  if (root) d.fill('224,112! 243,120! 247,129.4! 257,135! 250.6,137.6 246.4,144 247,151 251.6,156.6! 245,167.6! 243,170! 230,172! 224,160!', s.base); }
export const wears = (d, ...ids) => (d.look?.head || []).some((x) => ids.includes(x.id));
/** Ears of fur stand on top of the head. */
export const furred = (d) => ['cat', 'fox', 'bear', 'rabbit'].includes(d.look?.ears?.id);
export { BK, K };
