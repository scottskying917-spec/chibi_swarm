// The figure: the wardrobe (item), and one picture of a character in a pose (figure). Nothing but canvas; see CONTRACT.md for how an object is written.
import { K, BK } from './kit.js';
import * as F from './face.js';
import * as B from './body.js';
import { POSES, LEGS } from './poses.js';
import { bearing, stepAt } from './walking.js';

// ---------- the wardrobe ----------
export const KINDS = { front: '瀏海', side: '鬢髮', backhair: '後髮', ears: '耳朵', head: '頭飾', face: '臉部配件', neck: '頸部', top: '上衣', bottom: '下身', socks: '襪子', shoes: '鞋子', back: '背後', wrist: '手腕', thing: '手上的東西' };
const shelf = new Map();
/** Put an object in the wardrobe. The same kind and id again adds to it: the view from behind may be written in another file. */
export const item = (o) => { const k = o.kind + '/' + o.id, was = shelf.get(k); if (was) return Object.assign(was, o); shelf.set(k, o); return o; };
export const items = (kind) => [...shelf.values()].filter((i) => i.kind === kind && !i.hidden && i.name);
export const get = (kind, id) => shelf.get(kind + '/' + id);
export const poses = () => Object.entries(POSES).map(([id, p]) => ({ id, name: p.name, sits: p.sits }));
export const faces = () => F.FACES.map(({ id, name }) => ({ id, name }));
export const gestures = (pose) => POSES[pose].gestures.map((g, i) => ({ id: i, name: g.name, thing: g.thing?.id ?? null }));
/** What can be held in a pose (in this gesture, or in any of them). */
export const things = (pose, gesture) => { const sorts = new Set(POSES[pose].gestures.filter((g, i) => gesture === undefined || i === gesture).map((g) => g.thing?.id).filter(Boolean)); return items('thing').filter((t) => sorts.has(t.sort || t.id)); };
export const parts = { brows: F.BROWS, lids: F.LIDS, marks: F.MARKS, mouths: F.MOUTHS };

// ---------- a look with everything left out filled in ----------
const NONE = {};
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter((x) => x && x.id);
export const full = (look) => ({ ...look, skin: look.skin || '#fff1e6', eyes: { left: '#f0af52', right: '#f0af52', lid: 'round', lash: 1, ...look.eyes }, blush: { colour: '#fbc3ba', strength: 0.85, ...look.blush }, brow: { id: 'soft', ...look.brow }, hair: { colour: '#c4d8e6', tip: null, ...look.hair }, head: list(look.head), face: list(look.face), back: list(look.back), wrist: list(look.wrist), acts: look.acts || {} });

// ---------- the dome of the hair and the light on it ----------
const DOME_ENDS = ['261,106:3.8 261.7,124:3.7 260.7,135:3.1 256.4,143.6:2.1 249.6,150.4:0.5', '32.2,112:3.4 31.5,124:3.4 31.6,136:2.6 32.4,148:0.6']; // the line of the head runs out thin over the ear and behind the far temple
const DOME = '32,150! 31.4,120 36.4,92 46.6,64 62,40 80,23 100,11.4 122,5 146,3.6 170,4.8 194,11 216,22 235,38 249,58 257,80 261,106 261.6,132! 250,150!', DOME_LINE = '31.4,122 36.4,92 46.6,64 62,40 80,23 100,11.4 122,5 146,3.6 170,4.8 194,11 216,22 235,38 249,58 257,80 261,106 261.7,124';
function dome(d) { const h = d.c[0]; d.form(DOME, { fill: h.base, line: BK, lw: 3.6, edge: DOME_LINE, live: 0.1, inside: () => d.inks(['40,66:1 54,50.6:3 80,26:4 110,10.6:4 146,6.6:2.4', '176,7:1 200,12.8:3 226,27:4 246,44.6:4.6 262,72:2'], h.light) }); d.inks(DOME_ENDS, BK); d.fill('135,8.8! 147,8.2 161,8.2! 153,10 147.4,13.4! 142,10.2', h.shade); }
const NAPE = [{ area: '216,130! 261.7,124! 262.4,142 260,159 253,174 241,187 222,198! 210,190!', edge: '261.7,124 262.4,142 260,159 253,174 241,187 222,198' }, { area: '70,130! 31.4,122! 31.2,140 33,156 39,172 52,190! 74,190!', edge: '31.4,122 31.2,140 33,156 39,172 52,190' }]; // hair beside the cheeks, where hands behind the head would show
const OVER = '221,90 206,44 170,16 120,14 82,36 54,88'; // closes a fringe over the crown
function sheen(d) { const h = d.c[0], st = d.down(10, 130, h.soft, h.line), l = d.lights ?? 1;
  if (l) K.gloss(d.g, d.look.hair.colour, [[66.6, 55, 6.8, 7], [60, 63, 6.4, 6.4], [70, 61.4, 4.8, 5.4], [54.6, 66, 3.6, 3], [218.4, 57, 4.8, 6.2], [213.4, 63.4, 4.6, 6.4], [224.4, 63, 8, 8.6], [229, 56, 4, 6], [89, 65.6, 5, 5.8], [86.2, 69, 3, 3.4], [97.6, 68.4, 2.4, 2.8], [111.6, 70.4, 2.5, 3.4], [127.4, 71, 4.7, 8], [134.4, 72, 3, 4.2], [139.8, 72.4, 1.9, 2.3], [151.6, 71.8, 2.7, 3.7], [164.6, 71, 2, 2.7], [190, 68, 3, 4.4, -0.3]], { x: [57, 224], y: 71, bow: 9, from: [141, -6] });
  d.inks(['96,24:0.6 78,38:3.4 61,58:4.4 48,83:3.2 41,106:2.6 38.6,132:1.6', '200,27.6:0.5 212,38:3 222,51:3', '232,68:0.5 240,96:2.6 243,124:2 243.4,150:0.5'], h.light);
  d.ink('138.4,15.6:0.8 126,12.8:1.7 101,19.4:1.8 75,34.4:1.9 58,52.6:2 46,74:2.1 39.4,95:2.3 36.4,117:2.7', st); d.ink('154.8,14.2:1.1 166,13:1.7 186,17.4:1.8 206,28.4:1.9 222.6,45:2 235,67:2.1 242,90:2.2 245,117:2.6', st); }

