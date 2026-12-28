// The head itself and what goes on in the face: skin, ears, eyes, brows, mouth, blush, and the marks beside it (sweat, zzz ...).
// Written for the way dl. The head never changes; only what is on it does.
import { K, BK } from './kit.js';
export { mouth, MOUTHS } from './mouths.js';
export { onHead, beside, flutter, apart, listOf, MARKS } from './marks.js';

export const EYES = { left: [95, 139], right: [183.6, 139] }, AXIS = 139.3; // the middle between the eyes: the other eye is the same one turned over
export const FACE = '57,96! 56.3,118 55.6,134 57.6,147! 50.6,156.5 47.6,168 51,180.5 62,190.5 84,196.4 110,199 138,200 166,199 190,196 212,190! 226,170 226,120 214,70! 140,50!';
const FACE_LINE = '56.4,117 55.6,134 57.6,147! 50.6,156.5 47.6,168 51,180.5 62,190.5 84,196.4 110,199 138,200 166,199 190,196 212,190';
export const CHIN = '40,150! 47.6,168 51,180.5 62,190.5 84,196.4 110,199 138,200 166,199 190,196 212,190! 230,150!'; // everything above it is face

// ---------- the faces to choose from ----------
// eyes: how the lids lie (LIDS_OF below) | happy | closed | wink | spiral. brow: how both are held (HOW). mark: what is seen at the head, several with a blank between them. red: the bridge of the nose is flushed.
export const FACES = [
  { id: 'calm', name: '平靜', eyes: 'open', mouth: 'small', size: 1.12, brow: 'calm' },
  { id: 'smile', name: '微笑', eyes: 'soft', mouth: 'smile', brow: 'glad' },
  { id: 'happy', name: '開心', eyes: 'happy', mouth: 'kitten', wide: 1.16, tall: 1.14, brow: 'raised' },
  { id: 'laugh', name: '大笑', eyes: 'happy', mouth: 'laugh', y: -4, brow: 'high' },
  { id: 'bright', name: '期待', eyes: 'open', mouth: 'cheer', y: -1, brow: 'up', mark: 'ping' },
  { id: 'cat', name: '貓嘴', eyes: 'open', mouth: 'cat', size: 1.24, brow: 'raised' },
  { id: 'proud', name: '得意', eyes: 'proud', mouth: 'smirk', wide: 1.16, tall: 1.12, y: 1, brow: 'vain', mark: 'glint' },
  { id: 'wink', name: '眨眼', eyes: 'wink', mouth: 'cheer', y: -1, brow: 'raised' },
  { id: 'talk', name: '說話', eyes: 'open', mouth: 'gentle', wide: 1.02, tall: 1.34, brow: 'raised' },
  { id: 'think', name: '思考', eyes: 'aside', mouth: 'pout', size: 1, brow: 'ponder', mark: 'thought' },
  { id: 'read', name: '專心看', eyes: 'study', mouth: 'keen', brow: 'intent' },
  { id: 'puzzled', name: '疑惑', eyes: 'open', mouth: 'skew', brow: 'doubt', mark: 'question' },
  { id: 'sad', name: '失望', eyes: 'gloomy', mouth: 'frown', brow: 'sorry', mark: 'cloud' },
  { id: 'cry', name: '想哭', eyes: 'sad', mouth: 'wail', brow: 'sorry', red: true, mark: 'tear' },
  { id: 'nervous', name: '慌張', eyes: 'open', mouth: 'wavy', wide: 1.08, tall: 1.12, tilt: 0.06, brow: 'worried', red: true, mark: 'sweat' },
  { id: 'surprised', name: '驚訝', eyes: 'open', mouth: 'oh', wide: 1.34, tall: 1.26, y: -1, brow: 'up', mark: 'alert' },
  { id: 'angry', name: '生氣', eyes: 'angry', mouth: 'scold', brow: 'angry', red: true, mark: 'vein' },
  { id: 'sleepy', name: '想睡', eyes: 'half', mouth: 'oh', wide: 1.08, tall: 0.9, y: 0, brow: 'tired', mark: 'z' },
  { id: 'yawn', name: '打呵欠', eyes: 'closed', mouth: 'yawn', y: -4, tall: 0.95, brow: 'drowsy', mark: 'yawntear' },
  { id: 'asleep', name: '睡著', eyes: 'closed', mouth: 'breath', wide: 1.1, tall: 1.1, drool: 1.3, brow: 'tired', mark: 'zzz', softBlush: true },
  { id: 'quiet', name: '閉眼', eyes: 'closed', mouth: 'smile', brow: 'glad', softBlush: true },
  { id: 'dizzy', name: '頭暈', eyes: 'spiral', mouth: 'slack', brow: 'worried' },
  { id: 'love', name: '喜歡', eyes: 'happy', mouth: 'cat', brow: 'raised', mark: 'heart' },
  { id: 'shiny', name: '閃亮', eyes: 'open', mouth: 'laugh', y: -4, wide: 0.9, tall: 0.94, brow: 'high', mark: 'sparkle' },
  { id: 'grin', name: '咧嘴笑', eyes: 'open', mouth: 'grin', fang: 1, brow: 'cocky' },
  { id: 'smirk', name: '壞笑', eyes: 'smug', mouth: 'snide', y: 2, fang: 1, brow: 'sly' },
  { id: 'gloat', name: '嘲笑', eyes: 'scorn', mouth: 'jeer', wide: 1.14, tall: 1.06, y: 0, fang: 2, brow: 'mock' },
  { id: 'shout', name: '大喊', eyes: 'open', mouth: 'shout', y: -3, tall: 1.32, brow: 'fierce', mark: 'voice' },
  { id: 'huffy', name: '鬧彆扭', eyes: 'glare', mouth: 'huff', size: 1.14, y: 1.6, brow: 'angry', red: true },
  { id: 'lick', name: '躍躍欲試', eyes: 'keen', mouth: 'lick', brow: 'fierce' },
  { id: 'blep', name: '吐舌頭', eyes: 'wink', mouth: 'blep', brow: 'raised' },
  { id: 'plead', name: '拜託', eyes: 'open', mouth: 'ask', wide: 1.04, tall: 0.9, y: 1, brow: 'beg', mark: 'brim' },
  { id: 'humming', name: '哼歌', eyes: 'happy', mouth: 'cat', brow: 'glad', mark: 'note' },
  { id: 'bubble', name: '呼呼大睡', eyes: 'closed', mouth: 'oh', wide: 1.06, tall: 0.62, y: 5, at: [-3, 0], brow: 'tired', mark: 'zzz bubble', softBlush: true },
  { id: 'dream', name: '好夢', eyes: 'closed', mouth: 'cat', size: 1.24, brow: 'raised', mark: 'zzz', softBlush: true },
  { id: 'timid', name: '強忍眼淚', eyes: 'open', mouth: 'tremble', size: 1.08, brow: 'worried', red: true, mark: 'pools' },
  { id: 'grumpy', name: '不耐煩', eyes: 'glare', mouth: 'pout', size: 0.96, brow: 'doubt', mark: 'thought' },
  { id: 'doze', name: '安穩睡', eyes: 'closed', mouth: 'small', size: 1.1, brow: 'glad', mark: 'zzz', softBlush: true },
  { id: 'sulk', name: '賭氣睡', eyes: 'closed', mouth: 'huff', size: 1.1, brow: 'fierce', mark: 'zzz' },
  { id: 'growl', name: '起床氣', eyes: 'closed', mouth: 'yawn', y: -4, tall: 0.95, brow: 'angry', red: true },
  { id: 'dazed', name: '頭昏', eyes: 'spiral', mouth: 'tremble', size: 0.9, brow: 'worried' },
  { id: 'loopy', name: '暈陶陶', eyes: 'spiral', mouth: 'blep', brow: 'raised' },
  { id: 'stubborn', name: '逞強', eyes: 'spiral', mouth: 'huff', size: 1.1, brow: 'angry', red: true, mark: 'sweat' },
  { id: 'silly', name: '傻笑', eyes: 'happy', mouth: 'kitten', wide: 1.06, tall: 1.02, tilt: 0.1, brow: 'worried', mark: 'sweat' },
  { id: 'aha', name: '有主意', eyes: 'aside', mouth: 'oh', wide: 0.98, tall: 0.72, y: 2, brow: 'high', mark: 'thought' },
  { id: 'leaf', name: '靜靜看', eyes: 'read', mouth: 'smile', size: 0.86, brow: 'glad' },
  { id: 'startled', name: '嚇一跳', eyes: 'open', mouth: 'oh', wide: 0.98, tall: 0.86, y: 1, brow: 'worried', red: true, mark: 'sweat' },
  { id: 'sunny', name: '元氣', eyes: 'open', mouth: 'cheer', y: -1, brow: 'raised' },
  { id: 'curious', name: '好奇', eyes: 'open', mouth: 'oh', wide: 0.94, tall: 0.72, y: 2, brow: 'high' },
];
export const BROWS = [{ id: 'soft', name: '自然' }, { id: 'thin', name: '細眉' }, { id: 'thick', name: '粗眉' }, { id: 'straight', name: '平眉' }, { id: 'short', name: '圓點眉' }];
export const LIDS = [{ id: 'round', name: '圓眼' }, { id: 'sleepy', name: '慵懶' }, { id: 'sharp', name: '銳利' }];

