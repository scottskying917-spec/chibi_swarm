// What is worn at the back: wings, tails, a rucksack, a bow, a cape.
// Seen from the front they lie behind the body but before the hair that hangs down the back, as on the app's own four. The engine draws `front` behind everything and `over` before the hair and the body:
// so a thing is drawn in both, and in `over` the body is cut out of it (beside).
import { K, BK } from '../kit.js';
import { item, get } from '../figure.js';
import * as B from '../body.js';
import { capeCollar } from './top-parts.js';
import { POSES, LEGS } from '../poses.js';

// ---------- behind the body, before the hair ----------
const swing = (d) => { const s = d.sway || 0; if (s) d.g.transform(1, 0, s * 0.02, 1, -s * 0.02 * 110, 0); }; // as the engine moves what hangs at the back
const spare = []; let used = 0, sheet = null;
// what the engine paints of the body before it calls `over`, in the same order
function bodySheet(d, m, like, T, top, bottom) {
  sheet ??= document.createElement('canvas'); if (sheet.width !== like.width || sheet.height !== like.height) { sheet.width = like.width; sheet.height = like.height; } const q = sheet.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, sheet.width, sheet.height); q.setTransform(m);
  const { look, stance, sway = 0 } = d, keep = (f) => { q.save(); f(); q.restore(); }, flat = () => { if (d.sits) q.translate(-T[0], -T[1]); }, brush = (it, part) => { const colours = (it.colours || []).map((c, i) => part?.c?.[i] || c); return K.brush(q, { turned: d.turned, view: d.view, pose: d.pose, sits: d.sits, stance, skin: d.skin, look, sway, colours, c: colours.map(K.tones) }); };
  const skirt = (b, spec) => keep(() => { flat(); B.drawSkirt(b, B.skirtOf(spec, stance, sway), spec); }), cloth = () => { if (top) keep(() => B.topForm(brush(top, look.top), top)); };
  const path = top && K.path((typeof top.trunk === 'function' ? top.trunk(brush(top, look.top)) : top.trunk) || B.trunkPath(top)), under = !!path && !top.tuck && [[96, 285], [140, 287], [188, 285]].every(([x, y]) => { q.save(); q.setTransform(1, 0, 0, 1, 0, 0); const r = q.isPointInPath(path, x, y); q.restore(); return r; });
  const low = () => { if (!bottom || top?.skirt) return; const b = brush(bottom, look.bottom); if (bottom.skirt) skirt(b, bottom.skirt); if (bottom.band && !under) keep(() => { flat(); B.waistBand(b, bottom.band, stance); }); if (bottom.front) keep(() => { flat(); bottom.front(b); }); };
  if (top?.skirt) { skirt(brush(top, look.top), top.skirt); cloth(); } else if (top?.tuck) { cloth(); low(); } else { low(); if (under) { const t = document.createElement('canvas').getContext('2d'); B.underHem(t, path).trim(q); } cloth(); }
}
function beside(d, f) {
  const { g, look } = d, c = spare[used] ??= document.createElement('canvas'), m = g.getTransform(); if (c.width !== g.canvas.width || c.height !== g.canvas.height) { c.width = g.canvas.width; c.height = g.canvas.height; }
  const q = c.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, c.width, c.height); q.setTransform(m); used++;
  const e = K.brush(q, { ...d, g: q }); for (const k of ['form', 'fill', 'ink', 'inks', 'edge', 'dots', 'soft', 'line', 'clip', 'put', 'steady', 'alpha', 'down', 'across']) e[k] = K.brush(q, { turned: d.turned })[k]; q.save(); swing(e); f(e); q.restore(); used--;
  // the body is painted once more on a sheet of its own and cut out: top, skirt, belt and all that stands off from them; then the legs
  const S = Math.abs(m.a), T = [(d.turned ? 375 - m.e / S : m.e / S - 65), m.f / S - 64], top = get('top', look.top?.id), bottom = get('bottom', look.bottom?.id), legs = d.step?.legs ?? LEGS[POSES[d.pose].legs];
  bodySheet(d, m, c, T, top, bottom); q.globalCompositeOperation = 'destination-out'; q.fillStyle = q.strokeStyle = '#000'; q.lineJoin = 'round'; const cut = (p, w = 2.4) => { q.fill(p); q.lineWidth = w; q.stroke(p); };
  q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(sheet, 0, 0); q.restore(); cut(K.path(top ? (typeof top.trunk === 'function' ? top.trunk(d) : top.trunk) || B.trunkPath(top) : B.SKIN_TRUNK), 1); if (top) { q.save(); q.beginPath(); q.rect(0, 100, 400, 150); q.clip(); cut(K.path(B.SKIN_TRUNK), 2.4); q.restore(); } const skirt = top?.skirt || bottom?.skirt;
  if (!skirt) { q.save(); if (d.sits) q.translate(-T[0], -T[1]); cut(K.path(d.sits ? '83,284! 78,296 74,310! 100,324! 150,324! 196,331! 208,316 210,298 204,284! 140,288!' : '84,288! 80,300 84,322! 141,326! 200,322! 206,302 203,288! 140,292!')); q.restore(); }
  q.save(); q.translate(d.sits ? -T[0] : 0, -T[1]); const w = bottom?.trousers && !top?.skirt ? 12 : 6; for (const l of legs) { cut(B.legOf(l).bare.shape(w / 2).q); q.beginPath(); q.ellipse(l.foot.x, l.foot.y + 6, 24, 16, 0, 0, 7); q.fill(); } q.restore();
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
}
// written once for the front: behind everything, and once more before the hair
const both = (f) => ({ front: f, over: (d) => beside(d, f) });
// the far one of a pair is the near one turned over about the line x, a little smaller
const pair = (d, f, { x = 143.6, size = 0.94, y = 236, dy = 0 } = {}) => { d.g.save(); d.g.translate(2 * x, 0); d.g.scale(-1, 1); d.g.translate(190, y + dy); d.g.scale(size, size); d.g.translate(-190, -y); f(d); d.g.restore(); f(d); };
// from behind: on the hair of the back, before the tails beside the face; moved with the body
const bob = (d, f) => { d.g.save(); d.g.translate(0, d.skeleton?.bob || 0); f(); d.g.restore(); };
// From behind a tail comes out from under what is worn: under the hem of a shirt that hangs loose, below the band of a skirt or trousers. No round end of it lies on the cloth. x0..x1: where it comes out, l..r: how much of the edge of the cloth is drawn anew over it
const left = (s) => s.replace(/(-?[\d.]+),/g, (_, x) => (+x - 23.4).toFixed(1) + ',');
const hem = document.createElement('canvas').getContext('2d');
const fromUnder = (d, x0, x1, l, r, f) => { const T = get('top', d.look.top?.id), { g } = d; const own = T && !T.tuck && !T.skirt ? K.path(T.rearTrunk || left(B.trunkPath(T))) : null, p = own && hem.isPointInPath(own, 122, 293) ? own : K.path('40,200! 200,200! 200,290! 160,295 122,297.4 84,295.6 40,291!'), out = new Path2D(), near = new Path2D();
  g.save(); near.rect(x0, 200, x1 - x0, 140); out.rect(-300, -300, 1100, 1100); out.addPath(p); const all = new Path2D(); all.rect(-300, -300, 1100, 1100); all.rect(x0, 200, x1 - x0, 140); g.save(); g.clip(all, 'evenodd'); f(); g.restore(); g.save(); g.clip(near); g.clip(out, 'evenodd'); f(); g.restore();
  g.clip(near); g.strokeStyle = BK; g.lineWidth = 2.8; g.lineJoin = 'round'; g.beginPath(); g.rect(l, 262, r - l, 60); g.clip(); g.stroke(p); g.restore(); };
