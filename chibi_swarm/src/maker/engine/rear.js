// The figure seen from behind: the skeleton for stand and walk0..3, and the order in which the objects are laid on one another.
// Everything is written once, for the way ul (the back to us, the face to the left). ur is the same drawing the other way round,
// so it shows the other side of the character: d.near says which side of the character ('left' in ul, 'right' in ur) is turned to us,
// and an object that sits on one side only asks d.has('left').
import { K, BK } from './kit.js';
import * as Body from './body.js';
import { get, setRear, full, ROOM, shutHoles } from './figure.js';
import { bearing, rearArms, skeletonAt } from './walking.js';
import { face as rearFace, neck as rearNeck, ear as rearEar, hand as rearHand, trouserHip, loafer, sneaker, seam } from './wear/first-rear.js';
export const REAR = { w: 289, h: 403, middle: 138, ground: 402.6 };

// ---------- helpers ----------
// a curve given as words, moved point by point
export const move = (s, f) => s.trim().split(/\s+/).map((t) => { const m = /^(-?[\d.]+),(-?[\d.]+)(.*)$/.exec(t); const [x, y] = f(+m[1], +m[2]); return `${+x.toFixed(2)},${+y.toFixed(2)}${m[3]}`; }).join(' ');

// ---------- the skeleton, five poses ----------
// legs: from the back to the front. path: hip, knee, calf, ankle with the width there; sock: where on its way the sock begins; rim: how far its edge bends;
// drop: how much lower both legs are put, so that every picture stands on one line; foot: 'flat' on the ground or 'up' with the sole to us, [x, y, turn]. arms: shoulder, elbow, wrist.
const L = (side, path, sock, rim, foot, at, more = {}) => ({ side, path, sock, rim, foot, at, ...more });
const near = { shoulder: [75, 214] };
export const SKELETON = {
  stand: { bob: 0, sway: 0,
    legs: [L('far', '146,312:54 144.4,345:42 142.6,363:36 140.4,381:31', 0.6, 4, 'flat', [140.4, 378.8, 0], { tilt: -2, pink: '100,322! 180,322! 180,336! 166,342 146,344.4 131.6,345! 131,360! 118,360!', knee: [148, 351] }),
      L('near', '95,312:52 98.4,345:44 101.4,363:36.6 103.4,381:31', 0.6, 4, 'flat', [103.4, 378.8, 0], { tilt: 2.8, pink: '60,322! 128,322! 128,360! 117,360! 115.6,347! 98,344.6 72,339!', knee: [101, 352] })],
    arms: { near: { path: '75.6,215:20 66.6,235:31 55,259:33.6 43.4,281.4:31', hand: [33, 296, 0] }, far: { path: '167,205:25 173,233:28 180.4,255:29 185,275:27', hand: [187, 288.6, 0.06] } } },
  walk0: { bob: 1, sway: 1, drop: -1.8,
    legs: [L('far', '152,310:54 163.4,341:44 172,359:37.6 180,373:33', 0.62, -7, 'up', [180, 373, 0], { pink: '110,318! 200,318! 200,330! 176,336 154,347! 150,362! 128,350!', knee: [168, 341] }),
      L('near', '86,310:54 77,342:43.6 70.6,362:37 64,379:31', 0.6, 5, 'flat', [62.2, 375.4, 0.17], { pink: '40,318! 112,318! 112,340! 92,366! 84,362! 90,345! 74,341 50,331!', knee: [70, 345] })],
    arms: { near: { path: '74,215:20 61.6,236:31 46,258:33.6 31.6,277:31', hand: [18.4, 289.4, 0.2] }, far: { path: '167,205:25 181,232:28 197.6,253:29 211.6,276:27', hand: [220, 288.6, -0.3] } } },
  walk1: { bob: -0.6, sway: 0.2,
    legs: [L('near', '89,310:52 92.4,344:43 94.4,362:37 95.6,380:32', 0.62, 4.4, 'flat', [97, 378.6, 0], { pink: '56,318! 124,318! 124,360! 111,360! 110,346! 92,342.6 64,339!', knee: [94, 350] }),
      L('far', '143,308:52 142.6,334:42 149,350:36 159.6,361.4:30', 0.63, -7, 'up', [161, 362.6, -0.42], { pink: '110,316! 176,316! 176,331! 154,333 136,342 131,356! 112,344!', knee: [137, 344] })],
    arms: { near: { path: '75,215:20 64.6,236:31 51.6,259:33.6 39,280.4:31', hand: [27.6, 294.6, 0.08] }, far: { path: '167,205:25 176,233:28 191,255.4:29 207,277:27', hand: [214.6, 290.4, -0.2] } } },
  walk2: { bob: 1, sway: -1, drop: 3.6,
    legs: [L('far', '142,310:54 131,344:41 123,362:35 118,378:32', 0.66, 5, 'flat', [117.6, 374.6, 0.12], { pink: '80,318! 174,318! 174,340! 130,346 112,360! 80,360!', dim: true }),
      L('near', '100,308:52 101,334:42 109,350.6:36 121,363:29', 0.6, -7, 'up', [124.4, 365.6, -0.32], { pink: '60,316! 140,316! 133,333! 108,338 84,338!', knee: [94, 348] })],
    arms: { near: { path: '75,215:20 64,236:31 50,259:33.6 36.4,279:31', hand: [24, 292.6, 0.13] }, far: { path: '167,205:25 176.6,233:28 193,255:29 207.6,277:27', hand: [215.4, 290.4, -0.2] } } },
  walk3: { bob: -0.6, sway: -0.2,
    legs: [L('far', '151,310:54 149.4,344:41.6 149.6,362:37.6 148.6,380:33', 0.62, 4.4, 'flat', [149, 378.6, 0], { pink: '116,318! 186,318! 186,337! 150,342.6 137,344! 136,360! 120,360!', knee: [153, 351] }),
      L('near', '88,308:52 85.6,336:42 89.6,352:37 97,363.6:30.6', 0.62, -7, 'up', [97.2, 366.6, -0.36], { pink: '56,316! 122,316! 122,333! 98,335 80,342 72,352! 60,340!', knee: [78, 345] })],
    arms: { near: { path: '75.4,215:20 65.4,236:31 53,259:33.6 41,281:31', hand: [30, 295.6, 0.04] }, far: { path: '167,205:25 175.4,233.4:28 189.6,256:29 205,278:27', hand: [212, 292, -0.16] } } },
};

