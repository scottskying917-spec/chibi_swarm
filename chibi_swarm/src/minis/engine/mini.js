// The little helper: a paper doll. A look in words -> its parts, each drawn once with its own line; a pose says where every part is at any moment.
import { S, MID, GROUND, colour, hairTones, cloth, K } from './pen.js';
import { drawHead, HAIR, headBox, drawEyes, drawMouth, drawRest, SMILE, TALK } from './head.js';
import { drawHang, tailParts, tailBox, ROOTS, HUNG } from './tails.js';
import { drawArm, drawPoint, drawHip, drawUpper, drawLower, drawLeg, shoulders, POINT, ELBOW, isShort } from './limbs.js';
import { drawTremble, drawDrop, TREMBLE } from './held.js';
import { OUTFITS, outfitOf, drawBody } from './outfits.js';
import { HEADWEAR, wearOf } from './headwear.js';

export { S, SMILE, TALK };
export const VIEWS = ['dl', 'dr', 'ul', 'ur'], ACTS = ['walk', 'scold', 'proud', 'stand', 'held'];
export const WARDROBE = {
  hair: Object.entries(HAIR).map(([id, h]) => ({ id, name: h.name })),
  tint: [['black', '黑色', '#2b2b29'], ['silver', '銀白', '#e7ebf0'], ['brown', '棕色', '#b5815d'], ['orange', '橘色', '#eda565'], ['lilac', '淡紫', '#c6abc6'], ['mint', '薄荷綠', '#bde8de'], ['pink', '櫻花粉', '#f3b6c4'], ['blond', '奶油金', '#f1d791'], ['blue', '天空藍', '#9cc4e6'], ['red', '紅棕', '#9c4a3c']].map(([id, name, c]) => ({ id, name, colour: c })),
  head: Object.entries(HEADWEAR).map(([id, h]) => ({ id, name: h.name, colours: h.colours, names: h.names })),
  outfit: Object.entries(OUTFITS).map(([id, o]) => ({ id, name: o.name, colours: o.colours.filter(Boolean), names: o.names.filter(Boolean) })),
};
const memo = new Map();
/** A look as it was given -> what is really drawn. Whatever is unknown or left out is that of the template. */
export function readLook(look) {
  const key = JSON.stringify(look ?? null); if (memo.has(key)) return memo.get(key);
  const l = look && typeof look === 'object' ? look : {}, has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), hair = HAIR[has(HAIR, l.hair) ? l.hair : 'tails'], oid = has(OUTFITS, l.outfit?.id) ? l.outfit.id : 'apron', out = outfitOf(oid), given = Array.isArray(l.outfit?.colours) ? l.outfit.colours : [];
  const c = out.colours.map((d, i) => cloth(colour(given[i], d || '#ffffff'))), tint = has(Object.fromEntries(WARDROBE.tint.map((t) => [t.id, 1])), l.tint) ? WARDROBE.tint.find((t) => t.id === l.tint).colour : colour(l.tint, '#2b2b29');
  const wear = l.head && has(HEADWEAR, l.head.id) ? wearOf(l.head.id, HEADWEAR[l.head.id].colours.map((d, i) => cloth(colour(Array.isArray(l.head.colours) ? l.head.colours[i] : null, d)))) : null;
  const r = { hair, tones: hairTones(tint), oid, c, sleeve: out.sleeve(c), leg: out.leg(c), wear }; if (memo.size > 200) memo.clear(); memo.set(key, r); return r;
}
// ---------- the parts ----------
const NECK = [955, 1090], HIP = [959, 1490];
const pts = (b) => ({ w: b[2] * S, h: b[3] * S, px: (b[4] - b[0]) * S, py: (b[5] - b[1]) * S });
// boxes in the space of the picture: x, y, w, h and the point it turns about
function boxOf(part, r, view) {
  const sh = shoulders(view), up = view[0] === 'u';
  switch (part) {
    case 'head': return [...headBox(r.hair, r.wear), ...NECK];
    case 'eyes': return [600, 770, 720, 130, ...NECK];
    case 'mouth': return [770, 800, 390, 262, ...NECK];
    case 'body': return [640, 1010, 640, 530, ...HIP];
    case 'legL': case 'legR': return [-100, -282, 200, 286, 0, 0];
    case 'armL': return [-262, -84, 340, 346, 0, 0];
    case 'armR': return [-78, -84, 340, 346, 0, 0];
    case 'hipL': return [-180, -90, 260, 290, 0, 0];
    case 'hipR': return [-80, -90, 260, 290, 0, 0];
    case 'upper': return [-60, -96, 276, 192, 0, 0];
    case 'lower': case 'under': return [-66, -90, 226, 180, 0, 0];
    case 'drop': return [-44, -66, 88, 124, 0, 0];
    case 'point': case 'pointOver': return POINT[view][0] === 'l' ? [-340, -170, 440, 290, 0, 0] : [-100, -170, 440, 290, 0, 0];
    default: return tailBox(part, r.hair.tail, view);
  }
}
const REST = SMILE + 1 + TREMBLE; // the last drawing of the mouth
export const FRAMES = { mouth: REST + 1, eyes: 4 };
/** Which parts a look has in a view: [{ part, w, h, px, py, frames }]: the box in points, the point it turns about, how many drawings there are of it. */
export function partsOf(look, view) {
  const r = readLook(look), t = tailParts(r.hair.tail, view, r.wear), front = view[0] === 'd';
  return ['legL', 'legR', 'body', 'armL', 'armR', 'hipL', 'hipR', front && r.wear?.hood ? 'pointOver' : 'point', 'upper', isShort(r.sleeve) ? 'under' : 'lower', ...t, 'head', ...(front ? ['eyes', 'mouth', 'drop'] : [])].map((part) => ({ part, ...pts(boxOf(part, r, view)), frames: FRAMES[part] || 1 }));
}
/** One part, its box at 0,0 of the canvas as it stands; 1 is one point. */
export function drawPart(g, look, view, part, frame = 0) {
  const r = readLook(look), b = boxOf(part, r, view), t = r.tones; if (!b) return;
  g.save(); g.scale(S, S); g.translate(-b[0], -b[1]);
  if (part === 'head') drawHead(g, { view, tones: t, fringe: r.hair.fringe, loose: !r.hair.tail, cut: r.hair.cut, wear: r.wear });
  else if (part === 'eyes') { if (view[0] === 'd') drawEyes(g, view, frame); } else if (part === 'mouth') { if (view[0] === 'd') { if (frame === REST) drawRest(g, view); else if (frame > SMILE) drawTremble(g, view, frame - SMILE - 1); else drawMouth(g, view, frame); } }
  else if (part === 'body') drawBody(g, r.oid, r.c, view, !!r.wear?.hood);
  else if (part === 'legL' || part === 'legR') drawLeg(g, part === 'legL' ? 'l' : 'r', view, r.leg);
  else if (part === 'armL' || part === 'armR') drawArm(g, part === 'armL' ? 'l' : 'r', r.sleeve, view);
  else if (part === 'hipL' || part === 'hipR') drawHip(g, part === 'hipL' ? 'l' : 'r', r.sleeve, view);
  else if (part === 'upper') drawUpper(g, r.sleeve, view);
  else if (part === 'lower' || part === 'under') drawLower(g, r.sleeve, view);
  else if (part === 'drop') { if (view[0] === 'd') drawDrop(g); }
  else if (part === 'point' || part === 'pointOver') drawPoint(g, view, r.sleeve);
  else if (tailParts(r.hair.tail, view, r.wear).includes(part)) drawHang(g, part, r.hair.tail, t, view, r.wear);
  g.restore();
}
// ---------- the poses ----------
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (x, w) => Math.exp(-(x * x) / (2 * w * w)), mod = (x, n) => ((x % n) + n) % n;
// where the hand is that holds one up
const HOLD = [959, 300], RAD = Math.PI / 180;
/** An arm in two halves: the shoulder at x, y (points), which way the upper one goes from there and how far the elbow is bent. The lower one goes over the upper one (lower) or comes from below it (under), as the sleeve is: a look has one of the two. The halves are drawn once and serve both arms: written along x with the thumb below, so on the left, where an arm goes the other way, they are laid with sy the other way round, as armL is written too. */
const limb = (side, x, y, turn, bend, k = 1) => { const at = { frame: 0, sx: k, sy: side === 'L' ? -k : k }, low = { ...at, x: x + ELBOW * S * k * cos(turn), y: y + ELBOW * S * k * sin(turn), turn: turn + bend }; return [{ part: 'under', ...low }, { part: 'upper', ...at, x, y, turn }, { part: 'lower', ...low }]; };
const STRIDE = 72;
/** How far the figure goes while stride goes on by 1 (points at the size of 300): move it by just this and no foot slides. */
export const STEP = Object.fromEntries(VIEWS.map((v) => [v, [(v[1] === 'l' ? -1 : 1) * STRIDE * S, (v[0] === 'd' ? 1 : -1) * STRIDE / 2 * S]]));
// a foot on its way: q 0..1 on the ground going back evenly, 1..2 through the air to the front again, without a break in its speed
const footAt = (q) => { q = mod(q, 2); if (q <= 1) return [1 - 2 * q, 0]; const u = q - 1, h = u * u * (3 - 2 * u), m = u * (1 - u) * (1 - 2 * u); return [-1 + 2 * h - 2 * m - 12 * m * u * (1 - u), sin(Math.PI * u) ** 1.5]; };
// unevenly from one to the next: a row of moments (ms) with what happens at each
const pulse = (t, span, list) => { const x = mod(t, span); let v = 0; for (const [at, w, h = 1] of list) for (const k of [-span, 0, span]) v = Math.max(v, h * bell(x - at + k, w)); return v; };
// Speech: syllables of uneven length and loudness, with short stops. Two rows of different length, so it does not come back for a long time
const WORDS = [[70, 56, 0.85], [235, 60, 1], [400, 48, 0.6], [560, 66, 1], [790, 54, 0.86], [945, 46, 0.55], [1100, 72, 1], [1340, 54, 0.75], [1500, 52, 0.95], [1680, 76, 1], [1960, 54, 0.7], [2110, 50, 0.92], [2270, 58, 0.62], [2430, 78, 1]];
export const speech = (t) => Math.min(1, 0.05 + pulse(t, 2660, WORDS) * (0.86 + 0.14 * sin(t / 359 + 0.6)) + 0.05 * (1 + sin(t / 97)));
const JABS = [[160, 62], [430, 58, 0.85], [690, 66], [1330, 60, 0.9], [1560, 74], [2300, 64, 0.95], [2520, 56, 0.7], [2760, 70]];
const blink = (t, span = 3900, at = 2300) => { const x = mod(t, span) - at; const k = Math.max(bell(x, 46), 0.98 * bell(x - 1240, 42) * (mod(Math.floor(t / span), 2) ? 1 : 0)); return Math.round(3 * Math.min(1, k * 1.15)); };