// A thick tail is seen beside the body as well: it lies behind the trunk and behind the band of skirt or trousers, before everything else.
const besideBody = (d, f) => { const T = get('top', d.look.top?.id), { g } = d, whole = '-300,-300! 800,-300! 800,800! -300,800!', forms = [T ? T.rearTrunk || left(B.trunkPath(T)) : left(B.SKIN_TRUNK)]; if (!T || T.tuck || T.skirt || !hem.isPointInPath(K.path(forms[0]), 122, 293)) forms.push(T?.skirt ? '66,271! 168,269.4! 176,271 182,279 185,289.6! 160,295 122,297.4 84,295.6 62,291.6!' : '66,281! 170,279.6! 178,280.6 183,284 185.2,289! 160,294.6 122,297 84,295.6 62,291.6!');
  const P = forms.map((s) => K.path(s)), out = P.map((p) => { const q = K.path(whole); q.addPath(p); return q; }); g.save(); for (const q of out) g.clip(q, 'evenodd'); f(); g.restore();
  P.forEach((p, i) => { g.save(); g.beginPath(); g.rect(116, 240, 90, 70); g.clip(); out.forEach((q, j) => { if (j !== i) g.clip(q, 'evenodd'); }); g.strokeStyle = BK; g.lineWidth = 2.8; g.lineJoin = 'round'; g.stroke(p); g.restore(); }); };
const onBack = (f) => ({ hairBack: (d) => bob(d, () => f(d)) });
const turnedBy = (d, x, y, by, f) => d.put(x, y, { rot: by }, () => { d.g.translate(-x, -y); f(); });

// ---------- a wing of skin: arm, fingers, the skin between them ----------
function skinWing(d, w) { const [b, s, k] = d.c;
  d.form(w.skin, { fill: s.base, line: BK, lw: 2.7, join: 'miter', inside: () => { for (const x of w.shade) d.fill(x, s.shade); for (const x of w.folds || []) d.ink(x, s.line); } });
  for (const f of w.fingers) { d.ink(f.replace(/:(\d+\.?\d*)/g, (_, n) => ':' + (+n + 1.8)), s.line); d.ink(f, b.base); }
  d.form(w.arm, { fill: b.base, line: BK, lw: 2.6, inside: () => { for (const x of w.armShade) d.fill(x, b.shade); d.inks(w.gleam || [], b.light); } }); const c = k || b; for (const x of w.claws) d.form(x, { fill: c.base, line: BK, lw: 2.2, join: 'miter', inside: () => d.fill(w.clawShade || '0,0! 1,0! 1,1!', c.shade) }); }
const BAT = { skin: '184,262! 188,246 206,226 226,208 244,199! 262,203 284,212 304,228 317,252! 306,244.6 294,246 284,262! 274,250 262,250 250,268! 240,254 226,252 212,262! 200,256 192,258!',
  shade: ['244,199! 246,216 238,240 226,254! 212,266! 236,276! 250,268! 246,246 248,222!', '246,200! 262,216 280,238 285,264! 300,250! 290,228 268,208!'],
  fingers: ['244,204:3 256,222:2.6 262,240:1.6 252,264:0.6', '246,203:3 268,216:2.6 280,236:1.6 284,258:0.6', '242,205:3 236,222:2.4 226,240:1.6 214,258:0.6'],
  arm: '180,250! 192,232 210,214 230,201 246,195.6! 268,197.6 290,208 308,226 318,254! 304,232 286,216 266,207 248,205! 232,210 214,222 198,238 188,256!', armShade: ['248,206! 268,206 292,220 318,256! 322,250! 306,222 284,208!', '186,258! 200,236 218,220 246,204! 246,200! 226,206 206,222 190,242!'], gleam: ['200,224:0.5 214,212:2 230,204:0.5'],
  claws: ['240,199! 240,190 245.6,181! 249,188 250.4,197! 246,200'] };
item({ kind: 'back', id: 'bat-wings', name: '小惡魔翅膀', colours: ['#4a3a58', '#a45c86', '#f1e2d2'], names: ['骨架', '翼膜', '爪子'], ...both((d) => pair(d, (e) => skinWing(e, BAT))),
  rearIn: onBack((d) => { const up = (sx, x) => { d.g.save(); d.g.translate(x, 6); d.g.scale(sx * 0.94, 0.94); d.g.translate(-184, 0); skinWing(d, BAT); d.g.restore(); }; up(-1, 116); up(1, 130); }) });