// ---------- the arms of the gestures, as far as they are seen from behind ----------
// front: the arm goes on before the body, so the trunk hides the rest of it. The hand follows the forearm by itself.
const arm = (side, path, front = false) => { const w = K.parse(path), a = w.at(-2), b = w.at(-1), t = Math.atan2(b.y - a.y, b.x - a.x); let z = t - (side === 'near' ? 2.18 : 1.32); while (z > Math.PI) z -= 2 * Math.PI; while (z < -Math.PI) z += 2 * Math.PI; return { path, front, hand: [b.x + Math.cos(t) * 17.6, b.y + Math.sin(t) * 17.6, z] }; };
const n1 = (v) => Math.round(v * 10) / 10, HIP = arm('near', '75.6,215:20 56,231:31 43,253:33 57,268:29'), HIDDEN = arm('far', '167,205:25 184,227:28 192,248:29 156,268:27', true), BEFORE = { near: arm('near', '75.6,215:20 63,235:31 58,257:33 78,276:29', true), far: arm('far', '167,205:25 176,231:28 180,254:29 160,274:27', true) };
// k 1: the near arm in front, the far one behind; -1 the other way round
// forward, hanging and flung back from behind, as in poses.js: k = -1: the near arm back and the far one forward (hidden by the body), 0: both hang, 1: the other way round
const goes = (near, far) => (k) => ({ near: arm('near', `75,215:20 ${near[k + 1]}`), far: arm('far', `167,205:25 ${far[k + 1]}`, k < 0) });
const stride = goes(['67,237:31 64,261:33.6 69,286:31', '64,236:31 53,259:33.6 43,281:31', '59,235:31 43,250:33.6 22,260:31'], ['172,234:28 177,258:29 166,276:27', '177,232:28 187,255:29 196,277:27', '182,231:28 196,250:29 213,268:27']);
const waddle = goes(['64,235:31 54,257:33 47,281:30', '61,234:31 48,254:33 34,273:30', '58,232:31 42,249:33 22,263:30'], ['175,232:28 184,254:29 190,276:27', '178,231:28 190,252:29 203,271:27', '181,230:28 195,249:29 212,265:27']);
const strut = goes(['67,237:31 64,261:33.6 69,286:31', '67,237:31 64,261:33.6 69,286:31', '67,237:31 64,261:33.6 69,286:31'], ['176,231:28 183,255:29 184,279:27', '180,230:28 192,252:29 203,274:27', '183,229:28 198,248:29 215,265:27']);
const WALK = ['walk0', 'walk1', 'walk2', 'walk3'];
const GOES = { walk0: -1, walk1: 0, walk2: 1, walk3: 0 };
// numbers as in poses.js; what is not here has the arms of the skeleton
// the easy walk: k 1 the near arm in front, the far one behind; -1 the other way round
const easy = (k) => ({ near: arm('near', `75,215:20 ${n1(64 - 4 * k)},${n1(236 - k)}:31 ${n1(52.5 - (k < 0 ? 10 : 8) * k)},${n1(259 - 2.6 * k)}:33.6 ${n1(42.5 - (k < 0 ? 23 : 15) * k)},${n1(279.6 - (k < 0 ? 6 : 9) * k)}:31`), far: arm('far', `167,205:25 ${n1(177 + 3 * k)},${n1(232.4 - 0.6 * k)}:28 ${n1(187 + (k < 0 ? 7 : 4) * k)},${n1(255 - 2.6 * k)}:29 ${n1(196 + (k < 0 ? 19 : 8) * k)},${n1(277 - 4 * k)}:27`) });
export const armsOf = (pose, i) => pose === 'stand' ? { 1: BEFORE, 4: { near: HIP, far: HIDDEN }, 5: BEFORE, 6: { near: HIP }, 7: { near: HIP, far: HIDDEN }, 8: { far: HIDDEN, near: arm('near', '75.6,215:20 60,232:31 44,248:33 28,261:30') } }[i] : pose in GOES ? { 0: easy(GOES[pose]), 1: stride(GOES[pose]), 2: { near: arm('near', `75.4,215:20 ${n1(64.4 - 1.6 * GOES[pose])},236:31 ${n1(50 - 5 * GOES[pose])},${n1(258.6 - 1.6 * GOES[pose])}:33.6 ${n1(36 - 10 * GOES[pose])},${n1(278 - 5 * GOES[pose])}:31`), far: BEFORE.far }, 3: waddle(GOES[pose]), 4: { near: HIP, far: strut(GOES[pose]).far } }[i] : null;