// Where hair hangs, from its root: [outward, down, turned outward, size]. From the front that is so in scold and proud: on the side that points it falls over the shoulder, before the arm (point),
// on a side with the hand on the hip it stays outside the elbow (hip); in the other acts it hangs from its root. From behind it is at one and the same place whatever is done, so nothing swings
// across when the act changes: long hair on the back between the arms, short hair beside the neck; near is the side it walks to, and far
const HANG = {
  tail: { point: [-164, 44, -0.1, 0.92], hip: [20, -20, 0.2, 1], near: [-70, 4, -0.34, 0.92], far: [4, -12, 0.08, 0.96] },
  braid: { point: [-160, 8, -0.04, 0.94], hip: [14, 0, 0, 1], near: [-34, -6, -0.06, 0.9], far: [-140, -8, -0.12, 0.9] },
  side: { point: [-184, 6, -0.26, 0.88], hip: [10, 0, 0, 1], near: [-62, -16, -0.36, 0.84], far: [-190, -14, -0.36, 0.84] },
};
/**
 * Where every part is, in drawing order: [{ part, frame, x, y, turn, sx, sy }]. x, y: where the part's own point goes, in points from the middle of the feet; turn in radians about it.
 * It names every part a figure can have; leave out what a look has not got (partsOf tells).
 */
