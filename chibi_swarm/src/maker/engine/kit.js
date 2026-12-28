// The drawing kit: curves through points, ink of varying width, limbs from joints, pleats with tartan, one outline round the whole figure.
// A curve is written as "x,y x,y! x,y:w": '!' = a corner, ':w' = width of the ink there.
export const K = {};
export const BK = '#050308';
K.parse = (str) => str.trim().split(/\s+/).map((t) => { const [xy, w] = t.split(':'); const corner = xy.endsWith('!') || (w || '').endsWith('!'); const [x, y] = xy.replace('!', '').split(',').map(Number); return { x, y, w: w === undefined ? undefined : parseFloat(w), corner }; });
const rho = (a, b) => { const sa = Math.sin(a), sb = Math.sin(b), ca = Math.cos(a), cb = Math.cos(b); return (2 + Math.SQRT2 * (sa - sb / 16) * (sb - sa / 16) * (ca - cb)) / (3 * (1 + 0.5 * (Math.sqrt(5) - 1) * ca + 0.5 * (3 - Math.sqrt(5)) * cb)); };
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a; };
// Hobby's curve through an open run of points
function run(p) {
  const n = p.length - 1, d = [], c = [], psi = Array(n + 1).fill(0);
  for (let i = 0; i < n; i++) { d[i] = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y) || 1e-6; c[i] = Math.atan2(p[i + 1].y - p[i].y, p[i + 1].x - p[i].x); }
  for (let i = 1; i < n; i++) psi[i] = wrap(c[i] - c[i - 1]);
  const a = Array(n + 1).fill(0), b = Array(n + 1).fill(1), e = Array(n + 1).fill(0), r = Array(n + 1).fill(0);
  if (n > 1) { b[0] = 1; e[0] = 1; r[0] = -psi[1]; for (let i = 1; i < n; i++) { a[i] = 1 / d[i - 1]; b[i] = 2 / d[i - 1] + 2 / d[i]; e[i] = 1 / d[i]; r[i] = -2 * psi[i] / d[i - 1] - psi[i + 1] / d[i]; } a[n] = 1; b[n] = 1; r[n] = 0;
    for (let i = 1; i <= n; i++) { const m = a[i] / b[i - 1]; b[i] -= m * e[i - 1]; r[i] -= m * r[i - 1]; } }
  const th = Array(n + 1).fill(0); if (n > 1) { th[n] = r[n] / (b[n] || 1e-9); for (let i = n - 1; i >= 0; i--) th[i] = (r[i] - e[i] * th[i + 1]) / b[i]; }
  const out = [];
  for (let i = 0; i < n; i++) { const t = th[i], f = -psi[i + 1] - th[i + 1]; const A = p[i], B = p[i + 1];
    out.push([A, { x: A.x + d[i] * rho(t, f) * Math.cos(c[i] + t), y: A.y + d[i] * rho(t, f) * Math.sin(c[i] + t) }, { x: B.x - d[i] * rho(f, t) * Math.cos(c[i] - f), y: B.y - d[i] * rho(f, t) * Math.sin(c[i] - f) }, B]); }
  return out;
}
K.segs = (pts, closed) => {
  let p = typeof pts === 'string' ? K.parse(pts) : pts;
  if (!closed) { const out = []; let from = 0; for (let i = 1; i < p.length; i++) if (p[i].corner || i === p.length - 1) { out.push(...run(p.slice(from, i + 1))); from = i; } return out; }
  const k = p.findIndex((q) => q.corner);
  if (k >= 0) { p = [...p.slice(k), ...p.slice(0, k + 1)]; return K.segs(p, false); }
  const n = p.length, m = Math.min(4, n); const s = run([...p.slice(n - m), ...p, ...p.slice(0, m + 1)]); return s.slice(m, m + n);
};
K.path = (pts, closed = true) => { const s = K.segs(pts, closed), q = new Path2D(); q.moveTo(s[0][0].x, s[0][0].y); for (const [, a, b, c] of s) q.bezierCurveTo(a.x, a.y, b.x, b.y, c.x, c.y); if (closed) q.closePath(); return q; };
const at = ([a, b, c, d], t) => { const u = 1 - t; return { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y }; };
// Points along a curve with the width there (smooth between the points it was given at) and the direction
K.walk = (pts, per = 16) => {
  const p = typeof pts === 'string' ? K.parse(pts) : pts, s = K.segs(p, false), out = [];
  s.forEach((g, i) => { const wa = p[i].w ?? 1, wb = p[i + 1].w ?? 1; for (let j = i ? 1 : 0; j <= per; j++) { const t = j / per, e = t * t * (3 - 2 * t); out.push({ ...at(g, t), w: wa + (wb - wa) * (0.35 * t + 0.65 * e) }); } });
  let len = 0; out.forEach((q, i) => { if (i) len += Math.hypot(q.x - out[i - 1].x, q.y - out[i - 1].y); q.l = len; }); out.forEach((q, i) => { q.t = q.l / (len || 1); const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; q.a = Math.atan2(b.y - a.y, b.x - a.x); });
  return out;
};
const poly = (q, v) => { let area = 0; for (let i = 0; i < v.length; i++) { const [a, b] = v[i], [c, d] = v[(i + 1) % v.length]; area += a * d - c * b; } if (area < 0) v = v.slice().reverse(); q.moveTo(v[0][0], v[0][1]); for (let i = 1; i < v.length; i++) q.lineTo(v[i][0], v[i][1]); q.closePath(); };
K.poly = poly;
const disc = (q, x, y, r) => { if (r > 0.05) { q.moveTo(x + r, y); q.arc(x, y, r, 0, Math.PI * 2); } };
// Ink: a line whose width changes on its way
K.ink = (g, str, color, mul = 1) => { const w = K.walk(str), q = new Path2D(); for (let i = 0; i < w.length; i++) { const a = w[i]; disc(q, a.x, a.y, a.w * mul / 2); if (i) { const b = w[i - 1]; const h = Math.atan2(a.y - b.y, a.x - b.x) + Math.PI / 2, c = Math.cos(h) / 2 * mul, s = Math.sin(h) / 2 * mul; poly(q, [[b.x + c * b.w, b.y + s * b.w], [a.x + c * a.w, a.y + s * a.w], [a.x - c * a.w, a.y - s * a.w], [b.x - c * b.w, b.y - s * b.w]]); } } g.fillStyle = color; g.fill(q); };
K.inks = (g, list, color, mul) => { for (const s of list) K.ink(g, s, color, mul); };
// The line along a curve or round a form, a little heavier where the form turns away from the light (down and right), lighter towards it.
K.edge = (g, str, color, lw = 2.6, { closed = false, live = 0.24, taper = 0 } = {}) => {
  let p = typeof str === 'string' ? K.parse(str) : str; if (closed) { const k = p.findIndex((q) => q.corner); p = k >= 0 ? [...p.slice(k), ...p.slice(0, k + 1)] : [...p, p[0]]; }
  const s = closed && !p[0].corner ? K.segs(p.slice(0, -1), true) : K.segs(p, false), v = [];
  s.forEach((g, i) => { const n = Math.max(3, Math.min(16, Math.ceil(Math.hypot(g[3].x - g[0].x, g[3].y - g[0].y) / 2.2))); for (let j = i ? 1 : 0; j <= n; j++) v.push(at(g, j / n)); });
  let area = 0; for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; area += a.x * b.y - b.x * a.y; } const sg = area > 0 ? 1 : -1; let len = 0; const l = v.map((q, i) => i ? (len += Math.hypot(q.x - v[i - 1].x, q.y - v[i - 1].y)) : 0);
  const w = v.map((q, i) => { const a = v[Math.max(0, i - 1)], b = v[Math.min(v.length - 1, i + 1)], h = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (b.y - a.y) / h * sg, ny = -(b.x - a.x) / h * sg; let k = 1 + live * (nx * 0.45 + ny * 0.89); if (taper) k *= Math.min(1, 0.25 + 0.75 * Math.min(l[i], len - l[i]) / taper); return lw * k; });
  for (let r = 0; r < 2; r++) for (let i = 1; i < w.length - 1; i++) w[i] = (w[i - 1] + 2 * w[i] + w[i + 1]) / 4;
  const q = new Path2D(); v.forEach((a, i) => { disc(q, a.x, a.y, w[i] / 2); if (i) { const b = v[i - 1], h = Math.atan2(a.y - b.y, a.x - b.x) + Math.PI / 2, c = Math.cos(h) / 2, s = Math.sin(h) / 2; if (a.x !== b.x || a.y !== b.y) poly(q, [[b.x + c * w[i - 1], b.y + s * w[i - 1]], [a.x + c * w[i], a.y + s * w[i]], [a.x - c * w[i], a.y - s * w[i]], [b.x - c * w[i - 1], b.y - s * w[i - 1]]]); } });
  g.fillStyle = color; g.fill(q);
};
// A closed form: filled, drawn on inside its own edge, and only then the line round it. edge: where the line goes when not all round
K.form = (g, str, { fill, line, lw = 2.6, inside, closed = true, edge, join = 'round', live, taper } = {}) => {
  const q = typeof str === 'string' ? K.path(str, closed) : str; if (fill) { g.fillStyle = fill; g.fill(q); }
  if (inside) { g.save(); g.clip(q); inside(g); g.restore(); }
  if (line) { if (join === 'miter' || (typeof str !== 'string' && !edge)) { g.strokeStyle = line; g.lineWidth = lw; g.lineJoin = join; g.miterLimit = 10; g.lineCap = 'round'; g.stroke(edge ? K.path(edge, false) : q); } else K.edge(g, edge ?? str, line, lw, { closed: edge ? false : closed, live, taper }); }
  return q;
};
K.fill = (g, str, color) => { g.fillStyle = color; g.fill(typeof str === 'string' ? K.path(str) : str); };
K.dots = (g, list, color) => { g.fillStyle = color; for (const [x, y, a, b, r = 0] of list) { g.beginPath(); g.ellipse(x, y, a, b ?? a, r, 0, Math.PI * 2); g.fill(); } };
K.soft = (g, x, y, r, color, alpha = 1, sy = 1) => { g.save(); g.translate(x, y); g.scale(1, sy); const f = g.createRadialGradient(0, 0, 0, 0, 0, r); const c = (a) => color + Math.round(a * 255).toString(16).padStart(2, '0'); f.addColorStop(0, c(alpha)); f.addColorStop(0.55, c(alpha * 0.6)); f.addColorStop(1, c(0)); g.fillStyle = f; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); };
K.arc3 = ([A, M, B], w = 2, w2 = w) => `${A[0]},${A[1]}:${w} ${M[0]},${M[1]}:${w2} ${B[0]},${B[1]}:${w}`;
// Draw something that was written round one place and direction at another place and direction
K.place = (g, from, to, f, flip = 1, size = 1) => { g.save(); g.translate(to[0], to[1]); g.rotate(to[2] ?? 0); g.scale(size, size * flip); g.rotate(-(from[2] ?? 0)); g.translate(-from[0], -from[1]); f(g); g.restore(); };
// The one outline round everything: a black band over the edge of whatever has been drawn
K.outline = (src, inn, out, color = '#050308') => {
  // only where something is: looked for in a small picture of it
  const few = 8, tiny = document.createElement('canvas'), tw = tiny.width = Math.ceil(src.width / few), th = tiny.height = Math.ceil(src.height / few), q = tiny.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(src, 0, 0, src.width / few, src.height / few);
  const a = q.getImageData(0, 0, tw, th).data; let x0 = tw, x1 = -1, y0 = th, y1 = -1; for (let y = 0, i = 3; y < th; y++) for (let x = 0; x < tw; x++, i += 4) if (a[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  const o = document.createElement('canvas'); o.width = src.width; o.height = src.height; if (x1 < 0) return o;
  const room = Math.ceil(inn + out) + few * 2; x0 = Math.max(0, x0 * few - room); y0 = Math.max(0, y0 * few - room); const w = Math.min(src.width, (x1 + 1) * few + room) - x0, h = Math.min(src.height, (y1 + 1) * few + room) - y0;
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, its = mk(); its.getContext('2d').drawImage(src, -x0, -y0);
  // where nothing is, in black. All that is drawn is a little larger here and the edge reaches in by as much more: so a hair of light between two parts is no hole and gets no edge of its own
  const shut = inn * 0.22, none = () => { const c = mk(), g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; g.drawImage(its, 0, 0); for (let k = 0; k < 8; k++) g.drawImage(its, Math.cos(k * Math.PI / 4) * shut, Math.sin(k * Math.PI / 4) * shut); return c; };
  const tint = (from) => { const c = mk(), g = c.getContext('2d'); g.drawImage(from, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h); return c; };
  // larger by r all round: moved about in a ring of twelve, and what comes of it once more in a ring that lies between: together as round as one of twenty-four
  const RING = 12, HALF = 1 / (1 + Math.cos(Math.PI / RING)), ring = (from, r, turn) => { const c = mk(), g = c.getContext('2d'); for (let k = 0; k < RING; k++) { const a = (k + turn) / RING * 2 * Math.PI; g.drawImage(from, Math.cos(a) * r, Math.sin(a) * r); } g.drawImage(from, 0, 0); return c; }, grow = (from, r) => ring(ring(from, r * HALF, 0), r * HALF, 0.5);
  const g = o.getContext('2d'); g.drawImage(grow(tint(its), out), x0, y0); g.drawImage(src, 0, 0);
  const edge = grow(none(), inn + shut), eg = edge.getContext('2d'); eg.globalCompositeOperation = 'destination-in'; eg.drawImage(its, 0, 0); g.drawImage(edge, x0, y0); return o;
};
// ---------- a limb or a tube of cloth: joints with places u on them (0 shoulder or hip, 1 elbow or knee, 2 wrist or ankle) ----------
const mixw = (list, t) => { const n = list.length - 1; if (n < 1) return list[0]; const x = Math.max(0, Math.min(0.99999, t)) * n, i = Math.floor(x), f = x - i, P = (k) => list[Math.max(0, Math.min(n, k))], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), lo = Math.min(b, c), hi = Math.max(b, c), v = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); return Math.max(lo - (hi - lo) * 0.12, Math.min(hi + (hi - lo) * 0.12, v)); };
K.mix = mixw;
// The way of a limb: pts [[x, y, u, w?], ...]; endA turns its end. Gives points with x, y, u, w (own width), a (direction), l
K.way = (pts, endA) => {
  const s = K.segs(pts.map(([x, y]) => ({ x, y })), false), out = [];
  s.forEach((g, i) => { const [, , ua, wa] = pts[i], [, , ub, wb] = pts[i + 1]; for (let j = i ? 1 : 0; j <= 28; j++) { const t = j / 28, e = t * t * (3 - 2 * t); out.push({ ...at(g, t), u: ua + (ub - ua) * t, w: wa === undefined ? 0 : wa + (wb - wa) * (0.4 * t + 0.6 * e) }); } });
  let len = 0; out.forEach((q, i) => { if (i) len += Math.hypot(q.x - out[i - 1].x, q.y - out[i - 1].y); q.l = len; });
  out.forEach((q, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; q.a = Math.atan2(b.y - a.y, b.x - a.x); });
  for (let i = 1; i < out.length; i++) { while (out[i].a - out[i - 1].a > Math.PI) out[i].a -= 2 * Math.PI; while (out[i].a - out[i - 1].a < -Math.PI) out[i].a += 2 * Math.PI; }
  if (endA !== undefined) for (const q of out) if (q.l / len > 0.75) q.a += wrap(endA - q.a) * ((q.l / len - 0.75) / 0.25) ** 1.5;
  return out;
};
// A stretch of it, u0..u1, as wide as width(u, q) says. bulge: how far its end bows out (minus: one looks into it)
K.tube = (way, width, { u0 = 0, u1 = 2, bulge = 3, cap = true } = {}) => {
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, u: a.u + (b.u - a.u) * t, w: a.w + (b.w - a.w) * t, a: a.a + (b.a - a.a) * t, l: a.l + (b.l - a.l) * t });
  const spot = (u) => { if (u <= way[0].u) return way[0]; for (let i = 1; i < way.length; i++) if (way[i].u >= u) return lerp(way[i - 1], way[i], (u - way[i - 1].u) / ((way[i].u - way[i - 1].u) || 1)); return way[way.length - 1]; };
  const p = [{ ...spot(u0) }, ...way.filter((q) => q.u > u0 + 1e-4 && q.u < u1 - 1e-4).map((q) => ({ ...q })), { ...spot(u1) }]; for (const q of p) q.w = width(q.u, q); const n = p.length - 1, e = p[n];
  const side = (q, r, s) => { const h = q.a - Math.PI / 2; return [q.x + Math.cos(h) * r * s, q.y + Math.sin(h) * r * s]; };
  const seen = (vis) => { const f = [1, -1].map((s) => p.map((q) => { const [x, y] = side(q, q.w / 2, s); return vis ? vis(q.u, s, x, y) : 1; })); for (let r = 0; r < 3; r++) for (const v of f) for (let i = 1; i < v.length - 1; i++) v[i] = (v[i - 1] + v[i] * 2 + v[i + 1]) / 4; return f; };
  // the form, wider by d on both sides (a number, or one per side and point)
  const shape = (dl, dr = dl, over = 0) => { const q = new Path2D(), L = (i) => typeof dl === 'number' ? dl : dl[i], R = (i) => typeof dr === 'number' ? dr : dr[i], c = Math.cos(e.a), s = Math.sin(e.a);
    for (let i = 0; i <= n; i++) { const a = p[i]; if ((cap === 'flat' ? a.l - p[0].l > a.w / 2 + 1 : cap || i > 2) && a.l + a.w / 2 + 1 < e.l) disc(q, a.x, a.y, a.w / 2 + Math.min(L(i), R(i))); if (i) { const b = p[i - 1]; poly(q, [side(b, b.w / 2 + L(i - 1), 1), side(a, a.w / 2 + L(i), 1), side(a, a.w / 2 + R(i), -1), side(b, b.w / 2 + R(i - 1), -1)]); } }
    const A = side(e, e.w / 2 + L(n), 1), B = side(e, e.w / 2 + R(n), -1), rim = []; for (let i = 0; i <= 20; i++) { const t = i / 20, k0 = Math.sqrt(1 - (2 * t - 1) ** 2) * bulge + over, k = bulge >= 0 && over < 0 ? Math.max(0, k0) : k0; rim.push([A[0] + (B[0] - A[0]) * t + c * k, A[1] + (B[1] - A[1]) * t + s * k]); }
    if (bulge >= 0) poly(q, [A, ...rim, B]); else { const cut = new Path2D(); const back = 60; poly(cut, [...rim, [B[0] - c * back, B[1] - s * back], [A[0] - c * back, A[1] - s * back]]); return { q, cut }; } return { q }; };
  const fillShape = (g, sh, color) => { g.fillStyle = color; if (!sh.cut) return g.fill(sh.q); g.save(); const wide = new Path2D(); wide.addPath(sh.cut); g.clip(notBeyond(sh)); g.fill(sh.q); g.restore(); };
  // everything of the limb, but beyond its hollow end nothing
  const notBeyond = () => { const q = new Path2D(), c = Math.cos(e.a), s = Math.sin(e.a), A = side(e, e.w / 2 - 0.4, 1), B = side(e, e.w / 2 - 0.4, -1), rim = [side(e, e.w / 2 + 1.6, 1)]; for (let i = 0; i <= 20; i++) { const t = i / 20, k = Math.sqrt(1 - (2 * t - 1) ** 2) * bulge; rim.push([A[0] + (B[0] - A[0]) * t + c * k, A[1] + (B[1] - A[1]) * t + s * k]); } rim.push(side(e, e.w / 2 + 1.6, -1)); q.rect(-300, -300, 1100, 1100); const Y = side(e, e.w * 0.3, 1), Z = side(e, e.w * 0.3, -1), v = [...rim, [Z[0] + c * 14, Z[1] + s * 14], [Y[0] + c * 14, Y[1] + s * 14]]; let ar = 0; for (let i = 0; i < v.length; i++) { const [a, b] = v[i], [x, y] = v[(i + 1) % v.length]; ar += a * y - x * b; } if (ar > 0) v.reverse(); q.moveTo(...v[0]); v.slice(1).forEach((z) => q.lineTo(...z)); q.closePath(); return q; };
  const spotAt = (u, s = 0, out = 0) => { const q0 = spot(Math.max(u0, Math.min(u1, u))), q = { ...q0, w: width(q0.u, q0) }, [x, y] = side(q, q.w / 2 * Math.abs(s) + out, s < 0 ? -1 : 1); return [x, y, q.a, q.w]; };
  // a line across at u, bowed as the end is
  const across = (u, b = bulge, s0 = -1, s1 = 1, n2 = 16) => { const q = spotAt(u), c = Math.cos(q[2]), s = Math.sin(q[2]), v = []; for (let i = 0; i <= n2; i++) { const t = s0 + (s1 - s0) * i / n2, [x, y] = spotAt(u, t), k = Math.sqrt(Math.max(0, 1 - t * t)) * b; v.push([x + c * k, y + s * k]); } return v; };
  const clipTo = (g, sh) => { g.clip(sh.q); if (sh.cut) g.clip(notBeyond(sh)); };
  return { p, end: e, side, shape, fillShape, clipTo, seen, at: spotAt, across, u0, u1, bulge };
};
K.lineThrough = (g, v, color, w = 2, { taper = 0, cap = 'round' } = {}) => { if (taper) { const k = v.length - 1; return K.ink(g, v.map(([x, y], i) => ({ x, y, w: w * Math.min(1, 0.2 + 0.8 * Math.min(i, k - i) / (k * taper)) })), color); } g.strokeStyle = color; g.lineWidth = w; g.lineCap = cap; g.lineJoin = 'round'; g.beginPath(); v.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
K.area = (v) => { const q = new Path2D(); poly(q, v); return q; };
// ---------- colour: shade, light and line of any colour ----------
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, gam = (c) => Math.round(255 * Math.max(0, Math.min(1, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)));
K.lch = (hex) => { let h = String(hex).replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); const [r, g, b] = [0, 2, 4].map((i) => lin(parseInt(h.slice(i, i + 2), 16))); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360]; };
K.hex = ([L, C, H]) => { L = Math.max(0, Math.min(1, L)); for (let k = 0; k < 24; k++) { const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; const v = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; if (k === 23 || v.every((c) => c > -0.0005 && c < 1.0005)) return '#' + v.map((c) => gam(c).toString(16).padStart(2, '0')).join(''); C *= 0.94; } };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, turn = (h, to, most) => { const d = ((to - h + 540) % 360) - 180; return (h + Math.max(-most, Math.min(most, d)) + 360) % 360; };
const memo = new Map();
// base, shade (cel shadow), deep (a hollow, the inside), light (a gleam), line (lines drawn on the cloth), soft (a faint line), dark (line of near black)
K.tones = (hex) => {
  if (memo.has(hex)) return memo.get(hex); const [L, C, H] = K.lch(hex), warm = H > 25 && H < 112 && C > 0.05, green = H >= 112 && H < 205 && C > 0.04, grey = C < 0.02;
  const h1 = grey ? 305 : warm ? turn(H, 28, 20 * ss(0.05, 0.12, C) + 4) : green ? turn(H, 250, 10) : turn(H, 300, 38 - 28 * ss(0.03, 0.09, C)), add = 0.036 * ss(0.45, 0.85, L);
  const t = { base: hex, shade: K.hex([L * (L > 0.96 ? 0.87 : 0.8 + 0.05 * ss(0.08, 0.16, C) * (L > 0.6 ? 1 : 0)), Math.max(C * 1.04, C + add * (H > 112 && H < 225 && C > 0.02 ? 0.4 : 1) * (1 - ss(0.04, 0.12, C))), h1]), deep: K.hex([L * 0.62, Math.max(C, 0.02 + add), h1]), light: K.hex([L + (1 - L) * (0.26 + 0.3 * ss(0.3, 0.6, L)), C * (0.55 + 0.3 * (1 - L)), H]) };
  t.line = L > 0.42 ? K.hex([0.25 + 0.1 * L, Math.min(0.09, 0.035 + C * 0.45), h1]) : K.hex([Math.max(0.09, L * 0.42), Math.min(0.05, C * 0.6), h1]); t.soft = L > 0.42 ? K.hex([L * 0.55, Math.min(0.12, 0.04 + C * 0.7), h1]) : K.hex([L * 0.62, C * 0.8, h1]); t.dark = K.hex([0.2, 0.03, h1]);
  memo.set(hex, t); return t;
};
/** The tones of hair. As K.tones in the middle; near black is lifted a little and bluish, so that a layer behind, a fold and a strand can be darker than the hair and be seen; white has a cool violet shade; the light is the closer to the hair the darker that is. */
K.hair = (hex) => {
  const k = 'hair' + hex; if (memo.has(k)) return memo.get(k); const [L, C, H] = K.lch(hex), grey = C < 0.02, t = { ...K.tones(hex) }, dark = 1 - ss(0.32, 0.5, L), white = ss(0.87, 0.95, L) * (1 - ss(0.03, 0.07, C));
  const Lb = Math.max(L, 0.252 + 0.28 * L), Hb = grey ? 282 : H, Cb = Lb > L ? Math.max(C, 0.02) : C, put = (n, c, a) => { if (a > 0.01) t[n] = a > 0.99 ? c : K.mixHex(t[n], c, a); };
  if (Lb > L) t.base = K.hex([Lb, Cb, Hb]);
  const cool = turn(Hb, 285, 12), add2 = 0.022 * (1 - ss(0.04, 0.1, C)); put('shade', K.hex([Lb * 0.7, Cb * 0.96 + add2, cool]), dark); put('deep', K.hex([Lb * 0.52, Cb * 0.9 + add2, cool]), dark); put('line', K.hex([Lb * 0.36, 0.03, cool]), dark); put('soft', K.hex([Lb * 0.5, Cb + 0.01, cool]), dark); put('dark', K.hex([0.13, 0.02, cool]), dark);
  put('light', K.hex([Lb + 0.105 + 0.05 * ss(0.4, 0.6, L), Cb * 1.02 + 0.012 * dark, grey ? 275 : H]), 1 - ss(0.5, 0.7, L));
  put('shade', K.hex([L * 0.845, 0.05, 296]), white); put('soft', K.hex([0.62, 0.075, 294]), white); put('line', K.hex([0.43, 0.07, 294]), white);
  memo.set(k, t); return t;
};
/** The light on the crown of the head. Light hair has the soft patches and dots of the four characters (dots: as for K.dots); on dark hair these look like dirt, so they go over into short gleams that follow the strands. ring: { x: [from, to], y, bow, from: [x, y] where the strands come from, n } */
// From here on nothing is painted on `out`, but on the hair that lies over it. Both are closed curves as words, written for the matrix m; the canvas is in that of now.
K.keepOff = (g, { out, hair, m }) => { const now = g.getTransform(), q = new Path2D(), add = (str, sign) => { const v = []; for (const s of K.segs(str, true)) for (let i = 0; i < 6; i++) { const p = m.transformPoint(at(s, i / 6)); v.push([p.x, p.y]); } let area = 0; v.forEach(([a, b], i) => { const [c, d] = v[(i + 1) % v.length]; area += a * d - c * b; }); if (area > 0 !== sign > 0) v.reverse(); v.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.closePath(); };
  const w = g.canvas.width + 400, h = g.canvas.height + 400; q.moveTo(-200, -200); q.lineTo(w, -200); q.lineTo(w, h); q.lineTo(-200, h); q.closePath(); add(out, -1); if (hair) add(hair, 1); g.setTransform(1, 0, 0, 1, 0, 0); g.clip(q); g.setTransform(now); };