// ---------- a wing of feathers ----------
// one feather from (x, y) to its round tip
const feather = (x, y, X, Y, w, bend = 0) => { const L = Math.hypot(X - x, Y - y), a = Math.atan2(Y - y, X - x), p = (t, s) => { const b = Math.sin(t * Math.PI) * bend, u = x + (X - x) * t, v = y + (Y - y) * t, n = a + Math.PI / 2; return `${(u + Math.cos(n) * (s * w / 2 + b)).toFixed(1)},${(v + Math.sin(n) * (s * w / 2 + b)).toFixed(1)}`; }; void L; return `${p(0, -0.6)}! ${p(0.45, -0.95)} ${p(0.82, -0.86)} ${p(1, 0.05)} ${p(0.86, 0.8)} ${p(0.45, 0.95)} ${p(0, 0.6)}!`; };
const LONG = [[204, 240, 214, 276, 20, 3], [212, 236, 236, 285, 21, 4], [222, 230, 258, 286, 22, 4], [234, 222, 280, 279, 23, 4], [248, 214, 300, 266, 23, 4], [260, 206, 316, 248, 22, 4], [268, 199, 327, 227, 21, 4], [270, 194, 330, 206, 18, 3]], MID = [[200, 236, 210, 258, 18, 2], [208, 230, 228, 262, 19, 3], [220, 222, 248, 258, 20, 3], [234, 213, 268, 248, 20, 3], [248, 204, 284, 233, 20, 3], [258, 197, 296, 215, 18, 3]];
const ARM = '184,252! 186,234 198,216 216,202 238,191 260,186 276,190 282,199! 274,204 270,209! 262,209 257,216! 249,215 243,223! 235,222 229,230! 221,229 215,238! 206,237 202,247! 194,246';
// between dark feathers the line is a light one, or nothing would be seen of them
const parting = (c) => (K.lch(c.base)[0] < 0.4 ? { ...c, soft: K.mixHex(c.base, c.light, 0.55) } : c);
function featherWing(d) { const c = parting(d.c[0]), tip = parting(d.c[1]); const all = [...LONG, ...MID].map((f) => feather(...f));
  for (const f of all) d.edge(f, BK, 5.6, { closed: true, live: 0 }); d.edge(ARM, BK, 5.4, { closed: true, live: 0 });
  for (const f of LONG) { const s = feather(...f), [x, y, X, Y] = f; d.form(s, { fill: tip.base, line: tip.soft, lw: 1.6, live: 0, inside: () => { d.fill(`${x},${y}! ${X},${Y}! ${X - 26},${Y + 16}! ${x - 30},${y + 20}!`, K.mixHex(tip.base, tip.shade, 0.72)); d.ink(`${x + (X - x) * 0.6},${y + (Y - y) * 0.6 - 2}:0.4 ${x + (X - x) * 0.8},${y + (Y - y) * 0.8 - 2}:1.5 ${x + (X - x) * 0.93},${y + (Y - y) * 0.93 - 1}:0.4`, tip.light); } }); }
  for (const f of MID) { const [x, y, X, Y] = f; d.form(feather(...f), { fill: c.base, line: c.soft, lw: 1.6, live: 0, inside: () => d.fill(`${x},${y}! ${X},${Y}! ${X - 22},${Y + 14}! ${x - 30},${y + 20}!`, K.mixHex(c.base, c.shade, 0.6)) }); }
  d.form(ARM, { fill: c.base, line: c.soft, lw: 1.6, inside: () => { d.fill('180,256! 196,240 216,226 240,212 262,203 284,198! 284,214! 200,262!', K.mixHex(c.base, c.shade, 0.42)); d.inks(['196,224:0.5 212,210:2.6 232,200:0.6', '238,196.4:0.4 252,192.6:2.2 262,192.6:0.5'], c.light); d.inks(['222,212:0.4 228,216:1.3 228,222:0.4', '240,204:0.4 246,207:1.3 247,213:0.4', '206,226:0.4 211,229:1.3 212,235:0.4'], c.soft); } }); }
item({ kind: 'back', id: 'angel-wings', name: '白羽翅膀', colours: ['#ffffff', '#eef4ff'], names: ['翅膀', '長羽毛'], ...both((d) => pair(d, featherWing)),
  rearIn: onBack((d) => { const up = (sx, x) => { d.g.save(); d.g.translate(x, 4); d.g.scale(sx * 0.95, 0.95); d.g.translate(-186, 0); featherWing(d); d.g.restore(); }; up(-1, 114); up(1, 128); }) });

// ---------- dragon ----------
// low at the back, as on GPT: the claw at the height of the shoulder, the skin beside the arms and the waist
const DRAKE = { skin: '194,268! 220,252 248,240 274,232! 296,238 318,262 332,288 342,318! 332,310.4 321,311 312,322! 303,313.6 291,313.4 280,325! 270,316 256,315.6 244,326! 234,317.4 220,314.4 206,319!',
  shade: ['277,236! 296,262 306,290 312,325! 320,312! 322,296 312,268 296,248!', '275,236! 282,266 283,296 280,327! 291,313! 296,300 293,270 284,246!', '272,236! 264,264 256,294 244,326! 257,315.6! 268,298 274,268 276,240!', '190,270! 230,250 270,236! 262,250 236,264 212,284 204,319! 192,319!'],
  fingers: ['277,238:4.4 296,262:3.4 306,290:2.2 312,321:0.8', '275,239:4.4 282,266:3.4 283,296:2.2 280,323:0.8', '272,239:4.4 264,264:3.4 256,294:2.2 245,322:0.8'],
  arm: '188,260! 208,247 234,234 262,223 275,220! 294.6,224.4 315.6,247.6 331,280 342,318! 326.6,285 310,260 291,242 276,237! 250,245 224,257 202,274! 192,279 183,275 182,267!', armShade: ['280,214! 288,230 312,254 342,319! 350,319! 340,270! 310,220!', '180,274! 206,260 240,243 276,230! 276,242! 240,256 196,286!'], gleam: ['212,248.6:0.6 232,239:3 252,231:0.8', '283,225:0.5 297,234:2 308,246:0.5'],
  claws: ['263,225! 261,214 266,202! 275,211 282,223! 272,228'] };
