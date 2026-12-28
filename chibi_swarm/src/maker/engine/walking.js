// A walk that never stands still: what lies between the four drawn steps (walk0..3) is worked out here, from the front and from behind.
// t: 0..4 round and round, at 0, 1, 2, 3 it is the drawn step itself. Numbers go over into one another on a smooth curve; what cannot
// (which hand it is, which leg lies in front) is that of the nearer step.
import { K } from './kit.js';

const at4 = (list, i) => list[((i % 4) + 4) % 4];
/** A number on its way round the four, on a smooth curve through all of them. */
export const round = (v, t) => { const i = Math.floor(t), k = t - i, a = at4(v, i - 1), b = at4(v, i), c = at4(v, i + 1), d = at4(v, i + 2); return b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a))); };
/** The same for a direction: always the short way round. */
const turns = (v, t) => { const w = [v[0]]; for (let i = 1; i < 4; i++) { let d = v[i] - v[i - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; w.push(w[i - 1] + d); } return round(w, t); };
const nearest = (v, t) => at4(v, Math.round(t));
/** Whatever there is of the four: numbers and lists of them go over, the rest is the nearer one's. */
export function between(v, t) {
  const one = nearest(v, t);
  if (v.every((x) => typeof x === 'number')) return round(v, t);
  if (v.every(Array.isArray) && v.every((x) => x.length === one.length)) return one.map((_, i) => between(v.map((x) => x[i]), t));
  if (v.every((x) => x && typeof x === 'object' && !Array.isArray(x))) return Object.fromEntries(Object.keys(one).map((k) => [k, v.every((x) => k in x) ? between(v.map((x) => x[k]), t) : one[k]]));
  return one;
}
/** A line of points written as words: each of the four has as many, and the same corners. */
const words = (v, t) => { const p = v.map(K.parse), one = p[0]; if (p.some((x) => x.length !== one.length)) return nearest(v, t); return one.map((q, i) => { const x = round(p.map((l) => l[i].x), t), y = round(p.map((l) => l[i].y), t), w = q.w === undefined ? '' : `:${round(p.map((l) => l[i].w), t).toFixed(3)}`; return `${x.toFixed(3)},${y.toFixed(3)}${q.corner ? '!' : ''}${w}`; }).join(' '); };

// ---------- an arm ----------
// The forearm turns about its elbow, so that it is never shorter on its way than it is at either end.
const LAST = (p) => p[p.length - 1], elbowOf = (p) => p.reduce((a, b) => (Math.abs(b[2] - 1) < Math.abs(a[2] - 1) ? b : a));
export function armBetween(v, t) {
  if (v.some((a) => !a)) return nearest(v, t);
  const one = nearest(v, t), n = one.p.length; if (v.some((a) => a.p.length !== n)) return one;
  const p = between(v.map((a) => a.p), t), E = elbowOf(p), from = v.map((a) => elbowOf(a.p)), to = v.map((a) => LAST(a.p)), a = turns(to.map((q, i) => Math.atan2(q[1] - from[i][1], q[0] - from[i][0])), t), l = round(to.map((q, i) => Math.hypot(q[0] - from[i][0], q[1] - from[i][1])), t);
  p[n - 1] = [E[0] + Math.cos(a) * l, E[1] + Math.sin(a) * l, 2];
  const soft = (k, none) => round(v.map((x) => x[k] ?? none), t), same = (k) => v.every((x) => x[k] === one[k]);
  return { ...one, p, ...(one.endA !== undefined && { endA: turns(v.map((x) => x.endA ?? one.endA), t) }), bulge: soft('bulge', 3), off: soft('off', 0), sh: between(v.map((x) => x.sh), t), ...(!same('handSize') && { handSize: soft('handSize', 1) }), ...(!same('out') && { out: soft('out', 0) }) };
}

// ---------- how the body is borne ----------
/**
 * What the body above the legs does on the way, for each way to walk (as the gestures of a step are listed): `x` how far it goes over the foot
 * that stands, `tilt` how far the head leans after it (degrees), `nod` how far it dips as a foot comes down.
 */
const BEARS = [{ x: 1.5, tilt: 1.5, nod: 1.1 }, { x: 2, tilt: 2.2, nod: 1.8 }, { x: 0.8, tilt: 0.8, nod: 0.7 }, { x: 2.8, tilt: 3, nod: 1.5 }, { x: 2.4, tilt: 2, nod: 1 }];
/** At t; `to`: the side in the picture on which the foot is that stands at 1 (-1: left). */
export function bearing(t, way = 0, to = -1) { const b = BEARS[way] || BEARS[0], a = t * Math.PI / 2; return { x: to * b.x * Math.sin(a), tilt: -to * b.tilt * Math.sin(a - 0.5), nod: b.nod * Math.cos(2 * a - 0.7) }; }

// ---------- the front ----------
// The shade on each leg through the four steps, with the same points in all of them: [near leg, far leg].
const SHADE = [
  ['140,284! 224,284! 211,329! 208.5,330.6! 205,331.6! 190,337 158,347!', '130,284! 212,284! 204,334! 200,335.4! 196,336.4! 180,339 146,342!', '130,284! 206,284! 176,366! 168,364! 176,341! 160,339 134,342!', '130,284! 210,284! 194,362! 186,358! 188,343! 170,344 144,341!'],
  ['70,284! 150,284! 134,342! 118,370! 112,366! 121,346! 104,340 86,335!', '80,284! 150,284! 146,344! 144,362! 135,356! 137,344! 118,340.6 94,337!', '80,284! 150,284! 146,340! 142,339.6! 137,339! 131,338.4! 112,337 98,335!', '80,284! 150,284! 141,343! 137,343.7! 133,344.4! 128,345! 116,340 92,338!']];
// where the feet pass one another, the leg that comes forward comes to lie in front
const CROSS = 1.62;
/** The two legs: [the one that lies behind, the one before it]. */
export function legsBetween(LEGS, t) {
  const L = [0, 1, 2, 3].map((i) => LEGS['walk' + i]), near = [L[0][0], L[1][0], L[2][1], L[3][1]], far = [L[0][1], L[1][1], L[2][0], L[3][0]], m = ((t % 4) + 4) % 4;
  const one = (four, side) => { const q = nearest(four, t); return { ...q, p: between(four.map((l) => l.p), t), foot: { ...q.foot, x: round(four.map((l) => l.foot.x), t), y: round(four.map((l) => l.foot.y), t), turn: round(four.map((l) => l.foot.turn), t), size: round(four.map((l) => l.foot.size ?? 1), t), sx: round(four.map((l) => l.foot.sx ?? 1), t) }, rim: round(four.map((l) => l.rim ?? 4), t), knee: kneeOf(four, t), shades: [words(SHADE[side], t)] }; };
  const n = { ...one(near, 0), side: 'near' }, f = { ...one(far, 1), side: 'far' }; return m >= CROSS && m < 3.5 ? [f, n] : [n, f];
}
// one of them has no warm knee: it hides behind the other
const kneeOf = (four, t) => { const v = four.map((l) => l.knee || [l.p[2][0] - 5, l.p[2][1] + 7]); return [round(v.map((k) => k[0]), t), round(v.map((k) => k[1]), t)]; };

/** The pose at t, made like one of poses.js. */
export function stepAt(POSES, LEGS, t) {
  const P = [0, 1, 2, 3].map((i) => POSES['walk' + i]), one = nearest(P, t);
  return { ...one, walks: true, legs: legsBetween(LEGS, t), trunk: between(P.map((p) => p.trunk || [0, 0]), t), gestures: one.gestures.map((g, i) => { const four = P.map((p) => p.gestures[i]); return { ...g, far: armBetween(four.map((x) => x.far), t), near: armBetween(four.map((x) => x.near), t) }; }) };
}

// ---------- from behind ----------
const PINK = {
  far: ['110,318! 200,318! 200,330! 176,336 154,347! 150,362! 128,350!', '110,316! 176,316! 176,331! 154,333 136,342! 131,356! 112,344!', '80,318! 174,318! 174,340! 142,343 126,349! 112,360! 80,360!', '116,318! 186,318! 186,337! 150,342.6 137,344! 136,360! 120,360!'],
  near: ['40,318! 112,318! 112,340! 92,366! 84,362! 90,345! 74,341 50,331!', '56,318! 124,318! 124,344! 124,360! 111,360! 110,346! 92,342.6 64,339!', '60,316! 140,316! 133,333! 128,334.4! 123,335.6! 118,336.6! 108,338 84,338!', '56,316! 122,316! 122,333! 110,334! 104,334.6! 98,335! 80,342 60,344!'],
};
/**
 * Whether a foot is flat on the ground or shows its sole, which cannot go over into one another: the one that comes down is flat a little before the middle between
 * two steps, the one that leaves the ground a little after it, so that never both change at once.
 */
const EARLY = 0.2;
const footAt = (v, t) => { const i = Math.floor(t), a = at4(v, i).foot, b = at4(v, i + 1).foot; return t - i < 0.5 + (a === b ? 0 : b === 'flat' ? -EARLY : EARLY) ? a : b; };
/** The skeleton between two steps. four: walk0..3 as SKELETON has them (trousers and bare feet have their own). */
export function skeletonAt(four, t) {
  const m = ((t % 4) + 4) % 4, num = (k) => round(four.map((s) => s[k] || 0), t), leg = (side) => { const v = four.map((s) => s.legs.find((l) => l.side === side)), q = nearest(v, t); return { ...q, foot: footAt(v, t), path: words(v.map((l) => l.path), t), sock: round(v.map((l) => l.sock), t), rim: round(v.map((l) => l.rim), t), at: between(v.map((l) => l.at), t), pink: words(PINK[side], t), knee: [0, 1].map((i) => round(v.map((l) => (l.knee || [K.parse(l.path)[1].x, K.parse(l.path)[1].y + 6])[i]), t)) }; };
  const far = leg('far'), near = leg('near'), arm = (w) => ({ path: words(four.map((s) => s.arms[w].path), t), hand: between(four.map((s) => s.arms[w].hand), t) });
  return { ...nearest(four, t), bob: num('bob'), sway: num('sway'), drop: num('drop'), legs: m >= 1.5 && m < 3.5 ? [far, near] : [near, far], arms: { near: arm('near'), far: arm('far') } };
}
/** The arms of a way to walk as they are seen from behind; four: { near, far } of each step. */
export const rearArms = (four, t) => { const one = nearest(four, t); if (!one) return one; const arm = (w) => { const v = four.map((a) => a?.[w]); return v.every(Boolean) ? { ...nearest(v, t), path: words(v.map((a) => a.path), t), hand: [round(v.map((a) => a.hand[0]), t), round(v.map((a) => a.hand[1]), t), turns(v.map((a) => a.hand[2]), t)] } : one[w]; }; return { ...one, near: arm('near'), far: arm('far') }; };