// three bands across the strands, thin at both ends: the upper edge calm, the lower one running out in points along the strands: [from, to, points, how tall]
const BANDS = [[0, 0.28, 5, 0.95], [0.32, 0.68, 7, 1.1], [0.72, 1, 5, 0.95]], POINT = [0.7, 1.15, 0.85, 1.3, 0.65, 1, 0.9];
/** How dark hair of a colour is: 0 it bears the round patches of light .. 1 it does not. */
K.dark = (hex) => 1 - ss(0.42, 0.55, K.lch(hex)[0]);
K.gloss = (g, hex, dots, ring) => { const t = K.hair(hex), k = K.dark(hex); if (k < 1) { g.save(); g.globalAlpha *= 1 - k; K.dots(g, dots, t.light); g.restore(); } if (k <= 0 || !ring) return;
  const { x: [a, b], y, bow = 10, from: [fx, fy], tall = 1, bands = BANDS } = ring, m = (a + b) / 2, P = (u, e) => { const X = a + (b - a) * u, Y = y - bow * ((X - m) / (b - m)) ** 2, h = Math.atan2(Y - fy, (X - fx) * 0.8); return { x: X + Math.cos(h) * e, y: Y + Math.sin(h) * e }; }, c = (q) => ({ ...q, corner: true });
  g.save(); g.globalAlpha *= k * 0.85; g.fillStyle = t.light; for (const [u0, u1, n, z] of bands) { const w = (u1 - u0) / n, up = [], down = [], h = (u) => tall * z * (0.25 + 0.75 * Math.sin(Math.PI * Math.max(0, Math.min(1, (u - u0) / (u1 - u0)))));
    for (let i = 0; i <= 6; i++) { const u = u0 + (u1 - u0) * (i + 0.5) / 7; up.push(P(u, -4.4 * h(u) - (i % 2 ? 0.7 : 0))); }
    for (let i = 0; i < n; i++) { const u = u0 + w * i, p = POINT[(i + Math.round(u0 * 10)) % 7]; if (i) down.push(c(P(u, 2.4 * h(u)))); down.push(P(u + w * 0.2, 6 * p * h(u + w * 0.3)), c(P(u + w * 0.5, 11 * p * h(u + w * 0.5))), P(u + w * 0.8, 5.4 * p * h(u + w * 0.8))); }
    g.fill(K.path([c(P(u0 - 0.02, -0.5)), ...up, c(P(u1 + 0.02, -0.5)), ...down.reverse()])); } g.restore(); };