// from behind under long hair, where it stands further out: longer at its root, so that no gap is seen between the locks
const DRAKE_LONG = { ...DRAKE, skin: DRAKE.skin.replace('194,268!', '160,286! 176,277 194,267').replace('206,319!', '206,319! 196,313.6 184,313.6 175,320! 171,308 166,297 160,288!'), shade: [...DRAKE.shade.slice(0, 3), '150,296! 190,268 230,250 270,236! 262,250 236,264 212,282 190,298 178,324! 150,324!'],
  arm: DRAKE.arm.replace('188,260!', '157,276! 172,269 188,260').replace('202,274! 192,279 183,275 182,267!', '202,274 184,284 168,291! 159,293 152,288 152,280!'), armShade: [DRAKE.armShade[0], '148,292! 176,280 206,262 240,244 276,231! 276,242! 240,256 196,282 150,304!'] };
const TAIL = '150,300! 168,312 184,336 202,356 228,366 256,362 284,346 306,316! 308,340 298,366 276,386 246,396 214,396 184,388 160,372 140,344!';
const ROOT = TAIL.replace('150,300! 168,312 184,336', '143,348 144,326 147,304 152,289 162,283.4 172,289 178,308 189,336').replace('160,372 140,344!', '158,370'); // from behind one sees where it begins
function drakeTail(d, rear) { const [b, s, k] = d.c; void s;
  const spike = K.mixHex(k.base, s.base, 0.5); for (const [x, y, r, z] of [...(rear ? [[176, 303, 1.34, 1], [182, 324, 1.12, 1.1]] : []), [194, 343, 0.72, 1.12], [213, 355.6, 0.42, 1.06], [234, 361, 0.08, 0.96], [254, 358.6, -0.24, 0.84], [271.6, 351, -0.52, 0.7], [286, 339.4, -0.76, 0.56]]) d.put(x, y, { rot: r, size: z }, () => d.form('-9.4,7! -7.4,-1.6 -2.4,-8.6 5.6,-13.6! 5.8,-6 6.8,0 9.4,7!', { fill: spike, line: BK, lw: 2.4 / z ** 0.5, join: 'round', inside: () => d.fill('7,-16! 1.6,-6 1.6,2 3,9! 13,9! 13,-16!', K.mixHex(k.shade, s.shade, 0.6)) }));
  d.form(rear ? ROOT : TAIL, { fill: b.base, line: BK, lw: 2.8, inside: () => { d.fill('140,330! 164,352 196,372 230,378 262,372 290,350 312,310! 320,350! 280,410! 180,410! 130,370!', b.shade);
    d.fill('136,344! 160,366 190,381 222,386 254,382 282,366 304,336! 316,350! 280,410! 180,410! 130,370!', s.base); for (const x of ['176,374:0.8 171,382:1.6 168,390:0.8', '196,382:0.8 192,390:1.6 190,398:0.8', '217,386:0.8 215,393:1.6 214,400:0.8', '238,385.4:0.8 239,393:1.6 240,400:0.8', '259,380:0.8 262,387:1.6 264,394:0.8', '278,368.6:0.8 283,374:1.6 287,380:0.8', '292,354:0.8 297,358:1.4 302,361:0.8']) d.ink(x, s.line); d.ink('136,344:1.4 160,366:1.6 190,381:1.6 222,386:1.6 254,382:1.6 282,366:1.5 304,336:0.6', s.line);
    // scales
    for (const [x, y, r] of [[200, 366, 0.4], [214, 372, 0.25], [228, 368, 0.1], [242, 372, -0.1], [256, 366, -0.3], [268, 360, -0.45], [213, 362, 0.3], [281, 350, -0.7]]) d.put(x, y, { rot: r }, () => d.ink('-4.6,-2:0.5 -2,2.4:1.5 2,2.4:1.5 4.6,-2:0.5', b.soft)); d.inks(['190,350:0.6 206,361.6:2.2 224,367:0.6'], b.light); } }); }
const longBack = (d) => /^(wavy|straight|waves|halfup|drills|verylong)$|long/.test(d.look?.hair?.back?.id || '');
const DRAKE_BACK = { ...DRAKE, arm: DRAKE.arm.replace('188,260!', '182.6,284! 184,272 190,261 198,253').replace('202,274! 192,279 183,275 182,267!', '206,267 194,274!'), armShade: [DRAKE.armShade[0], '182.6,284! 188,275 208,260 240,244 276,231! 276,242! 240,256 204,276 186,292!'] }; // from behind its root is seen: it runs out thin into the back, before the middle of it (there the engine parts the two wings)
const drakeWings = (d) => pair(d, (e) => skinWing(e, DRAKE), { size: 0.94, x: 145.6, y: 262 });
item({ kind: 'back', id: 'dragon', name: '龍翼和尾巴', colours: ['#5c9a90', '#f4cf96', '#fff4dc'], names: ['身體', '翼膜', '爪子'], front(d) { drakeWings(d); drakeTail(d); }, over(d) { beside(d, (e) => { drakeWings(e); if (longBack(e)) return; const { g } = e; g.save(); g.beginPath(); g.rect(284, 290, 60, 80); g.clip(); drakeTail(e); g.restore(); /* the tip of the tail lies before the wing */ }); },
  rearIn: { backpack: (d) => turnedBy(d, 130, 300, (d.sway || 0) * 0.03, () => { d.g.save(); fromUnder(d, 84, 160, 104, 141, () => { d.g.translate(-40, -4); drakeTail(d, true); }); d.g.restore(); }), ...onBack((d) => { const up = (sx, x) => { d.g.save(); d.g.translate(x, 242); d.g.scale(sx * 0.9, 1.03); d.g.translate(-190, -262); skinWing(d, long && sx > 0 ? DRAKE_LONG : DRAKE_BACK); d.g.restore(); }, long = longBack(d); up(-1, 112); up(1, long ? 164 : 130); /* long hair is broad at that side: there the wing stands further out */ }) } });