// ---------- one picture ----------
export const ROOM = { x: 65, y: 64, w: 440, h: 482, middle: 155, ground: 402 }; // the figure is written in 0..317 x 0..403; the canvas has room for ears, wings, arms
const scratch = () => { scratch.g ??= document.createElement('canvas').getContext('2d'); return scratch.g; };
let behind = null;
/** The view from behind (ul, ur) is drawn by rear.js: it hands its function over here. f(look, options) -> canvas */
export const setRear = (f) => { behind = f; };

/** What a pose comes to for this look: gesture, face, thing. */
export function act(look, o = {}) {
  // stride 0..4: anywhere on the way round the four steps of a walk
  const walks = o.stride !== undefined, pose = walks ? 'walk' + (((Math.round(o.stride) % 4) + 4) % 4) : POSES[o.pose] ? o.pose : 'stand', P = walks ? stepAt(POSES, LEGS, o.stride) : POSES[pose], mine = look.acts?.[pose] || NONE, i = o.gesture ?? mine.gesture ?? 0, G = o.arms ? { ...(P.gestures[i] || P.gestures[0]), order: ['far', 'near'], thing: undefined, ...o.arms } : P.gestures[i] || P.gestures[0];
  const fid = o.face ?? mine.face ?? G.face ?? P.face, face = typeof fid === 'object' ? { eyes: 'open', mouth: 'small', brow: 'calm', ...fid } : F.FACES.find((f) => f.id === fid) || F.FACES[0], want = o.thing !== undefined ? o.thing : mine.thing;
  const sort = G.thing?.id, thing = !sort || want === false ? null : (want && get('thing', want)?.sort === sort ? get('thing', want) : [...shelf.values()].find((t) => t.kind === 'thing' && (t.sort || t.id) === sort)) || null;
  return { pose, P, G, face, thing };
}
export function figure(rawLook, o = {}) {
  const view = o.view || 'dl', look = full(rawLook); if (view[0] === 'u') { if (!behind) throw new Error('rear.js is not there'); return behind(look, o); }
  const S = Math.max(1, o.quality ?? 4) * Math.max(1, Math.ceil(o.size ?? 1)), R = ROOM, mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const c = mk(R.w * S, R.h * S), g = c.getContext('2d'), turned = view === 'dr'; g.scale(S, S); if (turned) { g.translate(R.w, 0); g.scale(-1, 1); } g.translate(R.x, R.y);
  const A = act(look, o); paint(g, look, A, { ...o, view, turned });
  const line = K.outline(c, 2.5 * S, 0.6 * S);
  if (o.tidy !== false) shutHoles(line, S);
  if (o.marks !== false) { besideIt(line, S, turned, o.mark ?? A.G.mark ?? A.face.mark, A.G.flutter, o); }
  const size = o.size ?? 1; let from = line; for (let k = S; k > size;) { const n = Math.max(size, k / 2), t = mk(Math.round(R.w * n), Math.round(R.h * n)), q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(from, 0, 0, t.width, t.height); from = t; k = n; }
  const X = (x) => (turned ? R.w - (x + R.x) : x + R.x) * size, Y = (y) => (y + R.y) * size;
  return Object.assign(from, { middle: X(R.middle), ground: Y(R.ground), top: Y(0), eyes: [F.EYES.left, F.EYES.right].map(([x, y]) => [X(x), Y(y)]).sort((a, b) => a[0] - b[0]), large: o.large ? line : undefined });
}