K.skin = (hex) => { const k = 'skin' + hex; if (memo.has(k)) return memo.get(k); const [L, C, H] = K.lch(hex), d = 1 - ss(0.6, 0.97, L); const t = { base: hex, shade: K.hex([L * (0.835 - 0.045 * d), 0.078 * (1 - 0.6 * d) + C * (0.35 + 0.5 * d), 14 + 24 * d]), deep: K.hex([L * 0.7, 0.1 * (1 - 0.35 * d), 18 + 16 * d]), light: K.hex([L + (1 - L) * 0.5, C * 0.6, H]), line: K.hex([L * (0.47 - 0.14 * d) + 0.03, 0.09 * (1 - 0.4 * d), 14 + 14 * d]), knee: K.hex([L * 0.925, 0.045 + C * 0.5, 32]), soft: K.hex([L * 0.66, 0.085, 16]) }; t.dark = t.line; memo.set(k, t); return t; };
/** The blush on a skin: its patch and its strokes. On light skin it is the colour that was chosen; the darker the skin, the more it is a warm glow on it (never darker than the skin: that would be a bruise). */
K.blush = (skin, hex) => { const [Ls] = K.lch(skin), [L0, C0, H] = K.lch(hex), dark = Math.min(1, Ls / 0.96), d = 1 - ss(0.72, 0.93, Ls), L = L0 * dark ** 0.72, C = C0 * (1 + 0.9 * (1 - dark)), g = Ls + 0.13 * (0.7 - Ls), c = Math.max(C0 * (1.75 - 0.4 * ss(0.5, 0.75, Ls)), 0.03), up = 0.075 * (1 - 2 * ss(0.5, 0.72, Ls)), mix = (a, b) => (d <= 0 ? a : K.mixHex(a, b, d));
  return { base: mix(K.hex([L + (1 - L) * 0.22 * dark ** 4, C * 0.92, H]), K.hex([g, c, H])), stroke: mix(K.hex([L * 0.905, C + 0.043, H - 12]), K.hex([g + up, c * 1.3 + 0.02, H - 4])), still: mix(K.hex([L * 0.86, C * 1.5, H - 4]), K.hex([g + up * 0.8, c * 1.25, H - 2])), dark: d }; };