// ---------- tails ----------
// a soft tail as the app's own cat has it: thin where it grows out of the cloth, thicker towards the end, tufts of fur at its edges and a furry tip; its colour runs over into that of the tip
const catTail = (d, way, W = 21, root = 0) => { const [c, t] = d.c, { g } = d, w = K.walk(way, 24), n = w.length - 1, spot = (k) => { k = Math.max(0, Math.min(1, k)); let i = 1; while (i < n && w[i].t < k) i++; const a = w[i - 1], b = w[i], q = Math.max(0, Math.min(1, (k - a.t) / ((b.t - a.t) || 1))); return { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, a: a.a }; };
  const fat = (k) => W * (0.1 + root * (1 - K.smooth(0, 0.3, k)) + 0.72 * K.smooth(-0.04, 0.22, k) + 0.44 * K.smooth(0.4, 0.92, k)), P = (k, v, e = '') => { const q = spot(k), h = q.a + Math.PI / 2, r = fat(k) / 2 * v; return `${(q.x + Math.cos(h) * r).toFixed(2)},${(q.y + Math.sin(h) * r).toFixed(2)}${e}`; };
  const e = w[n], R = fat(1) / 2, T = (u, v, m = '') => { const C = Math.cos(e.a), S = Math.sin(e.a); return `${(e.x + (C * u - S * v) * R).toFixed(2)},${(e.y + (S * u + C * v) * R).toFixed(2)}${m}`; };
  // one side: the line, broken by tufts that point to the tip; a tuft is [where it ends, how far it stands out]
  const side = (v, tufts) => { const o = []; let k = 0; for (const [z, out] of [...tufts, [0.94, 0]]) { for (let q = k + 0.07; q < z - 0.075; q += 0.075) o.push([q, v, '']); if (out) { o.push([z - 0.05, v * 1.04, ''], [z, v * (1 + out * 0.62), ''], [z + 0.05, v * (1 + out), '!'], [z + 0.012, v * 0.97, '!']); } k = z; } return o; };
  const A = side(-1, [[0.62, 0.5]]), B = side(1, [[0.46, 0.5], [0.78, 0.56]]);
  const O = [...(root ? [P(0.006, -0.62)] : [P(0, -1, '!')]), ...A.map((q) => P(...q)), T(0.1, -1.04), T(1, -1.1), T(2.1, -0.76, '!'), T(1.66, -0.36, '!'), T(2.56, 0.06, '!'), T(1.6, 0.42, '!'), T(1.96, 0.98, '!'), T(0.9, 1.1), T(0.1, 1.06), ...B.reverse().map((q) => P(...q)), ...(root ? [P(0.006, 0.62)] : [P(0, 1, '!')])].join(' ');
  const a = spot(0.34), b = spot(0.86), run = (p, q) => { const f = g.createLinearGradient(a.x, a.y, b.x, b.y); f.addColorStop(0, p); f.addColorStop(1, q); return f; };
  d.form(O, { fill: run(c.base, t.base), line: BK, lw: 2.8, join: 'round', inside: () => {
    const dark = [], edge = []; for (let k = 0; k <= 0.96; k += 0.06) { dark.push(P(k, 0.2 + 0.14 * Math.sin(k * 21))); edge.unshift(P(k, 1.6)); } d.fill([...dark, T(0.6, 0.36), T(1.6, 0.3, '!'), T(2.6, 0.06, '!'), T(2.6, 1.6, '!'), ...edge].join(' '), run(c.shade, t.shade));
    d.ink([0.18, 0.28, 0.38, 0.47].map((k, i) => P(k, -0.5) + ':' + [0.4, 2.2, 2.2, 0.4][i]).join(' '), run(c.light, t.light)); d.ink([0.58, 0.68, 0.78, 0.87].map((k, i) => P(k, -0.5) + ':' + [0.4, 2.6, 2.6, 0.4][i]).join(' '), t.light);
    for (const [k, v, l] of [[0.5, -0.1, 0.08], [0.72, 0.05, 0.09]]) d.ink(`${P(k, v)}:0.4 ${P(k + l * 0.6, v * 0.94)}:1.4 ${P(k + l, v * 0.7)}:0.4`, run(c.soft, t.soft)); d.inks([`${T(0.3, -0.42)}:0.4 ${T(1, -0.3)}:1.6 ${T(1.66, -0.34)}:1.2`, `${T(0.2, 0.3)}:0.4 ${T(0.9, 0.3)}:1.6 ${T(1.6, 0.4)}:1.2`], t.soft); } }); };
item({ kind: 'back', id: 'cat-tail', name: '貓尾巴', colours: ['#8f83c9', '#7cc4ee'], names: ['尾巴', '尾巴尖'], ...both((d) => turnedBy(d, 180, 306, (d.sway || 0) * 0.05, () => catTail(d, '172,300 200,320 232,324 258,308 268,282 262,256 264,238 274,226'))),
  rearIn: onBack((d) => turnedBy(d, 126, 300, (d.sway || 0) * 0.05, () => fromUnder(d, 92, 152, 114, 135, () => catTail(d, '122,279 126,308 150,331 188,334 216,314 228,284 226,262 230,244 241,233', 21, 0.5)))) });

function foxTail(d, rear) { const [c, t] = d.c, front = '168,296! 186,312 212,322 240,322 268,312 292,292 309,264 316,232 312,204 298,178! 295,190 288,196! 286,188 280,184! 277,204 266,220 252,230! 253,236 250,243! 240,246 228,256! 230,262 228,268! 214,268 198,274 180,282!', O = rear ? front.replace('168,296! 186,312', '168,280! 170,298 184,312').replace('214,268 198,274 180,282!', '214,263 200,262 188,266!') : front; // from behind it comes out from under what is worn
  d.form(O, { fill: c.base, line: BK, lw: 2.9, join: 'round', inside: () => { d.fill('160,292! 190,300 222,302 252,292 278,270 296,238 302,206 299,176! 330,180! 330,300! 240,340! 160,320!', c.shade); d.inks([...(rear ? [] : ['196,286:0.5 216,284:2 232,276:0.5']), '246,268:0.5 260,256:2 270,242:0.5', '214,298:0.5 232,296:1.8 246,289:0.5'], c.line);
    const T = '322,238! 308,232 304,240! 298,226 291,232! 288,218 279,224! 278,212 270,214! 270,170! 330,170!'; d.fill(T, t.base); d.clip(T, () => d.fill('299,176! 303,206 299,236! 330,250! 330,170!', t.shade)); d.ink('308,232:1.4 304,240:1.6! 298,226:1.4 291,232:1.6! 288,218:1.4 279,224:1.6! 278,212:1.2', K.mixHex(t.base, t.line, 0.45)); d.inks(['236,254:0.5 252,246:2.8 264,234:0.6', '204,278:0.5 214,275:2.2 222,271:0.5'], c.light); } }); }