// The marks beside the head. Where one lies over the figure it gets a light rim, so that it is read on hair of any colour.
function besideIt(line, S, turned, marks, lines, o) {
  if (!F.apart(marks) && !lines) return; const c = document.createElement('canvas'), R = ROOM, onto = line.getContext('2d'); c.width = line.width; c.height = line.height; const q = c.getContext('2d'); q.scale(S, S); if (turned) { q.translate(R.w, 0); q.scale(-1, 1); } q.translate(R.x, R.y);
  // is there a hat, a crown or a bow where the three rays over the head would be? They go beside it then
  let taken = false; if (F.listOf(marks).includes('ping')) { const x0 = 118, w = 108, h = 21, a = onto.getImageData(Math.round((turned ? R.w - R.x - x0 - w : x0 + R.x) * S), Math.round((R.y - 33) * S), w * S, h * S).data; for (let i = 3; i < a.length && !taken; i += 4) taken = a[i] > 40; }
  F.beside(K.brush(q, { turned }), marks, { ...o, taken });
  const pale = document.createElement('canvas'), p = pale.getContext('2d'); pale.width = c.width; pale.height = c.height; p.drawImage(c, 0, 0); p.globalCompositeOperation = 'source-in'; p.fillStyle = '#ffffff'; p.fillRect(0, 0, c.width, c.height);
  onto.save(); onto.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 16; i++) onto.drawImage(pale, Math.cos(i * Math.PI / 8) * 2.3 * S, Math.sin(i * Math.PI / 8) * 2.3 * S); onto.restore(); onto.drawImage(c, 0, 0);
  if (lines) { onto.save(); onto.setTransform(q.getTransform()); F.flutter(K.brush(onto, { turned }), lines); onto.restore(); }
}

// Tiny holes between two lines and thin places inside the figure are shut with the black of the outline, laid behind it. Looked for in a picture of size 1.
export function shutHoles(line, S) {
  let from = line; for (let k = S; k > 1;) { const n = Math.max(1, k / 2), t = document.createElement('canvas'); t.width = Math.round(line.width / S * n); t.height = Math.round(line.height / S * n); const q = t.getContext('2d', { willReadFrequently: n === 1 }); q.imageSmoothingQuality = 'high'; q.drawImage(from, 0, 0, t.width, t.height); from = t; k = n; }
  const w = from.width, h = from.height, a = from.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, out = new Uint8Array(w * h), thin = (i) => a[i * 4 + 3] < 250, st = [], shut = []; // out: 1 the ground around and large gaps, 2 a small hole
  for (let s = 0; s < w * h; s++) if (!out[s] && a[s * 4 + 3] <= 8) { const v = []; st.push(s); out[s] = 1; while (st.length) { const i = st.pop(), x = i % w; v.push(i); for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !out[j] && a[j * 4 + 3] <= 8) { out[j] = 1; st.push(j); } } if (v.length < 24) { for (const i of v) out[i] = 2; shut.push(...v); } }
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (out[i] || !thin(i)) continue; let edge = false; for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) if (out[i + dx + dy * w] === 1) { edge = true; break; } if (!edge) shut.push(i); }
  if (!shut.length) return; const g = line.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over'; g.fillStyle = BK; g.beginPath(); for (const i of shut) { const x = (i % w + 0.5) * S, y = (((i / w) | 0) + 0.5) * S; g.moveTo(x + 1.75 * S, y); g.arc(x, y, 1.75 * S, 0, 7); } g.fill(); g.restore();
}