export function poseAt({ act = 'stand', view = 'dl', t = 0, stride = 0, mouth = null } = {}) {
  if (!VIEWS.includes(view)) view = 'dl';
  const d = view[1] === 'l' ? -1 : 1, up = view[0] === 'u', sh = shoulders(view), roots = ROOTS[view];
  // what moves: the body (dx, dy, lean, squash), the head on it, tails, arms, feet
  const m = { dx: 0, dy: 0, lean: 0, sx: 1, sy: 1, hx: 0, hy: 0, head: 0, tail: [0, 0], fold: 0, arm: [0, 0], feet: [[0, 0, 0], [0, 0, 0]], mouth: 0, eyes: 0, point: 0, up: 0 };
  if (act === 'walk') {
    const p = mod(stride, 4) / 2, f = [footAt(p), footAt(p + 1)], a = p * Math.PI; // a: once round in two steps
    f.forEach(([k, h], i) => { m.feet[i] = [d * STRIDE * k, (up ? -1 : 1) * STRIDE / 2 * k - 52 * h, -d * (0.23 + 0.3 * h) * k]; }); // a leg leans as far as its foot is from below the hip, so that its upper end stays there; a little more in the air: the toes push off and the heel comes down first
    m.wide = 124; m.dy = -31 - 15 * cos(2 * a + Math.PI); m.dx = d * 6 + 7 * sin(a + 0.5); m.lean = d * (up ? 0.115 : 0.105) + 0.035 * sin(a + 0.4); m.sy = 1 - 0.022 * cos(2 * a + Math.PI - 0.5);
    m.head = d * 0.005 - 0.045 * sin(a + 0.1); m.hy = -5 * cos(2 * a + Math.PI - 0.9); m.tail = [0.17 * sin(2 * a - 1.2) + 0.12 * sin(a - 0.9), 0.17 * sin(2 * a - 1.4) + 0.12 * sin(a - 0.9)];
    // the arms go against the legs. How far each stands off from hanging straight down: the one on the side it walks to swings out in front, the other out behind; on its other way
    // each comes in: from the front the trailing one, from behind the leading one. Neither farther than straight down, or it would wipe out what is on the chest (star, pen, pocket, bag)
    const c = cos(a - 0.22); m.arm = [-c, c].map((q, i) => { const lead = (i ? 1 : -1) === d, off = up ? (lead ? 31 + 15 * q : 33 - 14 * q) : (lead ? 33 + 14 * q : 31 - 15 * q); return ((i ? -1 : 1) * (off - 47)) / 180 * Math.PI - m.lean * 0.6; });
    m.near = [-c, c].map((q) => 1 + (up ? -0.04 : 0.04) * q); m.mouth = REST; m.eyes = blink(t);
  } else if (act === 'scold') {
    const j = pulse(t, 3050, JABS), s = speech(t), tap = pulse(t, 3700, [[620, 60], [860, 60], [1100, 60], [2620, 60], [2860, 60]]);
    m.fold = 1; m.lean = d * (0.066 + 0.02 * j); m.dx = d * (6 + 7 * j); m.dy = -2 - 3 * s; m.sy = 1 + 0.01 * s; m.point = j; m.head = d * (0.062 + 0.04 * j) + 0.018 * sin(t / 430) - 0.012 * s * d; m.hy = -5 * s + 4 * j; m.hx = d * 5 * j;
    m.tail = [0, 1].map((i) => -d * 0.09 * pulse(t - 95 - i * 20, 3050, JABS) + 0.05 * sin(t / 215 + i)); m.mouth = Math.round(s * (TALK - 1)); m.eyes = blink(t, 4700, 3100);
    m.tap = tap;
  } else if (act === 'proud') {
    const h0 = Math.max(0, t), hop = h0 < 420 ? sin(Math.PI * Math.min(1, Math.max(0, (h0 - 60) / 300))) ** 1 * 46 : 0, land = bell(h0 - 410, 46) + 0.7 * bell(h0 - 30, 26), n = sin(Math.max(0, h0 - 500) / 1500 * TAU) * ss(500, 1100, h0), nod = 0.5 - 0.5 * cos(Math.max(0, h0 - 500) / 1500 * TAU), k = ss(500, 900, h0);
    m.fold = 1; m.up = hop; m.sy = 1 - 0.055 * land + 0.012 * n; m.sx = 1 + 0.035 * land; m.lean = -d * 0.07 * ss(200, 700, h0); m.sx += 0.045 * k; m.sy += 0.02 * k; m.dx = -d * 6 * k; m.up2 = 13 * k; m.dy = 0; m.head = -d * (0.085 - 0.05 * nod) * k + 0.022 * sin(Math.max(0, h0 - 500) / 3000 * TAU) * k; m.hy = (8 * nod - 13) * k + 9 * land; m.tail = [0.2 * bell(h0 - 230, 110) - 0.12 * bell(h0 - 470, 90) + 0.05 * sin(h0 / 1500 * TAU - 0.8) * k, -0.2 * bell(h0 - 230, 110) + 0.12 * bell(h0 - 470, 90) + 0.05 * sin(h0 / 1500 * TAU - 1) * k];
    m.mouth = SMILE; m.eyes = blink(t, 4300, 2700);
  } else if (act === 'held') {
    // it hangs from the hand that holds it by the top of its head: the head swings a little about that, the body after it from the neck, the hair last. Nothing here has the same beat as anything else, so it does not come back
    const w = t / 1000 * TAU, turn = 0.05 * sin(1.13 * w) + 0.028 * sin(2.87 * w + 1) + 0.007 * sin(9.7 * w), v = [NECK[0] - HOLD[0], NECK[1] - HOLD[1]], u = [NECK[0] - HIP[0], NECK[1] - HIP[1]];
    m.lean = 0.12 * sin(1.13 * w - 0.7) + 0.085 * sin(2.87 * w + 0.1); m.head = turn - m.lean * 0.4; m.sy = 1.02 + 0.012 * sin(3.3 * w); m.sx = 0.99;
    const C = cos(turn), D = sin(turn), E = cos(m.lean), F = sin(m.lean), a = u[0] * m.sx, b = u[1] * m.sy; m.dx = HOLD[0] + v[0] * C - v[1] * D - HIP[0] - a * E + b * F; m.dy = HOLD[1] + v[0] * D + v[1] * C - HIP[1] - a * F - b * E;
    // each arm beats up and down from the shoulder, the forearm a little later, so that the elbow opens on the way up and folds on the way down; the legs kick, each for itself
    const beat = [3.45 * w + 0.5 * sin(0.43 * w), 3.92 * w + 2.2 + 0.5 * sin(0.37 * w + 2)], kick = [2.93 * w + 0.4 * sin(0.51 * w), 3.27 * w + 2.7 + 0.4 * sin(0.33 * w + 1)];
    m.flail = beat.map((q) => [167 + 56 * sin(q), 40 - 38 * cos(q - 0.55)]); m.kick = kick.map((q) => [0.25 + 0.52 * sin(q), 30 - 26 * (0.5 - 0.5 * cos(q + 0.9))]);
    m.tail = [0.17 * sin(1.13 * w - 1.6) + 0.15 * sin(3.05 * w - 1), 0.17 * sin(1.13 * w - 1.8) + 0.15 * sin(3.47 * w + 1.2)]; m.shiver = [2.4 * sin(11.3 * w), 3 * sin(13.9 * w)];
    m.eyes = blink(t, 3100, 1900); m.mouth = SMILE + 1 + mod(Math.floor(t / 45) * 5 + Math.floor(t / 230), TREMBLE);
  } else {
    const b = sin(t / 2600 * TAU); m.sy = 1 + 0.009 * b; m.sx = 1 - 0.004 * b; m.hy = -2.5 * b; m.head = 0.012 * sin(t / 5200 * TAU); m.arm = [0.03 * b, -0.03 * b]; m.tail = [0.03 * sin(t / 2600 * TAU - 0.9), -0.03 * sin(t / 2600 * TAU - 1.1)]; m.eyes = blink(t); m.mouth = REST;
  }
  if (mouth !== null) m.mouth = mouth; // a picture of one can have another mouth than what it does has
  // a point of the figure, as the body carries it
  const c = cos(m.lean), s0 = sin(m.lean), on = (x, y) => { const a = (x - HIP[0]) * m.sx, b = (y - HIP[1]) * m.sy; return [HIP[0] + a * c - b * s0 + m.dx, HIP[1] + a * s0 + b * c + m.dy - m.up]; };
  const nk = on(...NECK), hp = on(...HIP), ht = m.lean * 0.4 + m.head, H = [nk[0] + m.hx, nk[1] + m.hy], hc = cos(ht), hs = sin(ht), onHead = ([x, y]) => { const a = x - NECK[0], b = y - NECK[1]; return [H[0] + a * hc - b * hs, H[1] + a * hs + b * hc]; };
  const F = [H[0] + hs * (m.up2 || 0), H[1] - hc * (m.up2 || 0)], put = (part, [x, y], turn = 0, frame = 0, sx = 1, sy = 1) => ({ part, frame, x: (x - MID) * S, y: (y - GROUND) * S, turn, sx, sy });
  // while the arms have something to tell, each kind of hair hangs where it is still seen and leaves them free (HANG); else it hangs from its root. A look has one of the three kinds
  const swing = [ht * 0.5 + m.tail[0], ht * 0.5 + m.tail[1]], free = m.fold || up ? null : [put('tailL', onHead(roots.l), swing[0]), put('tailR', onHead(roots.r), swing[1])];
  const hang = (part, kind, i) => { if (free) { const q = free[i]; return { part, frame: 0, x: q.x, y: q.y, turn: q.turn, sx: 1, sy: 1 }; }
    const s = i ? 1 : -1, r = i ? roots.r : roots.l, w = HANG[kind][up ? (s === d ? 'near' : 'far') : act === 'scold' && s === d ? 'point' : 'hip']; return put(part, onHead([r[0] + s * w[0], r[1] + w[1]]), swing[i] - s * w[2], 0, w[3], w[3]); };
  const tails = [free ? free[0] : hang('tailL', 'tail', 0), free ? free[1] : hang('tailR', 'tail', 1), hang('braidL', 'braid', 0), hang('braidR', 'braid', 1), hang('sideL', 'side', 0), hang('sideR', 'side', 1)];
  const foot = (i) => { const [x, y, a] = m.feet[i], tp = i === (d < 0 ? 1 : 0) ? m.tap || 0 : 0; return put(i ? 'legR' : 'legL', [MID + (i ? 1 : -1) * (m.wide || 131) + (up ? 0 : d * 2) + x, GROUND + y - m.up - 13 * tp], a - d * 0.13 * tp); };
  // where the feet pass each other the nearer one is before the other: which that is depends on the way it looks
  const leg = (i) => { const s = i ? 1 : -1, a = -s * m.kick[i][0], [x, y] = on(HIP[0] + s * 118, GROUND - 250 + m.kick[i][1]); return put(i ? 'legR' : 'legL', [x - 250 * sin(a), y + 250 * cos(a)], a); };
  const legs = (up === (d < 0) ? [1, 0] : [0, 1]).map(m.kick ? leg : foot), body = put('body', hp, m.lean, 0, m.sx, m.sy), head = put('head', H, ht), face = up ? [] : [put('eyes', F, ht, m.eyes), put('mouth', m.shiver ? [F[0] + m.shiver[0], F[1] + m.shiver[1]] : F, ht, m.mouth)];
  const L = on(...sh.l), R = on(...sh.r); let arms;
  // the hair that hangs in one piece: the long hair and the high tail lie behind everything from the front; from behind the high tail is the nearest. The braid lies before the shoulder
  const hu = HUNG[view], sw = (swing[0] + swing[1]) / 2, far = [put('pony', onHead(hu.pony), up ? sw * 0.8 : ht + (sw - ht * 0.5) * 0.45), put('mane', onHead(hu.mane), sw * 0.42), put('highL', onHead(hu.highL), swing[0] * 0.8), put('highR', onHead(hu.highR), swing[1] * 0.8)], plait = put('plait', onHead(hu.plait), m.lean * 0.5 + sw * 0.45);
  if (act === 'held') { const drop = (i, span, late) => { const s = i ? 1 : -1, k = mod(t + late, span) / span, q = 1.9 * ss(0, 0.2, k) * (1 - ss(0.74, 1, k)), vx = s * 250, vy = -230 + 560 * k; return put('drop', onHead([MID + s * (450 + 250 * k), 500 - 230 * k + 280 * k * k]), Math.atan2(-vx, vy) + ht, 0, q, q); };
    const limbs = [...limb('L', (L[0] - MID) * S, (L[1] - GROUND) * S, m.flail[0][0] * RAD + m.lean, m.flail[0][1] * RAD), ...limb('R', (R[0] - MID) * S, (R[1] - GROUND) * S, (180 - m.flail[1][0]) * RAD + m.lean, -m.flail[1][1] * RAD)]; // from the front they beat before the face; from behind they are on the far side of the head and of the hair down the back
    return up ? [plait, ...legs, body, ...limbs, ...tails, ...far.slice(1), head, far[0]] : [drop(0, 690, 0), drop(1, 830, 390), ...far, ...tails, ...legs, body, plait, head, ...face, ...limbs]; }
  if (act === 'scold') { const [side] = POINT[view], P = put('point', on(sh[side][0] + d * 14 * m.point, sh[side][1] + 4), m.lean * 0.6 - d * (0.02 - 0.12 * m.point)), other = put(side === 'l' ? 'hipR' : 'hipL', side === 'l' ? R : L, m.lean + 0.02 * m.point * d); arms = [other, P]; }
  else if (act === 'proud') arms = [put('hipL', L, m.lean), put('hipR', R, m.lean)];
  else arms = [put('armL', L, m.lean + m.arm[0], 0, m.near?.[0], m.near?.[0]), put('armR', R, m.lean + m.arm[1], 0, m.near?.[1], m.near?.[1])];
  if (up) return [plait, ...legs, body, ...arms, ...tails, ...far.slice(1), head, far[0]];
  const over = act === 'scold' ? (d < 0 ? 'L' : 'R') : ''; // the side whose hair falls before the arm that points
  return [...far, ...tails.filter((q) => !q.part.endsWith(over || ' ')), ...legs, body, ...arms, ...(over ? tails.filter((q) => q.part.endsWith(over)) : []), plait, head, ...face, ...overOf(arms)];
}
// the locks beside the face hang out of a hood as far down as the hand that points: with a hood that arm lies over them (pointOver), with any other head under it (point). A look has one of the two, a pose names both
const overOf = (arms) => arms.filter((q) => q.part === 'point').map((q) => ({ ...q, part: 'pointOver' }));
// An arm is two bones of a fixed length. For each way it is drawn: which way the upper one goes from the shoulder when the part is not turned (on the left, in degrees: 90 straight down, 180 straight out) and how far the elbow is bent
const BONES = { arm: [137, 0], hip: [149.4, -112.5], point: [191, 0] }, LONG = { arm: 264, point: 288 }, SHOULDER = /^(arm|hip)[LR]$|^(point|upper)$/, ARMS = /^(arm|hip)[LR]$|^(point|pointOver|upper|lower|under)$/;
/** The arms of a pose by the side they are on, as bones; the one that points is on the side that has no other. */
const armsOf = (pose) => {
  const all = pose.filter((q) => SHOULDER.test(q.part)), other = all.find((q) => q.part !== 'point');
  const sideOf = (q) => (q.part === 'upper' ? (q.sy < 0 ? 'L' : 'R') : q.part.at(-1));
  return new Map(all.map((q) => { const side = q.part !== 'point' ? sideOf(q) : other && sideOf(other) === 'L' ? 'R' : 'L', kind = q.part.replace(/[LR]$/, ''), left = side === 'L';
    if (kind === 'upper') return [side, { q, kind, turn: q.turn, bend: pose[pose.indexOf(q) + 1].turn - q.turn }];
    const [u, b] = BONES[kind]; return [side, { q, kind, turn: (left ? u : 180 - u) * RAD + q.turn, bend: (left ? b : -b) * RAD }]; }));
};
/** The arm of one side, e 0..1 of the way from p to q, its shoulder at x, y: the bones turn from where they were to where they will be. As long as it is one of the drawings it is that; bent some other way it is seen as two halves. */
const armOn = (p, q, side, e, x, y) => {
  const mix = (u, v) => u + (v - u) * e, turn = mix(p.turn, q.turn), bend = mix(p.bend, q.bend), sx = mix(p.q.sx, q.q.sx), whole = (o) => o.kind !== 'upper';
  const as = (o, k) => [{ ...o.q, x, y, turn: o.q.turn + turn - o.turn + (o.kind === 'point' ? bend * 0.52 : 0), sx: sx * k, sy: mix(Math.abs(p.q.sy), Math.abs(q.q.sy)) * (o.kind === 'arm' ? k : 1) }];
  if (p.kind === q.kind && whole(p)) return as(q, 1);
  if (LONG[p.kind] && LONG[q.kind]) { const o = e < 0.5 ? p : q; return as(o, mix(LONG[p.kind], LONG[q.kind]) / LONG[o.kind]); }
  const near = (o) => (o.kind === 'point' ? 0.1 : 0.03); if (whole(p) && e < near(p)) return as(p, 1); if (whole(q) && 1 - e < near(q)) return as(q, 1);
  return limb(side, x, y, turn, bend, sx);
};
const isOver = (pose) => pose.findIndex((q) => q.part === 'upper') > pose.findIndex((q) => q.part === 'head');
/**
 * From one pose to another, k 0..1: a change of act without a jump. It has the parts and the drawings of b, and its order (but for hair on its way from before the shoulder to behind it). The arms
 * (each act has its own) stay on the shoulders of the body as it moves and go on from where they were, always as long as they are (armOn).
 */