item({ kind: 'back', id: 'fox-tail', name: '狐狸尾巴', colours: ['#f0a04b', '#fff6e8'], names: ['尾巴', '尾巴尖'], ...both((d) => turnedBy(d, 180, 300, (d.sway || 0) * 0.04, () => foxTail(d))),
  rearIn: onBack((d) => turnedBy(d, 126, 300, (d.sway || 0) * 0.04, () => besideBody(d, () => { d.g.save(); d.g.translate(-50, 4); foxTail(d, true); d.g.restore(); }))) });

// ---------- a rucksack ----------
const strap = (d, s, c, edge) => { d.form(s, { fill: c.base, line: BK, lw: 2.4, inside: () => { d.ink(edge, c.shade); } }); };
item({ kind: 'back', id: 'rucksack', name: '後背包', colours: ['#d98a5a', '#f6e3c4', '#6a4a3c'], names: ['包包', '口袋', '皮帶'],
  front(d) { const c = d.c[0]; d.form('84,206! 70,216 64,236 62,262 66,286 76,298 100,302 180,302 204,298 214,286 218,262 216,236 210,216 196,206! 140,200!', { fill: K.mixHex(c.base, c.shade, 0.5), line: BK, lw: 2.8 }); },
  over(d) { beside(d, (e) => this.front(e)); const k = d.c[2], m = d.c[1];
    // from the shoulder in a bow down to the side of the trunk and back under the arm to the bag
    // it goes round the side of the trunk: what lies beyond the edge is not seen
    const top = get('top', d.look.top?.id), body = K.path(top ? (typeof top.trunk === 'function' ? top.trunk(d) : top.trunk) || B.trunkPath(top) : B.SKIN_TRUNK);
    const all = new Path2D(); all.addPath(body); all.addPath(K.path(B.SKIN_TRUNK)); d.g.save(); d.g.clip(all);
    strap(d, '122.6,196! 121.6,210 120,224 114,238 102,250 86,259! 82,249! 95,241 104,231 108.4,220 109,208 109,197!', k, '121.4,198:3 120,210:4 117.6,224:4 111,237:4 98,248:4 85,257:3.6'); strap(d, '163.4,196! 164,210 166.4,224 173,238 184,250 200,259! 204,249! 192,241 183,231 178.6,220 177.4,208 176.4,197!', k, '175,198:3 176,208:4.4 177.6,220:4.4 182.6,232:4.4 192,243:4.4 203,252:3.6');
    for (const [x, y, r] of [[115, 215, 0.1], [171.4, 215, -0.1]]) d.put(x, y, { rot: r }, () => d.form('-7,-4.4! 7,-4.4! 7,4.4! -7,4.4!', { fill: m.base, line: BK, lw: 2, inside: () => d.form('-3.4,-1.6! 3.4,-1.6! 3.4,1.6! -3.4,1.6!', { fill: k.base }) }));
    d.g.beginPath(); d.g.rect(70, 205, 26, 60); d.g.rect(190, 205, 26, 60); d.g.clip(); d.g.strokeStyle = BK; d.g.lineWidth = 2.6; d.g.stroke(body); d.g.restore();
    // cloth round the neck is put on over the straps
    const n = d.look.neck, it = n && /^(scarf|headphones|ribbon|kerchief)$/.test(n.id) && get('neck', n.id); if (it?.front) { const colours = it.colours.map((q, i) => n.c?.[i] || q); it.front({ ...d, colours, c: colours.map(K.tones) }); } },
  rearIn: onBack((d) => { const [c, p, k] = d.c, L = (s, col = c.line, w) => d.ink(s, col, w);
    d.ink('108,192:7.6 109,182:7.6 124,178:7.6 139,182:7.6 140,192:7.6', BK); d.ink('108,192:3 109,182:3 124,178:3 139,182:3 140,192:3', k.base);
    for (const s of [-1, 1]) d.put(124, 0, { sx: s }, () => d.form('44,240! 54,242 60,252 60.6,272 57,286 44,290!', { fill: c.shade, line: BK, lw: 2.6 }));
    d.form('124,186 150,188 166,197 172,216 174,244 173,272 168,288 154,295 124,297 94,295 80,288 75,272 74,244 76,216 82,197 98,188', { fill: c.base, line: BK, lw: 2.9, inside: () => { d.fill('178,190! 164,206 163,250 160,280 140,289 100,290 78,282! 70,300! 180,304! 186,250!', c.shade); L('80,262:0.6 82,276:2 88,285:0.6', c.light); } });
    d.form('92,244! 156,244! 158,250 157,276 152,283 140,285 108,285 96,283 91,276 90,250', { fill: p.base, line: BK, lw: 2.4, inside: () => { d.fill('148,240! 164,240! 164,290! 90,290! 92,279 140,278!', p.shade); d.line([[88, 252.6], [160, 252.6]], p.soft, 1.6); } });
    d.steady(124, () => { const v = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.8 : 9; return `${(124 + Math.cos(a) * r).toFixed(1)},${(267.4 + Math.sin(a) * r).toFixed(1)}!`; }).join(' '); d.form(v, { fill: c.base, line: c.line, lw: 1.5 }); });
    // the flap with its two belts
    d.form('124,184.6 151,187 167.6,197 173,214! 171,228 164,236 146,240 124,241.4 102,240 84,236 77,228 75,214! 80.4,197 97,187', { fill: c.base, line: BK, lw: 2.6, inside: () => { d.fill('176,190! 164,204 162,222 146,231 116,233 80,226! 78,250! 176,250!', c.shade); L('84,206:0.6 91,196:3 106,191:0.8', c.light); d.line([[80, 220], [86, 229], [102, 234], [124, 235.4], [146, 234], [162, 229], [168, 220]], c.soft, 1.3); } });
    for (const x of [103, 145]) { d.form(`${x - 4.4},214! ${x + 4.4},214! ${x + 4.4},254! ${x},258 ${x - 4.4},254!`, { fill: k.base, line: BK, lw: 2, inside: () => d.fill(`${x + 1},210! ${x + 8},210! ${x + 8},260! ${x + 1},260!`, k.shade) }); d.form(`${x - 6.4},240! ${x + 6.4},240! ${x + 6.4},248! ${x - 6.4},248!`, { fill: p.base, line: BK, lw: 1.9, inside: () => d.form(`${x - 2.6},242.6! ${x + 2.6},242.6! ${x + 2.6},245.4! ${x - 2.6},245.4!`, { fill: k.base }) }); } }) });