// A long ear lies back when a raised hand comes to lie across it: else its tip stands out of the knuckles like a spike.
const LONG_EARS = new Set(['elf']), EAR = { near: [[262, 148], [301, 115]], far: [[35, 150], [2, 118]] }, LAID = [0.4, 0.56];
const laidEars = (G, T) => Object.fromEntries(['far', 'near'].map((w) => { const A = G[w], L = G.thing; if (G.laid?.includes(w)) return [w, true]; if (w === 'far' && L?.id === 'magnifier' && Math.hypot(L.x + Math.sin(L.rot || 0) * 60 - 18, L.y - Math.cos(L.rot || 0) * 60 - 134) < 30) return [w, [0.1, 0.3]]; /* the lens lies over it */ if (!A || A.endA === undefined) return [w, false]; const [x, y] = A.p[A.p.length - 1], hx = x + T[0] + 17 * Math.cos(A.endA), hy = y + T[1] + 17 * Math.sin(A.endA), [[ax, ay], [bx, by]] = EAR[w], u = Math.max(0, Math.min(1, ((hx - ax) * (bx - ax) + (hy - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); return [w, u > 0.1 && hy < ay + (by - ay) * (hx - ax) / (bx - ax) + 6 && Math.hypot(ax + (bx - ax) * u - hx, ay + (by - ay) * u - hy) < 25]; /* a hand below the ear leaves it alone */ }));
const WAVES = 0.32; // how far a forearm goes to each side as it waves, in radians
const NO_HANDLE = new Set(['iced', 'carton', 'boba', 'can']); // what is held round its middle
function paint(g, look, { pose, P, G, face, thing }, o) {
  const skin = K.skin(look.skin), turned = o.turned, sway = o.sway ?? 0, st = P.stance, borne = P.walks ? bearing(o.stride, P.gestures.indexOf(G)) : null, T = [(P.trunk || [0, 0])[0] + (borne?.x ?? 0), (P.trunk || [0, 0])[1] + (o.breath ?? 0) * -1.2], tilt = ((o.tilt ?? G.tilt ?? 0) + (borne?.tilt ?? 0)) * Math.PI / 180, nod = (o.nod ?? G.nod ?? 0) + (borne?.nod ?? 0);
  const off = []; const base = { turned, view: o.view, pose, step: { ...P, legs: typeof P.legs === 'string' ? LEGS[P.legs] : P.legs }, sits: P.sits, stance: st, skin, look, sway, reels: face.eyes === 'spiral', bare: (out, hair) => { off.push({ out, hair, m: g.getTransform() }); } };
  const brush = (it, part, more) => { const colours = (it?.colours || []).map((c, i) => part?.c?.[i] || c); return K.brush(g, { ...base, colours, c: colours.map(K.tones), names: it?.names, ...more }); };
  // colours of hair: 0 is the hair itself; where the tips have another colour it runs over into it further down
  const plain = K.hair(look.hair.colour), tip = look.hair.tip ? K.hair(look.hair.tip) : null;
  const flow = (y0 = 172, y1 = 268) => { if (!tip) return plain; const out = {}; for (const k in plain) { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, plain[k]); f.addColorStop(1, tip[k]); out[k] = f; } return out; };
  const hairy = (it, part, tones) => { const own = (it?.colours || []).map((c, i) => part?.c?.[i] || c); return K.brush(g, { ...base, colours: [look.hair.colour, ...own], c: [tones, ...own.map(K.tones)] }); };
  const on = (kind, part) => part && part.id ? { part, it: get(kind, part.id) } : { part: null, it: null };
  const keep = (f) => { g.save(); f(); g.restore(); };
  const H = (f) => keep(() => { if (tilt || nod) { g.translate(140, 196 + nod); g.rotate(tilt); g.translate(-140, -196); } f(); }), U = (f) => keep(() => { g.translate(T[0], T[1]); f(); }), hang = (f) => keep(() => { if (sway) { g.transform(1, 0, sway * 0.02, 1, -sway * 0.02 * 110, 0); } f(); });
  const call = (x, name, d) => { if (x.it?.[name]) keep(() => x.it[name](d ?? brush(x.it, x.part))); };

  const hair = { front: on('front', look.hair.front), side: on('side', look.hair.side), back: on('backhair', look.hair.back) }, ears = on('ears', look.ears), headItems = look.head.map((p) => on('head', p)).filter((x) => x.it), faceItems = look.face.map((p) => on('face', p)).filter((x) => x.it), backs = look.back.map((p) => on('back', p)).filter((x) => x.it), wrists = look.wrist.map((p) => on('wrist', p)).filter((x) => x.it), neck = on('neck', look.neck);
  const top = on('top', look.top), bottom = on('bottom', look.bottom), socks = on('socks', look.socks), shoes = on('shoes', look.shoes);
  const isHair = (x) => x.it.hair, dOf = (x, more) => { const d = isHair(x) ? hairy(x.it, x.part, plain) : brush(x.it, x.part); return Object.assign(d, more); };
  // an object that sits on one side only is near (turned to us) or far; written once, for the near side
  const isNear = (x) => !x.it.side || ((x.part.side || 'left') === 'left') !== turned;

  // ----- behind the figure ----- (o.only 'arms': nothing but arms and hands, to be laid over a desk that covers them)
  const whole = o.only !== 'arms'; if (whole) {
  U(() => hang(() => { for (const x of backs) call(x, 'front'); }));
  H(() => { hang(() => call(hair.back, 'front', hairy(hair.back.it, hair.back.part, flow())));
    for (const x of headItems) { const d = dOf(x, { near: isNear(x) }); if (x.it.side && !x.it.onFringe && !isNear(x)) { if (x.it.far) call(x, 'far', d); else { const [ax, ay] = x.it.at || [250, 90]; keep(() => { g.translate(33, ay - 2); g.scale(-0.72, 0.96); g.translate(-ax, -ay); d.turned = !d.turned; x.it.front(d); }); } } if (isNear(x)) call(x, 'under', d); }
    crown();
    if (G.lock?.near === 'behind') hang(() => call(hair.side, 'near', hairy(hair.side.it, hair.side.part, flow()))); });
  }
  function crown() { // ears, the dome of the hair and what lies behind the face
    { const laid = LONG_EARS.has(ears.part?.id) ? laidEars(G, T) : {}; if (!laid.near && !laid.far) call(ears, 'under'); else for (const w of ['far', 'near']) keep(() => { g.beginPath(); g.rect(w === 'far' ? -200 : 140, -200, 340, 700); g.clip(); if (laid[w]) { const [x, y] = EAR[w][0]; g.translate(x, y); g.scale(...(laid[w].length ? laid[w] : LAID)); g.translate(-x, -y); } call(ears, 'under'); }); }
    dome(hairy(null, null, plain)); for (const x of headItems) if (isNear(x)) call(x, 'mid', dOf(x)); hang(() => call(hair.side, 'far', hairy(hair.side.it, hair.side.part, flow())));
  }

  // ----- the body -----
  const wants = G.legs || P.legs, legs = typeof wants === 'string' ? LEGS[wants] : wants, S = top.it?.sleeves, arms = {}; for (const who of ['far', 'near']) if (G[who]) { const src = G[who], by = o.tapBy ?? 1, up = o.tap === who && !src.still ? by : 0, wag = (src.wag || 0) * (o.wag || 0), over = o.tap && o.tap !== who && G[o.tap]?.still ? -9 * by : 0, /* the other hand rests: this one goes over to its keys */ E = src.p.reduce((a, b) => (Math.abs(b[2] - 1) < Math.abs(a[2] - 1) ? b : a)), turn = WAVES * wag, [aside, rise, elbow = 0.4] = Array.isArray(src.lift) ? src.lift : [0, src.lift || 5], lift = rise * up - over / 3; /* a forearm waves about its elbow, and a hand that leaves its key takes the elbow along a little */ arms[who] = B.armOf({ bulge: 3, ...src, hand: up >= 0.5 && src.up || src.hand, endA: src.endA === undefined ? undefined : src.endA + (src.raise ?? (src.up ? 0.36 : 0.16)) * up + (turn + 0.1 * wag), p: src.p.map(([x, y, u]) => { const [dx, dy] = [x - E[0], y - E[1]], [wx, wy] = turn && u > E[2] ? [E[0] + dx * Math.cos(turn) - dy * Math.sin(turn), E[1] + dx * Math.sin(turn) + dy * Math.cos(turn)] : [x, y]; return [wx + T[0] + (u >= 1 ? over * Math.min(1, u - 0.6) + aside * up * (u >= 2 ? 1 : 0) : 0), wy + T[1] - (u >= 2 ? lift : u >= 1 ? elbow * lift : 0), u]; }) }, S, who === 'near'); }
  const skirtSpec = top.it?.skirt || bottom.it?.skirt, skirtOwner = top.it?.skirt ? top : bottom, trousers = top.it?.skirt ? null : bottom.it?.trousers;
  const path = top.it ? K.path(top.it.trunk ? (typeof top.it.trunk === 'function' ? top.it.trunk(brush(top.it, top.part)) : top.it.trunk) : B.trunkPath(top.it)) : null, bare = K.path(B.SKIN_TRUNK), test = scratch();
  const inTrunk = (x, y) => { x -= T[0]; y -= T[1]; return (path && test.isPointInPath(path, x, y)) || test.isPointInPath(bare, x, y); };
  const under = !!path && !top.it.tuck && [[96, 285], [140, 287], [188, 285]].every(([x, y]) => test.isPointInPath(path, x, y)), cut = under ? B.underHem(test, path, 0, !!bottom.it?.trousers?.full) : null; // under a shirt that reaches over them no belt, hips or skirt may stand out at the sides
  const below = () => { if (cut) g.clip(cut.area); };
  // what is worn below is drawn on a sheet of its own then, cut off beside the hem, and the cut gets its line
  const cutLow = (f) => { if (!cut) return f(); const to = g, m = to.getTransform(), sheet = document.createElement('canvas'); sheet.width = to.canvas.width; sheet.height = to.canvas.height; g = sheet.getContext('2d'); g.setTransform(m); f(); g.setTransform(m); cut.trim(g); to.save(); to.resetTransform(); to.drawImage(sheet, 0, 0); to.restore(); g = to; };
  // rings round the wrist: over the arm and the hand, written round (0,0), x towards the hand
  const rings = (m) => { if (m.A.hand) for (const x of wrists) if (!x.it.side || m.near === isNear(x)) keep(() => { const w = B.wristAt(m); g.translate(w.x, w.y); g.rotate(w.a); x.it.front(Object.assign(brush(x.it, x.part), { wrist: w, near: m.near })); }); };
  // 'near.0' is the upper arm of a folded one, 'near.1' its forearm; 'hands' are single hands of a gesture (G.hands: [{ hand, near, x, y, a, size }])
  const draw = (who) => { if (who === 'thing') return holdThing(); if (who === 'hands') return looseHands(); const [w, piece] = who.split('.'), m = arms[w]; if (!m) return; keep(() => B.drawArm(brush(top.it, top.part), m, { inTrunk, only: piece ? +piece : m.A.over ? 1 : undefined })); if (piece !== '0') rings(m); };
  const looseHands = () => { for (const q of G.hands || []) keep(() => B.oneHand(brush(top.it, top.part), S, { ...q, x: q.x + T[0], y: q.y + T[1] })); };
  const holdThing = () => { const p = G.thing; if (!p || !thing) return; const own = o.thingColours || look.acts?.[pose]?.c, d = brush(thing, { c: own }, { hold: p.view || 'flat', view: o.view }); d.put(p.x + T[0] + (NO_HANDLE.has(thing.id) ? p.plain || 0 : 0), p.y + (P.sits ? T[1] : 0), { rot: p.rot || 0, size: p.size || 1 }, () => thing.front(d)); };
  const upper = () => U(() => { keep(() => { if (trousers) { g.beginPath(); g.rect(0, 100, 400, st === 'seat' ? 182 : 189); g.clip(); } B.bareTrunk(brush(null, null)); });
    const cloth = () => { if (top.it) keep(() => B.topForm(brush(top.it, top.part), top.it)); }, low = () => { let held = false; /* clips and the like of a tucked-in top hold on to the band: they are drawn as soon as it lies there, so a bow or a buckle still comes over them */ const grip = (at) => { if (held || !top.it?.tuck) return; held = true; call(top, 'grip', brush(top.it, top.part, { belt: at && B.beltAt(at) })); }, it = bottom.it; if (!it || top.it?.skirt) return grip(); const d = brush(it, bottom.part, { covered: !!under, legs, tucked: !!top.it?.tuck && !!it.front, onBand: grip }); if (it.trousers) keep(() => { flat(); B.drawHips(d, st, it.trousers, legs); }); if (it.skirt) skirt(d, it.skirt); if (it.band && !under) keep(() => { flat(); B.waistBand(d, it.band, st); }); if (it.front) keep(() => { flat(); it.front(d); }); if (it.skirt) keep(() => { flat(); grip(B.skirtBand(B.skirtOf(it.skirt, st, sway))); }); };
    if (top.it?.skirt) { skirt(brush(top.it, top.part), top.it.skirt); cloth(); } else if (top.it?.tuck) { cloth(); low(); } else { cutLow(low); cloth(); }
    call(neck, 'front'); });
  const flat = () => { if (P.sits) g.translate(-T[0], -T[1]); }; const skirt = (d, spec) => keep(() => { flat(); B.drawSkirt(d, B.skirtOf(spec, st, sway), spec); });
  for (const m of Object.values(arms)) if (!m.A.over) B.armUnder({ g }, m);
  if (!whole) { for (const who of G.order || ['far', 'near']) draw(who); return; }
  if (skirtSpec) (P.sits ? keep : U)(() => { if (P.sits) { g.translate(T[0], T[1]); below(); g.translate(-T[0], -T[1]); } else below(); B.skirtBehind(brush(skirtOwner.it, skirtOwner.part), B.skirtOf(skirtSpec, st, sway)); });
  if (trousers) (P.sits ? keep : U)(() => { if (P.sits) { g.translate(T[0], T[1]); below(); g.translate(-T[0], -T[1]); } else below(); B.hipsUnder({ inks: (l, c, k) => K.inks(g, l, c, k) }, st, trousers, legs); });
  for (const l of legs) { const m = B.legOf(l); keep(() => { if (trousers && st === 'stand') { g.beginPath(); g.rect(-100, 310, 600, 300); g.clip(); } /* the round end of a leg stays below the hem of a shirt */ B.drawLeg(brush(null, null), m, { sock: socks.it, shoe: shoes.it, trousers, d2: { sock: brush(socks.it, socks.part), shoe: brush(shoes.it, shoes.part), bottom: brush(bottom.it, bottom.part) } }); }); }
  upper(); for (const x of backs) U(() => call(x, 'over'));
  const order = G.order || ['far', 'near', 'thing'], isOver = (w) => w === 'thing' ? G.thing?.over : arms[w.split('.')[0]]?.A.over;
  for (const w of order) if (!isOver(w)) draw(w);
  const holdOver = () => { const p = G.thing; if (!p || !thing?.over) return; const d = brush(thing, { c: o.thingColours || look.acts?.[pose]?.c }, { hold: p.view || 'flat', view: o.view }); d.put(p.x + T[0] + (NO_HANDLE.has(thing.id) ? p.plain || 0 : 0), p.y + (P.sits ? T[1] : 0), { rot: p.rot || 0, size: p.size || 1 }, () => thing.over(d)); }; // what of a thing lies over the hand that holds it
  if (G.thing && !G.thing.over) holdOver();
  // collar and lapels lie over the shoulder of the sleeve, unless the hand is there
  function collar(m, over) { if (!S || !top.it.front || top.it.collar === false || (!m.near && G.collar === false) || G.collar === 'none' || (!over && m.way.some((q) => q.u > 1.05 && Math.hypot(q.x - m.start.x, q.y - m.start.y) < 38))) return; keep(() => { g.beginPath(); g.arc(m.start.x + (m.near ? -8 : 8), m.start.y - 2, top.it.collar > 0 ? +top.it.collar : 17, 0, 7); g.clip(); if (over) chin(); U(() => { top.it.front(brush(top.it, top.part)); call(neck, 'front'); }); }); }
  for (const m of Object.values(arms)) if (!m.A.over) collar(m);
  U(() => call(neck, 'over'));
  if (G.lock?.far === 'front') H(() => call(hair.side, 'curl', hairy(hair.side.it, hair.side.part, flow())));

  if (G.nape) H(() => { const d = hairy(null, null, plain); for (const s of NAPE) d.form(s.area, { fill: d.c[0].base, line: BK, lw: 3.6, edge: s.edge }); crown(); }); // the hands are behind the head: it lies over the arms, with the hair beside the cheeks

  // ----- the head -----
  const fr = hair.front.it, fShape = fr ? K.path(fr.edge + ' ' + (fr.over || OVER)) : null, own = (f) => fr?.even ? f() : keep(() => { if (turned) { g.translate(276.6, 0); g.scale(-1, 1); } f(); });
  const near = (f) => keep(() => { g.beginPath(); g.rect(180, 40, 140, 400); g.clip(); f(); });
  H(() => {
    const fd = brush(null, null, { showBrow: true });
    keep(() => F.head(fd, look, face, o, fShape && (() => own(() => { g.fillStyle = skin.shade; for (const [x, y] of fr.shadow || [[3.6, 3.4], [-1.6, 2]]) for (let k = 1; k <= 12; k++) keep(() => { g.translate(x * k / 12, y * k / 12); g.fill(fShape); }); }))));
    if (face.red) keep(() => F.flush(fd, look)); keep(() => F.eyes(fd, look, face, o)); keep(() => F.mouth(fd, look, face, o)); for (const x of faceItems) call(x, 'under');
    call(ears, 'front');
    if (fr) own(() => { const d = hairy(fr, hair.front.part, plain), h = plain; g.fillStyle = h.base; g.fill(fShape); keep(() => { g.clip(fShape); if (fr.inside) fr.inside(d); }); K.edge(g, fr.edge, d.down(62, 104, h.soft, h.line), 2.1, { live: 0.1 }); if (fr.front) fr.front(d); });
    if (hair.side.it?.cheek) hang(() => call(hair.side, 'cheek', hairy(hair.side.it, hair.side.part, flow()))); // the point of the far lock that lies over the cheek
    if (hair.side.it) { const paintNear = () => hang(() => call(hair.side, 'near', hairy(hair.side.it, hair.side.part, flow()))); if (G.lock?.near === 'behind' && !arms.near.A.over) keep(() => { const w = arms.near.way, q = new Path2D(); q.moveTo(150, 40); q.lineTo(w[w.length - 1].x + 40, 40); for (let i = w.length - 1; i >= 0; i--) q.lineTo(w[i].x, w[i].y); q.lineTo(150, w[0].y); q.closePath(); g.clip(q); near(paintNear); }); else near(paintNear); }
    // the light on the hair, kept off the forehead and off what an object has told to be bare (d.bare)
    if (fr) own(() => off.push({ out: F.FACE, hair: fr.edge + ' ' + (fr.over || OVER), m: g.getTransform() })); keep(() => { for (const b of off) K.keepOff(g, b); sheen(hairy(null, null, plain)); }); call(ears, 'over');
    keep(() => F.brows(fd, look, face, fShape && ((f) => { const m = g.getTransform(); g.save(); if (turned && !fr.even) { g.translate(276.6, 0); g.scale(-1, 1); } g.clip(fShape); g.setTransform(m); f(); g.restore(); }))); keep(() => F.lashes(fd, look, face, o));
    for (const x of faceItems) call(x, 'front');
    for (const x of headItems) { const n = isNear(x), d = dOf(x, { near: n }); if (x.it.onFringe && !n) keep(() => { g.translate(276.6, 0); g.scale(-1, 1); d.turned = !d.turned; x.it.front(d); }); else if (n) call(x, 'front', d); }
    F.onHead(fd, o.mark ?? G.mark ?? face.mark, o);
  });

  // ----- arms that lie over the head -----
  function overShoulder(m) {
    B.armUnder({ g }, m);
    keep(() => { g.beginPath(); g.arc(m.start.x + (m.near ? -5 : 5), m.start.y + 9, 25, 0, 7); g.clip(); chin(); const t = new Path2D(); t.addPath(path || bare, new DOMMatrix([1, 0, 0, 1, T[0], T[1]])); g.clip(t); upper(); });
  }
  const chin = () => { for (const y of [0, 2.3]) { const q = new Path2D(); q.rect(-100, -100, 700, 700); q.addPath(K.path(F.CHIN), new DOMMatrix([1, 0, 0, 1, 0, y])); g.clip(q, 'evenodd'); } }; // outside the head and its line
  let laid = false; // a thing that a hand over the head holds in its fist lies under that hand
  for (const [who, m] of Object.entries(arms)) if (m.A.over) { overShoulder(m); if (!laid && !m.folded && G.thing?.over && order.includes(who) && order.indexOf('thing') < order.indexOf(who)) { draw('thing'); laid = true; } if (m.folded) keep(() => B.drawArm(brush(top.it, top.part), m, { inTrunk, only: 0 })); else if (order.length) { keep(() => B.drawArm(brush(top.it, top.part), m, { inTrunk })); rings(m); } collar(m, true); if (neck.it?.over) keep(() => { chin(); U(() => call(neck, 'over')); }); }
  for (const w of order) if (isOver(w) && (w === 'thing' ? !laid : arms[w.split('.')[0]].folded)) draw(w);
  if (G.thing?.over) holdOver();
}

// ---------- the hands at the keys ----------
// Only the forearm and the hand, laid over the figure that types by the app. The sleeve runs out of the picture, so it has no line at the elbow. All is written for dl, near = the arm turned to us; down (0) and up (1) have the elbow at the same distance from the outer edge.
const KEYS = {
  'near.dl.0': { w: 103, h: 69, p: [[84, -40, 0], [83, 22, 0.75], [75, 45, 1.15], [48, 47, 2]], a: 2.92 }, 'near.dl.1': { w: 106, h: 61, p: [[87, -48, 0], [86, 14, 0.75], [78, 37, 1.15], [50, 36, 2]], a: 3.3 },
  'near.dr.0': { w: 118, h: 61, p: [[98, -51, 0], [97, 11, 0.75], [88, 34, 1.15], [50, 37, 2]], a: 2.96 }, 'near.dr.1': { w: 114, h: 56, p: [[94, -56, 0], [93, 6, 0.75], [84, 29, 1.15], [47, 27, 2]], a: 3.32 },
  'far.dl.0': { w: 92, h: 54, p: [[96, -52, 0], [86, 2, 0.8], [74, 18, 1.2], [45, 28, 2]], a: 2.7 }, 'far.dl.1': { w: 96, h: 44, p: [[100, -52, 0], [90, 2, 0.8], [78, 18, 1.2], [48, 23, 2]], a: 3.04 },
  'far.dr.0': { w: 89, h: 48, p: [[93, -55, 0], [83, -1, 0.8], [71, 15, 1.2], [44, 23, 2]], a: 2.76 }, 'far.dr.1': { w: 89, h: 40, p: [[93, -55, 0], [83, -1, 0.8], [71, 15, 1.2], [44, 19, 2]], a: 3.04 },
};
/** One hand at the keys. which: 'l' or 'r' as it is seen in the picture; step: 0 down, 1 up; view: dl or dr; size: 1 is the size of the app. */
export function hands(rawLook, { view = 'dl', which = 'l', step = 0, size = 1 } = {}) {
  const look = full(rawLook), turned = view === 'dr', near = (which === 'r') !== turned, k = KEYS[`${near ? 'near' : 'far'}.${view}.${step ? 1 : 0}`], S = 4 * Math.max(1, Math.ceil(size)), M = 12, c = document.createElement('canvas'); c.width = (k.w + 2 * M) * S; c.height = (k.h + 2 * M) * S;
  const g = c.getContext('2d'); g.scale(S, S); if (turned) { g.translate(k.w + 2 * M, 0); g.scale(-1, 1); } g.translate(M, M);
  const it = get('top', look.top?.id), colours = (it?.colours || []).map((x, i) => look.top?.c?.[i] || x), d = K.brush(g, { turned, view, pose: 'type0', sits: true, stance: 'seat', skin: K.skin(look.skin), look, sway: 0, colours, c: colours.map(K.tones), names: it?.names });
  // the picture is as low as the app has it: a wide sleeve is drawn a little narrower here, so that nothing of it is cut off flat below
  const long = (it?.sleeves?.to ?? 0) >= 1.95, most = near ? 25.5 : 27, slim = it?.sleeves?.w ? { ...it.sleeves, w: it.sleeves.w.map((v) => (v > most ? most + (v - most) * 0.15 : v)) } : it?.sleeves, m = B.armOf({ p: k.p, endA: k.a, hand: `key${near ? 'N' : 'F'}${step ? 1 : 0}`, bulge: 3, off: 0, fat: (near ? 1 : 0.94) * (long ? 1 : 1.06), handSize: (near ? 1.2 : 1.12) * (long ? 1 : 0.94), plain: !near }, slim, near);
  B.armUnder({ g }, m); g.save(); B.drawArm(d, m, { inTrunk: () => false }); g.restore();
  for (const p of look.wrist) { const x = get('wrist', p.id); if (!x || (x.side && ((p.side || 'left') === 'left') !== turned !== near)) continue; const w = B.wristAt(m), cs = (x.colours || []).map((c, i) => p.c?.[i] || c); g.save(); g.translate(w.x, w.y); g.rotate(w.a); x.front(Object.assign(K.brush(g, { turned, view, pose: 'type0', sits: true, stance: 'seat', skin: K.skin(look.skin), look, sway: 0, colours: cs, c: cs.map(K.tones) }), { wrist: w, near })); g.restore(); }
  const line = K.outline(c, 2.5 * S, 0.6 * S), out = document.createElement('canvas'); out.width = Math.round(k.w * size); out.height = Math.round(k.h * size); const q = out.getContext('2d'); q.imageSmoothingQuality = 'high';
  let from = line, n = S; while (n / 2 > size * 1.01) { const t = document.createElement('canvas'); n /= 2; t.width = (k.w + 2 * M) * n; t.height = (k.h + 2 * M) * n; const r = t.getContext('2d'); r.imageSmoothingQuality = 'high'; r.drawImage(from, 0, 0, t.width, t.height); from = t; }
  q.drawImage(from, M * n, M * n, k.w * n, k.h * n, 0, 0, out.width, out.height); const e = k.p[2]; return Object.assign(out, { elbow: [(turned ? k.w - e[0] : e[0]) * size, e[1] * size] });
}