// ---------- laying the objects on one another ----------
// In trousers the legs do not cross in the passing step: cloth over cloth would only be a tangle.
const TROUSERS = { walk2: { ...SKELETON.walk2, legs: [L('far', '148,310:54 143,344:42 139,362:36 135,378:32', 0.66, 5, 'flat', [134.6, 374.6, 0.06], { pink: '80,318! 180,318! 180,336! 140,342 124,360! 80,360!' }), L('near', '94,308:52 91.6,335:42 96,351:36.6 105,363:30', 0.6, -7, 'up', [107.4, 365.6, -0.36], { pink: '60,316! 140,316! 130,334! 104,338 80,338!', knee: [90, 348] })] } };
// Without shoes the feet end higher in the first step; the legs are let down by that much
const BAREFOOT = (all) => ({ ...all, walk0: { ...(all.walk0 || SKELETON.walk0), drop: SKELETON.walk0.drop + 4.4 } });
// parts: what each layer is made of, from the wardrobe; every entry is a function (d) => void. See wear/first-rear.js for a full set.
// Layers from the back to the front:
export const LAYERS = ['behind', 'hairFar', 'armFar', 'legs', 'bottom', 'armUnder', 'top', 'armNear', 'hood', 'neck', 'backpack', 'head', 'hairBack', 'ear', 'hairNear', 'fringe', 'lock', 'hat'];
// How much of a hand (a round of 13 px) lies under the hair that falls over the back, 0 .. 1
function underHair(d, parts, [x, y]) {
  if (!parts.hairBack?.length) return 0;
  const c = canvas(60, 60), g = c.getContext('2d', { willReadFrequently: true }); g.translate(30 - x, 30 - y); for (const f of parts.hairBack) { g.save(); f({ ...d, g, cut: () => {} }); g.restore(); }
  const p = g.getImageData(0, 0, 60, 60).data; let n = 0, all = 0; for (let j = -13; j <= 13; j++) for (let i = -13; i <= 13; i++) if (i * i + j * j <= 169) { all++; if (p[((30 + j) * 60 + 30 + i) * 4 + 3] > 128) n++; } return n / all;
}
export function layRear(g, d, parts) {
  const of = (pose) => parts.stride?.[pose] || SKELETON[pose], S0 = d.stride === undefined ? of(d.pose) : skeletonAt(WALK.map(of), d.stride), S = { ...S0, arms: { ...S0.arms, ...(d.stride === undefined ? armsOf(d.pose, d.gesture) : rearArms(WALK.map((pose) => armsOf(pose, d.gesture)), d.stride)) } }, borne = d.stride === undefined ? null : bearing(d.stride, d.gesture, 1), up = (f) => { g.save(); g.translate(borne?.x ?? 0, S.bob); f(); g.restore(); }, run = (n) => { for (const f of parts[n] || []) { g.save(); f(d); g.restore(); } };
  // the head leans about the neck, and what grows on it or lies on it goes with it
  const onHead = (f) => { g.save(); if (borne) { g.translate(REAR.middle + borne.x, 200 + borne.nod); g.rotate(borne.tilt * Math.PI / 180); g.translate(-REAR.middle, -200); } f(); g.restore(); };
  // long loose hair: no fingertips between its ends, the far arm is then held before the body
  if (!S.arms.far.front && underHair(d, parts, S.arms.far.hand) > 0.3) S.arms.far = HIDDEN;
  d.skeleton = S;
  for (const n of LAYERS) {
    if (n === 'legs') { g.save(); g.translate(0, S.drop || 0); for (const l of S.legs) { d.leg = l; run('leg'); } g.restore(); d.leg = null; }
    else if (n === 'armFar' || n === 'armNear' || n === 'armUnder') { const w = n === 'armFar' ? 'far' : 'near', one = (w) => { d.arm = { ...S.arms[w], side: w }; up(() => run(n === 'armUnder' ? n : 'arm')); d.arm = null; }; if (w === 'far') { one('far'); if (S.arms.near.front) one('near'); } else if (!S.arms.near.front) one('near'); }
    else if (['bottom', 'top', 'hood', 'neck', 'backpack', 'behind'].includes(n)) up(() => run(n));
    else onHead(() => run(n));
  }
}
// pinholes: a few see-through pixels shut in between two objects are filled with ink
export function plug(c, most = 12) {
  const { width: w, height: h } = c, g = c.getContext('2d'), im = g.getImageData(0, 0, w, h), p = im.data, seen = new Uint8Array(w * h), clear = (i) => p[i * 4 + 3] < 128; let any = false;
  for (let s = 0; s < w * h; s++) { if (seen[s] || !clear(s)) continue; const list = [s]; seen[s] = 1; let out = false; for (let k = 0; k < list.length; k++) { const i = list[k], x = i % w, y = (i / w) | 0; if (!x || !y || x === w - 1 || y === h - 1) { out = true; } for (const j of [x && i - 1, x < w - 1 && i + 1, y && i - w, y < h - 1 && i + w]) if (j && !seen[j] && clear(j)) { seen[j] = 1; list.push(j); } }
    if (out || list.length > most) continue; any = true; for (const i of list) for (const j of [i, i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) { const a = p[j * 4 + 3] / 255; if (a < 1) { for (let q = 0; q < 3; q++) p[j * 4 + q] = Math.round(p[j * 4 + q] * a + 4 * (1 - a)); p[j * 4 + 3] = 255; } } }
  if (any) g.putImageData(im, 0, 0); return c;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// One finished picture. room: free space round the 289 x 403 the figure stands in [left, top, right, bottom]; size: 1 is a standing figure 403 high
export function drawRear(parts, { pose = 'stand', view = 'ul', sway, size = 1, quality = 4, large, room, more = {} } = {}) {
  if (!room) { const x = ROOM.x + ROOM.middle - REAR.middle; room = [x, ROOM.y, ROOM.w - REAR.w - x, ROOM.h - REAR.h - ROOM.y]; if (view === 'ur') { const m = REAR.w - REAR.middle; room[0] = ROOM.x + ROOM.middle - m; room[2] = ROOM.w - REAR.w - room[0]; } }
  const S = Math.max(1, quality) * Math.max(1, Math.ceil(size)), flip = view === 'ur', W = REAR.w + room[0] + room[2], H = REAR.h + room[1] + room[3];
  const c = canvas(W * S, H * S), g = c.getContext('2d'); g.scale(S, S); if (flip) { g.translate(W, 0); g.scale(-1, 1); g.translate(room[2], room[1]); } else g.translate(room[0], room[1]);
  const near = flip ? 'right' : 'left', sw = (sway ?? (more.stride === undefined ? SKELETON[pose].sway : skeletonAt(WALK.map((n) => SKELETON[n]), more.stride).sway)), d = { g, K, BK, pose, view, near, flip, has: (side) => side === near, sway: sw, ...more };
  // what hangs moves with the walk: nothing at the roots, most at the tips
  d.hang = (s, from = 150, by = 2.6) => sw ? move(s, (x, y) => { const k = Math.max(0, (y - from) / 150); return [x + sw * by * k * k ** 0.4, y]; }) : s;
  // letters and pictures keep their right way round in ur
  d.upright = (x, y, f) => { g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); f(); g.restore(); };
  // a slit through which one sees what is behind the figure; it is cut after the outline, so that its dark edge is as thin as drawn
  const cuts = []; d.cut = (s) => cuts.push([K.path(s), g.getTransform()]);
  layRear(g, d, parts);
  shutHoles(c, S); const o = K.outline(c, 3 * S, 0.6 * S), og = o.getContext('2d'); og.globalCompositeOperation = 'destination-out'; if (!d.solid) for (const [q, m] of cuts) { og.setTransform(m); og.fill(q); } og.setTransform(1, 0, 0, 1, 0, 0); og.globalCompositeOperation = 'source-over'; shutHoles(o, S); let from = o; if (S === size) from = o; for (let k = S; k > size; k = Math.max(size, k / 2)) { const n = Math.max(size, k / 2), t = canvas(Math.round(W * n), Math.round(H * n)), q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(from, 0, 0, t.width, t.height); from = t; }
  return Object.assign(plug(from, 12 * size * size), { middle: ((flip ? REAR.w - REAR.middle : REAR.middle) + room[0]) * size, ground: (REAR.ground + room[1]) * size, top: room[1] * size, eyes: [], large: large ? o : undefined });
}

// ---------- a look put on: every object of the wardrobe from behind ----------
// An object may say how it looks from behind. What it leaves out is made from what it has for the front, moved to where the body is from behind.
//   any kind   rear(d)                    its own drawing, in the layer of its kind (PLACE)
//              rearIn: { layer(d) }       or in several layers (names: LAYERS)
//   top        rearTrunk 'path'           its outline from behind (else worked out from fit, hem, sag, shoulders)
//              rearInside(d)              clipped to the cloth;  rear(d) over it;  sleeves as from the front;  rearIn.hood over the near sleeve
//   bottom     rear(d)                    over the skirt or the trousers; skirt, trousers, band as from the front; trousers.pockets false: none at the back
//   shoes      rear(d)                    round the ankle like front(d), toes to the left; d.up: the heel is lifted and the sole is seen (loafer and sneaker in first-rear.js show both)
//   head       side 'left' | 'right'      an object on one side is drawn by rear only when that side is turned to us; rearFar(d): what of it looks out behind the head when it is the other side
//              around: true               ... or in both cases (a strap round the head): it asks d.has(side) itself
//   back       wings (hairBack)           under long loose hair they are laid below it and moved apart: spread [near side, far side, down] in px
// Places, written for ul: crown 134,2; the far edge of the head 240,95; the face to the left; the ear 86,152; the root of a plait or a bun at the near side 117,112, at the far side 246,110;
// the neck 90,195; the hem of a coat 56..187, 300; the middle of the back 122,240. d.near: 'left' in ul, 'right' in ur. d.steady(x, f) keeps letters the right way round.
const DX = -23.4, shifted = (s) => move(s, (x, y) => [x + DX, y]);
const PLACE = { backhair: 'hairBack', side: 'lock', front: 'fringe', ears: 'hat', head: 'hat', face: 'ear', neck: 'neck', back: 'backpack', top: 'top' };
const legPts = (l) => { const w = K.parse(l.path); if (l.foot === 'flat') { const a = w[2], b = w[3], k = 4.6 / Math.hypot(b.x - a.x, b.y - a.y); b.x += (b.x - a.x) * k; b.y += (b.y - a.y) * k; } const n = w.map((_, i) => w.slice(i).reduce((t, q, k, a) => k ? t + Math.hypot(q.x - a[k - 1].x, q.y - a[k - 1].y) : 0, 0)); return w.map((q, i) => [q.x, q.y, n[i] <= 39 ? 2 - n[i] / 39 : 1 - (n[i] - 39) / (n[0] - 39), q.w]); };
const armPts = (p) => K.parse(p).map((q, i) => [q.x, q.y, [0, 0.62, 1.32, 2][i]]);
// has: what an object needs from behind and does not have: for the page of tests
const WINGS = /wing|dragon/, LOOSE = /^(wavy|straight|waves|halfup|drills|verylong)$|long/, MIDDLE = 121; // back hair that hangs down over the back
export const lacking = (o) => !(o.rear || o.rearIn || ['top', 'bottom', 'socks', 'thing'].includes(o.kind));
export function wearRear(raw, pose = 'stand') {
  const look = full(raw), skin = K.skin(look.skin), B = look.blush, sk = { ...skin, warm: skin.knee }; { const [L, C, H] = K.lch(B.colour), k = Math.min(1, B.strength ?? 0.85), red = K.blush(look.skin, B.colour), on = (a, b) => K.mixHex(skin.base, red.dark > 0 ? K.mixHex(a, b, red.dark) : a, k); sk.blush = on(K.hex([L * 0.97, C + 0.035, H - 4]), red.base); sk.blushLine = on(K.hex([L * 0.85, C + 0.08, H - 8]), red.stroke); }
  const H = look.hair, tone = (hex) => { const t = K.hair(hex); return { ...t, rim: t.light, shade2: t.shade, line: K.mixHex(t.line, t.dark, 0.55), line2: t.soft }; }, hair = { ...tone(H.colour), tip: H.tip ? tone(H.tip) : null, plaits: look.head.some((w) => w.id === 'plait') };
  const parts = Object.fromEntries([...LAYERS, 'arm', 'leg'].map((n) => [n, []]));
  const of = (kind, w) => { if (!w || !w.id || w.id === 'none') return null; const it = get(kind, w.id); if (!it) return null; const own = (it.colours || []).map((c, i) => w.c?.[i] || c), hairy = it.hair || ['front', 'side', 'backhair'].includes(kind); return { kind, id: w.id, it, part: w, colours: hairy ? [H.colour, ...own] : own }; };
  const brush = (o) => (f) => (d) => { const b = K.brush(d.g, { ...d, turned: d.flip, look, hair, skin: sk, colours: o?.colours || [], c: (o?.colours || []).map((c) => K.tones(c)), names: o?.it.names }); b.steady = (x, fn) => { b.g.save(); if (d.flip) { b.g.translate(2 * x, 0); b.g.scale(-1, 1); } fn(b); b.g.restore(); }; return f(b); };
  const place = (o) => { if (!o || !(o.it.rearIn || o.it.rear)) return false; const b = brush(o), only = o.it.side && (o.part.side || 'left'), add = (n, fn) => parts[n].push(b((d) => { if (!only || o.it.around || only === d.near) fn(d); })); for (const [n, fn] of Object.entries(o.it.rearIn || {})) add(n, fn); if (o.it.rear) add(PLACE[o.kind], o.it.rear); if (only && o.it.rearFar) parts.hairFar.push(b((d) => { if (only !== d.near) o.it.rearFar(d); })); return true; };
  const plain = brush(null), borrow = (kind, id) => place({ kind, id, it: get(kind, id), part: {}, colours: [H.colour] });
  // the front drawing of an object that has none from behind, moved to where it would be
  const stand = (o, layer, names, dx = DX) => { if (o) parts[layer].push(brush(o)((d) => { d.g.translate(dx, 0); for (const n of names) if (o.it[n]) { d.g.save(); o.it[n](d); d.g.restore(); } })); };
  // skin and head
  parts.behind.push(plain((d) => rearNeck(sk)(d))); parts.head.push(plain((d) => rearFace(sk)(d)));
  // hair: what has no drawing of its own from behind falls back to the nearest one there is
  const back = of('backhair', H.back), side = of('side', H.side), front = of('front', H.front), covers = !!back && LOOSE.test(back.id), short = !back || (/bob|short|pixie|bun|crop/.test(back.id) && !/long/.test(back.id));
  for (const w of look.head) { const o = of('head', w); if (o && o.it.hair && !place(o) && !o.it.side) stand(o, 'hairFar', ['under', 'mid', 'front'], -25); }
  if (!place(back)) borrow('backhair', short ? 'bob' : 'wavy'); if (!place(front)) borrow('front', 'hime'); else if (!front.it.rearIn?.fringe || front.id !== 'hime') parts.fringe.push(plain((d) => seam(hair)(d))); if (!place(side)) borrow('side', short ? 'bob' : 'long');
  const ears = of('ears', look.ears); if (!place(ears)) { stand(ears, 'hairFar', ['under', 'front'], -25); parts.ear.push(plain((d) => rearEar(sk)(d))); }
  for (const w of look.head) { const o = of('head', w); if (o && !o.it.hair && !place(o) && !o.it.side && !o.it.onFringe) stand(o, 'hairFar', ['under', 'mid', 'front'], -25); }
  for (const w of look.face) place(of('face', w)); place(of('neck', look.neck)); for (const w of look.back) { const o = of('back', w), fly = o?.it.rearIn?.hairBack; if (fly && WINGS.test(o.id) && (covers || o.id === 'dragon')) { // long loose hair falls over the roots of wings; their outer parts stand out at the sides. Wings as high as the head are behind it with any hair
      const { hairBack, ...rest } = o.it.rearIn, [near, far, down] = o.it.spread || (!covers ? [10, 16, 12] : o.id === 'dragon' ? [22, 32, 10] : o.id === 'bat-wings' ? [8, 44, 14] : [12, 28, 16]); for (const s of [-1, 1]) parts.backpack.push(brush(o)((d) => { d.g.translate(s < 0 ? -near : far, down); d.g.beginPath(); d.g.rect(s < 0 ? -300 : MIDDLE, -200, 300 + MIDDLE, 800); d.g.clip(); hairBack({ ...d, skeleton: null }); })); place({ ...o, it: { ...o.it, rearIn: rest } }); }
    else if (!place(o)) stand(o, 'backpack', ['front']); }
  // clothes
  const top = of('top', look.top), bottom = of('bottom', look.bottom), socks = of('socks', look.socks), shoes = of('shoes', look.shoes), T = top?.it || {}, W = T.skirt ? {} : bottom?.it || {}, skirt = T.skirt || W.skirt, skirtOwner = T.skirt ? top : bottom;
  const trunk = T.rearTrunk || shifted(Body.trunkPath({ fit: T.fit, hem: T.hem, sag: T.sag, shoulders: T.shoulders }).replace(/133,229!/, '133,221')), bareTrunk = shifted(Body.SKIN_TRUNK), open = !top || (T.shoulders && T.shoulders !== 'whole') || (T.hem ?? 298) < 284;
  if (open) parts.bottom.push(plain((d) => d.form(bareTrunk, { fill: sk.base, line: BK, lw: 2.6, inside: () => { d.fill('60,186! 176,186! 176,207! 150,215 118,217 84,213 60,208!', sk.shade); d.fill('160,214! 166,240 160,262 168,290! 200,290! 190,210!', sk.shade); d.ink('121,222:0.4 122.6,244:1.5 122,268:0.4', sk.soft); } })));
  if (top) parts.top.push(brush(top)((d) => { const c = d.c[0]; d.form(trunk, { fill: c.base, line: T.line === false ? undefined : BK, lw: 2.6, inside: () => {
    if (T.shade !== false) { d.fill('50,180! 190,180! 180,206! 152,213 122,216 92,212 62,205!', c.shade); d.fill('86,218! 90,236 86,254 78,274 70,306! 48,306! 62,276! 76,250!', c.shade); d.fill('168,220! 171,240 168,256 163,270! 167,284 170,312! 210,312! 200,210!', c.shade); }
    if (T.rearInside) T.rearInside(d); } }); if (T.rear) T.rear(d); }));
  if (T.rearIn) place({ ...top, it: { ...T, rear: null } });
  // arms: the sleeve is laid on the arm by the same program as from the front
  const path = K.path(trunk);
  const long = (T.sleeves?.to ?? 0) > 1.8, armAt = (d) => { const A = d.arm, far = A.side === 'far', m = Body.armOf({ p: armPts(A.path), bulge: 2.6, sh: far ? [5, -3] : [-6, -3], ...(long ? {} : { hand: 'rear', off: 3.4, flip: far ? -1 : 1 }) }, top ? T.sleeves : null, far); m.A.over = true; m.start = { x: 0, y: 0 }; return m; };
  parts.armUnder.push(brush(top)((d) => { const m = armAt(d); d.arm = null; Body.armUnder(d, m); }));
  parts.arm.push(brush(top)((d) => { const { g, arm: A } = d, far = A.side === 'far', gl = T.sleeves?.glove !== undefined ? d.c[T.sleeves.glove] : null, m = armAt(d), S0 = m.start;
    const hand = () => { g.save(); g.translate(A.hand[0], A.hand[1]); g.rotate(A.hand[2]); if (far) g.scale(-1, 1); rearHand(gl ? { ...sk, base: gl.base, shade: gl.shade, line: gl.line, warm: gl.base } : sk)(g); g.restore(); };
    if (far) Body.armUnder(d, m); if (long) hand();
    // where the arm lies on the trunk its line comes in slowly, from the armpit down
    const lying = (x, y) => { const p = g.getTransform().transformPoint({ x, y }); if (!g.isPointInPath(path, p.x, p.y)) return false; S0.x = x - 4 - 23 * K.smooth(230, 254, y); S0.y = y; return true; };
    d.arm = null; Body.drawArm(d, m, { inTrunk: far ? null : lying });
    for (const p of look.wrist) { const o = of('wrist', p); if (!o || (o.it.side && ((p.side || 'left') === d.near) === far)) continue; const w = Body.wristAt(m); g.save(); g.translate(w.x, w.y); g.rotate(w.a); brush(o)((b) => o.it.front(Object.assign(b, { wrist: w, near: !far, rear: true })))(d); g.restore(); }
    if (!far && T.sleeves?.to > 0.2 && !T.sleeves.from && T.seam !== false) d.ink('69,208:0.4 75,212.6:1.2 79,220:1.3 80.8,229:0.5', d.c[T.sleeves.c ?? 0].line); }));
  // skirt or trousers
  // what of a tucked-in top holds on to the band (rearGrip), drawn as soon as the band lies there, as from the front (where it is moved by DX)
  let held = false; const grip = (d, dx = DX) => (at) => { if (held || !T.tuck || !T.rearGrip) return; held = true; d.g.save(); d.g.translate(-dx, 0); brush(top)((e) => { e.belt = at && Body.beltAt(at, dx); T.rearGrip(e); })(d); d.g.restore(); };
  const low = [], band = (d) => { if (W.band) { d.g.save(); d.g.translate(DX, 0); Body.waistBand(d, { ...W.band, inside: undefined }, 'stand'); d.g.restore(); } };
  if (skirt) low.push(brush(skirtOwner)((d) => { const { g } = d; d.tucked = !!T.tuck && !!W.front; g.save(); g.translate(DX, 0); if (!open) d.fill('80.6,280! 206,280! 206.6,297! 142,302! 80,296!', d.c[skirt.c ?? 0].shade); const q = Body.skirtOf(skirt, 'stand', (d.sway || 0) * 0.5); Body.drawSkirt(d, q, { ...skirt, front: undefined }); if (open && !W.band) d.line(q.run((t) => [t, 0]), BK, 2.6); g.restore(); if (skirt.rear) skirt.rear(d); }));
  if (bottom && W.trousers) low.push(brush(bottom)((d) => { const c = d.c[0]; trouserHip({ base: c.base, shade: c.shade, line: c.line, pockets: W.trousers.pockets, wide: K.mix(W.trousers.w || [8], 0.45 / Math.max(0.6, W.trousers.to ?? 1.9)) / 2 - 0.4, short: (W.trousers.to ?? 1.9) < 0.9, band: !!W.band })(d); }));
  if (bottom && !T.skirt) low.push(brush(bottom)((d) => { held = false; d.onBand = grip(d); band(d); if (W.rear) W.rear(d); if (skirt && !held) { d.g.save(); d.g.translate(DX, 0); grip(d)(Body.skirtBand(Body.skirtOf(skirt, 'stand', (d.sway || 0) * 0.5))); d.g.restore(); } }));
  else if (T.rearGrip && !T.skirt) low.push((d) => { held = false; grip(d, 0)(); });
  // under a shirt that reaches over it no belt may stand out at the sides, as from the front
  const probe = canvas(1, 1).getContext('2d'), under = top && !T.tuck && !T.skirt && [[96, 285], [140, 287], [186, 285]].every(([x, y]) => probe.isPointInPath(path, x + DX, y)); if (under) { const cut = Body.underHem(probe, path, DX, !!W.trousers?.full), all = low.splice(0); low.push((d) => { const to = d.g, m = to.getTransform(), sheet = canvas(to.canvas.width, to.canvas.height), g = sheet.getContext('2d'); g.setTransform(m); for (const f of all) { g.save(); f({ ...d, g }); g.restore(); } g.setTransform(m); cut.trim(g); to.save(); to.resetTransform(); to.drawImage(sheet, 0, 0); to.restore(); }); }
  if (T.tuck) parts.top.push(...low); else parts.bottom.push(...low);
  // legs
  const like = /sneak|sport|canvas|run/.test(shoes?.it.like || shoes?.id || '') ? get('shoes', 'sneakers').rear : get('shoes', 'loafers').rear;
  const shoe = shoes && { shaft: shoes.it.shaft, front: (k) => { const l = k.rearLeg; k.up = l.foot === 'up'; k.leg = { ...k.leg, foot: l.foot, at: [0, 0, 0] }; (shoes.it.rear || like)(k); } };
  parts.leg.push(plain((d) => { const l = d.leg, br = (o) => { let r; brush(o)((x) => { r = x; })(d); r.rearLeg = l; r.arm = null; return r; }, [x, y, turn] = l.at;
    const spin = Body.legOf({ p: legPts(l), rim: l.rim, dark: l.dim ? 40 : 5, foot: { x, y, turn, far: l.side === 'far' }, knee: l.knee, shades: [l.pink] }), q = br(null); q.leg = null;
    // what ends on the thigh ends as high as from the front, also on a leg that is lifted and so looks shorter
    const w = K.parse(l.path), long = w.reduce((t, p, i) => i ? t + Math.hypot(p.x - w[i - 1].x, p.y - w[i - 1].y) : 0, 0) + (l.foot === 'flat' ? 4.6 : 0) - 39, high = (it) => { if (!it || it.to === undefined || it.to <= 0 || it.to >= 1.32) return it; const way = Math.max(4, (it.to < 1 ? 294 + it.to * 51 : 345 + (it.to - 1) * 39) - w[0].y); return { ...it, rim: it.to < 1 ? Math.max(4, l.rim) : it.rim ?? l.rim, to: Math.min(1.62, way < long ? way / long : 1 + (way - long) / 39) }; };
    Body.drawLeg(q, spin, { sock: high(socks?.it), shoe, trousers: high(W.trousers), d2: { sock: br(socks), shoe: br(shoes), bottom: br(bottom) } }); }));
  parts.stride = W.trousers ? TROUSERS : {}; if (!shoes) parts.stride = BAREFOOT(parts.stride);
  return parts;
}
// the picture of a look from behind; figure() calls it for ul and ur, with the options it has itself
export const rearFigure = (look, o = {}) => { const pose = o.stride !== undefined ? WALK[((Math.round(o.stride) % 4) + 4) % 4] : SKELETON[o.pose] ? o.pose : 'stand'; return drawRear(wearRear(look, pose), { ...o, pose, more: { ...o.more, ...(o.stride !== undefined && { stride: o.stride }), gesture: o.gesture ?? look.acts?.[pose]?.gesture ?? 0 } }); };
setRear(rearFigure);