// ---------- the eye ----------
const memo = new Map();
export const eyeTones = (hex) => { if (memo.has(hex)) return memo.get(hex); const [L, C, H] = K.lch(hex), w = H > 45 && H < 112 && C > 0.05; const t = { mid: hex, top: K.hex([L * 0.745, C * 0.95, w ? H - 18 : H - 3]), low: K.hex([L + (1 - L) * 0.62, C * 0.75, w ? H + 14 : H + 3]) }; memo.set(hex, t); return t; };
const OPEN = K.parse('48.6,122.4! 55,123 62,121.4 71.4,118! 70,112.4! 74,115.4 78,116.4 95,115.4 107,117.6 113.6,121.2 119.8,126.8! 116.2,125.8! 119.8,130.8! 115,128 110,124.4! 95,120.4 82,122.6 73,126.4 64,129.6! 62.8,133.4 63,138 65,145! 60,139.6 56.6,132.6 54.6,129!');
const SHUT = K.parse('62.6,144.8! 65.4,143.8 67.4,143 69,142.4! 67,138.2! 73,140.6 80,142.6 92,143.2 102,141.8 106.4,140.6 110,138.8! 110.6,140.6! 112.8,143! 110,145.6 106,148.4! 96,150.8 86,150.6 79,149.4 74.6,148.4! 73.8,150 73.4,151 72.8,151.6! 72,148.6 69,147.2 66,146.4!');
// close 0..1; slant: minus lets the inner end hang (sharp), plus the outer end (sad)
// (between three quarters and shut the middle runs ahead of the ends, so that the lid is a bow at every moment and never a straight line)
const lidAt = (close, slant, lash) => OPEN.map((p, i) => { const q = SHUT[i]; let x = p.x + (q.x - p.x) * close, y = p.y + (q.y - p.y) * close; const k = 1 - close; if (i < 3 || i > 21) { const s = lash === 2 ? 1.22 : 1, a = i > 21 ? OPEN[18] : OPEN[3], ax = a.x + (SHUT[i > 21 ? 18 : 3].x - a.x) * close, ay = a.y + (SHUT[i > 21 ? 18 : 3].y - a.y) * close; if (lash === 0) { const t = i > 21 ? (i - 18) / 7 : 1 - i / 3, tx = 57.4 + 4 * close, ty = 125.6 + 17 * close; x = ax + (tx - ax) * t; y = ay + (ty - ay) * t; } else if (i < 2) { x = ax + (x - ax) * s; y = ay + (y - ay) * s; } } if (lash === 0 && (i === 4 || (i > 18 && i < 22))) { const a = i === 4 ? 5 : 18, ax = OPEN[a].x + (SHUT[a].x - OPEN[a].x) * close, ay = OPEN[a].y + (SHUT[a].y - OPEN[a].y) * close, t = i === 4 ? 0.35 : (i - 18) / 7, bx = i === 4 ? x : 57.4 + 4 * close, by = i === 4 ? y : 125.6 + 17 * close; x = ax + (bx - ax) * t; y = ay + (by - ay) * t; } y += slant > 0 ? slant * k * Math.max(0, (112 - x) / 46) : -slant * k * Math.max(0, (x - 66) / 50); if (i > 3 && i < 21) y += 4.6 * K.smooth(0.5, 0.585, close) * (1 - K.smooth(0.82, 1, close)) * Math.max(0, 1 - ((x - 88) / 27) ** 2); return { ...p, x, y }; });
// the lower lid, pushed up by low 0..1: what is seen of the eye above it, and its line
const LOWER = (low, y = 160.4 - 10.4 * low, h = 5 + 25 * Math.max(0, 1 - ((y - 138) / 21) ** 2.6) ** 0.385) => ({ area: `40,${y + 2}! 66,${y + 1.4} 95,${y - 0.4} 121,${y + 0.6} 140,${y + 1.4}! 140,60! 40,60!`, line: `${95 - h},${y + 0.6}:0.5 ${95 - h * 0.7},${y + 0.3}:2.2 95,${y - 0.5}:2.8 ${95 + h * 0.7},${y}:2.4 ${95 + h},${y - 0.4}:0.5` });
const words = (v) => v.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}${p.corner ? '!' : ''}`).join(' ');
function openEye(d, tone, skin, { close, slant, lash, white, low = 0 }) {
  const { g } = d, v = lidAt(close, slant, lash), lid = words(v), c = Math.max(0, close), flat = 1 - 0.86 * c ** 1.6; const rim = v.slice(12, 19);
  if (c < 0.97) { g.save(); const q = new Path2D(); q.moveTo(135, 175); q.lineTo(135, rim[0].y); rim.forEach((p) => q.lineTo(p.x, p.y - 1)); q.lineTo(44, rim[6].y); q.lineTo(44, 175); q.closePath(); g.clip(q); if (low > 0.02) g.clip(K.path(LOWER(low).area)); g.translate(0, 150.4); g.translate(90, 0); g.scale(1 - 0.2 * c ** 4, flat); g.translate(-90, -150.4);
    d.form('62,129! 74,123 74,150 68,147! 64,139', { fill: '#ffffff', inside: () => d.fill('58,122! 78,122! 74,128 66,133.5 60,136.5!', '#d3c3d2') });
    d.fill('69.2,139 71,128 78.5,119.5 94.5,116.4 108.6,120.4 116.8,129 119.8,140 117,150.5 108.5,156.8 95,159 80.5,156.6 72,149.5', BK);
    d.form('72.8,139 74.8,130 82,124.4 95,122.6 108,124.6 114.8,131 116.8,140 114,148.6 106.5,153.6 95,155 83,153.4 75.4,147.4', { fill: tone.mid, inside: () => { d.fill('66,142! 80,137.4 95,136 110,137.4 124,142! 124,110! 66,110!', tone.top); d.dots([[95, 153.5, 14.4, 8.6]], tone.low); } }); g.restore(); }
  if (low > 0.02) { const L = LOWER(low); d.ink(L.line, BK); }
  d.fill(lid, BK);
  if (lash === 2) d.inks(['66,141:2.6 61.6,146.4:1.8 56.4,149.6:0.3'], BK);
  if (white !== false) d.ink(`97,${112.4 + 24 * c}:0.4 104,${113 + 22.4 * c}:1.6 109,${114.2 + 20.4 * c}:1.5 ${114 - 3 * c},${116.6 + 18 * c}:0.4`, skin.soft);
}
// shut with joy: a bow, thick in the middle
const happyEye = (d, lash) => { d.fill('58.6,148.6! 63,139.8 72.6,133 85,129.6 97.6,130.2 108.4,135 114.6,141 118.8,148.6! 111,143.6 103,140.9 94.6,139.9 83.6,140.4 73,143 65.6,146.6!', BK);
  if (lash) d.inks(['68.6,138.6:4 61.6,138:2.4 54.4,134.4:0.3', ...(lash === 2 ? ['64.6,144.6:3.4 58,144.4:2.2 51.6,142:0.3'] : [])], BK); d.ink('88,134.4:0.6 94,134.4:1.5 100,136:0.6', '#5b4a55'); };
function spiralEye(d, lash) {
  d.dots([[95, 139.4, 24, 20.4]], '#ffffff'); const v = []; for (let i = 0; i <= 64; i++) { const t = i / 64, a = -0.5 + t * Math.PI * 4.5, r = 1 + 18.6 * t ** 0.92; v.push({ x: 95.4 + Math.cos(a) * r, y: 139.8 + Math.sin(a) * r * 0.94, w: 3.4 + 1.5 * t - (t > 0.94 ? (t - 0.94) * 40 : 0) }); } K.ink(d.g, v, '#2b160c');
  d.fill(words(lidAt(0, 0, lash)), BK);
}
// which one of the two eyes is drawn here: colours belong to the character's own side
const half = (d, right, f) => { d.g.save(); if (right) { d.g.translate(2 * AXIS, 0); d.g.scale(-1, 1); } f(); d.g.restore(); };
// how far the upper lid is down, how it leans (minus: the inner end hangs, plus: the outer one), how far the lower lid is up
const LIDS_OF = { open: {}, aside: { close: 0.14, slant: -1.6 }, half: { close: 0.46 }, read: { close: 0.13, slant: -4.2, low: 0.18 }, study: { close: 0.18, slant: -5.4, low: 0.3 }, scorn: { close: 0.23, slant: -8, low: 0.6 }, keen: { close: 0.12, slant: -3 }, sad: { close: 0.12, slant: 10.4 }, angry: { close: 0.2, slant: -8.6, low: 0.55 }, glare: { close: 0.16, slant: -7.4, low: 0.3 }, gloomy: { close: 0.3, slant: 6 }, proud: { close: 1, turn: 0.13 }, smug: { close: 0.2, slant: -3.4, low: 0.62 } };
function lidOf(look, e, o, right) {
  const L = look.eyes || {}, own = L.lid === 'sleepy' ? 0.2 : 0, k = LIDS_OF[e.eyes] || LIDS_OF.open, sharp = L.lid === 'sharp' ? -6.4 : 0; let close = e.eyes === 'read' || e.eyes === 'study' ? Math.max(k.close, own + 0.1) : Math.max(k.close || 0, own), slant = k.slant === undefined ? sharp : k.slant > 0 ? k.slant : Math.min(k.slant, sharp);
  if (e.eyes === 'closed' || (e.eyes === 'wink' && right)) close = 1; close += (1 - close) * K.smooth(0, 1, o.blink || 0); return { close, slant, lash: L.lash ?? 1, low: (k.low || 0) * (1 - K.smooth(0.5, 0.94, close)), turn: k.turn || 0 };
}
const leaned = (d, a) => { if (a) { d.g.translate(92, 146); d.g.rotate(a); d.g.translate(-92, -146); } };
// an eye under a patch is not drawn: its lashes looked out beside the patch
const covered = (d, look, right) => (look.face || []).some((x) => x.id === 'eyepatch' && (x.side || 'left') === (right !== d.turned ? 'left' : 'right'));
export function eyes(d, look, e, o) {
  const skin = d.skin; for (const right of [false, true]) if (!covered(d, look, right)) half(d, right, () => { const own = right !== d.turned ? 'left' : 'right', tone = eyeTones((look.eyes || {})[own] || '#f0af52'), lash = look.eyes?.lash ?? 1;
    if (e.eyes === 'spiral') return spiralEye(d, lash); if (e.eyes === 'happy' || (e.eyes === 'wink' && right)) return happyEye(d, lash); const l = lidOf(look, e, o, right); leaned(d, l.turn); openEye(d, tone, skin, l); });
}
// the outer lash lies over the hair beside the face
export function lashes(d, look, e, o) {
  for (const right of [false, true]) if (!covered(d, look, right)) half(d, right, () => { d.g.beginPath(); d.g.rect(30, 90, 31, 80); d.g.clip(); if (e.eyes === 'happy' || (e.eyes === 'wink' && right)) happyEye(d, look.eyes?.lash ?? 1); else { const l = e.eyes === 'spiral' ? { close: 0, slant: 0, lash: look.eyes?.lash ?? 1 } : lidOf(look, e, o, right); leaned(d, l.turn); d.fill(words(lidAt(l.close, l.slant, l.lash)), BK); } });
}

// ---------- brows: over the hair of the forehead, as on the four ----------
const BROW = { soft: ['65.4,105:1 76.6,99.2:4.2 91,95.8:5.6 102.6,96:5.2 114,100:1.4'], thin: ['64.6,106:0.8 76,98.4:2.8 90,94.2:3.6 102,94.4:3.4 113.6,99:0.9'], thick: ['65,104.6:2.6 77.4,98.8:7 92,95.6:9 104,97:8.6 113.6,101.4:4.4', '71,102:0.8 80,98.6:3 92,95.8:4.6 104,97:4.4 110.6,99.8:1.4'], straight: ['68,98.8:4 82,98.2:5 97,98.2:5.2 112,98.8:4'], short: ['86.4,97:3 90.6,95.8:9 98.4,95.6:9.4 103,96.6:3.4', '88.6,96.8:1 91.6,95.9:4.6 97.8,95.7:5 101,96.4:1.4'] };
// turned about its middle (plus: the inner end down), moved down, [heavier, shorter, flatter, moved to the nose]; two entries: the far one and the near one each for itself
const HOW = { calm: [0, 0], glad: [-0.05, -3], raised: [-0.03, -5.4], high: [-0.06, -10], up: [-0.12, -14.5], worried: [-0.34, -0.6], sorry: [-0.52, 0.4, 1.12], tired: [-0.2, 2.6], keen: [0.2, 6.4], intent: [0.27, 8.6, 1.72, 0.98, 0.5, 3.6], drowsy: [-0.24, -4], sly: [[0.44, 4, 1.28], [0.04, -11.4, 1.28]], mock: [[0.5, 6.6, 1.38], [0.02, -12.4, 1.38]], beg: [-0.42, -6.4, 1.24, 0.8, 0.9, 1.6], vain: [[0.44, 2, 1.2], [0.02, -12.4, 1.2]], fierce: [0.42, 4, 1.06], lofty: [0.2, -5], cocky: [0.34, 2.6, 1.06], angry: [0.52, 6.6, 1.1], ponder: [[0.34, 5.4, 1.08], [-0.14, -5.4, 1.08]], doubt: [[0.3, 4.6, 1.08], [-0.26, -8, 1.08]] };
// Darker than any strand of the hair. Where they lie on hair the strands are kept off them: on light hair by a rim of the hair's own colour, on dark hair by a lighter one, or a dark brow would be lost.
const browTone = (look) => { const hex = look.brow?.colour, h = K.hair(look.hair.colour), t = hex ? K.tones(hex) : h, dark = K.dark(look.hair.colour) > 0.4; return { line: hex ? K.mixHex(t.line, '#120a14', 0.2) : dark ? BK : K.mixHex(t.line, '#120a14', 0.62), inner: dark ? K.mixHex(h.base, '#000000', 0.45) : K.mixHex(t.shade, t.line, 0.45), rim: dark ? K.mixHex(h.light, '#ffffff', 0.44) : h.base, wide: dark ? 2.4 : 1.6 }; };
const swell = (str, k, add) => K.parse(str).map((p) => ({ ...p, w: Math.max(0.2, p.w * k + add) }));
/** onHair(f): f draws only where hair is. */
export function brows(d, look, e, onHair) {
  const [a, b] = BROW[look.brow?.id] || BROW.soft, how = HOW[e.brow] || HOW.calm, t = browTone(look);
  const each = (f) => { for (const right of [false, true]) half(d, right, () => { const [rot, dy, more = 1, long = 1, bow = 1, dx = 0] = Array.isArray(how[0]) ? how[right ? 1 : 0] : how; d.g.translate(92 + dx, 98 + dy); d.g.rotate(rot); d.g.scale(long, bow); d.g.translate(-92, -98); f(more); }); };
  if (onHair) onHair(() => each((more) => K.ink(d.g, swell(a, more, t.wide), t.rim)));
  each((more) => { d.ink(a, t.line, more); if (b) d.ink(b, t.inner); });
}

// ---------- the skin of the head, blush, a human ear ----------
export function head(d, look, e, o, fringe) {
  const { g, skin } = d, B = look.blush, s = B.strength ?? 0.85, red = K.blush(look.skin, B.colour || '#fbc3ba');
  d.form(FACE, { fill: skin.base, line: BK, lw: 4.4, edge: FACE_LINE, inside: () => { if (fringe) fringe(); if (s > 0) d.alpha(Math.min(1, s * 1.08), () => d.dots([[76, 172, 23.5, 22.5], [193.5, 174, 23.5, 22]], red.base)); } });
  if (s > 0) d.alpha(Math.min(1, s * 1.15), () => { const soft = e.softBlush; g.lineCap = 'round'; g.strokeStyle = soft ? red.still : red.stroke; g.lineWidth = soft ? 1.3 : 3.2;
    for (const [a, b, c, f] of soft ? [[66, 160, 58, 172], [75, 159, 65, 176], [83, 161, 74, 177], [90.5, 164, 84.5, 175], [186.5, 161, 179, 173.5], [195.5, 161, 187, 177.5], [205, 161, 197, 177], [213, 163, 207, 175]] : [[65, 161, 58, 178], [74, 160.5, 66, 182.5], [83, 164.5, 76.3, 185], [91.5, 168, 86.8, 183], [185, 167, 178, 184.5], [194.5, 165.5, 187.5, 187], [205, 165.5, 198.5, 185.5], [213.5, 167, 208, 184]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, f); g.stroke(); } });
}
/** The flushed bridge of the nose: anger, tears. */
export function flush(d, look) { const red = K.blush(look.skin, look.blush.colour || '#fbc3ba'); d.soft(139.4, 149, 23, red.stroke, 0.62, 0.62); d.inks([0, 1, 2, 3, 4].map((i) => `${127.6 + i * 5.7},${153.4 - (i % 2) * 0.8}:0.8 ${130 + i * 5.7},${149.4}:2.2 ${132.6 + i * 5.7},${144.6 + (i % 2) * 0.8}:0.8`), K.mixHex(red.stroke, '#d23a48', 0.36)); }
export function humanEar(d) { const s = d.skin; d.form('240,131! 252,130.6 260.4,136 263.6,146 261,157.6 253.6,166.6 243,171.6 236,172!', { fill: s.base, line: BK, lw: 3.6, inside: () => d.dots([[246, 151, 9.6, 10.6]], s.shade) }); d.ink('244,147:1.6 248,143.6:1.8 253,141.6:0.6', s.line); }