K.mixHex = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
K.smooth = ss;
// ---------- the first limb and skirt, written as strings; the view from behind uses them ----------
// A limb from its joints: "x,y:w x,y:w x,y:w" with a cut end. lines: where on its way the line begins on either side ([from, full] as parts of the length)
K.limb = (str, { bulge = 3, left = [0, 0], right = [0, 0], lw = 3, start = true, endA } = {}) => {
  const w = K.walk(str, 40), n = w.length - 1, ramp = ([a, b], t) => t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a);
  if (endA !== undefined) for (const q of w) if (q.t > 0.75) { const k = ((q.t - 0.75) / 0.25) ** 1.5; q.a += wrap(endA - q.a) * k; }
  const side = (q, d, s) => { const h = q.a - Math.PI / 2, r = q.w / 2 + d; return [q.x + Math.cos(h) * r * s, q.y + Math.sin(h) * r * s]; };
  const make = (dl, dr, over = 0) => { const q = new Path2D(); for (let i = 0; i <= n; i++) { const a = w[i]; const l = dl(a.t), r = dr(a.t); if ((start || i > 2) && a.l + a.w / 2 + 1 < w[n].l) disc(q, a.x, a.y, a.w / 2 + Math.min(l, r)); if (i) { const b = w[i - 1]; poly(q, [side(b, dl(b.t), 1), side(a, l, 1), side(a, r, -1), side(b, dr(b.t), -1)]); } }
    const e = w[n], A = side(e, dl(1), 1), B = side(e, dr(1), -1), c = Math.cos(e.a), s = Math.sin(e.a), cap = [A]; for (let i = 1; i < 24; i++) { const t = i / 24, k = Math.sqrt(1 - (2 * t - 1) ** 2) * bulge; cap.push([A[0] + (B[0] - A[0]) * t + c * k, A[1] + (B[1] - A[1]) * t + s * k]); } cap.push(B); if (over) { cap.push([B[0] + 0, B[1] + 0]); } poly(q, cap.map(([x, y]) => [x + c * over, y + s * over]).concat([B, A])); return q; };
  const inner = make(() => -lw / 2, () => -lw / 2, -lw / 2), outer = make((t) => -lw / 2 + lw * ramp(left, t), (t) => -lw / 2 + lw * ramp(right, t), lw / 2), full = make(() => 0, () => 0);
  // a line across the limb at t, bent as the end is
  const across = (t, k = bulge, d = 0) => { const q = w.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a), A = side(q, d, 1), B = side(q, d, -1), m = [(A[0] + B[0]) / 2 + Math.cos(q.a) * k, (A[1] + B[1]) / 2 + Math.sin(q.a) * k]; return [A, m, B, q]; };
  return { w, inner, outer, full, end: w[n], across };
};
// A pleated skirt. folds: [topx, topy, hemx, hemy] from left to right; hems: how far each hem bends down in its middle
K.skirt = (g, { folds, sag = [], step = 2.2, bend = [], plaid: p, line = '#141c14', hem = '#050308', lw = 2.6, dim = [] }) => {
  const E = folds.map(([a, b, c, d], i) => { const k = bend[i] || [0, 0]; return (v) => { const u = 1 - v, mx = (a + c) / 2 + k[0], my = (b + d) / 2 + k[1]; return [u * u * a + 2 * u * v * mx + v * v * c, u * u * b + 2 * u * v * my + v * v * d]; }; });
  const pt = (i, u, v) => { const A = E[i](v), B = E[i + 1](v), s = (sag[i] ?? 1) * v * 4 * u * (1 - u), lift = step * v * v * (1 - u); return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u + s - lift]; };
  const strip = (i, v0, v1, u0 = 0, u1 = 1) => { const v = []; for (let k = 0; k <= 10; k++) v.push(pt(i, u0 + (u1 - u0) * k / 10, v0)); for (let k = 10; k >= 0; k--) v.push(pt(i, u0 + (u1 - u0) * k / 10, v1)); const q = new Path2D(); poly(q, v); return q; };
  const line2 = (f, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'butt'; g.lineJoin = 'round'; g.beginPath(); for (let k = 0; k <= 12; k++) { const [x, y] = f(k / 12); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); };
  for (let i = 0; i < folds.length - 1; i++) {
    const all = strip(i, 0, 1); g.fillStyle = p.base; g.fill(all); g.strokeStyle = p.base; g.lineWidth = 0.8; g.stroke(all); g.save(); g.clip(all);
    for (const [a, b, c] of p.bands || []) { g.fillStyle = c; g.fill(strip(i, a, b)); }
    for (const [a, b, c] of p.stripes || []) { g.fillStyle = c; g.fill(strip(i, 0, 1, a, b)); }
    for (const [v, w, c] of p.rows || []) line2((t) => pt(i, t, v), w, c);
    for (const [u, w, c] of p.cols || []) line2((t) => pt(i, u, t), w, c);
    g.fillStyle = p.shade; g.fill(strip(i, 0, 1, 0, 0.17)); if (dim[i]) { g.globalAlpha = dim[i]; g.fillStyle = p.dark; g.fill(all); g.globalAlpha = 1; }
    g.fillStyle = p.top; g.fill(strip(i, 0, p.topv ?? 0.12)); g.restore();
    line2((t) => pt(i, t, 1), lw, hem); if (i) line2((t) => pt(i, 0, t), 1.7, line); if (i) line2((t) => { const a = pt(i - 1, 1, 1), b = pt(i, 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }, lw, hem);
  }
  const n = folds.length - 1; line2((t) => pt(0, 0, t), lw, hem); line2((t) => pt(n - 1, 1, t), lw, hem);
};
// ---------- what an object is drawn with: the same helpers, bound to the canvas ----------
K.brush = (g, more = {}) => {
  const d = { g, K, BK, turned: false,
    path: (s, closed) => typeof s === 'string' ? K.path(s, closed) : s,
    form: (s, o = {}) => K.form(g, s, o.inside ? { ...o, inside: () => o.inside(d) } : o), fill: (s, c) => K.fill(g, s, c), ink: (s, c, k) => K.ink(g, s, c, k), inks: (l, c, k) => K.inks(g, l, c, k), edge: (s, c, w, o) => K.edge(g, s, c, w, o),
    dots: (l, c) => K.dots(g, l, c), soft: (x, y, r, c, a, sy) => K.soft(g, x, y, r, c, a, sy), line: (v, c, w, o) => K.lineThrough(g, v, c, w, o),
    clip: (s, f) => { g.save(); g.clip(d.path(s)); f(d); g.restore(); },
    // draw something written round (0,0) at a place, turned and sized
    put: (x, y, { rot = 0, size = 1, sx = 1, sy = 1 } = {}, f) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(size * sx, size * sy); f(d); g.restore(); },
    // draw f so that it is never the wrong way round (letters, stripes, a parting): turned over about the line x when the picture is
    steady: (x, f) => { g.save(); if (d.turned) { g.translate(2 * x, 0); g.scale(-1, 1); } f(d); g.restore(); },
    alpha: (a, f) => { g.save(); g.globalAlpha *= a; f(d); g.restore(); },
    down: (y0, y1, a, b) => { if (typeof a !== 'string') return a; const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; }, across: (x0, x1, a, b) => { const f = g.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, a); f.addColorStop(1, b); return f; },
    ...more };
  return d;
};