// ---------- a large bow ----------
const bowLoop = (d, c) => { d.form('4,-8! 18,-22 38,-33 56,-34 66,-24 68,-4 64,18 54,27 36,25 18,16 4,9!', { fill: c.base, line: BK, lw: 2.8, inside: () => { d.fill('72,6! 50,12 26,8 2,-1! 2,12! 30,34! 74,34!', c.shade); d.fill('60,-40! 58,-20 62,2 58,30! 80,30! 80,-40!', K.mixHex(c.base, c.shade, 0.7)); d.inks(['3,-3:2 18,-10:2 34,-15:0.4', '3,3:2 20,5:1.8 36,9:0.4', '57,-27:0.4 59.6,-12:1.7 56,2:0.4', '49,12:0.4 53,6:1.4 55,0:0.4'], c.line); d.ink('24,-22:0.5 38,-28.6:2.8 50,-29:0.6', c.light); } }); };
const bowTail = (d, c) => d.form('2,2! 12,20 22,44 28,70! 18.6,66.4! 11,75! 6,48 -4,14!', { fill: c.base, line: BK, lw: 2.7, inside: () => { d.fill('10,-2! 17,24 24,50 27,76! 40,76! 40,10!', c.shade); d.inks(['3,14:0.5 9,34:1.8 12,54:0.4'], c.line); } });
item({ kind: 'back', id: 'big-bow', name: '背後大蝴蝶結', colours: ['#e2667f', '#ffe3c2'], names: ['緞帶', '中間'],
  ...both((d) => { const c = d.c[0]; const s = (d.sway || 0) * 0.04; /* the ends hang down the middle of the back, as from behind: legs and skirt hide them */ if (!d.sits) { d.put(149, 284, { rot: 0.04 + s }, () => bowTail(d, c)); d.put(133, 284, { sx: -1, rot: -0.04 + s }, () => bowTail(d, c)); } d.put(184, 262, { rot: -0.12, size: 1.16 }, () => bowLoop(d, c)); d.put(100, 262, { sx: -1, rot: 0.12, size: 1.08 }, () => bowLoop(d, c)); }),
  rearIn: onBack((d) => { const [c, k] = d.c, s = (d.sway || 0) * 0.03; d.put(128, 284, { rot: -0.06 + s, size: 1.02 }, () => bowTail(d, c)); d.put(118, 284, { sx: -1, rot: 0.04 + s, size: 1.02 }, () => bowTail(d, c)); d.put(126, 276, { rot: -0.03, size: 1.02 }, () => bowLoop(d, c)); d.put(120, 276, { sx: -1, rot: 0.03, size: 1.04 }, () => bowLoop(d, c));
    d.form('112,264! 123,261.6 134,264! 136.6,276 134,288! 123,291 112,288! 109.4,276', { fill: k.base, line: BK, lw: 2.6, inside: () => { d.fill('106,280! 122,282 130,272 132,260! 142,260! 142,296! 106,296!', k.shade); d.inks(['117,267:0.4 116,274:1.4 118,281:0.4', '127,268:0.4 128,275:1.4 126,282:0.4'], k.line); } }); }) });

// ---------- a cape ----------
const capeBack = (d) => { const [c, l, b] = d.c, S = (d.sway || 0) * 4, braid = (s) => { const at = (w) => s.replace(/(\d)( |$)/g, `$1:${w}$2`); d.ink(at(5), c.line); d.ink(at(2.4), b.base); };
  const q = `112,200! 92,214 76,250 60,300 ${42 + S},352! ${56 + S},366 ${72 + S},362 ${88 + S},370 ${108 + S},378 ${128 + S},370 ${148 + S},373 ${168 + S},380 ${190 + S},370 ${212 + S},372 ${232 + S},366 ${250 + S},352! 230,300 216,250 204,214 180,199!`;
  d.form(q, { fill: l.base, line: BK, lw: 2.9, inside: () => { d.fill(`96,200! 90,240 86,290 ${84 + S},330 ${92 + S},384! ${196 + S},384! ${204 + S},330 200,290 200,240 192,200!`, l.shade); d.inks([`80,262:0.5 72,304:2.4 ${62 + S},348:0.6`, `214,262:0.5 222,304:2.4 ${230 + S},350:0.6`, `112,330:0.5 ${108 + S},352:2 ${108 + S},374:0.6`, `172,330:0.5 ${170 + S},352:2 ${168 + S},376:0.6`], l.line); } });
  // the cloth turned over at the edges: its outer side
  d.form(`112,200! 92,214 76,250 60,300 ${42 + S},352! ${54 + S},360! ${66 + S},324 80,280 92,240 106,212!`, { fill: c.base, line: BK, lw: 2.2, inside: () => (d.fill(`104,210! 88,244 74,290 ${52 + S},362! ${70 + S},340! 110,216!`, c.shade), braid(`100,214 85,246 70,290 ${50 + S},350`)) }); d.form(`180,199! 204,214 216,250 230,300 ${250 + S},352! ${238 + S},361! ${226 + S},324 212,280 202,240 186,212!`, { fill: c.base, line: BK, lw: 2.2, inside: () => (d.fill(`206,206! 222,250 236,300 ${256 + S},352! 270,340! 230,220!`, c.shade), braid(`192,214 207,246 221,290 ${241 + S},350`)) }); };