export function between(a, b, k) {
  if (k >= 1) return b; const x = Math.max(0, k), e = x * x * (3 - 2 * x), mix = (u, v) => u + (v - u) * e, was = new Map(a.map((q) => [q.part, q])), from = was.get('body'), to = b.find((q) => q.part === 'body');
  const go = (q) => { const p = q.part !== 'drop' && was.get(q.part); return p ? { ...q, x: mix(p.x, q.x), y: mix(p.y, q.y), turn: mix(p.turn, q.turn), sx: mix(p.sx, q.sx), sy: mix(p.sy, q.sy) } : { ...q, sx: q.sx * e, sy: q.sy * e }; };
  if (!from || !to) return b; const now = go(to), A = armsOf(a), B = armsOf(b);
  // a point as the body carries it, and where it is then on the picture
  const inside = (q, o) => { const c = cos(o.turn), s = sin(o.turn), u = q.x - o.x, v = q.y - o.y; return [(u * c + v * s) / o.sx, (v * c - u * s) / o.sy]; }, C = cos(now.turn), D = sin(now.turn);
  const arms = [...B].flatMap(([side, q]) => { const p = A.get(side); if (!p) return []; const u = inside(p.q, from), v = inside(q.q, to), X = mix(u[0], v[0]) * now.sx, Y = mix(u[1], v[1]) * now.sy; return armOn(p, q, side, e, now.x + X * C - Y * D, now.y + X * D + Y * C); });
  const rest = b.filter((q) => !ARMS.test(q.part)).map(go), gone = b.some((q) => q.part === 'drop') ? [] : a.filter((q) => q.part === 'drop').map((q) => ({ ...q, sx: q.sx * (1 - e), sy: q.sy * (1 - e) }));
  const at = (l, part) => l.findIndex((q) => q.part === part), over = isOver(a) || isOver(b), front = rest.some((q) => q.part === 'eyes');
  // hair that lay before the shoulder and is to hang behind it goes behind only when it is outside the body again: else it would be gone for some frames
  const was0 = at(a, 'body'), will0 = at(rest, 'body'), hair = e < 0.75 ? rest.filter((q, i) => i < will0 && /^(tail|braid|side)/.test(q.part) && at(a, q.part) > was0) : [];
  const all = [...gone, ...rest.filter((q) => !hair.includes(q))]; all.splice(at(all, 'head'), 0, ...hair); if (!over) all.splice(at(all, 'body') + 1, 0, ...arms);
  return [...all, ...(over ? arms : []), ...(front ? overOf(arms) : [])];
}
/** The whole figure, put together from its parts. 0,0 is the middle of its feet; size: how high it is (300: as it is written). */
export function draw(g, look, pose = {}, size = 300) {
  const view = VIEWS.includes(pose.view) ? pose.view : 'dl', box = new Map(partsOf(look, view).map((b) => [b.part, b])), k = size / 300;
  g.save(); g.scale(k, k);
  for (const q of poseAt({ ...pose, view })) { const b = box.get(q.part); if (!b) continue; g.save(); g.translate(q.x, q.y); g.rotate(q.turn); g.scale(q.sx, q.sy); g.translate(-b.px, -b.py); drawPart(g, look, view, q.part, q.frame); g.restore(); }
  g.restore();
}