item({ kind: 'back', id: 'cape', name: '披風', colours: ['#3f4a86', '#c8475a', '#f0c15c'], names: ['披風', '內裡', '扣子'], front: capeBack,
  over(d) { beside(d, capeBack); if (d.look.neck?.id) return; /* what is worn round the neck lies over the button */ const [c, , b] = d.c; // over the shoulders the engine lays the collar of the top once more: only the cord is seen before the neck
    const cord = ['122,196 126,206 137,211.6', '165,195 160,205.6 149,211.6']; for (const q of cord) d.ink(q.replace(/(\d) /g, '$1:7.6 ') + ':7.6', BK); for (const q of cord) d.ink(q.replace(/(\d) /g, '$1:3.4 ') + ':3.4', c.light);
    if (get('top', d.look.top?.id)?.wearsCape || !d.look.top?.id) capeCollar(d, c);
    d.dots([[143, 213, 9.4]], BK); d.dots([[143, 213, 7.2]], b.base); d.clip('135.8,213 143,205.8 150.2,213 143,220.2', () => d.fill('148,204! 148.6,212 144,218 135,218.6! 138,224! 154,224! 154,204!', b.shade)); d.dots([[143, 213, 3.3]], b.line); d.dots([[143, 213, 2.2]], d.c[1].base); d.dots([[139.4, 209, 1.4, 1.9, 0.7]], b.light); },
  rearIn: { backpack(d) { const c = d.c[0], l = d.c[1], S = (d.sway || 0) * 3; void l;
    d.form(`72,197! 52,212 42,244 37,286 ${30 + S},338 ${28 + S},358! ${44 + S},368 ${58 + S},363 ${74 + S},372 ${94 + S},378 ${112 + S},370 ${132 + S},373 ${152 + S},379 ${172 + S},370 ${190 + S},372 ${206 + S},364 ${218 + S},352! 206,300 200,250 191,214 168,197! 120,190!`, { fill: c.base, line: BK, lw: 2.9, inside: () => {
      d.fill(`60,190! 180,190! 184,212! 150,222 118,225 86,220 58,210!`, c.shade); for (const s of [`78,232! 70,280 ${58 + S},330 ${56 + S},366! ${74 + S},374! ${76 + S},330 84,280!`, `116,240! 114,290 ${110 + S},336 ${111 + S},374! ${130 + S},376! 126,330 122,284!`, `150,232! 158,284 ${166 + S},330 ${170 + S},374! ${188 + S},374! ${182 + S},326 168,276!`, `182,214! 194,268 ${206 + S},320 ${214 + S},360! 236,350! 210,212!`]) d.fill(s, c.shade); d.inks([`96,236:0.5 91,280:2.4 ${88 + S},326:0.6`, `136,238:0.5 142,284:2 ${146 + S},330:0.5`], c.line); d.ink(`62,226:0.5 54,262:2.8 47,300:0.6`, c.light);
      // a braid along the hem
      const hem = (o, w) => `${20 + S},${354 - o}:${w} ${44 + S},${368 - o}:${w} ${58 + S},${363 - o}:${w} ${74 + S},${372 - o}:${w} ${94 + S},${378 - o}:${w} ${112 + S},${370 - o}:${w} ${132 + S},${373 - o}:${w} ${152 + S},${379 - o}:${w} ${172 + S},${370 - o}:${w} ${190 + S},${372 - o}:${w} ${206 + S},${364 - o}:${w} ${226 + S},${348 - o}:${w}`; d.ink(hem(9.6, 6.4), c.line); d.ink(hem(9.6, 3.6), d.c[2].base); } });
    d.form('70,203! 78,194 98,189 122,188 146,190 164,196 172,204! 172,214! 150,222 120,225 90,221.6 68,213!', { fill: c.base, line: BK, lw: 2.5, inside: () => { d.fill('64,186! 176,186! 176,206! 148,213 118,215.4 90,212 64,204!', c.shade); } }); } } });

// ---------- butterfly wings ----------
const FLY = { up: '184,254! 188,232 202,208 222,190 248,179 276,176 300,184! 310,198 310,214 302,230 288,242 264,250 236,254 206,258!', low: '188,256! 212,252 240,253 263,261 277,276 278,293 268,306 251,311! 251,322 243,332.6 229,335 216,328 206,312 196,291 187,272!',
  upCells: ['193,246! 198,226 210,209 226,196! 224,214 214,234!', '218,238! 230,216 238,193! 258,185 280,184! 268,208 246,232!', '222,247! 252,235 276,212 291,190! 300,202 297,218 284,231 260,241!'], lowCells: ['196,261! 214,258 234,259! 226,270 210,277!', '240,260! 257,266 268,279 268,291 254,301! 236,287 216,280! 230,270!', '201,281! 214,284 230,291 240,301! 243,314 238,325 227,327 217,318 208,300!'],
  dots: [[301, 197, 2.6], [303.4, 210, 2.3], [297.6, 224, 2.1], [285, 236, 1.9], [272.6, 281, 2], [271, 294, 2.1], [246.6, 320, 1.9]] };
function flyWing(d) { const [r, c, p] = d.c, rim = parting(r); for (const [q, cells] of [[FLY.low, FLY.lowCells], [FLY.up, FLY.upCells]]) { d.form(q, { fill: r.base, line: BK, lw: 2.9, inside: () => { d.ink(q === FLY.up ? '196,214:0.5 214,195:2.2 240,182:2.2 268,179:0.5' : '190,280:0.5 202,304:2 214,324:0.5', rim.light); } });
    for (const v of cells) d.form(v, { fill: c.base, line: K.lch(r.base)[0] < 0.4 ? r.dark : r.line, lw: 1.5, inside: () => { const w = K.parse(v), X = w.reduce((a, b) => a + b.x, 0) / w.length, Y = w.reduce((a, b) => a + b.y, 0) / w.length; d.fill(w.map((n) => `${(n.x * 0.62 + 186 * 0.38).toFixed(1)},${(n.y * 0.62 + 256 * 0.38 + 2).toFixed(1)}`).join(' '), c.shade); d.ink(`${(X + 3).toFixed(1)},${(Y - 5).toFixed(1)}:0.5 ${(X + 9).toFixed(1)},${(Y - 10).toFixed(1)}:2.4 ${(X + 13).toFixed(1)},${(Y - 16).toFixed(1)}:0.5`, c.light); } }); }
  d.dots(FLY.dots, p.base); }
item({ kind: 'back', id: 'butterfly-wings', name: '蝴蝶翅膀', colours: ['#3b3a63', '#6fb4ec', '#ffffff'], names: ['外框', '翅面', '斑點'], ...both((d) => pair(d, flyWing)),
  rearIn: onBack((d) => { const up = (sx, x) => { d.g.save(); d.g.translate(x, 6); d.g.scale(sx * 0.94, 0.94); d.g.translate(-184, 0); flyWing(d); d.g.restore(); }; up(-1, 123.4); up(1, 120.6); }) });
